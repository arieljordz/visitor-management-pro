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

// ---------------------------------------------------------------- appointments

/** Optional detail row: shown only when there is a value. */
const row = (label: string, value?: string | null) =>
  value ? `<tr><td style="padding:4px 12px 4px 0;color:#6b7280">${escapeHtml(label)}</td><td style="padding:4px 0">${escapeHtml(value)}</td></tr>` : "";

const textRow = (label: string, value?: string | null) => (value ? [`${label}: ${value}`] : []);

/** To the host: someone booked a visit for them that needs their decision. */
export const appointmentRequestEmail = (p: {
  to: string;
  hostName: string;
  requestedBy: string;
  visitorName: string;
  company?: string;
  purpose: string;
  when: string;
  link: string;
}): EmailMessage => ({
  to: p.to,
  subject: `Visit request: ${p.visitorName}, ${p.when}`,
  text: [
    `Hi ${p.hostName},`,
    "",
    `${p.requestedBy} booked a visit for you that needs your approval.`,
    "",
    `Visitor: ${p.visitorName}`,
    ...textRow("Company", p.company),
    `Purpose: ${p.purpose}`,
    `When: ${p.when}`,
    "",
    `Approve or decline it here: ${p.link}`,
  ].join("\n"),
  html: layout(
    "A visit needs your approval",
    `<p>Hi ${escapeHtml(p.hostName)},</p>
<p>${escapeHtml(p.requestedBy)} booked a visit for you that needs your approval.</p>
<table style="border-collapse:collapse;margin:12px 0">${row("Visitor", p.visitorName)}${row("Company", p.company)}${row("Purpose", p.purpose)}${row("When", p.when)}</table>
${button(p.link, "Review the request")}`,
  ),
});

export const VISIT_QR_CID = "visit-qr";

/** To the visitor: their visit is confirmed; the QR (inline image) speeds up check-in. */
export const visitInvitationEmail = (p: {
  to: string;
  visitorName: string;
  hostName: string;
  siteName: string;
  siteAddress?: string;
  purpose: string;
  when: string;
  qrPng: Buffer;
  qrPreview?: string;
}): EmailMessage => ({
  to: p.to,
  subject: `Your visit to ${p.siteName} on ${p.when}`,
  text: [
    `Hi ${p.visitorName},`,
    "",
    `Your visit with ${p.hostName} is confirmed.`,
    "",
    `When: ${p.when}`,
    `Where: ${p.siteName}${p.siteAddress ? `, ${p.siteAddress}` : ""}`,
    `Purpose: ${p.purpose}`,
    "",
    "Show the attached QR code at reception to check in quickly.",
  ].join("\n"),
  html: layout(
    "Your visit is confirmed",
    `<p>Hi ${escapeHtml(p.visitorName)},</p>
<p>Your visit with <strong>${escapeHtml(p.hostName)}</strong> is confirmed.</p>
<table style="border-collapse:collapse;margin:12px 0">${row("When", p.when)}${row("Where", p.siteName)}${row("Address", p.siteAddress)}${row("Purpose", p.purpose)}</table>
<p>Show this QR code at reception to check in quickly:</p>
<p><img src="cid:${VISIT_QR_CID}" alt="Check-in QR code" width="200" height="200" style="display:block"></p>
<p style="font-size:12px;color:#6b7280">The code is also attached, in case your email app hides images.</p>`,
  ),
  attachments: [
    {
      filename: "check-in-qr.png",
      content: p.qrPng,
      contentType: "image/png",
      contentId: VISIT_QR_CID,
      preview: p.qrPreview,
    },
  ],
});

/** To the visitor: a confirmed visit is off, and the QR they were sent no longer works. */
export const visitCancelledEmail = (p: {
  to: string;
  visitorName: string;
  hostName: string;
  siteName: string;
  when: string;
}): EmailMessage => ({
  to: p.to,
  subject: `Cancelled: your visit to ${p.siteName} on ${p.when}`,
  text: [
    `Hi ${p.visitorName},`,
    "",
    `Your visit with ${p.hostName} at ${p.siteName} on ${p.when} has been cancelled.`,
    "",
    "The QR code you received no longer works. Contact your host if you have questions.",
  ].join("\n"),
  html: layout(
    "Your visit is cancelled",
    `<p>Hi ${escapeHtml(p.visitorName)},</p>
<p>Your visit with <strong>${escapeHtml(p.hostName)}</strong> at ${escapeHtml(p.siteName)} on ${escapeHtml(p.when)} has been cancelled.</p>
<p>The QR code you received no longer works. Contact your host if you have questions.</p>`,
  ),
});

/** To whoever booked it: the host declined. */
export const appointmentDeclinedEmail = (p: {
  to: string;
  requesterName: string;
  hostName: string;
  visitorName: string;
  when: string;
  reason?: string;
}): EmailMessage => ({
  to: p.to,
  subject: `Declined: ${p.visitorName}, ${p.when}`,
  text: [
    `Hi ${p.requesterName},`,
    "",
    `${p.hostName} declined the visit from ${p.visitorName} on ${p.when}.`,
    ...(p.reason ? ["", `Reason: ${p.reason}`] : []),
    "",
    "The visitor has not been notified by the system; let them know if needed.",
  ].join("\n"),
  html: layout(
    "Visit declined",
    `<p>Hi ${escapeHtml(p.requesterName)},</p>
<p>${escapeHtml(p.hostName)} declined the visit from <strong>${escapeHtml(p.visitorName)}</strong> on ${escapeHtml(p.when)}.</p>
${p.reason ? `<p><strong>Reason:</strong> ${escapeHtml(p.reason)}</p>` : ""}
<p>The visitor has not been notified by the system; let them know if needed.</p>`,
  ),
});

// ---------------------------------------------------------------- front desk

/** To the host: their visitor has checked in at reception. */
export const hostArrivalEmail = (p: {
  to: string;
  hostName: string;
  visitorName: string;
  company?: string;
  purpose: string;
  siteName: string;
  at: string;
  walkIn: boolean;
}): EmailMessage => ({
  to: p.to,
  subject: `${p.visitorName} has arrived`,
  text: [
    `Hi ${p.hostName},`,
    "",
    `${p.visitorName}${p.company ? ` (${p.company})` : ""} checked in at ${p.siteName} reception${p.walkIn ? " as a walk-in" : ""}.`,
    "",
    `Purpose: ${p.purpose}`,
    `Checked in: ${p.at}`,
  ].join("\n"),
  html: layout(
    "Your visitor has arrived",
    `<p>Hi ${escapeHtml(p.hostName)},</p>
<p><strong>${escapeHtml(p.visitorName)}</strong> checked in at ${escapeHtml(p.siteName)} reception${p.walkIn ? " as a walk-in" : ""}.</p>
<table style="border-collapse:collapse;margin:12px 0">${row("Company", p.company)}${row("Purpose", p.purpose)}${row("Checked in", p.at)}</table>`,
  ),
});
