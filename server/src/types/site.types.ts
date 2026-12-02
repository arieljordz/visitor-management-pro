// types/site.types.ts
export const BADGE_LABEL_SIZES = ["4x3", "62mm"] as const;
export type BadgeLabelSize = (typeof BADGE_LABEL_SIZES)[number];

export interface ISite {
  id: string;
  name: string;
  address?: string;
  /** IANA zone, e.g. "Asia/Manila". Times are stored in UTC and shown in this zone. */
  timezone: string;
  badgeLabelSize: BadgeLabelSize;
  createdAt: Date;
  updatedAt: Date;
}
