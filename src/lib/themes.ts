/**
 * TAPBAYAN CARDS
 * Industry Theme Configuration
 *
 * Mobile-first digital NFC business cards.
 *
 * Each theme controls:
 * - Industry identity
 * - Background image
 * - Accent colors
 * - Overlay appearance
 *
 * Profile content and UI remain separate.
 */ export const INDUSTRY_IDS = [
    "default",
    "barbershop",
    "real-estate",
    "photographer",
    "student",
    "freelancer",
    "fitness-coach",
    "food",
    "makeup-artist",
    "car-sales-agent",
    "other",
    "corporate",
    "engineering",
    "creative-portfolio",
    "photography",
    "personal-brand"
] as const;

export type IndustryId = (typeof INDUSTRY_IDS)[number];

export type ThemeColors = {
  accent: string;
  accentForeground: string;
  background: string;
  foreground: string;
  muted: string;
  glass: string;
  glassBorder: string;
};

export type IndustryTheme = {
  id: IndustryId;
  name: string;
  description: string;
  backgroundImage: string;
  /** Second background layer used when the primary asset is missing. */
  fallbackBackgroundImage?: string;
  fallbackGradient: string;
  overlayOpacity: number;
  glassTone: "light" | "dark";
  colors: ThemeColors;
};

export type IndustryOption = { value: IndustryId; label: string; description: string };

export const PUBLIC_THEME_IDS = [
    "default",
    "barbershop",
    "photographer",
    "student",
    "freelancer",
    "makeup-artist",
    "fitness-coach"
] as const satisfies readonly IndustryId[];

export type PublicThemeId = (typeof PUBLIC_THEME_IDS)[number];

