// Where the in-page panel goes. Pure geometry so it can be unit-tested without a browser.
// Chat boxes sit at the bottom of the screen, so above the box is the normal place.

export const PANEL_MARGIN = 10;
export const PANEL_MAX_WIDTH = 520;
export const PANEL_MIN_WIDTH = 280;
/** Below this much room on either side, shrinking the panel would make it useless; overlap instead. */
export const PANEL_MIN_HEIGHT = 160;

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
  /** The side the open panel is already on: kept while there is usable room, so the panel does not jump. */
  prefer?: "above" | "below";
}

export interface Placement {
  left: number;
  top: number;
  above: boolean;
  /** Set when the panel must shrink (and scroll inside) to stay clear of the box. */
  maxHeight?: number;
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
  if (input.prefer !== undefined) {
    const above = input.prefer === "above";
    const room = Math.floor(above ? target.top - margin * 2 : viewportHeight - target.bottom - margin * 2);
    if (room >= PANEL_MIN_HEIGHT) {
      if (panelHeight <= room) return { left, top: above ? aboveTop : target.bottom + margin, above };
      return { left, top: above ? margin : target.bottom + margin, above, maxHeight: room };
    }
  }
  if (aboveTop >= margin) return { left, top: aboveTop, above: true };

  const belowTop = target.bottom + margin;
  if (belowTop + panelHeight <= viewportHeight - margin) return { left, top: belowTop, above: false };

  // Neither side fits (a box in the middle of a short window): take the side with more room and
  // shrink the panel to it, so the panel never covers the box the user is typing in.
  const roomAbove = target.top - margin * 2;
  const roomBelow = viewportHeight - target.bottom - margin * 2;
  const above = roomAbove >= roomBelow;
  const room = Math.floor(Math.max(roomAbove, roomBelow));
  if (room >= PANEL_MIN_HEIGHT) {
    return above
      ? { left, top: margin, above, maxHeight: room }
      : { left, top: target.bottom + margin, above, maxHeight: room };
  }

  // Too little room anywhere: stay inside the viewport, even if that means covering the box.
  const maxTop = Math.max(margin, viewportHeight - panelHeight - margin);
  return { left, top: clamp(above ? aboveTop : belowTop, margin, maxTop), above };
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(min, value), max);
}
