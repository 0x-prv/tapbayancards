export type ImageAdjustment = {
  /** Horizontal object-position percentage. */
  x: number;
  /** Vertical object-position percentage. */
  y: number;
  /** CSS scale applied inside the image viewport. */
  zoom: number;
};

export const DEFAULT_IMAGE_ADJUSTMENT: ImageAdjustment = Object.freeze({ x: 50, y: 50, zoom: 1 });

export function normalizeImageAdjustment(value: unknown): ImageAdjustment {
  if (!value || typeof value !== "object") return { ...DEFAULT_IMAGE_ADJUSTMENT };
  const record = value as Record<string, unknown>;
  const x = typeof record.x === "number" && Number.isFinite(record.x) ? record.x : DEFAULT_IMAGE_ADJUSTMENT.x;
  const y = typeof record.y === "number" && Number.isFinite(record.y) ? record.y : DEFAULT_IMAGE_ADJUSTMENT.y;
  const zoom = typeof record.zoom === "number" && Number.isFinite(record.zoom) ? record.zoom : DEFAULT_IMAGE_ADJUSTMENT.zoom;
  return { x: Math.min(100, Math.max(0, x)), y: Math.min(100, Math.max(0, y)), zoom: Math.min(2.5, Math.max(1, zoom)) };
}

export function clampImageAdjustmentToFrame(value: ImageAdjustment, imageWidth: number, imageHeight: number, frameWidth: number, frameHeight: number): ImageAdjustment {
  const adjustment = normalizeImageAdjustment(value);
  if (!imageWidth || !imageHeight || !frameWidth || !frameHeight) return adjustment;
  const scale = Math.max(frameWidth / imageWidth, frameHeight / imageHeight) * adjustment.zoom;
  const overflowX = Math.max(0, imageWidth * scale - frameWidth);
  const overflowY = Math.max(0, imageHeight * scale - frameHeight);
  const minX = overflowX ? (frameWidth / 2 / scale) / imageWidth * 100 : 50;
  const maxX = overflowX ? 100 - minX : 50;
  const minY = overflowY ? (frameHeight / 2 / scale) / imageHeight * 100 : 50;
  const maxY = overflowY ? 100 - minY : 50;
  return { ...adjustment, x: Math.min(maxX, Math.max(minX, adjustment.x)), y: Math.min(maxY, Math.max(minY, adjustment.y)) };
}

export function adjustImagePositionFromDrag(input: { initial: ImageAdjustment; deltaX: number; deltaY: number; frameWidth: number; frameHeight: number; overflowX: number; overflowY: number }): ImageAdjustment {
  const { initial } = input;
  const xRange = input.overflowX * initial.zoom + input.frameWidth * (initial.zoom - 1);
  const yRange = input.overflowY * initial.zoom + input.frameHeight * (initial.zoom - 1);
  return normalizeImageAdjustment({ ...initial, x: xRange > 0 ? initial.x - input.deltaX * 100 / xRange : initial.x, y: yRange > 0 ? initial.y - input.deltaY * 100 / yRange : initial.y, });
}

export function parseImageAdjustmentJson(value?: string | null): ImageAdjustment {
  if (!value) return { ...DEFAULT_IMAGE_ADJUSTMENT };
  try {
    return normalizeImageAdjustment(JSON.parse(value));
  } catch {
    return { ...DEFAULT_IMAGE_ADJUSTMENT };
  }
}
