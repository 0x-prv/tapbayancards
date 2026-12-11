import { z } from "zod";
import { REVIEW_FEEDBACK_MAX, REVIEW_NAME_MAX } from "@/types/reviews";

// Invisible and layout-changing characters (zero-width, bidi overrides, control
// codes) are removed so stored text renders as what the visitor typed.
const INVISIBLE = /[\p{Cf}\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F]/gu;
const LINK = /(?:https?:\/\/|www\.)|\b[a-z0-9-]+\.(?:com|net|org|info|xyz|ru|io|co|ph|link|click|top|shop)\b/i;

function cleanSingleLine(value: string): string {
  return value.replace(INVISIBLE, "").replace(/[\r\n\t\u2028\u2029]+/g, " ").replace(/\s{2,}/g, " ").trim();
}

function cleanMultiLine(value: string): string {
  return value.replace(/\r\n?/g, "\n").replace(/[\u2028\u2029]/g, "\n").replace(INVISIBLE, "").replace(/[ \t]+/g, " ").replace(/ *\n */g, "\n").replace(/\n{3,}/g, "\n\n").trim();
}

export const reviewSubmissionSchema = z.object({
  name: z.string().max(400).transform(cleanSingleLine).pipe(z.string().min(1, "Enter your name.").max(REVIEW_NAME_MAX, `Name must be ${REVIEW_NAME_MAX} characters or fewer.`)),
  rating: z.number({ error: "Choose a rating from 1 to 5 stars." }).int("Choose a rating from 1 to 5 stars.").min(1, "Choose a rating from 1 to 5 stars.").max(5, "Choose a rating from 1 to 5 stars."),
  feedback: z.string().max(4000).transform(cleanMultiLine).pipe(z.string().min(10, "Write at least 10 characters of feedback.").max(REVIEW_FEEDBACK_MAX, `Feedback must be ${REVIEW_FEEDBACK_MAX.toLocaleString("en-US")} characters or fewer.`).refine((value) => !LINK.test(value), "Remove links from your feedback.")),
  submissionKey: z.string().uuid(),
  // Honeypot: hidden from people, filled by naive bots.
  website: z.string().max(200).optional().default(""),
}).strict().superRefine((value, context) => {
  if (LINK.test(value.name)) context.addIssue({ code: "custom", path: ["name"], message: "Remove links from your name." });
});

export type ReviewSubmissionInput = z.infer<typeof reviewSubmissionSchema>;

export const reviewIdSchema = z.string().uuid();
export const reviewModerationSchema = z.object({ status: z.enum(["approved", "rejected"]) }).strict();
