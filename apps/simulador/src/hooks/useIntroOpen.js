// Whether the simulator starts on its intro. The URL keeps the budget from the first slider move,
// so it alone can't tell "reloaded on the intro" from "came with a shared link": the tab remembers
// in sessionStorage that the intro was still open.
import { useEffect, useState } from 'react';
import { hasSimulation } from '../simulatorState.js';

const STORAGE_KEY = 'notry-simulator-intro';

// sessionStorage throws in some embeds (sandboxed iframes, blocked storage): then it just isn't remembered.
function readFlag() {
  try {
    return window.sessionStorage.getItem(STORAGE_KEY) === 'open';
  } catch {
    return false;
  }
}

function writeFlag(open) {
  try {
    if (open) window.sessionStorage.setItem(STORAGE_KEY, 'open');
    else window.sessionStorage.removeItem(STORAGE_KEY);
  } catch {
    // Not remembered: a reload on the intro will go to the plan, with the budget kept.
  }
}

/**
 * Returns `[introOpen, closeIntro]`. Open when the URL has no simulation yet (first visit) or this
 * tab was on the intro before a reload. A shared link opens in a new tab, without the flag: plan.
 */
export function useIntroOpen() {
  const [open, setOpen] = useState(() => !hasSimulation(window.location.search) || readFlag());

  useEffect(() => writeFlag(open), [open]);

  return [open, () => setOpen(false)];
}
