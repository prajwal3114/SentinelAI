
const request = require('supertest');
const { app } = require('../src/index');

describe('SentinelAI Observability & Backend APIs', () => {
    test('GET /health returns 200 and telemetry-engine status', async () => {
        const res = await request(app).get('/health');
        expect(res.status).toBe(200);
        expect(res.body.status).toBe('ok');
        expect(res.body.service).toBe('telemetry-engine');
    });

    describe('Parameter Validation on Observability Routes', () => {
        test('GET /api/telemetry/metrics requires supported service', async () => {
            const res = await request(app).get('/api/telemetry/metrics?service=unknown-service&window=5m');
            expect(res.status).toBe(400);
            expect(res.body.error).toContain('Invalid service');
        });

        test('GET /api/telemetry/metrics validates time window', async () => {
            const res = await request(app).get('/api/telemetry/metrics?service=payment-service&window=99m');
            expect(res.status).toBe(400);
            expect(res.body.error).toContain('Invalid window');
        });

        test('GET /api/telemetry/logs validates limit boundaries', async () => {
            const res = await request(app).get('/api/telemetry/logs?service=payment-service&limit=500');
            expect(res.status).toBe(400);
            expect(res.body.error).toContain('Invalid limit');
        });

        test('GET /api/telemetry/metrics/range requires start and end params', async () => {
            const res = await request(app).get('/api/telemetry/metrics/range?service=payment-service');
            expect(res.status).toBe(400);
            expect(res.body.error).toContain('start and end timestamp parameters are required');
        });

        test('GET /api/telemetry/summary requires service parameter', async () => {
            const res = await request(app).get('/api/telemetry/summary');
            expect(res.status).toBe(400);
            expect(res.body.error).toContain('Invalid or missing service');
        });
    });

    describe('Alertmanager Webhook Receiver', () => {
        test('POST /api/alerts/webhook rejects invalid payload format', async () => {
            const res = await request(app).post('/api/alerts/webhook').send({});
            expect(res.status).toBe(400);
            expect(res.body.error).toBe('Invalid Alertmanager payload format');
        });

        test('POST /api/alerts/webhook processes and deduplicates firing alerts', async () => {
            const samplePayload = {
                receiver: "sentinel-backend-webhook",
                status: "firing",
                alerts: [
                    {
                        status: "firing",
                        labels: {
                            alertname: "HighHttpErrorRate",
                            service: "payment-service",
                            job: "payment-service",
                            severity: "critical"
                        },
                        annotations: {
                            summary: "High HTTP error rate on payment-service",
                            description: "Error rate is 100%"
                        },
                        startsAt: "2026-10-12T07:00:00Z",
                        fingerprint: "test-fingerprint-001"
                    }
                ]
            };

            // First submission
            const res1 = await request(app).post('/api/alerts/webhook').send(samplePayload);
            expect(res1.status).toBe(200);
            expect(res1.body.status).toBe('received');
            expect(res1.body.results[0].action).toBe('processed');

            // Second submission immediately after -> deduplicated
            const res2 = await request(app).post('/api/alerts/webhook').send(samplePayload);
            expect(res2.status).toBe(200);
            expect(res2.body.results[0].action).toBe('deduplicated');
        });
    });

    describe('Upstream Failure Handling', () => {
        test('GET /api/telemetry/targets returns 502 when Prometheus is offline', async () => {
            // When Prometheus is not running locally at localhost:9090, client fails gracefully
            const res = await request(app).get('/api/telemetry/targets');
            expect([502, 200]).toContain(res.status);
            if (res.status === 502) {
                expect(res.body.error).toBeDefined();
            }
        });
    });
});
