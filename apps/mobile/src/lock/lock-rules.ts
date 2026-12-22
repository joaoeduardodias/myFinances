/** Time away (background) after which returning to the app asks to unlock again. */
export const LOCK_AFTER_BACKGROUND_MS = 180_000

/** `backgroundedAt` is null when the app has not gone to the background since the last unlock. */
export function shouldLockOnReturn(
  backgroundedAt: number | null,
  now: number,
): boolean {
  if (backgroundedAt === null) return false
  return now - backgroundedAt >= LOCK_AFTER_BACKGROUND_MS
}
