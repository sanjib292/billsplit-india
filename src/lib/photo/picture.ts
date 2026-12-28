import type { Picture } from "./read";

/**
 * The photo stays in memory so the payer can compare it with what was read. It is never saved, so
 * after a reload the bill is still there but the picture is gone.
 */
let held: { scanId: string; picture: Picture } | null = null;

export function holdPicture(scanId: string, picture: Picture): void {
  if (held) URL.revokeObjectURL(held.picture.url);
  held = { scanId, picture };
}

export const pictureOf = (scanId: string): Picture | null =>
  held?.scanId === scanId && held.picture.url !== "" ? held.picture : null;
