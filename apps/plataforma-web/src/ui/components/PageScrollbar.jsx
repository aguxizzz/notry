// Custom scrollbar: a floating thumb on the right edge that tracks a scroll.
// By default it follows the window (mounted once in App.jsx, the native bar is hidden in index.css);
// with `scrollRef` it follows a scrollable box instead, like the content of the Configuración modal.
import { useEffect, useRef } from 'react';
import './PageScrollbar.css';

// Smallest thumb height in px, so very long pages still give something easy to grab.
const MIN_THUMB = 40;
// How long the bar stays visible after the last scroll before fading out.
const HIDE_DELAY = 1200;

// Window and element scroll expose the same numbers under different names; this hides the difference.
function windowSource() {
  const doc = document.documentElement;
  return {
    eventTarget: window,
    viewport: () => window.innerHeight,
    total: () => doc.scrollHeight,
    position: () => window.scrollY,
    scrollTo: (opts) => window.scrollTo(opts),
    // Views load data after mount and grow, so watch the body size, not only window resize.
    observe: [document.body],
  };
}

function elementSource(el) {
  return {
    eventTarget: el,
    viewport: () => el.clientHeight,
    total: () => el.scrollHeight,
    position: () => el.scrollTop,
    scrollTo: (opts) => el.scrollTo(opts),
    // The box keeps its size while its content grows, so the content has to be watched too.
    // Expects a single wrapper child, which is what changes height.
    observe: [el, el.firstElementChild].filter(Boolean),
  };
}

/**
 * Overlay scrollbar for the window or, with `scrollRef`, for a scrollable element.
 * In element mode it's absolutely positioned: put it next to the scroller inside a
 * `position: relative` parent that has the same height, and hide the scroller's native bar
 * (`scrollbar-width: none`).
 * It's decorative for keyboard/screen-reader users (aria-hidden): the content still
 * scrolls natively with wheel, keys and touch; this only draws and drags.
 */
export default function PageScrollbar({ scrollRef }) {
  const trackRef = useRef(null);
  const thumbRef = useRef(null);
  // Mutable state that changes on every scroll lives in a ref to avoid re-rendering.
  const s = useRef({ thumbH: 0, maxScroll: 0, maxTop: 0, drag: null, hideTimer: 0, raf: 0, src: null });

  useEffect(() => {
    const track = trackRef.current;
    const thumb = thumbRef.current;
    const st = s.current;
    const src = scrollRef ? elementSource(scrollRef.current) : windowSource();
    st.src = src;

    // Recomputes thumb size and position from the current content height and scroll.
    const update = () => {
      st.raf = 0;
      const vh = src.viewport();
      const total = src.total();
      st.maxScroll = total - vh;
      // Nothing to scroll (or just a couple of px of rounding): hide the whole bar.
      track.classList.toggle('page-scrollbar--none', st.maxScroll <= 1);
      if (st.maxScroll <= 1) return;
      st.thumbH = Math.max(MIN_THUMB, (vh * vh) / total);
      st.maxTop = vh - st.thumbH;
      const top = (src.position() / st.maxScroll) * st.maxTop;
      thumb.style.height = `${st.thumbH}px`;
      thumb.style.transform = `translateY(${top}px)`;
    };
    const schedule = () => { if (!st.raf) st.raf = requestAnimationFrame(update); };

    // Shows the bar and restarts the fade-out countdown (unless the user is dragging).
    const wake = () => {
      track.classList.add('page-scrollbar--active');
      clearTimeout(st.hideTimer);
      st.hideTimer = setTimeout(() => {
        if (!st.drag) track.classList.remove('page-scrollbar--active');
      }, HIDE_DELAY);
    };

    const onScroll = () => { schedule(); wake(); };

    const ro = new ResizeObserver(schedule);
    src.observe.forEach(node => ro.observe(node));
    src.eventTarget.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', schedule);
    update();

    return () => {
      ro.disconnect();
      src.eventTarget.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', schedule);
      cancelAnimationFrame(st.raf);
      clearTimeout(st.hideTimer);
    };
  }, [scrollRef]);

  // Dragging the thumb: pointer capture keeps the drag alive even if the cursor leaves the bar.
  const onThumbDown = (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation(); // don't let the track treat it as a click-to-jump
    const st = s.current;
    st.drag = { startY: e.clientY, startScroll: st.src.position() };
    e.currentTarget.setPointerCapture(e.pointerId);
    trackRef.current.classList.add('page-scrollbar--dragging', 'page-scrollbar--active');
  };

  const onThumbMove = (e) => {
    const st = s.current;
    if (!st.drag || st.maxTop <= 0) return;
    // A px moved by the thumb is worth (maxScroll / maxTop) px of content.
    const delta = (e.clientY - st.drag.startY) * (st.maxScroll / st.maxTop);
    st.src.scrollTo({ top: st.drag.startScroll + delta });
  };

  const onThumbUp = (e) => {
    const st = s.current;
    if (!st.drag) return;
    st.drag = null;
    e.currentTarget.releasePointerCapture(e.pointerId);
    trackRef.current.classList.remove('page-scrollbar--dragging');
  };

  // Clicking the empty track centers the thumb on the click, like most native bars.
  // clientY is relative to the window, so subtract the track's own top (0 in window mode).
  const onTrackDown = (e) => {
    const st = s.current;
    if (e.button !== 0 || st.maxTop <= 0) return;
    const y = e.clientY - trackRef.current.getBoundingClientRect().top;
    const top = Math.min(Math.max(y - st.thumbH / 2, 0), st.maxTop);
    st.src.scrollTo({ top: (top / st.maxTop) * st.maxScroll, behavior: 'smooth' });
  };

  return (
    <div
      ref={trackRef}
      className={`page-scrollbar${scrollRef ? ' page-scrollbar--contained' : ''}`}
      aria-hidden="true"
      onPointerDown={onTrackDown}
    >
      <div
        ref={thumbRef}
        className="page-scrollbar__thumb"
        onPointerDown={onThumbDown}
        onPointerMove={onThumbMove}
        onPointerUp={onThumbUp}
        onPointerCancel={onThumbUp}
      />
    </div>
  );
}
