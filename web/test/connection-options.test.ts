import { afterAll, afterEach, expect, it, spyOn } from "bun:test";
import { getConnectionOptions } from "../src/lib/connections";
import { CATALOG, updateField } from "../src/pages/workflow/feature/catalog";
import { updateWorkflow } from "../src/lib/workflows";

const fetchMock = spyOn(globalThis, "fetch");
afterAll(() => fetchMock.mockRestore());

afterEach(() => {
  fetchMock.mockReset();
});

it("loads all GitHub repository pages without Discord parameters", async () => {
  const first = { value: "team/area", label: "team/area" };
  const last = { value: "other/area", label: "other/area" };
  fetchMock
    .mockResolvedValueOnce(Response.json({ items: [first], nextCursor: "2" }))
    .mockResolvedValueOnce(Response.json({ items: [last], nextCursor: null }));

  const options = await getConnectionOptions(
    "github-id",
    "repositories",
    new AbortController().signal,
  );
  expect(options).toEqual([first, last]);
  expect(String(fetchMock.mock.calls[0][0])).toEndWith(
    "/connections/github-id/options/repositories",
  );
  expect(String(fetchMock.mock.calls[1][0])).toEndWith(
    "/options/repositories?cursor=2",
  );
});

it("loads Discord servers using the selected connection", async () => {
  const items = [{ value: "123", label: "Test server" }];
  fetchMock.mockResolvedValueOnce(Response.json({ items, nextCursor: null }));
  const options = await getConnectionOptions(
    "discord-id",
    "guilds",
    new AbortController().signal,
  );
  expect(options).toEqual(items);
  expect(String(fetchMock.mock.calls[0][0])).toContain(
    "/connections/discord-id/options/guilds",
  );
});

it("keeps the Discord server ID when loading more channels", async () => {
  const first = { value: "111", label: "general" };
  const last = { value: "222", label: "alerts" };
  fetchMock
    .mockResolvedValueOnce(Response.json({ items: [first], nextCursor: "2" }))
    .mockResolvedValueOnce(Response.json({ items: [last], nextCursor: null }));

  const options = await getConnectionOptions(
    "discord-id",
    "channels",
    new AbortController().signal,
    "123",
  );
  expect(options).toEqual([first, last]);
  expect(String(fetchMock.mock.calls[1][0])).toContain(
    "/options/channels?guildId=123&cursor=2",
  );
});

it("keeps the step ID when activation is denied", async () => {
  fetchMock.mockResolvedValueOnce(
    Response.json(
      {
        code: "WORKFLOW_BLOCKED",
        reason: "SERVICE_ACCESS_DENIED",
        nodeId: "node_1",
      },
      { status: 409 },
    ),
  );
  await expect(
    updateWorkflow("workflow", undefined, true),
  ).rejects.toMatchObject({
    code: "SERVICE_ACCESS_DENIED",
    nodeId: "node_1",
  });
});

it("uses the repository selector for every GitHub step", () => {
  const github = CATALOG.filter((item) => item.service === "github");
  expect(github.length).toBeGreaterThan(0);
  for (const item of github) {
    expect(
      item.params.find((field) => field.key === "repository")?.optionsKey,
    ).toBe("repositories");
  }
});

it("clears the channel only when the selected server changes", () => {
  const step = {
    catalogId: "discord.send_message",
    service: "discord" as const,
    kind: "reaction" as const,
    label: "Send a message",
    params: { guild_id: "123", channel_id: "456", content: "Hello" },
  };
  expect(updateField(step, "guild_id", "123")).toEqual(step.params);
  expect(updateField(step, "guild_id", "789")).toEqual({
    guild_id: "789",
    content: "Hello",
  });
});
