// Where the in-page panel goes. Pure geometry so it can be unit-tested without a browser.
// Chat boxes sit at the bottom of the screen, so above the box is the normal place.

export const PANEL_MARGIN = 10;
export const PANEL_MAX_WIDTH = 520;
export const PANEL_MIN_WIDTH = 280;

export interface BoxLike {
  top: number;
  bottom: number;
  left: number;
}

export interface PlacementInput {
  target: BoxLike;
  panelWidth: number;
  panelHeight: number;
  viewportWidth: number;
  viewportHeight: number;
  margin?: number;
}

export interface Placement {
  left: number;
  top: number;
  above: boolean;
}

export function panelWidthFor(viewportWidth: number, margin: number = PANEL_MARGIN): number {
  const available = Math.max(0, viewportWidth - margin * 2);
  return Math.min(PANEL_MAX_WIDTH, Math.max(PANEL_MIN_WIDTH, available));
}

export function placePanel(input: PlacementInput): Placement {
  const margin = input.margin ?? PANEL_MARGIN;
  const { target, panelWidth, panelHeight, viewportWidth, viewportHeight } = input;

  const left = clamp(target.left, margin, Math.max(margin, viewportWidth - panelWidth - margin));

  const aboveTop = target.top - panelHeight - margin;
  if (aboveTop >= margin) return { left, top: aboveTop, above: true };

  const belowTop = target.bottom + margin;
  if (belowTop + panelHeight <= viewportHeight - margin) return { left, top: belowTop, above: false };

  // Neither side fits: keep the side with more room and stay inside the viewport.
  const above = target.top - margin >= viewportHeight - margin - target.bottom;
  const maxTop = Math.max(margin, viewportHeight - panelHeight - margin);
  return { left, top: clamp(above ? aboveTop : belowTop, margin, maxTop), above };
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(min, value), max);
}
