// services/email/console.provider.ts
// Development / test provider: prints the message instead of sending it.
import type { EmailMessage, EmailProvider } from "./index";

/** j***@example.com: enough to tell messages apart without logging the full address. */
export const maskEmail = (email: string) => {
  const [local, domain] = email.split("@");
  if (!domain) return "***";
  return `${local.slice(0, 1)}***@${domain}`;
};

/** Development and tests: prints instead of sending. */
export class ConsoleEmailProvider implements EmailProvider {
  readonly name = "console";

  async send(message: EmailMessage): Promise<void> {
    if (process.env.NODE_ENV === "test") return;
    const divider = "-".repeat(60);
    const attachments = (message.attachments ?? []).flatMap((a) => [
      `Attachment: ${a.filename} (${a.contentType}, ${a.content.length} bytes${a.contentId ? ", inline" : ""})`,
      ...(a.preview ? [a.preview] : []),
    ]);
    console.log(
      [
        divider,
        `EMAIL to ${maskEmail(message.to)}`,
        `Subject: ${message.subject}`,
        "",
        message.text,
        ...(attachments.length ? ["", ...attachments] : []),
        divider,
      ].join("\n"),
    );
  }
}
