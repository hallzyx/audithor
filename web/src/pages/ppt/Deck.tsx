import { useCallback, useEffect, useLayoutEffect, useRef, useState, type MouseEvent } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Icon, Sprite } from '../../components/Icon';
import { SLIDES, DECK_TITLE } from './slides';
import { SlideVisual } from './Visuals';
import './deck.css';

const N = SLIDES.length;
const TOTAL_SECONDS = SLIDES.reduce((s, x) => s + x.notes.seconds, 0);
const IDLE_MS = 2500;

/** 1-based slide number from `#n`; 0 when absent or invalid. */
function slideFromHash(hash: string): number {
  const n = Number.parseInt(hash.replace(/^#/, ''), 10);
  return Number.isFinite(n) ? Math.min(Math.max(n, 1), N) : 0;
}

function useViewport() {
  const read = () => ({ w: window.innerWidth, h: window.innerHeight });
  const [vp, setVp] = useState(read);
  useEffect(() => {
    const on = () => setVp(read());
    window.addEventListener('resize', on);
    return () => window.removeEventListener('resize', on);
  }, []);
  return vp;
}

/** Pitch deck at `/ppt`: 16:9 scaled stage, keyboard/click navigation, speaker notes (N or `?notes=1`). */
export function Deck() {
  const { hash, search } = useLocation();
  const navigate = useNavigate();
  const index = (slideFromHash(hash) || 1) - 1;
  const slide = SLIDES[index];
  const [notes, setNotes] = useState(() => new URLSearchParams(search).get('notes') === '1');
  const [full, setFull] = useState(false);
  const [idle, setIdle] = useState(false);
  const idleTimer = useRef<number | undefined>(undefined);

  // Stage: 16:9 canvas of 1920x1080, scaled to fit the viewport. On portrait phones the canvas
  // turns into a 1080-wide column as tall as the screen allows (slides restack via .is-portrait).
  const vp = useViewport();
  const portrait = vp.w / vp.h < 0.9;
  const W = portrait ? 1080 : 1920;
  const H = portrait ? Math.max(1600, Math.min(2400, Math.round((1080 * vp.h) / vp.w))) : 1080;
  const scale = Math.min(vp.w / W, vp.h / H);

  const go = useCallback(
    (i: number) => {
      const next = Math.min(Math.max(i, 0), N - 1);
      navigate({ search, hash: `#${next + 1}` }, { replace: true });
    },
    [navigate, search],
  );

  const toggleFull = useCallback(() => {
    if (document.fullscreenElement) document.exitFullscreen().catch(() => undefined);
    else document.documentElement.requestFullscreen?.().catch(() => undefined);
  }, []);

  // Body mode and document title (restored when leaving the deck).
  useLayoutEffect(() => {
    const prev = { cls: document.body.className, page: document.body.dataset.page, title: document.title };
    document.body.className = 'aud-body ppt-body';
    document.body.dataset.page = 'ppt';
    return () => {
      document.body.className = prev.cls;
      if (prev.page) document.body.dataset.page = prev.page;
      document.title = prev.title;
    };
  }, []);
  useEffect(() => {
    document.title = `${index + 1}/${N} · ${slide.title} · ${DECK_TITLE}`;
  }, [index, slide.title]);

  useEffect(() => {
    const on = () => setFull(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', on);
    return () => document.removeEventListener('fullscreenchange', on);
  }, []);

  // Keyboard navigation.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const el = e.target instanceof Element ? e.target : null;
      if (el?.closest('input, textarea, select, [contenteditable="true"]')) return;
      // Space/Enter on a focused button activate that button instead of navigating.
      if ((e.key === ' ' || e.key === 'Enter') && el?.closest('button, a')) return;
      let handled = true;
      switch (e.key) {
        case 'ArrowRight':
        case 'ArrowDown':
        case 'PageDown':
          go(index + 1);
          break;
        case ' ':
          go(e.shiftKey ? index - 1 : index + 1);
          break;
        case 'ArrowLeft':
        case 'ArrowUp':
        case 'PageUp':
          go(index - 1);
          break;
        case 'Home':
          go(0);
          break;
        case 'End':
          go(N - 1);
          break;
        case 'f':
        case 'F':
          toggleFull();
          break;
        case 'n':
        case 'N':
          setNotes((v) => !v);
          break;
        case 'Escape':
          if (notes) setNotes(false);
          else handled = false;
          break;
        default:
          handled = false;
      }
      if (handled) e.preventDefault();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [go, index, notes, toggleFull]);

  // The control bar fades out when the pointer rests (clean recording); keys do not wake it.
  const wake = useCallback(() => {
    setIdle(false);
    window.clearTimeout(idleTimer.current);
    idleTimer.current = window.setTimeout(() => setIdle(true), IDLE_MS);
  }, []);
  useEffect(() => {
    wake();
    return () => window.clearTimeout(idleTimer.current);
  }, [wake]);

  // Click/tap zones: left third goes back, the rest advances.
  const onStageClick = (e: MouseEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button, a, [data-ppt-panel]')) return;
    const r = e.currentTarget.getBoundingClientRect();
    go(e.clientX - r.left < r.width / 3 ? index - 1 : index + 1);
  };

  const next = SLIDES[index + 1];

  return (
    <div className={`ppt${idle ? ' is-idle' : ''}${notes ? ' has-notes' : ''}`} onPointerMove={wake} onPointerDown={wake}>
      <Sprite />
      <div className="ppt-progress" aria-hidden="true">
        <span style={{ width: `${((index + 1) / N) * 100}%` }} />
      </div>

      <main className="ppt-stage" onClick={onStageClick} aria-roledescription="slide deck" aria-label="Audithor pitch">
        <div
          className={`ppt-canvas${portrait ? ' is-portrait' : ''}`}
          style={{ width: W, height: H, transform: `translate(-50%, -50%) scale(${scale})` }}
        >
          <section
            key={slide.id}
            className={`ppt-slide ppt-slide--${slide.visual}`}
            aria-roledescription="slide"
            aria-label={`${index + 1} of ${N}`}
          >
            <header className="ppt-head">
              <p className="ppt-eyebrow">{slide.eyebrow}</p>
              <h1 className="ppt-title">{slide.title}</h1>
              {slide.lead && <p className="ppt-lead">{slide.lead}</p>}
            </header>
            <div className="ppt-visual">
              <SlideVisual visual={slide.visual} />
            </div>
          </section>
        </div>
      </main>

      <p className="aud-visually-hidden" role="status" aria-live="polite" aria-atomic="true">
        {`Slide ${index + 1} of ${N}: ${slide.title}`}
      </p>

      {notes && (
        <aside className="ppt-notes" data-ppt-panel aria-label="Speaker notes">
          <div className="ppt-notes__head">
            <span className="ppt-notes__tag">Notes</span>
            <span>
              Slide {index + 1} / {N} · ~{slide.notes.seconds} s
            </span>
            <span className="ppt-notes__muted">deck ~{TOTAL_SECONDS} s</span>
            <button type="button" className="ppt-btn ppt-btn--sm" onClick={() => setNotes(false)} aria-label="Close speaker notes">
              Close
            </button>
          </div>
          <p className="ppt-notes__script">{slide.notes.script}</p>
          <p className="ppt-notes__next">{next ? `Next: ${next.title}` : 'Next: play the demo video'}</p>
        </aside>
      )}

      <nav className="ppt-bar" aria-label="Slide controls">
        <button type="button" className="ppt-btn" onClick={() => go(index - 1)} disabled={index === 0} aria-label="Previous slide">
          <span aria-hidden="true">←</span>
          <span className="ppt-btn__txt">Prev</span>
        </button>
        <span className="ppt-count" aria-hidden="true">
          {index + 1} / {N}
        </span>
        <button type="button" className="ppt-btn" onClick={() => go(index + 1)} disabled={index === N - 1} aria-label="Next slide">
          <span className="ppt-btn__txt">Next</span>
          <span aria-hidden="true">→</span>
        </button>
        <span className="ppt-bar__sep" aria-hidden="true" />
        <button type="button" className="ppt-btn" onClick={() => setNotes((v) => !v)} aria-pressed={notes} aria-keyshortcuts="N">
          <Icon name="cuervo" className="aud-icon ppt-btn__icon" />
          Notes
        </button>
        <button type="button" className="ppt-btn" onClick={toggleFull} aria-pressed={full} aria-keyshortcuts="F" aria-label="Fullscreen">
          <svg className="ppt-btn__icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
            <path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5" fill="none" stroke="currentColor" strokeWidth="2" />
          </svg>
          <span className="ppt-btn__txt">Fullscreen</span>
        </button>
        <span className="ppt-keys" aria-hidden="true">← → Space · N notes · F fullscreen</span>
      </nav>
    </div>
  );
}
