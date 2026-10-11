const { getMetrics } = require('./telemetry.service');

const ERROR_RATE_THRESHOLD = 5;

async function detectIncident(service) {
    const metrics = await getMetrics(
        service,
        'error_rate',
        '5m'
    );

    const errorRate = metrics.value;
    if (errorRate <= ERROR_RATE_THRESHOLD) {
        return {
            incident: false,
            service,
            metric: 'error_rate',
            value: errorRate,
            threshold: ERROR_RATE_THRESHOLD,
        };
    }
    return {
        incident: true,
        incidentData: {
            service,
            type: 'high_error_rate',
            severity: errorRate >= 20 ? 'critical' : 'high',
            status: 'detected',
            metric: 'error_rate',
            value: errorRate,
            threshold: ERROR_RATE_THRESHOLD
        }
    };
}

module.exports = {
    detectIncident
};