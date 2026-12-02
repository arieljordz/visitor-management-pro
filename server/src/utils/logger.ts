// utils/logger.ts
// Small console wrapper. Never log tokens, passwords, env values or personal data.
type Level = "debug" | "info" | "warn" | "error";

const order: Record<Level, number> = { debug: 10, info: 20, warn: 30, error: 40 };

const minLevel = (): number => {
  if (process.env.NODE_ENV === "test") return order.error + 1; // silent in tests
  return process.env.NODE_ENV === "production" ? order.info : order.debug;
};

const write = (level: Level, message: string, meta?: Record<string, unknown>) => {
  if (order[level] < minLevel()) return;
  const line = `[${new Date().toISOString()}] ${level.toUpperCase()} ${message}`;
  const out = level === "error" ? console.error : level === "warn" ? console.warn : console.log;
  if (meta && Object.keys(meta).length) out(line, meta);
  else out(line);
};

export const logger = {
  debug: (message: string, meta?: Record<string, unknown>) => write("debug", message, meta),
  info: (message: string, meta?: Record<string, unknown>) => write("info", message, meta),
  warn: (message: string, meta?: Record<string, unknown>) => write("warn", message, meta),
  error: (message: string, meta?: Record<string, unknown>) => write("error", message, meta),
};

export default logger;
