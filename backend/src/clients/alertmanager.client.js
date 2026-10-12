const axios = require('axios');
require('dotenv').config();

const ALERTMANAGER_URL = process.env.ALERTMANAGER_URL || 'http://localhost:9093';
const DEFAULT_TIMEOUT_MS = 5000;

const client = axios.create({
    baseURL: ALERTMANAGER_URL,
    timeout: DEFAULT_TIMEOUT_MS
});

/**
 * Fetch Alertmanager system status and configuration
 */
async function getAlertmanagerStatus() {
    try {
        const response = await client.get('/api/v2/status');
        return response.data;
    } catch (error) {
        handleAxiosError(error, 'Alertmanager status');
    }
}

/**
 * Fetch active alerts from Alertmanager
 * @param {object} filterParams - optional filters (e.g. { active: true, silenced: false, inhibited: false })
 */
async function getAlertmanagerAlerts(filterParams = {}) {
    try {
        const response = await client.get('/api/v2/alerts', { params: filterParams });
        return response.data;
    } catch (error) {
        handleAxiosError(error, 'Alertmanager alerts');
    }
}

/**
 * Fetch alert groups from Alertmanager
 */
async function getAlertmanagerGroups() {
    try {
        const response = await client.get('/api/v2/alerts/groups');
        return response.data;
    } catch (error) {
        handleAxiosError(error, 'Alertmanager groups');
    }
}

function handleAxiosError(error, operation) {
    if (error.response) {
        throw new Error(`${operation} HTTP error: ${error.response.status}`);
    } else if (error.request) {
        throw new Error(`${operation} failed: Alertmanager unavailable`);
    } else {
        throw new Error(`${operation} client error: ${error.message}`);
    }
}

module.exports = {
    getAlertmanagerStatus,
    getAlertmanagerAlerts,
    getAlertmanagerGroups
};
