import { useEffect, useRef, type ReactNode } from "react";

// Background for the intro. It's always "simulated message traffic" feeding
// the delivered / in-flight / p99 readout, but each theme draws it its own way:
//
//   lanes    Paper, Ink   messages slide along horizontal lanes
//   orbs     Modern       glowing dots drift along soft waves
//   grid     Swiss        squares step cell to cell on a dot grid
//   blocks   Brutalist    big slabs with hard shadows on thick lanes
//   rain     Terminal     hex message ids fall down columns
//   stars    Web 1.0      pixel starfield with flying envelopes
//   bubbles  Funky        pastel bubbles float up and wobble
//
// Every mode reacts to the cursor, pauses off screen, and draws one still
// frame for people who prefer reduced motion.

type Mode = "lanes" | "orbs" | "grid" | "blocks" | "rain" | "stars" | "bubbles";

const MODE_BY_THEME: Record<string, Mode> = {
  modern: "orbs",
  swiss: "grid",
  brutalist: "blocks",
  terminal: "rain",
  web1: "stars",
  funky: "bubbles",
};

const currentMode = (): Mode => MODE_BY_THEME[document.documentElement.dataset.theme ?? ""] ?? "lanes";

type P = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  base: number; // lane y, column x, or wave centre, depending on mode
  size: number;
  hot: boolean;
  phase: number;
  text?: string;
  hue?: string;
};

const PASTELS = ["#ffd23f", "#7cf0d0", "#ffb3d9", "#b9a6ff", "#ff8fa3"];
const HEX = "0123456789abcdef";
const hexId = () => Array.from({ length: 6 }, () => HEX[(Math.random() * 16) | 0]).join("");

