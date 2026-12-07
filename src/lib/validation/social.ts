import { z } from "zod";
import { normalizeSocialUrl, SOCIAL_PLATFORMS, validateSocialUrl } from "../../types/social.ts";

export const socialPlatformSchema = z.enum(SOCIAL_PLATFORMS);

// A disabled platform may carry an empty URL: the editor sends every platform,
// and an untouched, disabled one has no destination. Empty placeholders are
// dropped by socialLinksInputSchema below.
//
// Everything else goes through the same per-platform rules the editor applies,
// so the API boundary cannot accept a link the editor would reject: a scheme
// other than http(s), a look-alike host such as discord.gg.attacker.test, or a
// path the platform does not use. Shorthand is normalized here as well, so a
// WhatsApp number is stored as its wa.me link.
export const socialLinkInputSchema = z
  .object({ platform: socialPlatformSchema, url: z.string().trim().max(2048), enabled: z.boolean(), })
  .transform((link, context) => {
    if (link.url === "") {
      if (link.enabled) {
        context.addIssue({ code: "custom", path: ["url"], message: "Add a link or turn this platform off." });
        return z.NEVER;
      }
      return link;
    }

    const normalized = normalizeSocialUrl(link.platform, link.url);
    if (!normalized) {
      context.addIssue({ code: "custom", path: ["url"], message: validateSocialUrl(link.platform, link.url) ?? "Enter a valid link." });
      return z.NEVER;
    }
    return { ...link, url: normalized };
  });

export const socialLinksInputSchema = z
  .array(socialLinkInputSchema)
  .max(SOCIAL_PLATFORMS.length)
  .superRefine((links, context) => {
    const platforms = new Set<string>();
    links.forEach((link, index) => {
      if (platforms.has(link.platform)) {
        context.addIssue({ code: "custom", path: [index, "platform"], message: "Each social platform may appear only once." });
      }
      platforms.add(link.platform);
    });
  })
  .transform((links) => links.filter((link) => link.url !== ""));

export type SocialLinkInput = z.infer<typeof socialLinkInputSchema>;
