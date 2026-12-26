import { useMemo } from "react";
import { encode } from "uqr";

/** A QR code drawn right here, with no outside service. Black on white, because some cameras need it. */
export function QrCode({
  text,
  size = 220,
  label = "QR code to join",
}: {
  text: string;
  size?: number;
  label?: string;
}) {
  const { path, n } = useMemo(() => {
    const { data, size: n } = encode(text, { border: 2 });
    const path = data.flatMap((row, y) => row.map((on, x) => (on ? `M${x} ${y}h1v1h-1z` : ""))).join("");
    return { path, n };
  }, [text]);
  return (
    <svg width={size} height={size} viewBox={`0 0 ${n} ${n}`} role="img" aria-label={label} shapeRendering="crispEdges">
      <rect width={n} height={n} fill="#fff" />
      <path d={path} fill="#000" />
    </svg>
  );
}
