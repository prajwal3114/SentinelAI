const { getMetrics } = require('./telemetry.service');
const { query } = require('../clients/postgres.client');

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

    const type = 'high_error_rate';
    const severity = errorRate >= 20 ? 'critical' : 'high';
    const status = 'detected';
    const metric = 'error_rate';

    const insertQuery = `
        INSERT INTO incidents (service, type, severity, status, metric, value, threshold, created_at, updated_at)
        VALUES ($1, $2, $3, $4, $5, $6, $7, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
        RETURNING id, service, type, severity, status, metric, value, threshold, created_at AS "createdAt", updated_at AS "updatedAt";
    `;

    try {
        const result = await query(insertQuery, [
            service,
            type,
            severity,
            status,
            metric,
            errorRate,
            ERROR_RATE_THRESHOLD
        ]);

        const incidentRecord = result.rows[0];

        return {
            incident: true,
            incidentData: {
                id: incidentRecord.id,
                service: incidentRecord.service,
                type: incidentRecord.type,
                severity: incidentRecord.severity,
                status: incidentRecord.status,
                metric: incidentRecord.metric,
                value: parseFloat(incidentRecord.value),
                threshold: parseFloat(incidentRecord.threshold),
                createdAt: incidentRecord.createdAt,
                updatedAt: incidentRecord.updatedAt
            }
        };
    } catch (dbError) {
        console.error('[incident-service] Failed to persist incident:', dbError.message);
        throw new Error(`Database persistence failed: ${dbError.message}`);
    }
}

module.exports = {
    detectIncident
};