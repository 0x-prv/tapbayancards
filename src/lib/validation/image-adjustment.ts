import { z } from "zod";

export const imageAdjustmentSchema = z.object({ x: z.number().min(0).max(100), y: z.number().min(0).max(100), zoom: z.number().min(1).max(2.5), }).strict();

export const portfolioImageAdjustmentsSchema = z.object({ projectId: z.string().trim().min(1).max(160), adjustments: z.array(z.object({ imageId: z.string().trim().min(1).max(160), adjustment: imageAdjustmentSchema, }).strict()).max(8).refine((items) => new Set(items.map((item) => item.imageId)).size === items.length, "Image adjustment entries must be unique."), }).strict();

export type PortfolioImageAdjustmentsInput = z.infer<typeof portfolioImageAdjustmentsSchema>;
