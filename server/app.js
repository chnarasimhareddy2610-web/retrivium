import express from "express";
import cors from "cors";
import helmet from "helmet";
import cookieParser from "cookie-parser";
import rateLimit from "express-rate-limit";
import { config } from "./config/env.js";
import healthRoutes from "./routes/healthRoutes.js";
import authRoutes from "./routes/authRoutes.js";
import itemRoutes from "./routes/itemRoutes.js";
import claimRoutes from "./routes/claimRoutes.js";
import securityRoutes from "./routes/securityRoutes.js";
import notificationRoutes from "./routes/notificationRoutes.js";
import cloudinaryRoutes from "./routes/cloudinaryRoutes.js";
import notFound from "./middleware/notFound.js";
import errorHandler from "./middleware/errorHandler.js";

/**
 * Express application.
 *
 * Wires transport-level concerns plus the auth routes; items, claims and
 * handovers arrive in later phases. No socket is opened here, so the app can be
 * imported by tests.
 */

const app = express();

// Do not advertise the framework.
app.disable("x-powered-by");

// Behind a single reverse proxy (Render/Railway/Fly) so rate limiting and
// secure-cookie logic see the real client address.
app.set("trust proxy", 1);

// Security headers. crossOriginResourcePolicy is relaxed so the future image
// proxy can be embedded by the SPA, which is served from another origin.
app.use(
  helmet({
    crossOriginResourcePolicy: { policy: "cross-origin" },
  }),
);

// CORS: exactly one allowed origin, credentials enabled for the httpOnly
// refresh cookie used in the auth phase.
app.use(
  cors({
    origin: config.clientOrigin,
    credentials: true,
    methods: ["GET", "POST", "PATCH", "PUT", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
    maxAge: 600,
  }),
);

// JSON and form bodies. 1 MB is plenty for JSON payloads; binary image uploads
// will go directly to the image host, not through this body parser.
app.use(express.json({ limit: "1mb" }));
app.use(express.urlencoded({ extended: true, limit: "1mb" }));

// The refresh token travels in an HttpOnly cookie, never in a JSON body.
app.use(cookieParser());

// General rate limit for the API surface. Health checks are exempt so uptime
// monitors are never throttled.
app.use(
  "/api",
  rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 300,
    standardHeaders: "draft-7",
    legacyHeaders: false,
    skip: (req) => req.path === "/health",
    message: {
      success: false,
      error: { message: "Too many requests. Please try again shortly." },
    },
  }),
);

app.use("/api/health", healthRoutes);
app.use("/api/auth", authRoutes);
// The Cloudinary router is mounted first: `itemRoutes` has a `GET /:id`
// handler, so `/api/items/upload-signature` and `/api/items/image-url` would
// otherwise be swallowed as item ids.
app.use("/api/items", cloudinaryRoutes);
app.use("/api/items", itemRoutes);
app.use("/api/claims", claimRoutes);
app.use("/api/security", securityRoutes);
app.use("/api/notifications", notificationRoutes);

// 404 for anything else, then the single error handler.
app.use(notFound);
app.use(errorHandler);

export default app;
