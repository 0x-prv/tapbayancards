export function didSocialPointerSwipe(startX: number, startY: number, endX: number, endY: number, threshold = 8): boolean {
  return Math.hypot(endX - startX, endY - startY) >= threshold;
}

export function normalizeSocialMarqueeScrollOffset(offset: number, loopWidth: number): number {
  if (!Number.isFinite(offset) || !Number.isFinite(loopWidth) || loopWidth <= 0) return 0;
  return ((offset % loopWidth) + loopWidth) % loopWidth;
}
