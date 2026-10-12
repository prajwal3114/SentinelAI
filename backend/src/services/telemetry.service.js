const {
    queryPrometheus,
    queryPrometheusRange,
    getPrometheusTargets,
    getPrometheusRules,
    getPrometheusAlerts
} = require('../clients/prometheus.client');
const { queryLoki } = require('../clients/loki.client');
const { getAlertmanagerAlerts } = require('../clients/alertmanager.client');

const SUPPORTED_SERVICES = ['payment-service', 'order-service'];

/**
 * Get error rate or specific metric value for a service
 */
async function getMetrics(service, metric, window = '5m') {
    if (!SUPPORTED_SERVICES.includes(service)) {
        throw new Error(`Unsupported service: ${service}`);
    }

    if (metric === 'error_rate') {
        const querySafe = `(sum(rate(http_requests_total{job="${service}", code=~"5.."}[${window}])) / sum(rate(http_requests_total{job="${service}"}[${window}]))) * 100`;
        const previousQuerySafe = `(sum(rate(http_requests_total{job="${service}", code=~"5.."}[${window}] offset ${window})) / sum(rate(http_requests_total{job="${service}"}[${window}] offset ${window}))) * 100`;

        const [currentResult, previousResult] = await Promise.all([
            queryPrometheus(querySafe),
            queryPrometheus(previousQuerySafe)
        ]);

        const extractValue = (result) => {
            if (result && result.result && result.result.length > 0) {
                const val = parseFloat(result.result[0].value[1]);
                return isNaN(val) ? 0 : val;
            }
            return 0;
        };

        const currentValue = extractValue(currentResult);
        const prevValue = extractValue(previousResult);

        let trend = 'stable';
        if (currentValue > prevValue + 10) {
            trend = 'spiking';
        } else if (currentValue > prevValue + 2) {
            trend = 'rising';
        } else if (currentValue < prevValue - 2) {
            trend = 'falling';
        }

        return {
            service,
            metric: 'error_rate',
            window,
            value: Number(currentValue.toFixed(2)),
            unit: 'percent',
            trend,
            timestamp: new Date().toISOString()
        };
    } else if (metric === 'request_rate') {
        const query = `sum(rate(http_requests_total{job="${service}"}[${window}]))`;
        const result = await queryPrometheus(query);
        let val = 0;
        if (result && result.result && result.result.length > 0) {
            val = parseFloat(result.result[0].value[1]) || 0;
        }
        return {
            service,
            metric: 'request_rate',
            window,
            value: Number(val.toFixed(2)),
            unit: 'requests_per_second',
            timestamp: new Date().toISOString()
        };
    } else if (metric === 'latency_p90') {
        const query = `histogram_quantile(0.90, sum by (le) (rate(http_request_duration_seconds_bucket{job="${service}"}[${window}])))`;
        const result = await queryPrometheus(query);
        let val = 0;
        if (result && result.result && result.result.length > 0) {
            val = parseFloat(result.result[0].value[1]) || 0;
        }
        return {
            service,
            metric: 'latency_p90',
            window,
            value: Number(val.toFixed(3)),
            unit: 'seconds',
            timestamp: new Date().toISOString()
        };
    }

    throw new Error(`Unsupported metric: ${metric}. Supported: error_rate, request_rate, latency_p90`);
}

/**
 * Get historical metric range series for graphs / investigation
 */
async function getMetricRange(service, metric, start, end, step = '15s') {
    if (!SUPPORTED_SERVICES.includes(service)) {
        throw new Error(`Unsupported service: ${service}`);
    }

    let query;
    if (metric === 'error_rate') {
        query = `(sum(rate(http_requests_total{job="${service}", code=~"5.."}[1m])) / sum(rate(http_requests_total{job="${service}"}[1m]))) * 100`;
    } else if (metric === 'request_rate') {
        query = `sum(rate(http_requests_total{job="${service}"}[1m]))`;
    } else if (metric === 'latency_p90') {
        query = `histogram_quantile(0.90, sum by (le) (rate(http_request_duration_seconds_bucket{job="${service}"}[2m])))`;
    } else {
        throw new Error(`Unsupported metric for range query: ${metric}`);
    }

    const data = await queryPrometheusRange(query, start, end, step);
    const series = [];
    if (data && data.result && data.result.length > 0) {
        for (const item of data.result) {
            series.push({
                metric: item.metric,
                values: item.values.map(v => ({
                    timestamp: v[0],
                    value: parseFloat(v[1]) || 0
                }))
            });
        }
    }

    return {
        service,
        metric,
        step,
        series
    };
}

