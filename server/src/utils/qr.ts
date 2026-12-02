// utils/qr.ts
// QR codes encode only the visit's random qrToken: no name, email or other personal data.
import QRCode from "qrcode";

/** PNG for emails and badges. */
export const qrPng = (token: string): Promise<Buffer> =>
  QRCode.toBuffer(token, { type: "png", errorCorrectionLevel: "M", margin: 2, width: 280 });

/** A data URL, for the badge API (Phase 5). */
export const qrDataUrl = (token: string): Promise<string> =>
  QRCode.toDataURL(token, { errorCorrectionLevel: "M", margin: 2, width: 280 });

/** A scannable text rendering for the development console. */
export const qrTerminal = (token: string): Promise<string> => QRCode.toString(token, { type: "utf8", margin: 1 });
