import express, { type Router } from "express";
import cors from "cors";
import helmet from "helmet";
import compression from "compression";
import cookieParser from "cookie-parser";
import { env } from "./config/env";
import routes from "./routes";
import { errorHandler, notFound } from "./middleware/error.middleware";

const app = express();

// Proxies in front of the app, so req.ip (the auth rate limit's key) is the visitor's
// address: 1 for the API alone, 2 when the browser comes through the web app's /api rewrite
// (static site → API service → app). See docs/ARCHITECTURE.md §8.
app.set("trust proxy", env.TRUST_PROXY);

app.use(helmet());
app.use(
  cors({
    origin(origin, callback) {
      // Same-origin requests and tools such as curl send no Origin header.
      if (!origin || env.clientUrls.includes(origin.replace(/\/$/, ""))) return callback(null, true);
      return callback(null, false);
    },
    credentials: true,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
    // The CSV export's filename and row count, readable by the client's download helper.
    exposedHeaders: ["Content-Disposition", "X-Row-Count", "X-Truncated"],
  }),
);
app.use(compression());
app.use(express.json({ limit: "100kb" }));
app.use(cookieParser());

app.get("/api/health", (_req, res) => {
  res.status(200).json({ ok: true });
});

// Interactive API reference. Not mounted in production, and only loaded on the first visit.
if (!env.isProduction) {
  let docs: Promise<Router> | undefined;
  app.use("/api/docs", async (req, res, next) => {
    docs ??= import("./docs").then((m) => m.createDocsRouter());
    (await docs)(req, res, next);
  });
}

app.use("/api", routes);

// 404 handler BEFORE error handler
app.use(notFound);

// error handler (last in stack)
app.use(errorHandler);

export default app;
