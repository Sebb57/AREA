import { Link } from "react-router";
import "./WorkflowsSection.css";

export default function WorkflowsSection() {
  return (
    <section className="workflows">
      <div className="workflows__header">
        <h2 className="workflows__title">Your workflows</h2>
        <Link to="/workflow/new" className="button button--primary">
          + New workflow
        </Link>
      </div>
      <p className="workflows__placeholder">Your workflows will appear here.</p>
    </section>
  );
}
