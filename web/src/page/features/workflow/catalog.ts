import type { CatalogItem, ServiceId } from "./types";

export const SERVICES: Record<ServiceId, { name: string; letter: string; bg: string; fg: string }> = {
  discord: { name: "Discord", letter: "D", bg: "#4752C4", fg: "#fff" },
  github:  { name: "GitHub",  letter: "G", bg: "#24292F", fg: "#fff" },
  gmail:   { name: "Gmail",   letter: "M", bg: "#C5221F", fg: "#fff" },
  spotify: { name: "Spotify", letter: "S", bg: "#1DB954", fg: "#062A12" },
  twitch:  { name: "Twitch",  letter: "T", bg: "#9146FF", fg: "#fff" },
  logic:   { name: "Logique", letter: "?", bg: "#B45309", fg: "#fff" },
};

// TEMPORAIRE
export const CATALOG: CatalogItem[] = [
  { id: "github.issue_opened",             kind: "trigger",   service: "github",  label: "Issue ouverte" },
  { id: "github.pull_request_opened",      kind: "trigger",   service: "github",  label: "Pull request ouverte" },
  { id: "discord.message_posted",          kind: "trigger",   service: "discord", label: "Message posté" },
  { id: "discord.reaction_added",          kind: "trigger",   service: "discord", label: "Réaction ajoutée" },
  { id: "gmail.email_received",            kind: "trigger",   service: "gmail",   label: "E-mail reçu" },
  { id: "spotify.track_added_to_playlist", kind: "trigger",   service: "spotify", label: "Morceau ajouté à une playlist" },
  { id: "twitch.stream_online",            kind: "trigger",   service: "twitch",  label: "Live lancé" },

  { id: "discord.send_message",            kind: "reaction",  service: "discord", label: "Envoyer un message" },
  { id: "discord.create_thread",           kind: "reaction",  service: "discord", label: "Créer un fil" },
  { id: "github.create_issue",             kind: "reaction",  service: "github",  label: "Créer une issue" },
  { id: "github.add_label",                kind: "reaction",  service: "github",  label: "Ajouter un label" },
  { id: "gmail.send_email",                kind: "reaction",  service: "gmail",   label: "Envoyer un e-mail" },
  { id: "spotify.add_to_playlist",         kind: "reaction",  service: "spotify", label: "Ajouter à une playlist" },
  { id: "twitch.create_clip",              kind: "reaction",  service: "twitch",  label: "Créer un clip" },

  { id: "logic.condition",                 kind: "condition", service: "logic",   label: "Condition (si / sinon)" },
];