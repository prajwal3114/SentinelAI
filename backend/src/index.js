const express = require("express");
const cors = require("cors");
require("dotenv").config();
const telemetryRoutes = require("./routes/telemetry.routes");
const incidentRoutes = require('./routes/incident.routes');
const { initDb } = require('./clients/postgres.client');

const app = express();

app.use(cors());
app.use(express.json());

app.get("/health", (req, res) => {
    res.json({
        status: "ok",
        service: "telemetry-engine"
    });
});

app.use("/api/telemetry", telemetryRoutes);
app.use('/api/incidents', incidentRoutes);

const PORT = process.env.PORT || 4000;

app.listen(PORT, '0.0.0.0', async () => {
    console.log(`Telemetry Engine running on port ${PORT}`);
    try {
        await initDb();
    } catch (err) {
        console.error('[telemetry-engine] Warning: Could not initialize database schema on startup:', err.message);
    }
});