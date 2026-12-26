"use client";
import { useEffect, useRef, useState } from "react";
import { Check, Palette } from "lucide-react";
import { appThemes, type AppTheme } from "@/domain/workspace";

export const themeNames: Record<AppTheme, string> = {
  dark: "Dark",
  light: "Light",
  ember: "Ember",
  lagoon: "Lagoon",
  sand: "Sand",
};

/** The header button that opens the list of themes. */
export default function ThemeMenu({
  theme,
  disabled,
  pick,
}: {
  theme: AppTheme;
  disabled: boolean;
  pick: (theme: AppTheme) => void;
}) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => {
      if (!box.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [open]);
  return (
    <div
      className="theme-menu"
      ref={box}
      onKeyDown={(event) => {
        if (event.key !== "Escape" || !open) return;
        event.stopPropagation();
        setOpen(false);
        box.current?.querySelector("button")?.focus();
      }}
    >
      <button
        className="icon"
        aria-label="Theme"
        aria-haspopup="true"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <Palette />
      </button>
      {open && (
        <div className="theme-list" role="group" aria-label="Theme">
          {appThemes.map((t) => (
            <button
              key={t}
              aria-pressed={t === theme}
              disabled={disabled}
              onClick={() => {
                pick(t);
                setOpen(false);
              }}
            >
              <i className={"theme-swatch " + t} aria-hidden />
              {themeNames[t]}
              {t === theme && <Check size={15} />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
