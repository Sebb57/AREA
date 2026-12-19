import { useId, useState } from "react";
import type { Node } from "@xyflow/react";
import { ConnectionSelect } from "./ConnectionSelect";
import { CATALOG, SERVICES } from "../catalog";
import type { StepData } from "../types";

export type AvailableData = { ref: string; label: string; keys: string[] };

type InspectorProps = {
  node: Node<StepData> | undefined;
  connectionId?: string;
  available: AvailableData[];
  onChange: (key: string, value: string) => void;
  onDelete: () => void;
};

const KIND_LABEL = {
  trigger: "Trigger",
  reaction: "Reaction",
  condition: "Condition",
};

export function Inspector({
  node,
  connectionId,
  available,
  onChange,
  onDelete,
}: InspectorProps) {
  const baseId = useId();
  const [focusedKey, setFocusedKey] = useState<string | null>(null);

  if (!node) {
    return (
      <aside className="wf-panel wf-inspector" aria-label="Step settings">
        <h2 className="wf-panel__title">Settings</h2>
        <p className="wf-hint">Select a step to configure it.</p>
      </aside>
    );
  }

  const item = CATALOG.find((i) => i.id === node.data.catalogId)!;
  const service = SERVICES[node.data.service];
  const { params } = node.data;

  function insert(ref: string, key: string) {
    const target =
      focusedKey ?? item.params.find((p) => p.type !== "select")?.key;
    if (!target) return;
    const current = params[target] ?? "";
    onChange(target, `${current}{{ ${ref}.${key} }}`);
  }

  return (
    <aside className="wf-panel wf-inspector" aria-label="Step settings">
      <div className="wf-inspector__head">
        <span
          className="wf-badge wf-badge--lg"
          style={{ background: service.bg, color: service.fg }}
          aria-hidden="true"
        >
          {service.letter}
        </span>
        <div>
          <h2 className="wf-panel__title">{item.label}</h2>
          <p className="wf-hint">
            {service.name} · {KIND_LABEL[item.kind]}
          </p>
        </div>
      </div>

      <p className="wf-inspector__desc">{item.description}</p>

      {item.params.map((field) => {
        const id = `${baseId}-${field.key}`;
        const value = node.data.params[field.key] ?? "";
        const guildId = field.dependsOn ? params[field.dependsOn] : undefined;
        const missing = field.required && value.trim() === "";
        const common = {
          id,
          className: "wf-input wf-field__input",
          value,
          "aria-invalid": missing || undefined,
          onFocus: () =>
            setFocusedKey(field.type === "select" ? null : field.key),
        };
        return (
          <div key={field.key} className="wf-field">
            <label htmlFor={id} className="wf-field__label">
              {field.label}{" "}
              {field.required && <span aria-hidden="true">*</span>}
            </label>
            {field.optionsKey ? (
              connectionId ? (
                <ConnectionSelect
                  key={`${connectionId}-${guildId}`}
                  id={id}
                  connectionId={connectionId}
                  kind={field.optionsKey}
                  guildId={guildId}
                  value={value}
                  onChange={(value) => onChange(field.key, value)}
                />
              ) : (
                <input
                  {...common}
                  disabled
                  placeholder={`Connect ${service.name} on the dashboard`}
                />
              )
            ) : field.type === "textarea" ? (
              <textarea
                {...common}
                rows={4}
                placeholder={field.placeholder}
                onChange={(e) => onChange(field.key, e.target.value)}
              />
            ) : field.type === "select" ? (
              <select
                {...common}
                onChange={(e) => onChange(field.key, e.target.value)}
              >
                <option value="">Choose…</option>
                {field.options?.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            ) : (
              <input
                {...common}
                type="text"
                placeholder={field.placeholder}
                onChange={(e) => onChange(field.key, e.target.value)}
              />
            )}
          </div>
        );
      })}

      {item.id === "discord.send_message" && (
        <p className="wf-hint">
          You and the AREA bot need Send Messages in this channel.
        </p>
      )}

      {available.length > 0 && (
        <div className="wf-data">
          <h3 className="wf-field__label">Available data</h3>
          <p className="wf-hint">Click to insert into the active field.</p>
          {available.map((src) => (
            <div key={src.ref} className="wf-data__group">
              <span className="wf-hint">{src.label}</span>
              <div className="wf-data__chips">
                {src.keys.map((k) => (
                  <button
                    key={k}
                    type="button"
                    className="wf-chip"
                    onClick={() => insert(src.ref, k)}
                  >
                    {src.ref}.{k}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      <button type="button" className="wf-delete" onClick={onDelete}>
        Delete step
      </button>
    </aside>
  );
}
