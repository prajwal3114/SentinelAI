const express = require('express');
const router = express.Router();
const { query } = require('../clients/postgres.client');

// In-memory set for alert deduplication and idempotency
const processedAlertFingerprints = new Map();

/**
 * POST /api/alerts/webhook
 * Receives grouped, deduplicated alerts from Alertmanager
 */
router.post('/webhook', async (req, res) => {
    try {
        const payload = req.body;

        if (!payload || !Array.isArray(payload.alerts)) {
            return res.status(400).json({ error: 'Invalid Alertmanager payload format' });
        }

        const alerts = payload.alerts;
        const results = [];

        for (const alert of alerts) {
            const fingerprint = alert.fingerprint || `${alert.labels?.alertname}_${alert.labels?.job}_${alert.startsAt}`;
            const status = alert.status; // 'firing' or 'resolved'
            const alertname = alert.labels?.alertname || 'UnknownAlert';
            const service = alert.labels?.service || alert.labels?.job || 'unknown-service';
            const severity = alert.labels?.severity || 'warning';
            const summary = alert.annotations?.summary || alert.annotations?.description || '';
            const startsAt = alert.startsAt;
            const endsAt = alert.endsAt;

            // Idempotency check: if we received the exact same firing alert state recently, do not duplicate
            const stateKey = `${fingerprint}_${status}`;
            const now = Date.now();
            const lastSeen = processedAlertFingerprints.get(stateKey);

            if (lastSeen && (now - lastSeen) < 60000) {
                // Deduplicate repeats within 60s
                results.push({
                    fingerprint,
                    status,
                    action: 'deduplicated'
                });
                continue;
            }

            processedAlertFingerprints.set(stateKey, now);

            // Evict old cache entries periodically
            if (processedAlertFingerprints.size > 1000) {
                for (const [k, v] of processedAlertFingerprints.entries()) {
                    if (now - v > 3600000) processedAlertFingerprints.delete(k);
                }
            }

            // Record into incidents table only when a critical or high error alert starts firing
            // (Preserves existing table schema while decoupling detection from polling)
            let incidentId = null;
            if (status === 'firing' && (alertname === 'HighHttpErrorRate' || alertname === 'PaymentServiceDown' || alertname === 'OrderServiceDown')) {
                try {
                    const insertQuery = `
                        INSERT INTO incidents (service, type, severity, status, metric, value, threshold, created_at, updated_at)
                        VALUES ($1, $2, $3, $4, $5, $6, $7, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
                        RETURNING id;
                    `;
                    const dbRes = await query(insertQuery, [
                        service,
                        alertname,
                        severity,
                        'firing',
                        alertname === 'HighHttpErrorRate' ? 'error_rate' : 'availability',
                        alertname === 'HighHttpErrorRate' ? 100.0 : 0.0,
                        5.0
                    ]);
                    incidentId = dbRes.rows[0]?.id;
                } catch (dbErr) {
                    console.error('[alert-webhook] PostgreSQL incident logging failed (non-blocking):', dbErr.message);
                }
            }

            results.push({
                fingerprint,
                alertname,
                service,
                status,
                severity,
                incidentId,
                action: 'processed'
            });
        }

        return res.status(200).json({
            status: 'received',
            count: alerts.length,
            results
        });

    } catch (error) {
        console.error('[alert-webhook] Error processing alert payload:', error.message);
        return res.status(500).json({ error: 'Internal error processing alerts', message: error.message });
    }
});

module.exports = router;
