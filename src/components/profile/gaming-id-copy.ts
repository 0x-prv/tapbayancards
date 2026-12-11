import { copyText, type ClipboardCopyResult, type ClipboardWriter } from "@/components/admin/clipboard";

export const GAMING_UID_COPIED_MESSAGE = "UID copied";
export const GAMING_UID_COPY_FAILED_MESSAGE = "Couldn’t copy. Press and hold the UID to copy it.";

/** Copies the UID exactly as saved: no game name, label, or formatting. */
export async function copyGamingUid(uid: string, writer?: ClipboardWriter): Promise<ClipboardCopyResult> {
  if (!uid) return { success: false, message: GAMING_UID_COPY_FAILED_MESSAGE };
  const result = await copyText(uid, writer);
  return result.success ? result : { success: false, message: GAMING_UID_COPY_FAILED_MESSAGE };
}