export default function Stream({ children }: { children: ReactNode }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const delRef = useRef<HTMLElement>(null);
  const flyRef = useRef<HTMLElement>(null);
  const p99Ref = useRef<HTMLElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current!;
    const host = canvas.parentElement!;
    const g = canvas.getContext("2d");
    if (!g) return;

    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let w = 0;
    let h = 0;
    let ps: P[] = [];
    let delivered = 0;
    let visible = true;
    let raf = 0;
    let last = performance.now();
    let clock = 0;
    let gridTick = 0;
    let mode: Mode = currentMode();
    const mouse = { x: -999, y: -999, v: 0 };
    const col = { ink: "#1a1915", signal: "#d9441a", rule: "#d3cdbd", paper: "#f2efe6" };

    const readColors = () => {
      const cs = getComputedStyle(document.documentElement);
      col.ink = cs.getPropertyValue("--ink").trim() || col.ink;
      col.signal = cs.getPropertyValue("--signal").trim() || col.signal;
      col.rule = cs.getPropertyValue("--rule").trim() || col.rule;
      col.paper = cs.getPropertyValue("--paper").trim() || col.paper;
    };

    const resize = () => {
      const r = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = r.width;
      h = r.height;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    // ---------- per-mode geometry ----------
    const LANES: Record<Mode, number> = { lanes: 11, orbs: 7, grid: 0, blocks: 5, rain: 0, stars: 0, bubbles: 0 };
    const laneY = (i: number, n: number) => 18 + i * ((h - 36) / Math.max(1, n - 1));
    const CELL = 28;
    const RAIN_COL = 18;

    // ---------- spawning ----------
    const spawn = (seed = false) => {
      const r = Math.random;
      switch (mode) {
        case "lanes": {
          const lane = (r() * LANES.lanes) | 0;
          const y = laneY(lane, LANES.lanes);
          ps.push({ x: seed ? r() * w : -12, y, vx: 60 + r() * 90, vy: 0, base: y, size: 8, hot: r() < 0.07, phase: 0 });
          break;
        }
        case "orbs": {
          const lane = (r() * LANES.orbs) | 0;
          const y = laneY(lane, LANES.orbs);
          ps.push({ x: seed ? r() * w : -10, y, vx: 40 + r() * 60, vy: y, base: y, size: 1.5 + r() * 2.5, hot: r() < 0.25, phase: r() * 6.28 });
          break;
        }
        case "grid": {
          const rows = Math.max(1, Math.floor(h / CELL));
          const row = (r() * rows) | 0;
          const y = row * CELL + CELL / 2;
          ps.push({ x: seed ? Math.floor((r() * w) / CELL) * CELL : -CELL, y, vx: 1 + ((r() * 3) | 0), vy: 0, base: y, size: CELL - 8, hot: r() < 0.12, phase: 0 });
          break;
        }
        case "blocks": {
          const lane = (r() * LANES.blocks) | 0;
          const y = laneY(lane, LANES.blocks);
          ps.push({ x: seed ? r() * w : -90, y, vx: 50 + r() * 70, vy: 0, base: y, size: 34 + r() * 60, hot: r() < 0.18, phase: 0 });
          break;
        }
        case "rain": {
          const cols = Math.max(1, Math.floor(w / RAIN_COL));
          const c = (r() * cols) | 0;
          ps.push({ x: c * RAIN_COL + 4, y: seed ? r() * h : -60, vx: 0, vy: 50 + r() * 90, base: c * RAIN_COL + 4, size: 6 + ((r() * 6) | 0), hot: r() < 0.08, phase: 0, text: hexId() });
          break;
        }
        case "stars": {
          const depth = r();
          ps.push({ x: seed ? r() * w : -4, y: r() * h, vx: 30 + depth * 220, vy: 0, base: 0, size: depth < 0.6 ? 1 : depth < 0.9 ? 2 : 3, hot: r() < 0.04, phase: r() * 6.28 });
          break;
        }
        case "bubbles": {
          ps.push({ x: r() * w, y: seed ? r() * h : h + 30, vx: 0, vy: -(25 + r() * 45), base: 0, size: 10 + r() * 26, hot: false, phase: r() * 6.28, hue: PASTELS[(r() * PASTELS.length) | 0] });
          break;
        }
      }
    };

    const seedCount: Record<Mode, number> = { lanes: 46, orbs: 60, grid: 40, blocks: 14, rain: 70, stars: 140, bubbles: 34 };
    const baseRate: Record<Mode, number> = { lanes: 12, orbs: 14, grid: 6, blocks: 3, rain: 22, stars: 30, bubbles: 4 };

    const reset = () => {
      ps = [];
      for (let i = 0; i < seedCount[mode]; i++) spawn(true);
    };

    // ---------- drawing ----------
    const draw = () => {
      g.clearRect(0, 0, w, h);
      g.globalAlpha = 1;
      g.shadowBlur = 0;
      switch (mode) {
        case "lanes": {
          g.strokeStyle = col.rule;
          g.lineWidth = 1;
          g.globalAlpha = 0.6;
          for (let i = 0; i < LANES.lanes; i++) {
            const y = Math.round(laneY(i, LANES.lanes)) + 0.5;
            g.beginPath();
            g.moveTo(0, y);
            g.lineTo(w, y);
            g.stroke();
          }
          for (const p of ps) {
            g.globalAlpha = p.hot ? 0.95 : 0.4;
            g.fillStyle = p.hot ? col.signal : col.ink;
            g.fillRect(p.x, p.y - 1.5, p.hot ? 14 : 8, 3);
          }
          break;
        }
        case "orbs": {
          for (const p of ps) {
            g.globalAlpha = p.hot ? 0.9 : 0.45;
            g.fillStyle = p.hot ? col.signal : col.ink;
            g.shadowColor = p.hot ? col.signal : col.ink;
            g.shadowBlur = p.hot ? 14 : 6;
            g.beginPath();
            g.arc(p.x, p.y, p.size, 0, Math.PI * 2);
            g.fill();
          }
          g.shadowBlur = 0;
          // faint links between close orbs
          g.lineWidth = 1;
          g.strokeStyle = col.signal;
          for (let i = 0; i < ps.length; i++) {
            for (let j = i + 1; j < ps.length; j++) {
              const d = Math.hypot(ps[i].x - ps[j].x, ps[i].y - ps[j].y);
              if (d < 70) {
                g.globalAlpha = (1 - d / 70) * 0.18;
                g.beginPath();
                g.moveTo(ps[i].x, ps[i].y);
                g.lineTo(ps[j].x, ps[j].y);
                g.stroke();
              }
            }
          }
          break;
        }
        case "grid": {
          g.fillStyle = col.rule;
          g.globalAlpha = 0.35;
          for (let x = CELL / 2; x < w; x += CELL) for (let y = CELL / 2; y < h; y += CELL) g.fillRect(x - 1, y - 1, 2, 2);
          for (const p of ps) {
            const near = Math.hypot(p.x + CELL / 2 - mouse.x, p.y - mouse.y) < 90;
            g.globalAlpha = p.hot || near ? 1 : 0.5;
            g.fillStyle = p.hot || near ? col.signal : col.ink;
            g.fillRect(p.x + 4, p.y - p.size / 2, p.size, p.size);
          }
          break;
        }
        case "blocks": {
          g.strokeStyle = col.rule;
          g.lineWidth = 3;
          g.globalAlpha = 0.35;
          for (let i = 0; i < LANES.blocks; i++) {
            const y = laneY(i, LANES.blocks);
            g.beginPath();
            g.moveTo(0, y);
            g.lineTo(w, y);
            g.stroke();
          }
          for (const p of ps) {
            g.globalAlpha = 0.9;
            // black slabs with a hard yellow shadow, so white headline text stays readable
            g.fillStyle = p.hot ? "#000000" : col.signal;
            g.fillRect(p.x + 6, p.y - 9 + 6, p.size, 18);
            g.fillStyle = p.hot ? col.signal : "#000000";
            g.fillRect(p.x, p.y - 9, p.size, 18);
          }
          break;
        }
        case "rain": {
          g.font = `600 13px ${getComputedStyle(document.body).getPropertyValue("--mono") || "monospace"}`;
          g.textBaseline = "top";
          for (const p of ps) {
            const chars = p.text!;
            for (let i = 0; i < chars.length; i++) {
              const head = i === chars.length - 1;
              g.globalAlpha = head ? 1 : 0.15 + (i / chars.length) * 0.5;
              g.fillStyle = p.hot && head ? col.signal : col.ink;
              g.fillText(chars[i], p.x, p.y + i * 14);
            }
          }
          break;
        }
        case "stars": {
          for (const p of ps) {
            const tw = 0.6 + 0.4 * Math.sin(clock * 4 + p.phase);
            g.globalAlpha = tw;
            if (p.hot) {
              g.font = "18px 'Times New Roman', serif";
              g.fillStyle = "#00ffff";
              g.fillText("✉", p.x, p.y);
            } else {
              g.fillStyle = p.size === 3 ? "#ffff66" : "#ffffff";
              g.fillRect(Math.round(p.x), Math.round(p.y), p.size, p.size);
            }
          }
          break;
        }
        case "bubbles": {
          for (const p of ps) {
            const r = p.size * (1 + 0.06 * Math.sin(clock * 3 + p.phase));
            g.globalAlpha = 0.75;
            g.fillStyle = p.hue!;
            g.beginPath();
            g.ellipse(p.x, p.y, r * (1 + 0.05 * Math.sin(clock * 5 + p.phase)), r, 0, 0, Math.PI * 2);
            g.fill();
            g.globalAlpha = 0.9;
            g.lineWidth = 2;
            g.strokeStyle = col.ink;
            g.stroke();
            g.globalAlpha = 0.8;
            g.fillStyle = "#ffffff";
            g.beginPath();
            g.arc(p.x - r * 0.35, p.y - r * 0.35, r * 0.18, 0, Math.PI * 2);
            g.fill();
          }
          break;
        }
      }
      g.globalAlpha = 1;
    };

    // ---------- motion ----------
    const repel = (p: P, radius: number, strength: number, dt: number) => {
      const dx = p.x - mouse.x;
      const dy = p.y - mouse.y;
      const d = Math.hypot(dx, dy);
      if (d < radius && d > 0) {
        const f = (radius - d) * strength * dt;
        return { fx: (dx / d) * f, fy: (dy / d) * f };
      }
      return { fx: 0, fy: 0 };
    };

    const step = (t: number) => {
      const dt = Math.min(0.05, (t - last) / 1000);
      last = t;
      clock += dt;
      const rate = baseRate[mode] * (1 + mouse.v / 25);
      mouse.v *= 0.9;
      if (Math.random() < rate * dt) spawn();

      const before = ps.length;
      switch (mode) {
        case "lanes":
        case "blocks":
          for (const p of ps) {
            const { fy } = repel(p, 100, 54, dt);
            p.vy += fy;
            p.vy += (p.base - p.y) * 4 * dt;
            p.vy *= 0.86;
            p.y += p.vy * dt * 10;
            p.x += p.vx * dt;
          }
          ps = ps.filter((p) => p.x < w + 100);
          break;
        case "orbs":
          for (const p of ps) {
            const { fx, fy } = repel(p, 110, 40, dt);
            p.x += p.vx * dt + fx;
            p.base += fy * 0.5;
            p.base += (p.vy - p.base) * 1.5 * dt; // vy holds the orb's home wave
            p.y = p.base + Math.sin(p.x * 0.012 + p.phase + clock * 0.6) * 18;
          }
          ps = ps.filter((p) => p.x < w + 20);
          break;
        case "grid":
          gridTick += dt;
          if (gridTick > 0.14) {
            gridTick = 0;
            for (const p of ps) p.x += CELL * (Math.random() < 0.5 + p.vx * 0.12 ? 1 : 0);
          }
          ps = ps.filter((p) => p.x < w + CELL);
          break;
        case "rain":
          for (const p of ps) {
            const near = Math.abs(p.x - mouse.x) < 60 && mouse.y > -999;
            p.y += p.vy * dt * (near ? 2.6 : 1);
            if (Math.random() < dt * 3) p.text = p.text!.slice(1) + HEX[(Math.random() * 16) | 0];
          }
          ps = ps.filter((p) => p.y < h + 20);
          break;
        case "stars":
          for (const p of ps) {
            const { fy } = repel(p, 80, 30, dt);
            p.y += fy;
            p.x += p.vx * dt * (1 + mouse.v / 30);
          }
          ps = ps.filter((p) => p.x < w + 20);
          break;
        case "bubbles":
          for (const p of ps) {
            const { fx, fy } = repel(p, 120, 60, dt);
            p.vx = (p.vx + fx) * 0.92;
            p.x += p.vx + Math.sin(clock * 1.5 + p.phase) * 0.4;
            p.y += p.vy * dt + fy;
          }
          ps = ps.filter((p) => p.y > -40);
          break;
      }
      delivered += before - ps.length;

      draw();
      if (delRef.current) delRef.current.textContent = delivered.toLocaleString("en-IN");
      if (flyRef.current) flyRef.current.textContent = String(ps.length);
      if (p99Ref.current && Math.random() < dt * 3) {
        p99Ref.current.textContent = String(Math.round(30 + ps.length / 5 + Math.random() * 6));
      }
      if (visible) raf = requestAnimationFrame(step);
    };

    readColors();
    resize();
    reset();

    const onMove = (e: PointerEvent) => {
      const r = canvas.getBoundingClientRect();
      const nx = e.clientX - r.left;
      const ny = e.clientY - r.top;
      if (ny < -40 || ny > r.height + 40) {
        onLeave();
        return;
      }
      if (mouse.x > -999) mouse.v = Math.min(60, Math.hypot(nx - mouse.x, ny - mouse.y));
      mouse.x = nx;
      mouse.y = ny;
    };
    const onLeave = () => {
      mouse.x = mouse.y = -999;
    };

    const ro = new ResizeObserver(() => {
      resize();
      if (reduce) draw();
    });
    ro.observe(canvas);

    // Theme changes swap colours and, if the theme has its own animation, the mode.
    const onTheme = () => {
      readColors();
      const next = currentMode();
      if (next !== mode) {
        mode = next;
        reset();
      }
      if (reduce) draw();
    };
    const mo = new MutationObserver(onTheme);
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    mq.addEventListener("change", onTheme);

    let io: IntersectionObserver | undefined;
    if (reduce) {
      draw();
    } else {
      window.addEventListener("pointermove", onMove, { passive: true });
      document.addEventListener("pointerleave", onLeave);
      io = new IntersectionObserver(([e]) => {
        const was = visible;
        visible = e.isIntersecting;
        if (visible && !was) {
          last = performance.now();
          raf = requestAnimationFrame(step);
        }
      });
      io.observe(host);
      raf = requestAnimationFrame(step);
    }

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      mo.disconnect();
      io?.disconnect();
      mq.removeEventListener("change", onTheme);
      window.removeEventListener("pointermove", onMove);
      document.removeEventListener("pointerleave", onLeave);
    };
  }, []);

  return (
    <>
      <div className="stream-stage">
        <canvas ref={canvasRef} className="stream" aria-hidden="true" />
        {children}
      </div>
      <p className="stream-readout" aria-hidden="true">
        <span>
          delivered <b ref={delRef}>0</b>
        </span>
        <span>
          in flight <b ref={flyRef}>0</b>
        </span>
        <span>
          p99 <b ref={p99Ref}>34</b> ms
        </span>
        <span className="stream-note">simulated traffic</span>
        <span className="stream-hint">move your cursor through it</span>
      </p>
    </>
  );
}
