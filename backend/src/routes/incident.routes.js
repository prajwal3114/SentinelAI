const express = require('express');
const { detectIncident } = require('../services/incident.service');

const router = express.Router();

router.post('/detect', async (req, res) => {
    try {
        const { service } = req.body;

        if (!service) {
            return res.status(400).json({
                error: 'service is required'
            });
        }

        const result = await detectIncident(service);

        return res.json(result);

    } catch (error) {
        console.error('[incident-engine]', error);

        return res.status(500).json({
            error: 'Failed to detect incident',
            message: error.message
        });
    }
});

module.exports = router;