export const PUBLIC_THEME_OPTIONS: ReadonlyArray<{ value: PublicThemeId; label: string; description: string }> = [
    { value: "default", label: "Default", description: "Clean, warm, and ready for any profession." },
    { value: "barbershop", label: "Barbershop", description: "Classic, masculine, and premium." },
    { value: "photographer", label: "Photographer", description: "Minimal, cinematic, and portfolio-focused." },
    { value: "student", label: "Student", description: "Fresh, creative, and modern." },
    { value: "freelancer", label: "Freelancer", description: "Creative, versatile, and modern professional." },
    { value: "makeup-artist", label: "Makeup Artist", description: "Soft, elegant, and beauty-focused." },
    { value: "fitness-coach", label: "Fitness Coach", description: "Energetic, powerful, and performance-driven." }
];
/**
 * Legacy Stage D aliases remain readable for existing records. The owner-facing
 * selector uses PUBLIC_THEME_OPTIONS above so the product has one stable set of
 * seven public backgrounds without invalidating older saved IDs.
 */ export const PREMIUM_INDUSTRY_PRESETS: ReadonlyArray<{ value: IndustryId; label: string; description: string }> = [
    { value: "corporate", label: "Corporate", description: "Confident, structured, and executive." },
    { value: "real-estate", label: "Real Estate", description: "Elegant, professional, and property-focused." },
    { value: "engineering", label: "Engineering", description: "Precise, grounded, and technical." },
    { value: "creative-portfolio", label: "Creative Portfolio", description: "Expressive, editorial, and project-led." },
    { value: "photography", label: "Photography", description: "Minimal, cinematic, and image-first." },
    { value: "personal-brand", label: "Personal Brand", description: "Warm, memorable, and distinctly yours." }
];
export const INDUSTRY_THEMES: Record<IndustryId, IndustryTheme> = {
    default: {
        id: "default",
        name: "Default",
        description: "Clean, warm, and ready for any profession.",
        backgroundImage: "/images/default.png",
        fallbackBackgroundImage: "/themes/other/background.webp",
        fallbackGradient: "linear-gradient(160deg, #0b3b2e 0%, #0f5d44 58%, #202823 100%)",
        overlayOpacity: 0.52,
        glassTone: "dark",
        colors: { accent: "#D4AF37", accentForeground: "#202823", background: "#0B3B2E", foreground: "#FAF8F2", muted: "#D8E4DC", glass: "rgba(11, 59, 46, 0.72)", glassBorder: "rgba(212, 175, 55, 0.3)" }
    },
    barbershop: {
        id: "barbershop",
        name: "Barbershop",
        description: "Classic, masculine, and premium barber identity.",
        backgroundImage: "/images/barbershop.png",
        fallbackBackgroundImage: "/themes/barbershop/background.webp",
        fallbackGradient: "linear-gradient(160deg, #171717 0%, #30261f 55%, #101010 100%)",
        overlayOpacity: 0.55,
        glassTone: "dark",
        colors: { accent: "#E5BC83", accentForeground: "#231A13", background: "#17151B", foreground: "#FFFFFF", muted: "#D1C7BC", glass: "rgba(24, 20, 19, 0.55)", glassBorder: "rgba(229, 188, 131, 0.20)" }
    },
    "real-estate": {
        id: "real-estate",
        name: "Real Estate",
        description: "Elegant, professional, and property-focused.",
        backgroundImage: "/themes/real-estate/background.webp",
        fallbackGradient: "linear-gradient(160deg, #152A35 0%, #304653 55%, #101D27 100%)",
        overlayOpacity: 0.55,
        glassTone: "light",
        colors: { accent: "#D9B779", accentForeground: "#17232B", background: "#152A35", foreground: "#FFFFFF", muted: "#CED8DE", glass: "rgba(14, 30, 40, 0.55)", glassBorder: "rgba(217, 183, 121, 0.22)" }
    },
    photographer: {
        id: "photographer",
        name: "Photographer",
        description: "Minimal, cinematic, and portfolio-focused.",
        backgroundImage: "/images/photographer.png",
        fallbackBackgroundImage: "/themes/photographer/background.webp",
        fallbackGradient: "linear-gradient(160deg, #111827 0%, #363B49 55%, #111318 100%)",
        overlayOpacity: 0.6,
        glassTone: "dark",
        colors: { accent: "#F0D4AA", accentForeground: "#191919", background: "#111827", foreground: "#FFFFFF", muted: "#D1D5DB", glass: "rgba(17, 24, 39, 0.58)", glassBorder: "rgba(255, 255, 255, 0.18)" }
    },
    student: {
        id: "student",
        name: "Student",
        description: "Fresh, creative, and modern personal identity.",
        backgroundImage: "/images/student.png",
        fallbackBackgroundImage: "/themes/student/background.webp",
        fallbackGradient: "linear-gradient(160deg, #30246F 0%, #6755B8 55%, #232153 100%)",
        overlayOpacity: 0.5,
        glassTone: "light",
        colors: { accent: "#C7B9FF", accentForeground: "#21194C", background: "#30246F", foreground: "#FFFFFF", muted: "#E1DAFF", glass: "rgba(43, 32, 100, 0.52)", glassBorder: "rgba(199, 185, 255, 0.25)" }
    },
    freelancer: {
        id: "freelancer",
        name: "Freelancer",
        description: "Creative, versatile, and modern professional.",
        backgroundImage: "/images/freelancer.png",
        fallbackBackgroundImage: "/themes/freelancer/background.webp",
        fallbackGradient: "linear-gradient(160deg, #1A2340 0%, #465D9C 55%, #151C34 100%)",
        overlayOpacity: 0.55,
        glassTone: "light",
        colors: { accent: "#9FCBFF", accentForeground: "#14233D", background: "#1A2340", foreground: "#FFFFFF", muted: "#D5E3F5", glass: "rgba(22, 33, 61, 0.55)", glassBorder: "rgba(159, 203, 255, 0.22)" }
    },
    "fitness-coach": {
        id: "fitness-coach",
        name: "Fitness Coach",
        description: "Energetic, powerful, and performance-driven.",
        backgroundImage: "/images/fitnesscoach.png",
        fallbackBackgroundImage: "/themes/fitness-coach/background.webp",
        fallbackGradient: "linear-gradient(160deg, #101D1B 0%, #23483D 55%, #0C1714 100%)",
        overlayOpacity: 0.58,
        glassTone: "dark",
        colors: { accent: "#B5F36B", accentForeground: "#14210D", background: "#101D1B", foreground: "#FFFFFF", muted: "#D2E3D9", glass: "rgba(12, 28, 23, 0.58)", glassBorder: "rgba(181, 243, 107, 0.22)" }
    },
    food: {
        id: "food",
        name: "Food",
        description: "Warm, inviting, and food-business friendly.",
        backgroundImage: "/themes/food/background.webp",
        fallbackGradient: "linear-gradient(160deg, #3D1E19 0%, #87462D 55%, #2A1511 100%)",
        overlayOpacity: 0.55,
        glassTone: "light",
        colors: { accent: "#FFD08A", accentForeground: "#3A2014", background: "#3D1E19", foreground: "#FFFFFF", muted: "#F1D7C8", glass: "rgba(54, 25, 20, 0.55)", glassBorder: "rgba(255, 208, 138, 0.22)" }
    },
    "makeup-artist": {
        id: "makeup-artist",
        name: "Makeup Artist",
        description: "Soft, elegant, and beauty-focused.",
        backgroundImage: "/images/makeupartist.png",
        fallbackBackgroundImage: "/themes/makeup-artist/background.webp",
        fallbackGradient: "linear-gradient(160deg, #47283F 0%, #9B617D 55%, #352033 100%)",
        overlayOpacity: 0.55,
        glassTone: "light",
        colors: { accent: "#FFD5E5", accentForeground: "#43243B", background: "#47283F", foreground: "#FFFFFF", muted: "#F4DAE7", glass: "rgba(65, 33, 55, 0.55)", glassBorder: "rgba(255, 213, 229, 0.24)" }
    },
    "car-sales-agent": {
        id: "car-sales-agent",
        name: "Car Sales Agent",
        description: "Premium automotive and dealership identity.",
        backgroundImage: "/themes/car-sales-agent/background.webp",
        fallbackGradient: "linear-gradient(160deg, #151A23 0%, #394353 55%, #0E121A 100%)",
        overlayOpacity: 0.6,
        glassTone: "dark",
        colors: { accent: "#DDE4ED", accentForeground: "#18202C", background: "#151A23", foreground: "#FFFFFF", muted: "#CBD2DD", glass: "rgba(18, 24, 34, 0.58)", glassBorder: "rgba(221, 228, 237, 0.22)" }
    },
    other: {
        id: "other",
        name: "Other",
        description: "Clean and flexible for any profession.",
        backgroundImage: "/themes/other/background.webp",
        fallbackGradient: "linear-gradient(160deg, #25204A 0%, #6654E8 55%, #191634 100%)",
        overlayOpacity: 0.55,
        glassTone: "light",
        colors: { accent: "#CFC7FF", accentForeground: "#251C5D", background: "#25204A", foreground: "#FFFFFF", muted: "#E0DBFF", glass: "rgba(35, 29, 76, 0.55)", glassBorder: "rgba(207, 199, 255, 0.22)" }
    },
    corporate: {
        id: "corporate",
        name: "Corporate",
        description: "Confident, structured, and executive.",
        backgroundImage: "/themes/real-estate/background.webp",
        fallbackGradient: "linear-gradient(145deg, #071f18 0%, #0b3b2e 58%, #0f5d44 100%)",
        overlayOpacity: 0.6,
        glassTone: "dark",
        colors: { accent: "#D4AF37", accentForeground: "#202823", background: "#0B3B2E", foreground: "#FAF8F2", muted: "#D8E4DC", glass: "rgba(11, 59, 46, 0.78)", glassBorder: "rgba(212, 175, 55, 0.32)" }
    },
    engineering: {
        id: "engineering",
        name: "Engineering",
        description: "Precise, grounded, and technical.",
        backgroundImage: "/themes/fitness-coach/background.webp",
        fallbackGradient: "linear-gradient(145deg, #102b27 0%, #0f5d44 54%, #173d36 100%)",
        overlayOpacity: 0.64,
        glassTone: "dark",
        colors: { accent: "#E3C65A", accentForeground: "#202823", background: "#102b27", foreground: "#FAF8F2", muted: "#C7D9D0", glass: "rgba(16, 43, 39, 0.78)", glassBorder: "rgba(227, 198, 90, 0.28)" }
    },
    "creative-portfolio": {
        id: "creative-portfolio",
        name: "Creative Portfolio",
        description: "Expressive, editorial, and project-led.",
        backgroundImage: "/themes/freelancer/background.webp",
        fallbackGradient: "linear-gradient(145deg, #0b3b2e 0%, #187153 52%, #d4af37 150%)",
        overlayOpacity: 0.58,
        glassTone: "dark",
        colors: { accent: "#D4AF37", accentForeground: "#202823", background: "#0B3B2E", foreground: "#FFFFFF", muted: "#DCE8DF", glass: "rgba(11, 59, 46, 0.7)", glassBorder: "rgba(212, 175, 55, 0.34)" }
    },
    photography: {
        id: "photography",
        name: "Photography",
        description: "Minimal, cinematic, and image-first.",
        backgroundImage: "/themes/photographer/background.webp",
        fallbackGradient: "linear-gradient(145deg, #101a17 0%, #0b3b2e 55%, #202823 100%)",
        overlayOpacity: 0.64,
        glassTone: "dark",
        colors: { accent: "#D4AF37", accentForeground: "#202823", background: "#101a17", foreground: "#FAF8F2", muted: "#D5DED8", glass: "rgba(16, 26, 23, 0.8)", glassBorder: "rgba(250, 248, 242, 0.2)" }
    },
    "personal-brand": {
        id: "personal-brand",
        name: "Personal Brand",
        description: "Warm, memorable, and distinctly yours.",
        backgroundImage: "/themes/other/background.webp",
        fallbackGradient: "linear-gradient(145deg, #0f5d44 0%, #0b3b2e 58%, #d4af37 160%)",
        overlayOpacity: 0.56,
        glassTone: "dark",
        colors: { accent: "#E1C65A", accentForeground: "#202823", background: "#0F5D44", foreground: "#FFFFFF", muted: "#D8E8DE", glass: "rgba(15, 93, 68, 0.72)", glassBorder: "rgba(225, 198, 90, 0.32)" }
    }
};
/**
 * Default theme for newly created profiles.
 */ export const DEFAULT_INDUSTRY: IndustryId = "default";
