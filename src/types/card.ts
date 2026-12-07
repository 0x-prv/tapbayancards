import type { IndustryId } from "@/lib/themes";

export const CARD_STATUSES = ["active", "unclaimed", "revoked"] as const;
export type CardStatus = (typeof CARD_STATUSES)[number];

export type AdminCard = {
  id: string;
  publicSlug: string;
  industry: IndustryId;
  status: CardStatus;
  label?: string;
  ownerName?: string;
  business?: string;
  ownerAssigned: boolean;
  createdAt: string;
  updatedAt: string;
  lastActivity: string;
};
