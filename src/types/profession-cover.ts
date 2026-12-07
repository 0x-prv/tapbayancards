export const PROFESSION_COVER_MODES = [
  "animated-profession",
  "static-profession",
  "custom-photo",
  "no-cover",
] as const;

export type ProfessionCoverMode = (typeof PROFESSION_COVER_MODES)[number];

export const PROFESSION_COVER_IDS = [
  "freelancer",
  "civil-engineer",
  "architect",
  "developer",
  "graphic-designer",
  "photographer",
  "business-owner",
  "real-estate-agent",
  "student",
  "healthcare-professional",
  "content-creator",
  "general-professional",
] as const;

export type ProfessionCoverId = (typeof PROFESSION_COVER_IDS)[number];

export const PROFESSION_COVERS = [
  { id: "freelancer", label: "Freelancer", defaultTitle: "Freelancer" },
  { id: "civil-engineer", label: "Civil Engineer", defaultTitle: "Civil Engineer" },
  { id: "architect", label: "Architect", defaultTitle: "Architect" },
  { id: "developer", label: "Developer", defaultTitle: "Software Developer" },
  { id: "graphic-designer", label: "Graphic Designer", defaultTitle: "Graphic Designer" },
  { id: "photographer", label: "Photographer", defaultTitle: "Photographer" },
  { id: "business-owner", label: "Business Owner", defaultTitle: "Business Owner" },
  { id: "real-estate-agent", label: "Real Estate Agent", defaultTitle: "Real Estate Agent" },
  { id: "student", label: "Student", defaultTitle: "Student" },
  { id: "healthcare-professional", label: "Healthcare Professional", defaultTitle: "Healthcare Professional" },
  { id: "content-creator", label: "Content Creator", defaultTitle: "Content Creator" },
  { id: "general-professional", label: "General Professional", defaultTitle: "General Professional" },
] as const satisfies ReadonlyArray<{ id: ProfessionCoverId; label: string; defaultTitle: string }>;

export type ProfessionCoverSettings = {
  mode: ProfessionCoverMode;
  profession: ProfessionCoverId;
  label: string | null;
  accentColor: string | null;
  animationEnabled: boolean;
};

export const DEFAULT_NEW_PROFESSION_COVER: ProfessionCoverSettings = { mode: "animated-profession", profession: "general-professional", label: null, accentColor: null, animationEnabled: true, };

export function getProfessionCover(id: string | undefined) {
  return PROFESSION_COVERS.find((profession) => profession.id === id) ?? PROFESSION_COVERS[PROFESSION_COVERS.length - 1];
}

export function getProfessionCoverLabel(settings: ProfessionCoverSettings): string {
  const custom = settings.label?.trim();
  return custom || getProfessionCover(settings.profession).defaultTitle;
}

export function isProfessionCoverId(value: unknown): value is ProfessionCoverId {
  return PROFESSION_COVERS.some((profession) => profession.id === value);
}

export function isProfessionCoverMode(value: unknown): value is ProfessionCoverMode {
  return PROFESSION_COVER_MODES.some((mode) => mode === value);
}

export function normalizeAccentColor(value: unknown): string | null {
  return typeof value === "string" && /^#[0-9a-fA-F]{6}$/.test(value) ? value.toUpperCase() : null;
}
