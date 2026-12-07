import { normalizeImageAdjustment, type ImageAdjustment } from "@/types/image-adjustment";

export function imageAdjustmentStyle(adjustment?: ImageAdjustment) {
  const value = normalizeImageAdjustment(adjustment);
  const panX = (50 - value.x) * 2 * (value.zoom - 1);
  const panY = (50 - value.y) * 2 * (value.zoom - 1);
  const transform = `translate(${panX}%, ${panY}%) scale(${value.zoom})`;
  return {
    objectPosition: `${value.x}% ${value.y}%`,
    transform,
    transformOrigin: "50% 50%",
    WebkitTransform: transform,
    WebkitTransformOrigin: "50% 50%",
  };
}
