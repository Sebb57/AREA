import { useMemo, useState, type DragEvent } from "react";
import { CATALOG, SERVICES } from "../catalog";
import type { CatalogItem, StepKind } from "../types";

export const DRAG_MIME = "application/area-step";

const TABS: { kind: StepKind; label: string; full: string }[] = [
  { kind: "trigger",   label: "Déclencheurs", full: "Un seul déclencheur par workflow." },
  { kind: "reaction",  label: "Réactions",    full: "" },
  { kind: "condition", label: "Logique",      full: "Une seule condition par workflow." },
];

type LibraryProps = {
  onAdd: (item: CatalogItem) => void;
  disabledKinds: StepKind[];
};

export function Library({ onAdd, disabledKinds }: LibraryProps) {
  const [tab, setTab] = useState<StepKind>("trigger");
  const [query, setQuery] = useState("");

  const items = useMemo(() => {
    const q = query.trim().toLowerCase();
    return CATALOG.filter(
      (i) =>
        i.kind === tab &&
        (q === "" ||
          i.label.toLowerCase().includes(q) ||
          SERVICES[i.service].name.toLowerCase().includes(q)),
    );
  }, [tab, query]);

  const disabled = disabledKinds.includes(tab);
  const currentTab = TABS.find((t) => t.kind === tab)!;

  function handleDragStart(event: DragEvent, item: CatalogItem) {
    event.dataTransfer.setData(DRAG_MIME, item.id);
    event.dataTransfer.setData("text/plain", item.label);
    event.dataTransfer.effectAllowed = "move";
  }

  return (
    <aside className="wf-panel wf-library" aria-label="Bibliothèque">
      <h2 className="wf-panel__title">Bibliothèque</h2>

      <input
        className="wf-input"
        type="search"
        placeholder="Rechercher…"
        aria-label="Rechercher un composant"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />

      <div className="wf-tabs" role="tablist" aria-label="Catégorie">
        {TABS.map((t) => (
          <button
            key={t.kind}
            type="button"
            role="tab"
            aria-selected={tab === t.kind}
            className={tab === t.kind ? "wf-tab wf-tab--active" : "wf-tab"}
            onClick={() => setTab(t.kind)}
          >
            {t.label}
          </button>
        ))}
      </div>

      {disabled && <p className="wf-hint">{currentTab.full}</p>}

      <ul className="wf-library__list">
        {items.map((item) => {
          const s = SERVICES[item.service];
          return (
            <li key={item.id}>
              <button
                type="button"
                className="wf-item"
                draggable={!disabled}
                disabled={disabled}
                onDragStart={(e) => handleDragStart(e, item)}
                onClick={() => onAdd(item)}
                title="Glisser sur le canvas, ou cliquer pour ajouter"
              >
                <span className="wf-badge" style={{ background: s.bg, color: s.fg }} aria-hidden="true">
                  {s.letter}
                </span>
                <span className="wf-item__text">
                  <span className="wf-item__label">{item.label}</span>
                  <span className="wf-item__service">{s.name}</span>
                </span>
                <span className="wf-item__grip" aria-hidden="true">⋮⋮</span>
              </button>
            </li>
          );
        })}
        {items.length === 0 && <li className="wf-hint">Aucun résultat.</li>}
      </ul>
    </aside>
  );
}