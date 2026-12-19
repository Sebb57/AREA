import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router";
import {
  createWorkflow,
  getWorkflows,
  type WorkflowSummary,
} from "../../../lib/workflows";
import "../../../components/Button.css";
import "./WorkflowsSection.css";

const statusLabel = {
  active: "Active",
  blocked: "Blocked",
  disabled: "Disabled",
};
const dateFormat = new Intl.DateTimeFormat("en-US", { dateStyle: "medium" });

export default function WorkflowsSection() {
  const [workflows, setWorkflows] = useState<WorkflowSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState("");
  const navigate = useNavigate();

  useEffect(() => {
    let active = true;

    getWorkflows()
      .then((items) => {
        if (active) setWorkflows(items);
      })
      .catch(() => {
        if (active) setError(true);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  async function createNewWorkflow() {
    setCreating(true);
    setCreateError("");

    try {
      const workflow = await createWorkflow("New workflow");
      navigate(`/workflow/${workflow.id}`);
    } catch (error) {
      setCreateError(
        error instanceof Error
          ? error.message
          : "Unable to create the workflow.",
      );
      setCreating(false);
    }
  }

  return (
    <section className="workflows">
      <div className="workflows__header">
        <h2 className="workflows__title">Your workflows</h2>
        <button
          type="button"
          className="button button--primary"
          onClick={createNewWorkflow}
          disabled={creating}
        >
          {creating ? "Creating…" : "+ New workflow"}
        </button>
      </div>
      {createError && (
        <p role="alert" className="workflows__error">
          {createError}
        </p>
      )}
      {loading && <p className="workflows__placeholder">Loading workflows…</p>}
      {error && (
        <p className="workflows__placeholder">Unable to load your workflows.</p>
      )}
      {!loading && !error && workflows.length === 0 && (
        <p className="workflows__placeholder">
          Your workflows will appear here.
        </p>
      )}
      {!loading && !error && workflows.length > 0 && (
        <div className="workflows__grid">
          {workflows.map((workflow) => (
            <Link
              key={workflow.id}
              to={`/workflow/${workflow.id}`}
              className="workflow-card"
            >
              <div className="workflow-card__head">
                <h3 className="workflow-card__name">{workflow.name}</h3>
                <span
                  className={`workflow-card__status workflow-card__status--${workflow.status}`}
                >
                  {statusLabel[workflow.status]}
                </span>
              </div>
              <p className="workflow-card__date">
                Updated {dateFormat.format(new Date(workflow.updatedAt))}
              </p>
            </Link>
          ))}
        </div>
      )}
    </section>
  );
}
