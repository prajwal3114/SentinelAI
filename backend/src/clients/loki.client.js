const axios = require('axios');
require('dotenv').config();

const LOKI_URL = process.env.LOKI_URL || 'http://localhost:3100';
const DEFAULT_TIMEOUT_MS = 5000;

const client = axios.create({
    baseURL: LOKI_URL,
    timeout: DEFAULT_TIMEOUT_MS
});

/**
 * Query Loki logs over a time range
 * @param {string} query - LogQL query expression
 * @param {number} limit - Maximum log entries to return
 * @param {string|number} start - Nanoseconds or RFC3339 timestamp or epoch ms
 * @param {string|number} end - Nanoseconds or RFC3339 timestamp or epoch ms
 * @param {string} direction - "BACKWARD" (default) or "FORWARD"
 */
async function queryLoki(query, limit = 20, start = null, end = null, direction = 'BACKWARD') {
    try {
        const params = {
            query,
            limit,
            direction
        };
        if (start) params.start = start;
        if (end) params.end = end;

        const response = await client.get('/loki/api/v1/query_range', { params });
        
        if (response.data && response.data.status === 'success') {
            return response.data.data;
        }
        throw new Error('Malformed response from Loki');
    } catch (error) {
        handleAxiosError(error, 'Loki query');
    }
}

/**
 * Check Loki readiness
 */
async function checkLokiReady() {
    try {
        const response = await client.get('/ready');
        return { status: response.status === 200 ? 'ready' : 'not_ready' };
    } catch (error) {
        handleAxiosError(error, 'Loki readiness check');
    }
}

function handleAxiosError(error, operation) {
    if (error.response) {
        throw new Error(`${operation} HTTP error: ${error.response.status}`);
    } else if (error.request) {
        throw new Error(`${operation} failed: Loki unavailable`);
    } else {
        throw new Error(`${operation} client error: ${error.message}`);
    }
}

module.exports = {
    queryLoki,
    checkLokiReady
};
