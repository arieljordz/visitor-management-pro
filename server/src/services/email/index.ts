// services/email/index.ts
// All email goes through EmailProvider. Sending is fire-and-forget: failures are logged,
// never thrown, so an email problem can never fail the request that triggered it.
import { env } from "../../config/env";
import { logger } from "../../utils/logger";
import { ConsoleEmailProvider } from "./console.provider";
import { ResendEmailProvider } from "./resend.provider";

export interface EmailAttachment {
  filename: string;
  content: Buffer;
  contentType: string;
  /** Set to show the attachment inline: the HTML refers to it as `cid:<contentId>`. */
  contentId?: string;
  /** A text rendering the console provider prints instead (e.g. a terminal QR code). */
  preview?: string;
}

export interface EmailMessage {
  to: string;
  subject: string;
  html: string;
  text: string;
  attachments?: EmailAttachment[];
}

/** Implement this to add another email service. */
export interface EmailProvider {
  readonly name: string;
  send(message: EmailMessage): Promise<void>;
}

let provider: EmailProvider | null = null;

const createProvider = (): EmailProvider => {
  switch (env.EMAIL_PROVIDER) {
    case "resend":
      // env.ts guarantees both are set when EMAIL_PROVIDER=resend.
      return new ResendEmailProvider(env.RESEND_API_KEY!, env.EMAIL_FROM!);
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
