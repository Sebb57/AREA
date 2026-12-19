import { useEffect, useState } from "react";
import { getRuns, type Workflow } from "../../../../lib/workflows";
import "../../../../components/Button.css";

type WorkflowToolbarProps = {
  workflow: Workflow;
  onSave: (enabled?: boolean) => Promise<void>;
};

function LatestRun({ id }: { id: string }) {
  const [message, setMessage] = useState("");

  useEffect(() => {
    let active = true;
    let timer: number;

    async function refresh() {
      try {
        const [run] = await getRuns(id);
        if (!active) return;
        setMessage(
          run
            ? `Last run ${new Date(run.createdAt).toLocaleString()} · ${run.status} ${run.error?.code ?? ""}`
            : "Waiting for the first event",
        );
      } catch {
        if (active) setMessage("Unable to load run history.");
      }
      if (active) timer = window.setTimeout(refresh, 5000);
    }

    void refresh();
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [id]);

  return (
    <span className="wf-toolbar__line" role="status">
      {message}
    </span>
  );
}

const STATUS = {
  active: "Active",
  blocked: "Blocked · reconnect on the dashboard",
  disabled: "Disabled",
};

export function WorkflowToolbar({ workflow, onSave }: WorkflowToolbarProps) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const { id, status, enabled } = workflow;

  useEffect(() => {
    if (!saved) return;
    const timer = window.setTimeout(() => setSaved(false), 2000);
    return () => window.clearTimeout(timer);
  }, [saved]);

  async function save(enabled?: boolean) {
    setSaving(true);
    setSaved(false);
    setError("");
    try {
      await onSave(enabled);
      setSaved(enabled !== false);
    } catch (error) {
      setError(
        error instanceof Error ? error.message : "Unable to save the workflow.",
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="wf-toolbar">
      <button
        type="button"
        className="button button--secondary"
        onClick={() => save()}
        disabled={saving}
      >
        {saving ? "Saving…" : "Save"}
      </button>
      <button
        type="button"
        className="button button--primary"
        onClick={() => save(!enabled)}
        disabled={saving}
      >
        {enabled ? "Pause" : "Activate"}
      </button>
      <strong>{STATUS[status]}</strong>
      {saved && <span className="wf-toolbar__status">Saved</span>}
      {enabled && <LatestRun id={id} />}
      {error && (
        <span role="alert" className="wf-toolbar__error">
          {error}
        </span>
      )}
    </div>
  );
}
