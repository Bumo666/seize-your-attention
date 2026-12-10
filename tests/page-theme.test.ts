import { describe, expect, it } from "vitest";
import { parseColor } from "../extension/src/pageTheme.ts";

describe("computed CSS colors", () => {
  it.each([
    ["oklch(0.98 0 0)", [248, 248, 248, 255], 248 / 255, 1],
    ["lab(8 0 0 / 0.25)", [24, 24, 24, 64], 24 / 255, 64 / 255],
    ["color(display-p3 1 0 0 / 0)", [0, 0, 0, 0], 0, 0],
    ["color(display-p3 1 0.5 0.25)", [255, 118, 38, 255], (0.2126 * 255 + 0.7152 * 118 + 0.0722 * 38) / 255, 1],
  ] as const)("reads normalized luminance and alpha for %s", (css, pixel, luminance, alpha) => {
    const color = parseColor(css, (value) => {
      expect(value).toBe(css);
      return new Uint8ClampedArray(pixel);
    });
    expect(color.luminance).toBeCloseTo(luminance);
    expect(color.alpha).toBe(alpha);
  });
});
