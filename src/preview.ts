import { loadFonts } from './fonts';
import type { Lang } from './i18n';
import { renderFrame } from './render/renderFrame';
import { END_CARD, generateTimeline, type PresetId } from './timeline';

/**
 * Live “GIF” previews of the ready-made replies: the real renderer plays each scenario sped up
 * in a small canvas. No assets to ship, always in the page language, and exactly what the video shows.
 * Loaded lazily when the Ready-made tab opens.
 *
 * Kept cheap for old phones: a GIF-like frame rate, only cards on screen are drawn,
 * and if frames turn out slow the rate drops further.
 */
const LOOP_SECONDS = 7;
/** Frame rates to step down through when drawing is slow. */
const FPS_STEPS = [12, 8, 5];
/** Average draw time of one preview frame, ms, above which we step down. */
const SLOW_MS = 8;
const SEED = 7;

export function startPreviews(items: { canvas: HTMLCanvasElement; preset: PresetId }[], lang: Lang): () => void {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const previews = items.map(({ canvas, preset }) => {
    const tl = generateTimeline({ text: '', lang, mode: 'drafts', seed: SEED, preset });
    const size = Math.round(canvas.clientWidth * Math.min(devicePixelRatio || 1, 2)) || 240;
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext('2d')!;
    // Loop the action, without the end card.
    const span = tl.duration - END_CARD;
    return { canvas, tl, ctx, size, span, speed: Math.max(1.5, span / LOOP_SECONDS), visible: false };
  });
  const drawOne = (p: (typeof previews)[number], wall: number) => {
    const t = reduced ? p.span * 0.4 : ((wall / 1000) * p.speed) % p.span;
    renderFrame(p.ctx, p.tl, t, { width: p.size, height: p.size, watermark: '' });
  };

  let raf = 0;
  let stopped = false;
  let last = -Infinity;
  let fpsStep = 0;
  /** Smoothed draw time per preview, ms. */
  let avgMs = 0;
  let samples = 0;

  // Only cards on screen are animated (on a small phone the second row is often below the fold).
  const io = new IntersectionObserver((entries) => {
    for (const e of entries) {
      const p = previews.find((x) => x.canvas === e.target);
      if (!p) continue;
      p.visible = e.isIntersecting;
      if (p.visible && !stopped) drawOne(p, performance.now()); // no blank card while waiting for a tick
    }
  });

  void loadFonts().finally(() => {
    if (stopped) return;
    if (reduced) {
      for (const p of previews) drawOne(p, 0);
      return;
    }
    for (const p of previews) io.observe(p.canvas);
    const tick = (now: number) => {
      if (stopped) return;
      // Paused under the result sheet: the encoder needs the CPU more.
      const busy = document.documentElement.classList.contains('modal-open');
      if (!busy && now - last >= 1000 / FPS_STEPS[fpsStep]!) {
        last = now;
        const shown = previews.filter((p) => p.visible);
        if (shown.length) {
          const t0 = performance.now();
          for (const p of shown) drawOne(p, now);
          const per = (performance.now() - t0) / shown.length;
          avgMs = samples++ ? avgMs * 0.8 + per * 0.2 : per;
          if (samples >= 10 && avgMs > SLOW_MS && fpsStep < FPS_STEPS.length - 1) {
            fpsStep++;
            samples = 0; // judge the new rate afresh
          }
        }
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
  });
  return () => {
    stopped = true;
    cancelAnimationFrame(raf);
    io.disconnect();
  };
}
