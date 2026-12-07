export type BoundedJsonResult = { ok: true; value: unknown } | { ok: false; tooLarge: boolean };
export type BoundedBodyResult = { ok: true; body: Uint8Array } | { ok: false; tooLarge: boolean };

export async function readBoundedBody(request: Request, maxBytes: number): Promise<BoundedBodyResult> {
  const reader = request.body?.getReader();
  if (!reader) return { ok: false, tooLarge: false };
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxBytes) {
        await reader.cancel();
        return { ok: false, tooLarge: true };
      }
      chunks.push(value);
    }
    const body = new Uint8Array(size);
    let offset = 0;
    for (const chunk of chunks) { body.set(chunk, offset); offset += chunk.byteLength; }
    return { ok: true, body };
  } catch {
    return { ok: false, tooLarge: false };
  } finally {
    reader.releaseLock();
  }
}

export async function readBoundedJson(request: Request, maxBytes: number): Promise<BoundedJsonResult> {
  const bounded = await readBoundedBody(request, maxBytes);
  if (!bounded.ok) return bounded;
  try { return { ok: true, value: JSON.parse(new TextDecoder().decode(bounded.body)) as unknown }; }
  catch { return { ok: false, tooLarge: false }; }
}
