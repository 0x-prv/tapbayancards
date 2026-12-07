import { z } from "zod";
import { PORTFOLIO_IMAGE_MAX_BYTES, PORTFOLIO_MAX_IMAGES_PER_PROJECT, PORTFOLIO_MAX_PROJECTS } from "../../types/portfolio.ts";
export const portfolioMetadataSchema = z.object({
    storageKey: z.string().trim().min(1).max(512),
    imageUrl: z.string().trim().max(2048).refine((value) => {
        if (value.startsWith("/api/media/")) return !value.includes("..") && !/[\u0000\s]/.test(value);
        try {
            const url = new URL(value);
            return url.protocol === "http:" || url.protocol === "https:";
        } catch  {
            return false;
        }
    }, "Enter a valid image URL.").nullable().optional(),
    title: z.string().trim().min(1).max(160),
    altText: z.string().trim().min(1).max(240),
    sortOrder: z.number().int().min(0).max(9999)
});
export const portfolioProjectSchema = z.object({
    title: z.string().trim().min(1, "Add a project title.").max(160),
    category: z.string().trim().min(1, "Add a project category.").max(80),
    description: z.string().trim().max(1200),
    projectDate: z.string().trim().regex(/^$|^\d{4}-\d{2}-\d{2}$/, "Use a valid project date.").transform((value) => value || null),
    externalUrl: z.string().trim().max(2048).refine((value) => {
        if (!value) return true;
        try {
            const url = new URL(value);
            return url.protocol === "http:" || url.protocol === "https:";
        } catch  {
            return false;
        }
    }, "Use an http:// or https:// project link.").transform((value) => value || null),
    featured: z.boolean(),
    sortOrder: z.number().int().min(0).max(9999)
});
export const portfolioProjectImageSchema = z.object({ projectId: z.string().trim().min(1).max(160), imageId: z.string().trim().min(1).max(160).optional(), title: z.string().trim().max(160).optional(), altText: z.string().trim().min(1).max(240), sortOrder: z.number().int().min(0).max(PORTFOLIO_MAX_IMAGES_PER_PROJECT - 1) });
export const portfolioLimits = { maxProjects: PORTFOLIO_MAX_PROJECTS, maxImagesPerProject: PORTFOLIO_MAX_IMAGES_PER_PROJECT, maxImageBytes: PORTFOLIO_IMAGE_MAX_BYTES };
