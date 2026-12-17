/**
 * Profile identity: whether a card presents its owner as a professional, a
 * student or a gamer, plus the student-only and gamer-only fields.
 *
 * The professional fields keep living in the existing `title` and `business`
 * columns. The profile type, student fields and gamer fields are stored in
 * identity_json (see src/lib/db/profiles.ts and migration 0033), so adding the
 * gamer type needs no new migration. Every field is optional, and every set is
 * kept regardless of the selected type so switching never loses what was
 * entered.
 */
export const PROFILE_TYPES = ["professional", "student", "gamer"] as const;
export type ProfileType = (typeof PROFILE_TYPES)[number];
export const DEFAULT_PROFILE_TYPE: ProfileType = "professional";

export const STUDENT_STATUS_SUGGESTIONS = [
  "Junior High School Student",
  "Senior High School Student",
  "College Student",
  "Graduate Student",
  "Working Student",
] as const;

export const PROFILE_TYPE_LABELS: Record<ProfileType, string> = { professional: "Professional", student: "Student", gamer: "Gamer" };

export const PROFILE_IDENTITY_LIMITS = { studentStatus: 80, school: 160, course: 160, ign: 80, mainGame: 80, team: 120 } as const;

export interface ProfileIdentity {
  /** The main type: its details show under the owner's name. Always one of profileTypes. */
  profileType: ProfileType;
  /**
   * The types the owner turned on, in PROFILE_TYPES order. Each one gets its
   * own group in the public card's menu and in Manage → Content. Absent on
   * data saved before this existed, which reads as just the main type.
   */
  profileTypes: ProfileType[];
  studentStatus: string;
  school: string;
  course: string;
  /** Gamer: in-game name. */
  ign: string;
  /** Gamer: the game they mainly play. */
  mainGame: string;
  /** Gamer: team, clan or guild. */
  team: string;
}

export function createDefaultProfileIdentity(): ProfileIdentity {
  return { profileType: DEFAULT_PROFILE_TYPE, profileTypes: [DEFAULT_PROFILE_TYPE], studentStatus: "", school: "", course: "", ign: "", mainGame: "", team: "" };
}

function text(value: unknown, max: number): string {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

/** Tolerant read of stored or legacy identity data: anything missing becomes a professional profile with empty student and gamer fields. */
function isProfileType(value: unknown): value is ProfileType {
  return (PROFILE_TYPES as readonly unknown[]).includes(value);
}

/**
 * The turned-on types, in PROFILE_TYPES order, always including the main
 * type. Turning a type off never clears its details.
 */
function normalizeProfileTypes(value: unknown, main: ProfileType): ProfileType[] {
  const chosen = new Set<ProfileType>(Array.isArray(value) ? value.filter(isProfileType) : []);
  chosen.add(main);
  return PROFILE_TYPES.filter((type) => chosen.has(type));
}

export function normalizeProfileIdentity(value: unknown): ProfileIdentity {
  const source = value && typeof value === "object" ? (value as Record<string, unknown>) : {};
  const profileType = isProfileType(source.profileType) ? source.profileType : DEFAULT_PROFILE_TYPE;
  return {
    profileType,
    profileTypes: normalizeProfileTypes(source.profileTypes, profileType),
    studentStatus: text(source.studentStatus, PROFILE_IDENTITY_LIMITS.studentStatus),
    school: text(source.school, PROFILE_IDENTITY_LIMITS.school),
    course: text(source.course, PROFILE_IDENTITY_LIMITS.course),
    ign: text(source.ign, PROFILE_IDENTITY_LIMITS.ign),
    mainGame: text(source.mainGame, PROFILE_IDENTITY_LIMITS.mainGame),
    team: text(source.team, PROFILE_IDENTITY_LIMITS.team),
  };
}

export type ProfileIdentitySource = { name?: string | null; title?: string | null; business?: string | null; identity?: Partial<ProfileIdentity> | null };

export type ProfileIdentityLineKind = "title" | "business" | "studentStatus" | "course" | "school" | "ign" | "mainGame" | "team";

/**
 * The lines shown under the owner's name for the selected profile type, empty
 * values dropped. Professional: job title, company. Student: status, course,
 * school. Gamer: IGN, main game, team. The other types' stored values are
 * never shown.
 */
export function getProfileIdentityLines(profile: ProfileIdentitySource): { kind: ProfileIdentityLineKind; value: string }[] {
  const identity = normalizeProfileIdentity(profile.identity);
  const lines: { kind: ProfileIdentityLineKind; value: string }[] = identity.profileType === "student"
    ? [
        { kind: "studentStatus", value: identity.studentStatus },
        { kind: "course", value: identity.course },
        { kind: "school", value: identity.school },
      ]
    : identity.profileType === "gamer"
      ? [
          { kind: "ign", value: identity.ign },
          { kind: "mainGame", value: identity.mainGame },
          { kind: "team", value: identity.team },
        ]
      : [
          { kind: "title", value: (profile.title ?? "").trim() },
          { kind: "business", value: (profile.business ?? "").trim() },
        ];
  return lines.filter((line) => line.value);
}

/**
 * Turns a type on or off for the owner. The last turned-on type cannot be
 * turned off. When the main type is turned off, the first remaining type
 * becomes the main one. Every type's details stay saved either way.
 */
export function setProfileTypeEnabled(identity: ProfileIdentity, type: ProfileType, enabled: boolean): ProfileIdentity {
  const current = normalizeProfileIdentity(identity);
  const next = enabled ? [...current.profileTypes, type] : current.profileTypes.filter((entry) => entry !== type);
  if (!next.length) return current;
  const profileTypes = PROFILE_TYPES.filter((entry) => next.includes(entry));
  const profileType = profileTypes.includes(current.profileType) ? current.profileType : profileTypes[0]!;
  return { ...current, profileType, profileTypes };
}
