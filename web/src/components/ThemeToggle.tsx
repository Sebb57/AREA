import { useState } from "react";
import { applyTheme, getTheme, type Theme } from "../lib/theme";
import "./ThemeToggle.css";

export default function ThemeToggle() {
  const [theme, setTheme] = useState(getTheme);

  const choose = (next: Theme) => {
    applyTheme(next);
    setTheme(next);
  };

  return (
    <div className="theme-toggle" role="group" aria-label="Theme">
      <button
        type="button"
        className="theme-toggle__option"
        aria-label="Light theme"
        aria-pressed={theme === "light"}
        onClick={() => choose("light")}
      >
        <SunIcon />
      </button>
      <button
        type="button"
        className="theme-toggle__option"
        aria-label="Dark theme"
        aria-pressed={theme === "dark"}
        onClick={() => choose("dark")}
      >
        <MoonIcon />
      </button>
    </div>
  );
}

function SunIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
    </svg>
  );
}

function MoonIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" />
    </svg>
  );
}
