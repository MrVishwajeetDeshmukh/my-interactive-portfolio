import { useEffect, useRef, useState, type ReactNode } from "react";

const prefersReduced = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

// Fires once, the first time the element is mostly on screen.
export function useInView<T extends Element>(threshold = 0.2) {
  const ref = useRef<T>(null);
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || seen) return;
    if (!("IntersectionObserver" in window)) {
      setSeen(true);
      return;
    }
    const io = new IntersectionObserver(
      ([e]) => {
        if (e.isIntersecting) {
          setSeen(true);
          io.disconnect();
        }
      },
      { threshold, rootMargin: "0px 0px -8% 0px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [seen, threshold]);
  return [ref, seen] as const;
}

// Counts the first number in a value ("−30%", "3 years") up from zero once it
// scrolls into view. Values without a number ("Millions") are shown as is.
export function CountUp({ value, go }: { value: string; go: boolean }) {
  const m = value.match(/^(\D*)(\d+)(.*)$/);
  const [n, setN] = useState(0);
  useEffect(() => {
    if (!m || !go) return;
    const to = Number(m[2]);
    if (prefersReduced()) {
      setN(to);
      return;
    }
    const t0 = performance.now();
    let raf = 0;
    const tick = (t: number) => {
      const k = Math.min(1, (t - t0) / 1100);
      setN(Math.round(to * (1 - Math.pow(1 - k, 3))));
      if (k < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [go]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!m) return <>{value}</>;
  return (
    <>
      <span aria-hidden="true">
        {m[1]}
        {go ? n : 0}
        {m[3]}
      </span>
      <span className="sr-only">{value}</span>
    </>
  );
}

// Wraps a block so it slides in the first time it scrolls into view.
export function Reveal({ children, className = "" }: { children: ReactNode; className?: string }) {
  const [ref, seen] = useInView<HTMLDivElement>(0.12);
  return (
    <div ref={ref} className={`reveal${seen ? " in" : ""} ${className}`.trim()}>
      {children}
    </div>
  );
}

// A project's request path, drawn as boxes with packets moving between them.
export function Flow({ nodes, caption }: { nodes: string[]; caption: string }) {
  return (
    <figure className="flow">
      <ol className="flow-path" style={{ ["--n" as string]: nodes.length }}>
        {nodes.map((name, i) => (
          <li key={name} className="flow-node" style={{ ["--i" as string]: i }}>
            <span>{name}</span>
            {i < nodes.length - 1 && <i className="flow-link" aria-hidden="true" />}
          </li>
        ))}
      </ol>
      <figcaption>{caption}</figcaption>
    </figure>
  );
}
