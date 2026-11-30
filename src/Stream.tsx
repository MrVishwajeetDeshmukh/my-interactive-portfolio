import { useEffect, useRef, type ReactNode } from "react";

// Background for the intro: messages move left to right along lanes, swerve
// around the cursor, and a fast cursor sends a burst. The readout is
// labelled as simulated, so nobody mistakes it for production numbers.

type Msg = { x: number; y: number; vy: number; lane: number; speed: number; hot: boolean };

const LANES = 11;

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
    let msgs: Msg[] = [];
    let delivered = 0;
    let visible = true;
    let raf = 0;
    let last = performance.now();
    const mouse = { x: -999, y: -999, v: 0 };
    let ink = "#1a1915";
    let signal = "#d9441a";
    let rule = "#d3cdbd";

    const readColors = () => {
      const cs = getComputedStyle(document.documentElement);
      ink = cs.getPropertyValue("--ink").trim() || ink;
      signal = cs.getPropertyValue("--signal").trim() || signal;
      rule = cs.getPropertyValue("--rule").trim() || rule;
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

    const laneY = (lane: number) => 18 + lane * ((h - 36) / (LANES - 1));

    const spawn = (x = -12) => {
      const lane = Math.floor(Math.random() * LANES);
      msgs.push({ x, y: laneY(lane), vy: 0, lane, speed: 60 + Math.random() * 90, hot: Math.random() < 0.07 });
    };

    const draw = () => {
      g.clearRect(0, 0, w, h);
      g.strokeStyle = rule;
      g.lineWidth = 1;
      g.globalAlpha = 0.6;
      for (let i = 0; i < LANES; i++) {
        const y = Math.round(laneY(i)) + 0.5;
        g.beginPath();
        g.moveTo(0, y);
        g.lineTo(w, y);
        g.stroke();
      }
      for (const m of msgs) {
        g.globalAlpha = m.hot ? 0.95 : 0.4;
        g.fillStyle = m.hot ? signal : ink;
        g.fillRect(m.x, m.y - 1.5, m.hot ? 14 : 8, 3);
      }
      g.globalAlpha = 1;
    };

    const step = (t: number) => {
      const dt = Math.min(0.05, (t - last) / 1000);
      last = t;
      const rate = 12 + mouse.v * 1.4;
      mouse.v *= 0.9;
      if (Math.random() < rate * dt) spawn();

      for (const m of msgs) {
        const base = laneY(m.lane);
        const dx = m.x - mouse.x;
        const dy = m.y - mouse.y;
        const d = Math.hypot(dx, dy);
        if (d < 100) m.vy += (dy / (d || 1)) * (100 - d) * 0.9 * dt * 60;
        m.vy += (base - m.y) * 4 * dt;
        m.vy *= 0.86;
        m.y += m.vy * dt * 10;
        m.x += m.speed * dt;
      }
      const before = msgs.length;
      msgs = msgs.filter((m) => m.x < w + 20);
      delivered += before - msgs.length;

      draw();
      if (delRef.current) delRef.current.textContent = delivered.toLocaleString("en-IN");
      if (flyRef.current) flyRef.current.textContent = String(msgs.length);
      if (p99Ref.current && Math.random() < dt * 3) {
        p99Ref.current.textContent = String(Math.round(30 + msgs.length / 5 + Math.random() * 6));
      }
      if (visible) raf = requestAnimationFrame(step);
    };

    readColors();
    resize();
    for (let i = 0; i < 46; i++) spawn(Math.random() * w);

    const onMove = (e: PointerEvent) => {
      const r = canvas.getBoundingClientRect();
      const nx = e.clientX - r.left;
      const ny = e.clientY - r.top;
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

    // Theme can change from the toggle (data-theme) or the OS setting.
    const mo = new MutationObserver(() => {
      readColors();
      if (reduce) draw();
    });
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const onScheme = () => {
      readColors();
      if (reduce) draw();
    };
    mq.addEventListener("change", onScheme);

    let io: IntersectionObserver | undefined;
    if (reduce) {
      draw();
    } else {
      host.addEventListener("pointermove", onMove);
      host.addEventListener("pointerleave", onLeave);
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
      mq.removeEventListener("change", onScheme);
      host.removeEventListener("pointermove", onMove);
      host.removeEventListener("pointerleave", onLeave);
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
