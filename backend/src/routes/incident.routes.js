const express = require('express');
const { query } = require('../clients/postgres.client');

const router = express.Router();

/**
 * GET /api/incidents
 * List stored incidents from PostgreSQL (read-only)
 */
router.get('/', async (req, res) => {
    try {
        const { limit = 20, service } = req.query;
        const limitNum = Math.min(Math.max(parseInt(limit, 10) || 20, 1), 100);

        let queryText = 'SELECT * FROM incidents';
        const params = [];

        if (service) {
            queryText += ' WHERE service = $1';
            params.push(service);
        }

        queryText += ` ORDER BY created_at DESC LIMIT $${params.length + 1}`;
        params.push(limitNum);

        const result = await query(queryText, params);
        res.json({
            count: result.rows.length,
            incidents: result.rows
        });
    } catch (error) {
        console.error('[incident-routes] Error fetching incidents:', error.message);
        res.status(500).json({ error: 'Database error', message: error.message });
    }
});

/**
 * GET /api/incidents/:id
 * Retrieve a single incident by ID
 */
router.get('/:id', async (req, res) => {
    try {
        const id = parseInt(req.params.id, 10);
        if (isNaN(id)) {
            return res.status(400).json({ error: 'Invalid incident ID' });
        }

        const result = await query('SELECT * FROM incidents WHERE id = $1', [id]);
        if (result.rows.length === 0) {
            return res.status(404).json({ error: 'Incident not found' });
        }

        res.json(result.rows[0]);
    } catch (error) {
        console.error('[incident-routes] Error fetching incident:', error.message);
        res.status(500).json({ error: 'Database error', message: error.message });
    }
});

module.exports = router;