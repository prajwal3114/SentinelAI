const express = require('express');
const router = express.Router();
const {
    SUPPORTED_SERVICES,
    getMetrics,
    getMetricRange,
    getLogs,
    getTargets,
    getAlerts,
    getObservabilitySummary
} = require('../services/telemetry.service');

const VALID_WINDOWS = ['1m', '2m', '5m', '10m', '15m', '30m', '1h'];

/**
 * GET /api/telemetry/targets
 * Fetch Prometheus scrape targets and health status
 */
router.get('/targets', async (req, res) => {
    try {
        const data = await getTargets();
        res.json(data);
    } catch (error) {
        handleRouteError(res, error);
    }
});

/**
 * GET /api/telemetry/alerts
 * Fetch active alerts from Prometheus and Alertmanager
 */
router.get('/alerts', async (req, res) => {
    try {
        const data = await getAlerts();
        res.json(data);
    } catch (error) {
        handleRouteError(res, error);
    }
});

/**
 * GET /api/telemetry/summary
 * Combined read-only observability summary (metrics, logs, target health)
 */
router.get('/summary', async (req, res) => {
    try {
        const { service } = req.query;
        if (!service || !SUPPORTED_SERVICES.includes(service)) {
            return res.status(400).json({ error: `Invalid or missing service. Supported: ${SUPPORTED_SERVICES.join(', ')}` });
        }
        const data = await getObservabilitySummary(service);
        res.json(data);
    } catch (error) {
        handleRouteError(res, error);
    }
});

/**
 * GET /api/telemetry/metrics
 * Query instant metric or rate
 */
router.get('/metrics', async (req, res) => {
    try {
        const { service, metric = 'error_rate', window = '5m' } = req.query;

        if (!service || !SUPPORTED_SERVICES.includes(service)) {
            return res.status(400).json({ error: `Invalid service. Supported: ${SUPPORTED_SERVICES.join(', ')}` });
        }

        if (!VALID_WINDOWS.includes(window)) {
            return res.status(400).json({ error: `Invalid window. Supported: ${VALID_WINDOWS.join(', ')}` });
        }

        const data = await getMetrics(service, metric, window);
        res.json(data);
    } catch (error) {
        handleRouteError(res, error);
    }
});

/**
 * GET /api/telemetry/metrics/range
 * Historical metric time-series range query
 */
router.get('/metrics/range', async (req, res) => {
    try {
        const { service, metric = 'error_rate', start, end, step = '15s' } = req.query;

        if (!service || !SUPPORTED_SERVICES.includes(service)) {
            return res.status(400).json({ error: `Invalid service. Supported: ${SUPPORTED_SERVICES.join(', ')}` });
        }

        if (!start || !end) {
            return res.status(400).json({ error: 'start and end timestamp parameters are required' });
        }

        const data = await getMetricRange(service, metric, start, end, step);
        res.json(data);
    } catch (error) {
        handleRouteError(res, error);
    }
});

/**
 * GET /api/telemetry/logs
 * Query Loki logs with bounded constraints
 */
router.get('/logs', async (req, res) => {
    try {
        const { service, query, limit, start, end } = req.query;

        if (service && !SUPPORTED_SERVICES.includes(service)) {
            return res.status(400).json({ error: `Invalid service. Supported: ${SUPPORTED_SERVICES.join(', ')}` });
        }

        const limitNum = limit ? parseInt(limit, 10) : 20;
        if (isNaN(limitNum) || limitNum < 1 || limitNum > 100) {
            return res.status(400).json({ error: 'Invalid limit. Must be between 1 and 100' });
        }

        const data = await getLogs(service, query || '', limitNum, start, end);
        res.json(data);
    } catch (error) {
        handleRouteError(res, error);
    }
});

function handleRouteError(res, error) {
    if (error.message.includes('unavailable') || error.message.includes('HTTP error') || error.message.includes('ECONNREFUSED')) {
        return res.status(502).json({ error: error.message });
    }
    return res.status(400).json({ error: error.message });
}

module.exports = router;