/**
 * Returns the selected theme.
 * Falls back to "other" for invalid values.
 */ export function getIndustryTheme(industry?: string | null): IndustryTheme {
    if (industry && Object.prototype.hasOwnProperty.call(INDUSTRY_THEMES, industry)) {
        return INDUSTRY_THEMES[industry as IndustryId];
    }
    return INDUSTRY_THEMES[DEFAULT_INDUSTRY];
}
/**
 * Checks whether a string is a supported industry.
 */ export function isIndustryId(value: unknown): value is IndustryId {
    return typeof value === "string" && Object.prototype.hasOwnProperty.call(INDUSTRY_THEMES, value);
}
/**
 * Returns all industries in display order.
 */ export function getIndustryOptions(): IndustryOption[] {
    return INDUSTRY_IDS.map((id) => ({ value: id, label: INDUSTRY_THEMES[id].name, description: INDUSTRY_THEMES[id].description }));
}
/** Returns the curated Stage D presets in their intended presentation order. */ export function getIndustryPresetOptions(): IndustryOption[] {
    return PREMIUM_INDUSTRY_PRESETS.filter((preset) => isIndustryId(preset.value)).map((preset) => ({ ...preset }));
}
/** Returns the seven public background choices in product order. */ export function getPublicThemeOptions(): Array<{ value: PublicThemeId; label: string; description: string }> {
    return PUBLIC_THEME_OPTIONS.map((option) => ({ ...option }));
}
/**
 * Returns the background image URL.
 */ export function getThemeBackground(industry?: string | null): string {
    return getIndustryTheme(industry).backgroundImage;
}
/**
 * Returns the shared background treatment used by public profiles and owner previews.
 * The image layer is intentionally followed by the theme fallback so a missing
 * asset never produces a broken visual surface.
 */ export function getThemeBackgroundStyle(theme: IndustryTheme) {
    const backgroundLayers = [
        `url("${theme.backgroundImage}")`,
        theme.fallbackBackgroundImage ? `url("${theme.fallbackBackgroundImage}")` : null,
        theme.fallbackGradient
    ].filter((layer) => Boolean(layer));
    return { backgroundColor: theme.colors.background, backgroundImage: backgroundLayers.join(", "), backgroundPosition: "center", backgroundSize: "cover", backgroundRepeat: "no-repeat" };
}
/**
 * Returns theme styling variables for React.
 */ export function getThemeVariables(industry?: string | null): Record<string, string> {
    const theme = getIndustryTheme(industry);
    return { "--theme-accent": theme.colors.accent, "--theme-accent-foreground": theme.colors.accentForeground, "--theme-background": theme.colors.background, "--theme-foreground": theme.colors.foreground, "--theme-muted": theme.colors.muted, "--theme-glass": theme.colors.glass, "--theme-glass-border": theme.colors.glassBorder, "--theme-overlay-opacity": String(theme.overlayOpacity) };
}
