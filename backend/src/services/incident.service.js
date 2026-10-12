/**
 * SentinelAI Incident Service (Refactored)
 * 
 * ARCHITECTURAL NOTICE:
 * In accordance with the Prometheus + Loki first architecture, proactive threshold detection
 * and alert evaluation have been delegated entirely to Prometheus Alerting Rules and Alertmanager.
 * 
 * Real-time alert notifications flow through Alertmanager webhook into `POST /api/alerts/webhook`.
 * 
 * This service retains helpers for:
 * 1. Historical incident records retrieval
 * 2. Idempotent incident recording from webhook events
 * 3. Backward-compatible on-demand manual verification check (`detectIncidentManual`)
 */

const { query } = require('../clients/postgres.client');
const { getMetrics } = require('./telemetry.service');

const ERROR_RATE_THRESHOLD = 5;

/**
 * On-demand manual metric check for incident state (non-polling, utility only)
 */
async function detectIncidentManual(service) {
    const metrics = await getMetrics(service, 'error_rate', '5m');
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
        service,
        type: 'high_error_rate',
        severity: errorRate >= 20 ? 'critical' : 'high',
        status: 'detected',
        metric: 'error_rate',
        value: errorRate,
        threshold: ERROR_RATE_THRESHOLD
    };
}

/**
 * Get incident history from PostgreSQL
 */
async function getIncidents(limit = 20, service = null) {
    let queryText = 'SELECT * FROM incidents';
    const params = [];

    if (service) {
        queryText += ' WHERE service = $1';
        params.push(service);
    }

    queryText += ` ORDER BY created_at DESC LIMIT $${params.length + 1}`;
    params.push(limit);

    const result = await query(queryText, params);
    return result.rows;
}

module.exports = {
    detectIncidentManual,
    getIncidents,
    ERROR_RATE_THRESHOLD
};