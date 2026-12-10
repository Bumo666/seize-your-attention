/** Read the sRGB luminance and alpha of a CSS color rasterized into one pixel. */
export function parseColor(
  css: string,
  rasterize: (css: string) => Uint8ClampedArray,
): { luminance: number; alpha: number } {
  const [r, g, b, a] = rasterize(css);
  return {
    luminance: (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255,
    alpha: a / 255,
  };
}

let pixelContext: CanvasRenderingContext2D | null | undefined;
const transparent = new Uint8ClampedArray(4);

function rasterizeColor(css: string): Uint8ClampedArray {
  if (pixelContext === undefined) {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 1;
    pixelContext = canvas.getContext("2d", { willReadFrequently: true });
  }
  if (pixelContext === null) return transparent;
  pixelContext.clearRect(0, 0, 1, 1);
  pixelContext.fillStyle = "transparent";
  pixelContext.fillStyle = css;
  pixelContext.fillRect(0, 0, 1, 1);
  return pixelContext.getImageData(0, 0, 1, 1).data;
}

export function backgroundColor(css: CSSStyleDeclaration): ReturnType<typeof parseColor> {
  return parseColor(css.backgroundColor, rasterizeColor);
}

export function pageTheme(target: HTMLElement | null): "dark" | "light" {
  const root = getComputedStyle(document.documentElement);
  if (root.colorScheme === "dark" || root.colorScheme === "light") return root.colorScheme;
  const solid = (css: CSSStyleDeclaration): number | null => {
    const { alpha, luminance } = backgroundColor(css);
    return alpha >= 0.5 ? luminance : null;
  };

  // A light text box on a dark page still gets the page's dark theme.
  let luminance = (document.body === null ? null : solid(getComputedStyle(document.body))) ?? solid(root);
  for (let el: Element | null = target; el !== null && luminance === null; el = el.parentElement) {
    luminance = solid(getComputedStyle(el));
  }
  if (luminance === null) return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  return luminance < 0.45 ? "dark" : "light";
}
