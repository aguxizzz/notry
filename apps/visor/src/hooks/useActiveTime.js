// Wires the active-time counter (activeTime.js) to the browser: interaction and
// visibility events feed it, and what it accumulates goes out as `active_time`
// events for the stage on screen. Mounted by useStageNavigation.
import { useEffect, useRef } from 'react';
import { trackActiveTime } from '../analytics.js';
import { FLUSH_INTERVAL_MS, createActiveTimer } from '../activeTime.js';

// pointermove too: moving the mouse over the panorama (hovering lots) is attention.
const INTERACTION_EVENTS = ['pointerdown', 'pointermove', 'wheel', 'keydown', 'touchstart'];
// Capture phase: the panorama and the 3D map stop some events before they bubble up.
const LISTENER_OPTIONS = { capture: true, passive: true };

export function useActiveTime(stageId) {
  const timerRef = useRef(null);
  const stageRef = useRef(stageId);

  useEffect(() => {
    const timer = createActiveTimer(Date.now());
    timerRef.current = timer;
    // The visor can open in a background tab (middle click on a link).
    timer.setVisible(document.visibilityState === 'visible', Date.now());

    // Before the stage is known nothing is taken, so that time goes to the first stage.
    const flush = () => {
      if (stageRef.current) trackActiveTime(stageRef.current, timer.take(Date.now()));
    };
    const onInteract = () => timer.interact(Date.now());
    // Hiding the tab is the last reliable moment on phones (beforeunload rarely fires on iOS).
    const onVisibility = () => {
      const visible = document.visibilityState === 'visible';
      timer.setVisible(visible, Date.now());
      if (!visible) flush();
    };
    const onPageHide = () => {
      timer.setVisible(false, Date.now());
      flush();
    };
    // Back from the back-forward cache: same page and listeners, start counting again.
    const onPageShow = (e) => {
      if (e.persisted) timer.setVisible(true, Date.now());
    };

    INTERACTION_EVENTS.forEach((type) => window.addEventListener(type, onInteract, LISTENER_OPTIONS));
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', onPageHide);
    window.addEventListener('pageshow', onPageShow);
    // Backup in case the send on hide gets lost; each send carries only its delta.
    const interval = setInterval(flush, FLUSH_INTERVAL_MS);

    return () => {
      INTERACTION_EVENTS.forEach((type) => window.removeEventListener(type, onInteract, LISTENER_OPTIONS));
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', onPageHide);
      window.removeEventListener('pageshow', onPageShow);
      clearInterval(interval);
    };
  }, []);

  // When the stage changes, its time goes out before the next one starts counting,
  // so every send belongs to a single stage (loteo_id = the stage).
  useEffect(() => {
    stageRef.current = stageId;
    return () => {
      const timer = timerRef.current;
      if (timer && stageId) trackActiveTime(stageId, timer.take(Date.now()));
    };
  }, [stageId]);
}
