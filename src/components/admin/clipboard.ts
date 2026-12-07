export type ClipboardWriter = { writeText: (value: string) => Promise<void> };

export type ClipboardCopyResult = { success: true } | { success: false; message: string };

export async function copyText(value: string, writer?: ClipboardWriter): Promise<ClipboardCopyResult> {
  const clipboard = writer ?? (typeof navigator !== "undefined" ? navigator.clipboard : undefined);
  if (!clipboard) return { success: false, message: "Copy is unavailable here. Select the value and copy it manually." };
  try {
    await clipboard.writeText(value);
    return { success: true };
  } catch {
    return { success: false, message: "Copy failed. Select the value and copy it manually." };
  }
}

