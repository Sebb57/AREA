import { useEffect, useId, useRef, useState } from "react";
import Button from "../../../components/Button";
import { authClient } from "../../../lib/auth-client";
import "./ProfileMenu.css";

function getInitials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0].toUpperCase())
    .join("");
}

export default function ProfileMenu() {
  const { data: session } = authClient.useSession();
  const [isOpen, setIsOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelId = useId();

  useEffect(() => {
    if (!isOpen) return;

    const handlePointerDown = (e: PointerEvent) => {
      if (!menuRef.current?.contains(e.target as Node)) setIsOpen(false);
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setIsOpen(false);
      buttonRef.current?.focus();
    };

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen]);

  const user = session?.user;
  if (!user) return null;

  return (
    <div className="profile-menu" ref={menuRef}>
      <button
        ref={buttonRef}
        type="button"
        className="profile-menu__button"
        aria-label="Profile"
        aria-expanded={isOpen}
        aria-controls={panelId}
        onClick={() => setIsOpen((open) => !open)}
      >
        {getInitials(user.name)}
      </button>

      {isOpen && (
        <div id={panelId} className="profile-menu__panel">
          <p className="profile-menu__name">{user.username ?? user.name}</p>
          <Button
            variant="secondary"
            className="profile-menu__logout"
            onClick={() => authClient.signOut()}
          >
            Log out
          </Button>
        </div>
      )}
    </div>
  );
}
