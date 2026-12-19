import { request } from "./api";

export type Connection = {
  id: string;
  serviceId: "github" | "discord";
  accountLabel: string;
  status: "connected" | "expired";
};

export function getConnections() {
  return request<Connection[]>("/connections");
}

export function authorizeService(service: Connection["serviceId"]) {
  return request<{ authorizationUrl: string }>(
    `/services/${service}/connections/authorize`,
    {
      method: "POST",
      body: { returnTo: "web" },
    },
  );
}

export function connectedAccount(connections: Connection[], service: string) {
  return connections.find(
    (account) =>
      account.serviceId === service && account.status === "connected",
  );
}

export type OptionsKey = "repositories" | "guilds" | "channels";
export type ConnectionOption = { value: string; label: string };

export async function getConnectionOptions(
  connectionId: string,
  kind: OptionsKey,
  signal: AbortSignal,
  guildId?: string,
) {
  const query = new URLSearchParams();
  if (kind === "channels") {
    if (!guildId) return [];
    query.set("guildId", guildId);
  }

  const items: ConnectionOption[] = [];
  let cursor: string | null = null;
  do {
    if (cursor) query.set("cursor", cursor);
    const page = await request<{
      items: ConnectionOption[];
      nextCursor: string | null;
    }>(
      `/connections/${encodeURIComponent(connectionId)}/options/${kind}${query.size ? `?${query}` : ""}`,
      { signal },
    );
    items.push(...page.items);
    cursor = page.nextCursor;
  } while (cursor);
  return items;
}
