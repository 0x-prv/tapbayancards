import { z } from "zod";

export const adminLoginSchema = z.object({ identifier: z.string().trim().min(1).max(254), password: z.string().min(1).max(256), next: z.string().optional(), });

export type AdminLoginInput = z.infer<typeof adminLoginSchema>;