/**
 * Get logs from Loki with service filtering, query strings, and time bounds
 */
async function getLogs(service, queryStr, limit = 20, start = null, end = null) {
    if (service && !SUPPORTED_SERVICES.includes(service)) {
        throw new Error(`Unsupported service: ${service}`);
    }

    // Promtail attaches job=docker or specific job labels, container logs have service pattern
    let logql = `{job="docker"}`;
    if (service) {
        logql += ` |= "[${service}]"`;
    }

    if (queryStr) {
        logql += ` |= \`${queryStr}\``;
    }

    const lokiData = await queryLoki(logql, limit, start, end);

    const logs = [];
    if (lokiData && lokiData.result) {
        for (const stream of lokiData.result) {
            if (stream.values) {
                for (const val of stream.values) {
                    logs.push({
                        timestamp: val[0],
                        message: val[1].trim()
                    });
                }
            }
        }
    }

    logs.sort((a, b) => Number(b.timestamp) - Number(a.timestamp));

    return {
        service: service || 'all',
        count: Math.min(logs.length, limit),
        logs: logs.slice(0, limit)
    };
}

/**
 * Get targets from Prometheus
 */
async function getTargets() {
    const rawTargets = await getPrometheusTargets();
    const activeTargets = (rawTargets.activeTargets || []).map(t => ({
        job: t.labels.job,
        instance: t.labels.instance,
        health: t.health,
        lastScrape: t.lastScrape,
        lastError: t.lastError
    }));

    return {
        total: activeTargets.length,
        targets: activeTargets
    };
}

/**
 * Get active alerts from Prometheus & Alertmanager
 */
async function getAlerts() {
    const [promAlertsData, amAlerts] = await Promise.all([
        getPrometheusAlerts().catch(() => ({ alerts: [] })),
        getAlertmanagerAlerts().catch(() => [])
    ]);

    const activeRules = (promAlertsData.alerts || []).map(a => ({
        alertname: a.labels.alertname,
        service: a.labels.service || a.labels.job,
        state: a.state,
        value: a.value,
        activeAt: a.activeAt,
        annotations: a.annotations
    }));

    return {
        prometheusAlerts: activeRules,
        alertmanagerAlerts: amAlerts
    };
}

/**
 * Combined read-only observability summary for a service
 */
async function getObservabilitySummary(service) {
    if (!SUPPORTED_SERVICES.includes(service)) {
        throw new Error(`Unsupported service: ${service}`);
    }

    const [errorRate, requestRate, latency, logsData, targetsData] = await Promise.all([
        getMetrics(service, 'error_rate', '5m').catch(err => ({ error: err.message })),
        getMetrics(service, 'request_rate', '5m').catch(err => ({ error: err.message })),
        getMetrics(service, 'latency_p90', '5m').catch(err => ({ error: err.message })),
        getLogs(service, '', 10).catch(err => ({ error: err.message, logs: [] })),
        getTargets().catch(() => ({ targets: [] }))
    ]);

    const serviceTarget = (targetsData.targets || []).find(t => t.job === service);

    return {
        service,
        targetHealth: serviceTarget ? serviceTarget.health : 'unknown',
        metrics: {
            errorRate,
            requestRate,
            latencyP90: latency
        },
        recentLogs: logsData.logs || [],
        timestamp: new Date().toISOString()
    };
}

module.exports = {
    SUPPORTED_SERVICES,
    getMetrics,
    getMetricRange,
    getLogs,
    getTargets,
    getAlerts,
    getObservabilitySummary
};
