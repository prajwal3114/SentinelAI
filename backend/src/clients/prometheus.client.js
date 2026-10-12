const axios = require('axios');
require('dotenv').config();

const PROMETHEUS_URL = process.env.PROMETHEUS_URL || 'http://localhost:9090';
const DEFAULT_TIMEOUT_MS = 5000;

const client = axios.create({
    baseURL: PROMETHEUS_URL,
    timeout: DEFAULT_TIMEOUT_MS
});

/**
 * Execute an instant PromQL query
 */
async function queryPrometheus(query, time = null) {
    try {
        const params = { query };
        if (time) params.time = time;

        const response = await client.get('/api/v1/query', { params });
        if (response.data && response.data.status === 'success') {
            return response.data.data;
        }
        throw new Error('Malformed response from Prometheus');
    } catch (error) {
        handleAxiosError(error, 'Prometheus query');
    }
}

/**
 * Execute a range PromQL query
 */
async function queryPrometheusRange(query, start, end, step = '15s') {
    try {
        const response = await client.get('/api/v1/query_range', {
            params: { query, start, end, step }
        });
        if (response.data && response.data.status === 'success') {
            return response.data.data;
        }
        throw new Error('Malformed response from Prometheus');
    } catch (error) {
        handleAxiosError(error, 'Prometheus query_range');
    }
}

/**
 * Fetch Prometheus targets and their health status
 */
async function getPrometheusTargets() {
    try {
        const response = await client.get('/api/v1/targets');
        if (response.data && response.data.status === 'success') {
            return response.data.data;
        }
        throw new Error('Malformed response from Prometheus');
    } catch (error) {
        handleAxiosError(error, 'Prometheus targets');
    }
}

/**
 * Fetch Prometheus alerting and recording rules
 */
async function getPrometheusRules() {
    try {
        const response = await client.get('/api/v1/rules');
        if (response.data && response.data.status === 'success') {
            return response.data.data;
        }
        throw new Error('Malformed response from Prometheus');
    } catch (error) {
        handleAxiosError(error, 'Prometheus rules');
    }
}

/**
 * Fetch currently active alerts directly from Prometheus
 */
async function getPrometheusAlerts() {
    try {
        const response = await client.get('/api/v1/alerts');
        if (response.data && response.data.status === 'success') {
            return response.data.data;
        }
        throw new Error('Malformed response from Prometheus');
    } catch (error) {
        handleAxiosError(error, 'Prometheus alerts');
    }
}

function handleAxiosError(error, operation) {
    if (error.response) {
        throw new Error(`${operation} HTTP error: ${error.response.status}`);
    } else if (error.request) {
        throw new Error(`${operation} failed: Prometheus unavailable`);
    } else {
        throw new Error(`${operation} client error: ${error.message}`);
    }
}

module.exports = {
    queryPrometheus,
    queryPrometheusRange,
    getPrometheusTargets,
    getPrometheusRules,
    getPrometheusAlerts
};
