import express from "express";
import cors from "cors";
import helmet from "helmet";
import compression from "compression";
import cookieParser from "cookie-parser";
import { env } from "./config/env";
import routes from "./routes";
import { errorHandler, notFound } from "./middleware/error.middleware";

const app = express();

// Render / Vercel sit in front of the app: trust the first proxy hop for req.ip and secure cookies.
app.set("trust proxy", 1);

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

app.use("/api", routes);

// 404 handler BEFORE error handler
app.use(notFound);

// error handler (last in stack)
app.use(errorHandler);

export default app;
