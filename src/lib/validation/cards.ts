import { z } from "zod";
import { CARD_STATUSES } from "../../types/card.ts";
import { INDUSTRY_IDS } from "../themes.ts";

export const cardStatusSchema = z.enum(CARD_STATUSES);
export const cardIndustrySchema = z.enum(INDUSTRY_IDS);
export const provisioningInputSchema = z.object({ industry: cardIndustrySchema, label: z.string().trim().max(160).optional().default(""), quantity: z.number().int().min(1).max(10), });
export const idempotencyKeySchema = z.string().trim().min(16).max(128).regex(/^[A-Za-z0-9._:-]+$/);
export const cardListQuerySchema = z.object({ query: z.string().trim().max(120).optional().default(""), status: z.union([z.literal("all"), cardStatusSchema]).default("all"), industry: z.union([z.literal("all"), cardIndustrySchema]).default("all"), page: z.coerce.number().int().min(1).max(10_000).default(1), pageSize: z.coerce.number().int().min(1).max(50).default(10), });
export type ProvisioningInput = z.infer<typeof provisioningInputSchema>;
