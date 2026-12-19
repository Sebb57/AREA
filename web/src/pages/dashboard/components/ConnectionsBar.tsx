import { useState } from "react";
import { useSearchParams } from "react-router";
import { authorizeService, type Connection } from "../../../lib/connections";
import "../../../components/Button.css";

export default function ConnectionsBar({
  connections,
}: {
  connections: Connection[];
}) {
  const [query] = useSearchParams();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(
    ["denied", "failed"].includes(query.get("result") ?? "")
      ? "Connection unsuccessful. Try connecting again."
      : "",
  );

  async function connect(service: Connection["serviceId"]) {
    setBusy(true);
    setError("");
    try {
      const { authorizationUrl } = await authorizeService(service);
      window.location.assign(authorizationUrl);
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  return (
    <section
      className="dashboard__connections"
      aria-label="Service connections"
    >
      {(["github", "discord"] as const).map((service) => (
        <button
          key={service}
          type="button"
          className="button button--secondary"
          disabled={busy}
          onClick={() => connect(service)}
        >
          {connections.some((c) => c.serviceId === service)
            ? "Reconnect"
            : "Connect"}{" "}
          {service === "github" ? "GitHub" : "Discord"}
        </button>
      ))}
      {error && <span role="alert">{error}</span>}
    </section>
  );
}
