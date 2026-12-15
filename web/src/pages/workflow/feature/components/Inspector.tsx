import { useId, useState } from "react";
import type { Node } from "@xyflow/react";
import { CATALOG, SERVICES } from "../catalog";
import type { StepData } from "../types";

export type AvailableData = { ref: string; label: string; keys: string[] };

type InspectorProps = {
  node: Node<StepData> | undefined;
  available: AvailableData[];
  onChange: (key: string, value: string) => void;
  onDelete: () => void;
};

const KIND_LABEL = { trigger: "Déclencheur", reaction: "Réaction", condition: "Condition" };

export function Inspector({ node, available, onChange, onDelete }: InspectorProps) {
  const baseId = useId();
  const [focusedKey, setFocusedKey] = useState<string | null>(null);

  if (!node) {
    return (
      <aside className="wf-panel wf-inspector" aria-label="Réglages de l’étape">
        <h2 className="wf-panel__title">Réglages</h2>
        <p className="wf-hint">Sélectionnez une étape pour la configurer.</p>
      </aside>
    );
  }

  const item = CATALOG.find((i) => i.id === node.data.catalogId)!;
  const s = SERVICES[node.data.service];

  function insert(ref: string, key: string) {
    const target = focusedKey ?? item.params.find((p) => p.type !== "select")?.key;
    if (!target) return;
    const current = node!.data.params[target] ?? "";
    onChange(target, `${current}{{ ${ref}.${key} }}`);
  }

  return (
    <aside className="wf-panel wf-inspector" aria-label="Réglages de l’étape">
      <div className="wf-inspector__head">
        <span className="wf-badge wf-badge--lg" style={{ background: s.bg, color: s.fg }} aria-hidden="true">
          {s.letter}
        </span>
        <div>
          <h2 className="wf-panel__title">{item.label}</h2>
          <p className="wf-hint">{s.name} · {KIND_LABEL[item.kind]}</p>
        </div>
      </div>

      <p className="wf-inspector__desc">{item.description}</p>

      {item.params.map((field) => {
        const id = `${baseId}-${field.key}`;
        const value = node.data.params[field.key] ?? "";
        const missing = field.required && value.trim() === "";
        const common = {
          id,
          className: "wf-input wf-field__input",
          value,
          "aria-invalid": missing || undefined,
          onFocus: () => setFocusedKey(field.key),
        };
        return (
          <div key={field.key} className="wf-field">
            <label htmlFor={id} className="wf-field__label">
              {field.label} {field.required && <span aria-hidden="true">*</span>}
            </label>
            {field.type === "textarea" ? (
              <textarea {...common} rows={4} placeholder={field.placeholder}
                onChange={(e) => onChange(field.key, e.target.value)} />
            ) : field.type === "select" ? (
              <select {...common} onChange={(e) => onChange(field.key, e.target.value)}>
                <option value="">Choisir…</option>
                {field.options?.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
            ) : (
              <input {...common} type="text" placeholder={field.placeholder}
                onChange={(e) => onChange(field.key, e.target.value)} />
            )}
          </div>
        );
      })}

      {available.length > 0 && (
        <div className="wf-data">
          <h3 className="wf-field__label">Données disponibles</h3>
          <p className="wf-hint">Cliquez pour insérer dans le champ actif.</p>
          {available.map((src) => (
            <div key={src.ref} className="wf-data__group">
              <span className="wf-hint">{src.label}</span>
              <div className="wf-data__chips">
                {src.keys.map((k) => (
                  <button key={k} type="button" className="wf-chip" onClick={() => insert(src.ref, k)}>
                    {src.ref}.{k}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      <button type="button" className="wf-delete" onClick={onDelete}>
        Supprimer l’étape
      </button>
    </aside>
  );
}
