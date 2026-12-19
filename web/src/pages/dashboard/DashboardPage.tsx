import { useEffect, useState } from "react";
import { getConnections, type Connection } from "../../lib/connections";
import ConnectionsBar from "./components/ConnectionsBar";
import WorkflowsSection from "./components/WorkflowsSection";

export default function DashboardPage() {
  const [connections, setConnections] = useState<Connection[]>([]);
  const [error, setError] = useState(false);

  useEffect(() => {
    getConnections()
      .then(setConnections)
      .catch(() => setError(true));
  }, []);

  return (
    <>
      <ConnectionsBar connections={connections} />
      {error && <p role="alert">Unable to load connected accounts.</p>}
      <WorkflowsSection />
    </>
  );
}
