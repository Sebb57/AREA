import type { CatalogItem, ParamField, ServiceId, StepData } from "./types";

export const SERVICES: Record<
  ServiceId,
  { name: string; letter: string; bg: string; fg: string }
> = {
  discord: { name: "Discord", letter: "D", bg: "#4752C4", fg: "#fff" },
  github: { name: "GitHub", letter: "G", bg: "var(--wf-github)", fg: "#fff" },
  gmail: { name: "Gmail", letter: "M", bg: "#C5221F", fg: "#fff" },
  spotify: { name: "Spotify", letter: "S", bg: "#1DB954", fg: "#062A12" },
  twitch: { name: "Twitch", letter: "T", bg: "#9146FF", fg: "#fff" },
  logic: { name: "Logic", letter: "?", bg: "#B45309", fg: "#fff" },
};

const text = (
  key: string,
  label: string,
  required = true,
  placeholder?: string,
): ParamField => ({ key, label, type: "text", required, placeholder });
const area = (key: string, label: string): ParamField => ({
  key,
  label,
  type: "textarea",
  required: true,
});

const repository: ParamField = {
  key: "repository",
  label: "Repository",
  type: "select",
  required: true,
  optionsKey: "repositories",
};
const server: ParamField = {
  key: "guild_id",
  label: "Server",
  type: "select",
  required: true,
  optionsKey: "guilds",
};
const channel: ParamField = {
  key: "channel_id",
  label: "Channel",
  type: "select",
  required: true,
  optionsKey: "channels",
  dependsOn: "guild_id",
};

export const CATALOG: CatalogItem[] = [
  {
    id: "github.issue_opened",
    kind: "trigger",
    service: "github",
    label: "Issue opened",
    description: "Runs when an issue is opened in a repository.",
    params: [repository, text("label", "Label (optional)", false)],
    outputs: ["number", "title", "body", "url", "author", "labels"],
  },
  {
    id: "github.pull_request_opened",
    kind: "trigger",
    service: "github",
    label: "Pull request opened",
    description: "Runs when a pull request is opened.",
    params: [
      repository,
      text("base_branch", "Target branch (optional)", false),
    ],
    outputs: ["number", "title", "url", "author", "head_branch", "base_branch"],
  },
  {
    id: "discord.message_posted",
    kind: "trigger",
    service: "discord",
    label: "Message posted",
    description: "Runs when a message is posted in a channel.",
    params: [server, channel, text("contains", "Contains (optional)", false)],
    outputs: [
      "message_id",
      "content",
      "author_name",
      "author_id",
      "channel_name",
      "url",
      "posted_at",
    ],
  },
  {
    id: "discord.reaction_added",
    kind: "trigger",
    service: "discord",
    label: "Reaction added",
    description: "Runs when an emoji is added to a message.",
    params: [server, channel, text("emoji", "Emoji", true, "🐛")],
    outputs: [
      "message_id",
      "message_content",
      "message_author",
      "reacted_by",
      "emoji",
      "url",
    ],
  },
  {
    id: "gmail.email_received",
    kind: "trigger",
    service: "gmail",
    label: "Email received",
    description: "Runs when a matching email arrives.",
    params: [
      text("from", "Sender (optional)", false),
      text("subject_contains", "Subject contains (optional)", false),
    ],
    outputs: [
      "message_id",
      "thread_id",
      "from",
      "to",
      "subject",
      "snippet",
      "received_at",
    ],
  },
  {
    id: "spotify.track_added_to_playlist",
    kind: "trigger",
    service: "spotify",
    label: "Track added to playlist",
    description: "Runs when a track is added to a playlist.",
    params: [text("playlist_id", "Playlist")],
    outputs: [
      "track_name",
      "artists",
      "track_uri",
      "track_url",
      "added_by",
      "added_at",
    ],
  },
  {
    id: "twitch.stream_online",
    kind: "trigger",
    service: "twitch",
    label: "Stream started",
    description: "Runs when a channel goes live.",
    params: [text("broadcaster_login", "Channel")],
    outputs: ["broadcaster_name", "title", "game_name", "started_at", "url"],
  },

  {
    id: "discord.send_message",
    kind: "reaction",
    service: "discord",
    label: "Send a message",
    description: "Posts a message in a Discord channel (2,000 characters max).",
    params: [server, channel, area("content", "Message")],
    outputs: ["message_id", "url"],
  },
  {
    id: "discord.create_thread",
    kind: "reaction",
    service: "discord",
    label: "Create a thread",
    description: "Creates a thread in a channel.",
    params: [
      server,
      channel,
      text("name", "Thread name"),
      area("first_message", "First message"),
    ],
    outputs: ["thread_id", "url"],
  },
  {
    id: "github.create_issue",
    kind: "reaction",
    service: "github",
    label: "Create an issue",
    description: "Creates an issue in a repository.",
    params: [
      repository,
      text("title", "Title"),
      { ...area("body", "Content (optional)"), required: false },
      text("labels", "Labels (optional)", false, "bug, triage"),
    ],
    outputs: ["number", "url"],
  },
  {
    id: "github.add_label",
    kind: "reaction",
    service: "github",
    label: "Add a label",
    description: "Adds a label to an issue or pull request.",
    params: [repository, text("number", "Number"), text("label", "Label")],
    outputs: ["labels"],
  },
  {
    id: "gmail.send_email",
    kind: "reaction",
    service: "gmail",
    label: "Send an email",
    description: "Sends an email from the connected Gmail account.",
    params: [
      text("to", "Recipient"),
      text("subject", "Subject"),
      area("body", "Message"),
    ],
    outputs: ["message_id", "thread_id"],
  },
  {
    id: "spotify.add_to_playlist",
    kind: "reaction",
    service: "spotify",
    label: "Add to playlist",
    description: "Finds a track and adds it to a playlist.",
    params: [
      text("playlist_id", "Playlist"),
      text("query", "Track (title artist)"),
    ],
    outputs: ["track_uri", "track_name", "playlist_url"],
  },
  {
    id: "twitch.create_clip",
    kind: "reaction",
    service: "twitch",
    label: "Create a clip",
    description:
      "Creates a clip from the current stream (fails when the channel is offline).",
    params: [text("broadcaster_login", "Channel")],
    outputs: ["clip_id", "edit_url"],
  },

  {
    id: "logic.condition",
    kind: "condition",
    service: "logic",
    label: "Condition (if / else)",
    description: "Sends execution to the Yes or No branch.",
    params: [
      text("left", "Value to test", true, "{{ trigger.labels }}"),
      {
        key: "operator",
        label: "Operator",
        type: "select",
        required: true,
        options: [
          { value: "equals", label: "equals" },
          { value: "not_equals", label: "does not equal" },
          { value: "contains", label: "contains" },
          { value: "not_contains", label: "does not contain" },
        ],
      },
      text("right", "Expected value", true, "critical"),
    ],
    outputs: [],
  },
];

export function updateField(step: StepData, key: string, value: string) {
  if (step.params[key] === value) return step.params;
  const params = { ...step.params, [key]: value };
  const item = CATALOG.find((candidate) => candidate.id === step.catalogId);
  for (const field of item?.params ?? []) {
    if (field.dependsOn === key) delete params[field.key];
  }
  return params;
}
