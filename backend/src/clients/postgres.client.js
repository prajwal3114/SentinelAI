const { Pool } = require('pg');
require('dotenv').config();

const pool = new Pool({
    user: process.env.POSTGRES_USER || 'sentinel',
    host: process.env.POSTGRES_HOST || 'localhost',
    database: process.env.POSTGRES_DB || 'sentinel',
    password: process.env.POSTGRES_PASSWORD || 'sentinel',
    port: parseInt(process.env.POSTGRES_PORT, 10) || 5432,
});

pool.on('error', (err) => {
    console.error('[postgres-client] Unexpected error on idle client:', err.message);
});

async function initDb(retries = 5, delay = 2000) {
    const createTableQuery = `
        CREATE TABLE IF NOT EXISTS incidents (
            id SERIAL PRIMARY KEY,
            service VARCHAR(100) NOT NULL,
            type VARCHAR(100) NOT NULL,
            severity VARCHAR(50) NOT NULL,
            status VARCHAR(50) NOT NULL DEFAULT 'detected',
            metric VARCHAR(100) NOT NULL,
            value NUMERIC(10, 2) NOT NULL,
            threshold NUMERIC(10, 2) NOT NULL,
            created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
        );
    `;

    for (let attempt = 1; attempt <= retries; attempt++) {
        try {
            await pool.query(createTableQuery);
            console.log('[postgres-client] Incidents table verified/initialized successfully');
            return;
        } catch (err) {
            console.error(`[postgres-client] Initialization attempt ${attempt}/${retries} failed: ${err.message}`);
            if (attempt === retries) throw err;
            await new Promise((res) => setTimeout(res, delay));
        }
    }
}

module.exports = {
    pool,
    query: (text, params) => pool.query(text, params),
    initDb
};
