import { useEffect, useState } from "react";
import {
  getConnectionOptions,
  type ConnectionOption,
  type OptionsKey,
} from "../../../../lib/connections";

const hints: Record<OptionsKey, string> = {
  repositories:
    "Check that the connected GitHub account has access to the repository.",
  guilds: "Choose a server you manage where the AREA bot is installed.",
  channels:
    "Choose a text or announcement channel visible to you and the AREA bot.",
};

type ConnectionSelectProps = {
  id: string;
  connectionId: string;
  kind: OptionsKey;
  guildId?: string;
  value: string;
  onChange: (value: string) => void;
};

export function ConnectionSelect({
  id,
  connectionId,
  kind,
  guildId,
  value,
  onChange,
}: ConnectionSelectProps) {
  const [options, setOptions] = useState<ConnectionOption[]>();
  const [error, setError] = useState("");
  const needsServer = kind === "channels" && !guildId;

  useEffect(() => {
    if (needsServer) return;
    const controller = new AbortController();
    getConnectionOptions(connectionId, kind, controller.signal, guildId)
      .then(setOptions)
      .catch((error) => {
        if (!controller.signal.aborted) setError(error.message);
      });
    return () => controller.abort();
  }, [connectionId, kind, guildId, needsServer]);

  const unknown =
    value && options && !options.some((option) => option.value === value);
  const empty = options?.length === 0;
  let placeholder = "Choose…";
  if (needsServer) placeholder = "Choose a server first";
  else if (error || empty) placeholder = "None available";
  else if (!options) placeholder = "Loading…";

  return (
    <>
      <select
        id={id}
        className="wf-input wf-field__input"
        disabled={!options?.length}
        value={value}
        aria-invalid={Boolean(unknown || !value)}
        onChange={(event) => onChange(event.target.value)}
      >
        <option value="" disabled>
          {placeholder}
        </option>
        {unknown && (
          <option value={value} disabled>
            Unavailable · {value}
          </option>
        )}
        {options?.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
      {error && (
        <span role="alert" className="wf-hint">
          {error}
        </span>
      )}
      {(empty || unknown) && <span className="wf-hint">{hints[kind]}</span>}
    </>
  );
}
