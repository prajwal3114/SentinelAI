const express = require("express");
const cors = require("cors");
require("dotenv").config();

const telemetryRoutes = require("./routes/telemetry.routes");
const alertRoutes = require("./routes/alert.routes");
const incidentRoutes = require("./routes/incident.routes");
const { initDb } = require('./clients/postgres.client');

const app = express();

app.use(cors());
app.use(express.json());

// Health check endpoint
app.get("/health", (req, res) => {
    res.json({
        status: "ok",
        service: "telemetry-engine"
    });
});

// Observability and Telemetry API
app.use("/api/telemetry", telemetryRoutes);

// Alertmanager Webhook Ingestion API
app.use("/api/alerts", alertRoutes);

// Incident query API (PostgreSQL backed, event-driven)
app.use("/api/incidents", incidentRoutes);

const PORT = process.env.PORT || 4000;

let server;

function startServer() {
    server = app.listen(PORT, '0.0.0.0', async () => {
        console.log(`SentinelAI Telemetry Engine running on port ${PORT}`);
        try {
            await initDb();
        } catch (err) {
            console.error('[telemetry-engine] Warning: Could not initialize database schema on startup:', err.message);
        }
    });

    // Graceful shutdown handling
    const shutdown = () => {
        console.log('[telemetry-engine] Received termination signal. Closing HTTP server...');
        if (server) {
            server.close(() => {
                console.log('[telemetry-engine] HTTP server closed gracefully.');
                process.exit(0);
            });
        } else {
            process.exit(0);
        }
    };

    process.on('SIGTERM', shutdown);
    process.on('SIGINT', shutdown);

    return server;
}

if (require.main === module) {
    startServer();
}

module.exports = { app, startServer };