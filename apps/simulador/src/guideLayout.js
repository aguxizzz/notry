// Geometry for the simulator guide. All coordinates are viewport pixels so the SVG
// can join the captions to the real controls, including a toolbar wrapped over two rows.

/** Enclose the visible buttons with a small gap without losing the border off screen. */
export function guideWindow(rects, width, height) {
  const x = Math.max(2, Math.min(...rects.map(r => r.left)) - 4);
  const y = Math.max(2, Math.min(...rects.map(r => r.top)) - 4);
  const right = Math.min(width - 2, Math.max(...rects.map(r => r.right)) + 4);
  const bottom = Math.min(height - 2, Math.max(...rects.map(r => r.bottom)) + 4);
  return { x, y, width: right - x, height: bottom - y };
}

/** Exit the card on the side of the caption, keeping the footer clear of the lot line. */
export function guidePath(id, label, target, width, phone, landscape, card) {
  const cx = target.x + target.width / 2;
  const cy = target.y + target.height / 2;
  const mid = (label.left + label.right) / 2;
  if (landscape && (id === 'view' || id === 'lot') && target.x > label.right) {
    const x = card.right;
    const y = (label.top + label.bottom) / 2;
    return { x, y, d: `M${x} ${y} H${target.x - 10} V${cy} H${target.x}` };
  }
  if (phone && !landscape && (id === 'budget' || id === 'help')) {
    const left = id === 'budget';
    const x = left ? card.left : card.right;
    const y = (label.top + label.bottom) / 2;
    const edge = left ? 5 : width - 5;
    // Help touches the right edge, so enter it from below in the header gap.
    const finish = left ? `V${cy} H${target.x}` : `V${target.y + target.height + 5} H${cx} V${target.y + target.height}`;
    return { x, y, d: `M${x} ${y} H${edge} ${finish}` };
  }
  // The two side controls normally need just one elbow. On narrow desktops their
  // centers can fall inside the card width, so take the line around its edge.
  if (!phone && (id === 'budget' || id === 'help')) {
    const left = id === 'budget';
    const x = left ? card.left : card.right;
    const y = (label.top + label.bottom) / 2;
    const elbow = left ? Math.min(x - 18, cx) : Math.max(x + 18, cx);
    const end = target.y + target.height;
    const finish = elbow === cx ? `V${end}` : `V${(card.top + end) / 2} H${cx} V${end}`;
    return { x, y, d: `M${x} ${y} H${elbow} ${finish}` };
  }
  const below = cy > (card.top + card.bottom) / 2;
  const y = below ? card.bottom : card.top;
  const end = below ? target.y : target.y + target.height;
  // A straight run suffices when the caption is already over the window.
  const aligned = mid >= target.x + 12 && mid <= target.x + target.width - 12;
  const bend = aligned ? '' : `V${(y + end) / 2} H${cx} `;
  return { x: mid, y, d: `M${mid} ${y} ${bend}V${end}` };
}
