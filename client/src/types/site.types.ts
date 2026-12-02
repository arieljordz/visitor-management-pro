export const BADGE_LABEL_SIZES = ["4x3", "62mm"] as const;
export type BadgeLabelSize = (typeof BADGE_LABEL_SIZES)[number];

export const BADGE_LABEL_LABELS: Record<BadgeLabelSize, string> = {
  "4x3": '4 × 3 in label',
  "62mm": "62 mm continuous roll",
};

export interface Site {
  id: string;
  name: string;
  address?: string;
  /** IANA zone. Times come from the API in UTC and are shown in this zone. */
  timezone: string;
  badgeLabelSize: BadgeLabelSize;
  createdAt: string;
  updatedAt: string;
}

export type SiteInput = Partial<Pick<Site, "name" | "address" | "timezone" | "badgeLabelSize">>;
