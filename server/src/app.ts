import express, { type Router } from "express";
import cors from "cors";
import helmet from "helmet";
import compression from "compression";
import cookieParser from "cookie-parser";
import { env } from "./config/env";
import routes from "./routes";
import { errorHandler, notFound } from "./middleware/error.middleware";
import { DATA_VERSION_HEADER, restoreGate } from "./middleware/restore.middleware";
import { knownVersion } from "./services/backup/state";
import { createWebRouter, hasWebBuild, rejectMalformedPath, WEB_DIR } from "./middleware/web.middleware";

/** `webDir` is the folder with the built web app; leave it out for the API only. */
export const createApp = (webDir?: string) => {
  const app = express();

  // Proxies in front of the app, so req.ip (the auth rate limit's key) is the visitor's
  // address. See docs/ARCHITECTURE.md §8.
  app.set("trust proxy", env.TRUST_PROXY);

  app.use(helmet());
  app.use(rejectMalformedPath);
  app.use(
    "/api", // pages and files need no CORS
    cors({
      origin(origin, callback) {
        // Same-origin requests and tools such as curl send no Origin header.
        if (!origin || env.clientUrls.includes(origin.replace(/\/$/, ""))) return callback(null, true);
        return callback(null, false);
      },
      credentials: true,
      methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
      allowedHeaders: ["Content-Type", "Authorization", "X-Restore-Ticket"],
      // Readable by the client: the CSV export's filename and row count, and the data version.
      exposedHeaders: ["Content-Disposition", "X-Row-Count", "X-Truncated", DATA_VERSION_HEADER],
    }),
  );
  app.use(compression());
  app.use(express.json({ limit: "100kb" }));
  app.use(cookieParser());

  app.get("/api/health", (_req, res) => {
    res.setHeader(DATA_VERSION_HEADER, knownVersion());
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

  app.use("/api", restoreGate, routes);

  // The web app's pages and files. Without a build this server is the API only.
  if (webDir && hasWebBuild(webDir)) app.use(createWebRouter(webDir));

  // 404 handler BEFORE error handler
  app.use(notFound);

  // error handler (last in stack)
  app.use(errorHandler);

  return app;
};

// In development Vite serves the web app.
export default createApp(env.isProduction ? WEB_DIR : undefined);
