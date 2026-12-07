export type RecoveryStatus = "idle" | "submitting" | "success" | "error";

export function canSubmitRecovery(token: string | null, status: RecoveryStatus, locked: boolean): boolean {
  return Boolean(token && !locked && status !== "submitting" && status !== "success");
}
