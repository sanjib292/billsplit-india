import { encode } from "uqr";

export type QrShape = { size: number; path: string };

/** One path of unit squares, with the four module quiet zone scanners expect. */
export function qrShape(text: string): QrShape {
  const { data, size } = encode(text, { ecc: "M", border: 4 });
  let path = "";
  data.forEach((row, y) => {
    row.forEach((dark, x) => {
      if (dark) path += `M${x} ${y}h1v1h-1z`;
    });
  });
  return { size, path };
}
