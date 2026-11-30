import { useEffect, useRef, useState } from "react";

// Whole-site themes. "light" and "dark" are the original paper and ink looks;
// the rest restyle type, colour and shape. "system" follows the OS setting.
export const THEMES = [
  { id: "system", name: "System", note: "Paper or Ink, from your device", swatch: ["#f2efe6", "#14130f", "#d9441a"] },
  { id: "light", name: "Paper", note: "Editorial, warm and light", swatch: ["#f2efe6", "#1a1915", "#d9441a"] },
  { id: "dark", name: "Ink", note: "Editorial, after dark", swatch: ["#14130f", "#ebe6d8", "#ff6b3d"] },
  { id: "modern", name: "Modern", note: "Rounded, soft, deep navy", swatch: ["#0b1020", "#e6e9f2", "#7aa2ff"] },
  { id: "swiss", name: "Swiss", note: "Grid, Helvetica, one red", swatch: ["#ffffff", "#000000", "#e30613"] },
  { id: "brutalist", name: "Brutalist", note: "Loud type, hard shadows", swatch: ["#4b0a5e", "#ffffff", "#ffe600"] },
  { id: "terminal", name: "Terminal", note: "Green on black, blinking", swatch: ["#050805", "#4cff7a", "#ffcc33"] },
  { id: "web1", name: "Web 1.0", note: "1998 called", swatch: ["#c0c0c0", "#000000", "#0000ee"] },
  { id: "funky", name: "Funky", note: "Pastel blobs, wobbly cards", swatch: ["#fff4e0", "#ff3d81", "#00c2a8"] },
] as const;

type ThemeId = (typeof THEMES)[number]["id"];

function readTheme(): ThemeId {
  const t = document.documentElement.dataset.theme;
  return (THEMES.find((x) => x.id === t)?.id ?? "system") as ThemeId;
}

function applyTheme(id: ThemeId) {
  const root = document.documentElement;
  if (id === "system") delete root.dataset.theme;
  else root.dataset.theme = id;
  try {
    if (id === "system") localStorage.removeItem("theme");
    else localStorage.setItem("theme", id);
  } catch {
    /* storage blocked; the choice just won't persist */
  }
}

export default function ThemePicker() {
  const [theme, setTheme] = useState<ThemeId>(() => readTheme());
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!wrap.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        button.current?.focus();
      }
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    // move focus to the selected option so arrow keys work straight away
    wrap.current?.querySelector<HTMLButtonElement>('[aria-checked="true"]')?.focus();
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const choose = (id: ThemeId) => {
    applyTheme(id);
    setTheme(id);
  };

  const onArrows = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(e.key)) return;
    e.preventDefault();
    const i = THEMES.findIndex((t) => t.id === theme);
    const n = THEMES.length;
    const next =
      e.key === "Home" ? 0 : e.key === "End" ? n - 1 : (i + (e.key === "ArrowDown" ? 1 : -1) + n) % n;
    choose(THEMES[next].id);
    wrap.current?.querySelectorAll<HTMLButtonElement>('[role="radio"]')[next]?.focus();
  };

  const current = THEMES.find((t) => t.id === theme)!;

  return (
    <div className="picker" ref={wrap}>
      <button
        ref={button}
        type="button"
        className="theme"
        aria-haspopup="true"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
      >
        <span className="picker-wheel" aria-hidden="true" />
        Theme<span className="picker-current">: {current.name}</span>
      </button>
      {open && (
        <div className="picker-menu" role="radiogroup" aria-label="Theme" onKeyDown={onArrows}>
          {THEMES.map((t) => (
            <button
              key={t.id}
              type="button"
              role="radio"
              aria-checked={t.id === theme}
              tabIndex={t.id === theme ? 0 : -1}
              className="picker-option"
              onClick={() => choose(t.id)}
            >
              <span className="picker-swatch" aria-hidden="true">
                {t.swatch.map((c) => (
                  <i key={c} style={{ background: c }} />
                ))}
              </span>
              <span className="picker-text">
                <b>{t.name}</b>
                <span>{t.note}</span>
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
