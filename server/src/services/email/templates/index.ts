// services/email/templates/index.ts
import type { EmailMessage } from "../index";

const escapeHtml = (value: string) =>
  value.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

const layout = (title: string, body: string) => `<!doctype html>
<html><body style="font-family:Arial,Helvetica,sans-serif;color:#1f2937;max-width:560px;margin:0 auto;padding:24px">
<h2 style="margin:0 0 16px">${escapeHtml(title)}</h2>
${body}
<p style="color:#6b7280;font-size:12px;margin-top:32px">Visitor Management Pro</p>
</body></html>`;

const button = (href: string, label: string) =>
  `<p><a href="${escapeHtml(href)}" style="display:inline-block;background:#2563eb;color:#fff;padding:10px 18px;border-radius:6px;text-decoration:none">${escapeHtml(label)}</a></p>
<p style="font-size:12px;color:#6b7280">Or open this link: ${escapeHtml(href)}</p>`;

export const inviteEmail = (p: { to: string; name: string; invitedBy: string; role: string; link: string; expiresInHours: number }): EmailMessage => ({
  to: p.to,
  subject: "You're invited to Visitor Management Pro",
  text: [
    `Hi ${p.name},`,
    "",
    `${p.invitedBy} invited you to Visitor Management Pro as ${p.role}.`,
    `Set your password here (the link works once and expires in ${p.expiresInHours} hours):`,
    p.link,
  ].join("\n"),
  html: layout(
    "You're invited",
    `<p>Hi ${escapeHtml(p.name)},</p>
<p>${escapeHtml(p.invitedBy)} invited you to Visitor Management Pro as <strong>${escapeHtml(p.role)}</strong>.</p>
${button(p.link, "Set your password")}
<p>The link works once and expires in ${p.expiresInHours} hours.</p>`,
  ),
});

export const resetPasswordEmail = (p: { to: string; name: string; link: string; expiresInMinutes: number }): EmailMessage => ({
  to: p.to,
  subject: "Reset your Visitor Management Pro password",
  text: [
    `Hi ${p.name},`,
    "",
    `Use this link to choose a new password (it works once and expires in ${p.expiresInMinutes} minutes):`,
    p.link,
    "",
    "If you did not ask for this, you can ignore this email.",
  ].join("\n"),
  html: layout(
    "Reset your password",
    `<p>Hi ${escapeHtml(p.name)},</p>
${button(p.link, "Choose a new password")}
<p>The link works once and expires in ${p.expiresInMinutes} minutes. If you did not ask for this, you can ignore this email.</p>`,
  ),
});
