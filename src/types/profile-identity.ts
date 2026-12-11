/**
 * Profile identity: whether a card presents its owner as a professional or a
 * student, plus the student-only fields.
 *
 * The professional fields keep living in the existing `title` and `business`
 * columns. The profile type and student fields are stored alongside the
 * section content JSON (see src/lib/db/profiles.ts), so no migration is
 * needed. Every field is optional, and both sets are kept regardless of the
 * selected type so switching back and forth never loses what was entered.
 */
export const PROFILE_TYPES = ["professional", "student"] as const;
export type ProfileType = (typeof PROFILE_TYPES)[number];
export const DEFAULT_PROFILE_TYPE: ProfileType = "professional";

export const STUDENT_STATUS_SUGGESTIONS = [
  "Junior High School Student",
  "Senior High School Student",
  "College Student",
  "Graduate Student",
  "Working Student",
] as const;

export const PROFILE_IDENTITY_LIMITS = { studentStatus: 80, school: 160, course: 160 } as const;

export interface ProfileIdentity {
  profileType: ProfileType;
  studentStatus: string;
  school: string;
  course: string;
}

export function createDefaultProfileIdentity(): ProfileIdentity {
  return { profileType: DEFAULT_PROFILE_TYPE, studentStatus: "", school: "", course: "" };
}

function text(value: unknown, max: number): string {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

/** Tolerant read of stored or legacy identity data: anything missing becomes a professional profile with empty student fields. */
export function normalizeProfileIdentity(value: unknown): ProfileIdentity {
  const source = value && typeof value === "object" ? (value as Record<string, unknown>) : {};
  return {
    profileType: (PROFILE_TYPES as readonly unknown[]).includes(source.profileType) ? (source.profileType as ProfileType) : DEFAULT_PROFILE_TYPE,
    studentStatus: text(source.studentStatus, PROFILE_IDENTITY_LIMITS.studentStatus),
    school: text(source.school, PROFILE_IDENTITY_LIMITS.school),
    course: text(source.course, PROFILE_IDENTITY_LIMITS.course),
  };
}

export type ProfileIdentitySource = { name?: string | null; title?: string | null; business?: string | null; identity?: Partial<ProfileIdentity> | null };

/**
 * The lines shown under the owner's name for the selected profile type, empty
 * values dropped. Professional: job title, company. Student: status, course,
 * school. The other type's stored values are never shown.
 */
export function getProfileIdentityLines(profile: ProfileIdentitySource): { kind: "title" | "business" | "studentStatus" | "course" | "school"; value: string }[] {
  const identity = normalizeProfileIdentity(profile.identity);
  const lines = identity.profileType === "student"
    ? [
        { kind: "studentStatus" as const, value: identity.studentStatus },
        { kind: "course" as const, value: identity.course },
        { kind: "school" as const, value: identity.school },
      ]
    : [
        { kind: "title" as const, value: (profile.title ?? "").trim() },
        { kind: "business" as const, value: (profile.business ?? "").trim() },
      ];
  return lines.filter((line) => line.value);
}
