// middleware/web.middleware.ts
// Serves the built web app (client/dist) next to the API, so both share one address.
import { createHash } from "crypto";
import { existsSync, readdirSync, readFileSync } from "fs";
import path from "path";
import express, { type NextFunction, type Request, type Response, type Router } from "express";
import helmet from "helmet";
import { AppError } from "./error.middleware";

/** Where `npm run build` in client/ puts the web app (same path from src/ and dist/). */
export const WEB_DIR = path.resolve(__dirname, "../../../client/dist");

export const hasWebBuild = (dir: string) => existsSync(path.join(dir, "index.html"));

/** Answers addresses that cannot be decoded (such as /%E0%A4%A) with a 404 instead of a 500. */
export const rejectMalformedPath = (req: Request, res: Response, next: NextFunction): void => {
  try {
    if (!decodeURIComponent(req.path).includes("\0")) return next();
  } catch {
    // not valid percent-encoding: fall through to the 404
  }
  res.set("Cache-Control", "no-store");
  next(new AppError("Not found", 404));
};

/** CSP hashes of the inline scripts in index.html (the theme script), so no other inline script can run. */
const inlineScriptHashes = (html: string) =>
  // Browsers hash the text after turning CRLF into LF.
  [...html.replace(/\r\n?/g, "\n").matchAll(/<script>([\s\S]*?)<\/script>/g)].map(
    ([, code]) => `'sha256-${createHash("sha256").update(code).digest("base64")}'`,
  );

/** Static files and pages from `dir`. Anything that is not a file or a page goes on to the 404 handler. */
export const createWebRouter = (dir: string): Router => {
  const router = express.Router();
  const assetsDir = path.join(dir, "assets") + path.sep;
  const folders = readdirSync(dir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name);

  /** A page address has no file extension or dotfile in it and is not in /api or a folder of the build. */
  const isPage = (pathname: string) => {
    const segments = pathname.split(/[\\/]/).filter(Boolean);
    if (segments[0]?.toLowerCase() === "api" || folders.includes(segments[0])) return false;
    return !segments.some((s) => s.startsWith(".")) && !segments[segments.length - 1]?.includes(".");
  };

  // Replaces the API's policy. Everything the web app loads comes from its own address.
  router.use(
    helmet.contentSecurityPolicy({
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'", ...inlineScriptHashes(readFileSync(path.join(dir, "index.html"), "utf8"))],
        styleSrc: ["'self'", "'unsafe-inline'"], // <style> tags from the badge, charts and toasts
        imgSrc: ["'self'", "data:"], // the badge's QR code and the date picker icon
        fontSrc: ["'self'"],
        connectSrc: ["'self'"],
      },
    }),
  );

  router.use(
    express.static(dir, {
      index: false,
      redirect: false,
      cacheControl: false,
      setHeaders: (res, file) => {
        // Vite puts a hash in the name of everything in /assets; other files keep their name between builds.
        res.setHeader("Cache-Control", file.startsWith(assetsDir) ? "public, max-age=31536000, immutable" : "no-cache");
      },
    }),
  );

  router.use((req, res, next) => {
    const isRead = req.method === "GET" || req.method === "HEAD";
    if (isRead && isPage(decodeURIComponent(req.path))) {
      return res.sendFile("index.html", { root: dir, cacheControl: false, headers: { "Cache-Control": "no-cache" } });
    }
    res.set("Cache-Control", "no-store");
    next();
  });

  return router;
};
