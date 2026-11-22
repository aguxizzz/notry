// Screen geometry of the floating UI (floor selector, legend), in px. Shared by the
// components that draw it and by the cameras (Facade.jsx, FloorPlan.jsx) that frame the
// facade and the plan in whatever it leaves free.

// Same breakpoint as the `@media (max-width: 720px)` block in index.css.
export const NARROW_MAX = 720;
export const NARROW_QUERY = `(max-width: ${NARROW_MAX}px)`;

// The top bar (back button, building name, floor): one glass strip in the top-left
// corner on desktop, edge to edge on the phone. `bottom` is where it ends on screen.
export const TOPBAR = { x: 16, w: 440, h: 52, bottom: 16 + 52 };
export const PHONE_TOPBAR = { x: 8, h: 48, bottom: 8 + 48 };

// Phone: the floors live in a horizontal dock along the bottom edge, and the legend
// is a thin row 8px under the top bar.
export const DOCK = { gap: 8, h: 76 };
// What the facade and the plan have to leave free at the bottom for the dock.
export const DOCK_SPACE = DOCK.gap + DOCK.h + 8;
export const PHONE_LEGEND = { top: PHONE_TOPBAR.bottom + 8, h: 28 };

// Desktop: the floor rail (glass panel titled "Pisos") on the left under the top bar,
// on the facade and inside a floor alike, with the legend stacked right below it.
// `title` is the "Pisos" row plus its gap; `item`/`gap` are each floor row and the
// space between rows. FloorRail.jsx passes these to the CSS, so they can't drift.
export const RAIL = { x: 16, top: TOPBAR.bottom + 16, w: 104, pad: 8, title: 30, item: 34, gap: 2 };
export const railHeight = (floors) => RAIL.pad * 2 + RAIL.title + floors * RAIL.item + (floors - 1) * RAIL.gap;
