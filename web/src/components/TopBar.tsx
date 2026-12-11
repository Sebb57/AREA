import type { ReactNode } from "react";
import { Link } from "react-router";
import "./TopBar.css";

type TopBarProps = {
  children?: ReactNode;
};

export default function TopBar({ children }: TopBarProps) {
  return (
    <header className="topbar">
      <div className="topbar__start">
        <Link to="/" className="topbar__brand">
          AREA
        </Link>
      </div>

      <div className="topbar__end">{children}</div>
    </header>
  );
}
