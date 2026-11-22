// Screen geometry of the floating UI (floor selector, legend), in px. Shared by the
// components that draw it and by the cameras (Facade.jsx, FloorPlan.jsx) that frame the
// facade and the plan in whatever it leaves free.

// Same breakpoint as the `@media (max-width: 720px)` block in index.css.
export const NARROW_MAX = 720;
export const NARROW_QUERY = `(max-width: ${NARROW_MAX}px)`;

// Phone top bar (back button, building name, floor): edge to edge. `bottom` is where it
// ends on screen. Desktop has no separate bar: it lives at the head of the floor card (RAIL).
export const PHONE_TOPBAR = { x: 8, h: 48, bottom: 8 + 48 };

// Phone: the floors live in a horizontal dock along the bottom edge, and the legend
// is a thin row 8px under the top bar.
export const DOCK = { gap: 8, h: 76 };
// What the facade and the plan have to leave free at the bottom for the dock.
export const DOCK_SPACE = DOCK.gap + DOCK.h + 8;
export const PHONE_LEGEND = { top: PHONE_TOPBAR.bottom + 8, h: 28 };

// Desktop: one glass card in the top-left corner, on the facade and inside a floor alike:
// back button + name + what's left at the head, then a "Pisos" label and one row per floor.
// The legend stacks right below it. `head` is the header with its divider, `label` the
// "Pisos" row, `item`/`gap` each floor row and the space between rows. FloorRail.jsx
// passes these to the CSS, so the height railHeight() computes is the one drawn.
export const RAIL = { x: 16, top: 16, w: 184, pad: 10, head: 56, label: 28, item: 32, gap: 0 };
export const railHeight = (floors) =>
  RAIL.pad * 2 + RAIL.head + RAIL.label + floors * RAIL.item + (floors - 1) * RAIL.gap;

// Desktop unit ficha (UnitPanel.jsx), docked to the right edge. 540px fits from ~1280 up;
// below that a fixed 540 would leave a tablet ~320px of plan, so it takes 42% instead.
// It always starts at the top: the floor card on the left is narrow enough to leave it
// room from 720px up. The plan camera frames the picked unit in what's left at its left
// (`air` of margin).
export const PANEL = { margin: 16, max: 540, share: 0.42, air: 24 };
export function panelBox(W) {
  return { w: Math.min(PANEL.max, Math.round(W * PANEL.share)), top: PANEL.margin };
}
