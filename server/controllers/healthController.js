import { config } from "../config/env.js";
import { getDatabaseState, isDatabaseConnected } from "../config/db.js";

/**
 * GET /api/health
 *
 * Reports liveness plus MongoDB readiness. Returns 200 when the database is
 * connected and 503 otherwise, so a load balancer or uptime monitor can act on
 * it. Deliberately exposes no connection string, host, credential, model or
 * internal error detail.
 */
export function getHealth(req, res) {
  const connected = isDatabaseConnected();

  return res.status(connected ? 200 : 503).json({
    success: connected,
    status: connected ? "ok" : "degraded",
    service: "retrivium-api",
    environment: config.nodeEnv,
    uptimeSeconds: Math.round(process.uptime()),
    timestamp: new Date().toISOString(),
    database: {
      status: getDatabaseState(),
    },
  });
}

export default { getHealth };
