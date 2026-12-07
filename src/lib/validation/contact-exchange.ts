import { z } from "zod";

const phoneNumber = z.string().trim().max(40).regex(/^\+?[0-9][0-9(). -]{5,38}[0-9]$/, "Enter a valid phone number.");
const optionalEmail = z.union([z.literal(""), z.string().trim().max(254).email("Enter a valid email address.")]).optional();
const optionalPhone = z.union([z.literal(""), phoneNumber]).optional();

export const contactSubmissionSchema = z.object({
  fullName: z.string().trim().min(1, "Enter your full name.").max(120, "Name must be 120 characters or fewer."),
  email: optionalEmail,
  phone: optionalPhone,
  company: z.string().trim().max(120, "Company must be 120 characters or fewer.").optional().default(""),
  message: z.string().trim().max(2000, "Message must be 2,000 characters or fewer.").optional().default(""),
  consent: z.literal(true, { error: "Confirm that your contact details can be shared with the card owner." }),
  submissionKey: z.string().uuid(),
  website: z.string().max(200).optional().default(""),
}).superRefine((value, context) => {
  if (!value.email && !value.phone) context.addIssue({ code: "custom", path: ["email"], message: "Add an email address or phone number." });
});

export type ContactSubmissionInput = z.infer<typeof contactSubmissionSchema>;

export const leadSearchSchema = z.string().trim().max(80).optional().default("");
export const leadIdSchema = z.string().uuid();
