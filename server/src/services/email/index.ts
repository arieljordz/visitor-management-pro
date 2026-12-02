// services/email/index.ts
// All email goes through EmailProvider. Sending is fire-and-forget: failures are logged,
// never thrown, so an email problem can never fail the request that triggered it.
import { env } from "../../config/env";
import { logger } from "../../utils/logger";
import { ConsoleEmailProvider } from "./console.provider";

export interface EmailMessage {
  to: string;
  subject: string;
  html: string;
  text: string;
}

export interface EmailProvider {
  readonly name: string;
  send(message: EmailMessage): Promise<void>;
}

let provider: EmailProvider | null = null;

const createProvider = (): EmailProvider => {
  switch (env.EMAIL_PROVIDER) {
    case "resend":
      // ResendEmailProvider arrives in Phase 4; until then fall back to the console.
      logger.warn("EMAIL_PROVIDER=resend is not implemented yet; using the console provider");
      return new ConsoleEmailProvider();
    case "console":
    default:
      return new ConsoleEmailProvider();
  }
};

export const getEmailProvider = (): EmailProvider => {
  if (!provider) provider = createProvider();
  return provider;
};

/** Swap the provider (tests use an in-memory one). Pass null to go back to the default. */
export const setEmailProvider = (next: EmailProvider | null) => {
  provider = next;
};

/** Fire-and-forget send. Returns the promise only so tests can await it; callers should not. */
export const sendEmail = (message: EmailMessage): Promise<void> =>
  getEmailProvider()
    .send(message)
    .catch((err: unknown) => {
      // No recipient address in logs: it is personal data.
      logger.error("Email send failed", { subject: message.subject, error: (err as Error)?.message });
    });
