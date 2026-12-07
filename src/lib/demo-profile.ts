import { createDefaultSectionConfig, createEmptySectionContent } from "@/types/profile-sections";
import type { PublicProfile } from "@/types/profile";

export const demoProfile: PublicProfile = {
  slug: "demo",
  name: "Marco Reyes",
  title: "Professional Barber",
  business: "Marco's Barbershop",
  bio: "Crafting clean cuts, sharp fades, and confident looks. Your style is my passion.",
  phone: "+639171234567",
  email: "marco@example.com",
  industry: "barbershop",
  appearanceMode: "light",
  sectionsConfig: createDefaultSectionConfig(),
  sectionContent: createEmptySectionContent(),
  socials: [
    { platform: "facebook", url: "https://facebook.com", enabled: true },
    { platform: "instagram", url: "https://instagram.com", enabled: true },
    { platform: "tiktok", url: "https://tiktok.com", enabled: true },
    { platform: "linkedin", url: "https://linkedin.com", enabled: true },
    { platform: "youtube", url: "https://youtube.com", enabled: true },
    { platform: "website", url: "https://example.com", enabled: true },
  ],
  portfolio: [
    { id: "classic-fade", title: "Classic Fade", category: "Barbering", description: "A tailored skin fade with a clean finish." },
    { id: "modern-cut", title: "Modern Cut", category: "Barbering", description: "A contemporary cut styled for everyday wear." },
    { id: "clean-taper", title: "Clean Taper", category: "Barbering", description: "A precise taper with natural texture." },
  ],
  cta: { label: "Book Now", url: "mailto:marco@example.com?subject=Booking%20Inquiry" },
};
