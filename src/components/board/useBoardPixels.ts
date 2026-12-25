import { useTransformContext, vec } from "mafs";

/** For custom SVG inside a Board: turns board coordinates into pixels, and gives the pixels per grid square. */
export function useBoardPixels() {
  const { viewTransform } = useTransformContext();
  return {
    at: (x: number, y: number) => vec.transform([x, y], viewTransform),
    unit: Math.abs(vec.det(viewTransform)) ** 0.5,
  };
}
