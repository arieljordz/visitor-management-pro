import { describe, expect, it, vi } from "vitest";
import { envSchema } from "../src/config/env";
import { ResendEmailProvider } from "../src/services/email/resend.provider";
import { notify } from "../src/services/appointmentNotifications";
import { qrPng, qrTerminal } from "../src/utils/qr";
import { generateQrToken } from "../src/services/visit.service";

const base = {
  JWT_SECRET: "x".repeat(32),
  JWT_REFRESH_SECRET: "y".repeat(32),
};

describe("ResendEmailProvider", () => {
  const message = {
    to: "visitor@example.com",
    subject: "Your visit",
    html: '<img src="cid:visit-qr">',
    text: "See you",
    attachments: [
      { filename: "check-in-qr.png", content: Buffer.from("png-bytes"), contentType: "image/png", contentId: "visit-qr" },
    ],
  };

  it("posts the message with the QR as an inline attachment", async () => {
    const fetchImpl = vi.fn(async () => new Response("{}", { status: 200 }));
    await new ResendEmailProvider("re_test_key", "VMS <noreply@example.com>", fetchImpl as unknown as typeof fetch).send(message);

    expect(fetchImpl).toHaveBeenCalledOnce();
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://api.resend.com/emails");
    expect((init.headers as Record<string, string>).Authorization).toBe("Bearer re_test_key");
    const body = JSON.parse(init.body as string);
    expect(body).toMatchObject({ from: "VMS <noreply@example.com>", to: ["visitor@example.com"], subject: "Your visit" });
    expect(body.attachments[0]).toEqual({
      filename: "check-in-qr.png",
      content: Buffer.from("png-bytes").toString("base64"),
      content_type: "image/png",
      content_id: "visit-qr",
    });
  });

  it("throws on an error response, with Resend's explanation", async () => {
    const fetchImpl = vi.fn(async () => new Response('{"message":"domain not verified"}', { status: 403 }));
    const provider = new ResendEmailProvider("k", "f@example.com", fetchImpl as unknown as typeof fetch);
    await expect(provider.send(message)).rejects.toThrow(/403.*domain not verified/);
  });
});

describe("EMAIL_PROVIDER=resend configuration", () => {
  it("requires an API key and a sender", () => {
    const res = envSchema.safeParse({ ...base, EMAIL_PROVIDER: "resend", RESEND_API_KEY: " " });
    expect(res.success).toBe(false);
    expect(res.error!.issues.map((i) => i.path[0]).sort()).toEqual(["EMAIL_FROM", "RESEND_API_KEY"]);
  });

  it("is satisfied when both are set, and console needs neither", () => {
    expect(envSchema.safeParse({ ...base, EMAIL_PROVIDER: "resend", RESEND_API_KEY: "re_x", EMAIL_FROM: "a@b.co" }).success).toBe(true);
    expect(envSchema.safeParse(base).success).toBe(true);
  });
});

describe("notify", () => {
  it("swallows a failing task", async () => {
    await expect(notify("test", () => Promise.reject(new Error("boom")))).resolves.toBeUndefined();
  });
});

describe("QR codes", () => {
  it("renders the console preview for any token (regression: margin 1 threw)", async () => {
    for (let i = 0; i < 50; i++) {
      const token = generateQrToken();
      expect((await qrTerminal(token)).length).toBeGreaterThan(0);
    }
  });

  it("makes a PNG", async () => {
    expect((await qrPng(generateQrToken())).subarray(1, 4).toString()).toBe("PNG");
  });
});
