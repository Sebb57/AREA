import type { CatalogItem, ParamField, ServiceId } from "./types";

export const SERVICES: Record<ServiceId, { name: string; letter: string; bg: string; fg: string }> = {
  discord: { name: "Discord", letter: "D", bg: "#4752C4", fg: "#fff" },
  github: { name: "GitHub", letter: "G", bg: "var(--wf-github)", fg: "#fff" },
  gmail:   { name: "Gmail",   letter: "M", bg: "#C5221F", fg: "#fff" },
  spotify: { name: "Spotify", letter: "S", bg: "#1DB954", fg: "#062A12" },
  twitch:  { name: "Twitch",  letter: "T", bg: "#9146FF", fg: "#fff" },
  logic:   { name: "Logique", letter: "?", bg: "#B45309", fg: "#fff" },
};

const text = (key: string, label: string, required = true, placeholder?: string): ParamField =>
  ({ key, label, type: "text", required, placeholder });
const area = (key: string, label: string): ParamField =>
  ({ key, label, type: "textarea", required: true });

// TEMPORAIRE : à remplacer par l'endpoint de découverte des services du serveur
export const CATALOG: CatalogItem[] = [
  // --- Déclencheurs
  { id: "github.issue_opened", kind: "trigger", service: "github", label: "Issue ouverte",
    description: "Se déclenche quand une issue est ouverte sur un dépôt.",
    params: [text("repository", "Dépôt", true, "equipe/area-app"), text("label", "Label (facultatif)", false)],
    outputs: ["number", "title", "body", "url", "author", "labels"] },
  { id: "github.pull_request_opened", kind: "trigger", service: "github", label: "Pull request ouverte",
    description: "Se déclenche quand une pull request est ouverte.",
    params: [text("repository", "Dépôt"), text("base_branch", "Branche cible (facultatif)", false)],
    outputs: ["number", "title", "url", "author", "head_branch", "base_branch"] },
  { id: "discord.message_posted", kind: "trigger", service: "discord", label: "Message posté",
    description: "Se déclenche quand un message est posté dans un salon.",
    params: [text("guild_id", "Serveur"), text("channel_id", "Salon"), text("contains", "Contient (facultatif)", false)],
    outputs: ["message_id", "content", "author_name", "author_id", "channel_name", "url", "posted_at"] },
  { id: "discord.reaction_added", kind: "trigger", service: "discord", label: "Réaction ajoutée",
    description: "Se déclenche quand un emoji précis est ajouté à un message.",
    params: [text("guild_id", "Serveur"), text("channel_id", "Salon"), text("emoji", "Emoji", true, "🐛")],
    outputs: ["message_id", "message_content", "message_author", "reacted_by", "emoji", "url"] },
  { id: "gmail.email_received", kind: "trigger", service: "gmail", label: "E-mail reçu",
    description: "Se déclenche quand un e-mail correspondant arrive.",
    params: [text("from", "Expéditeur (facultatif)", false), text("subject_contains", "Objet contient (facultatif)", false)],
    outputs: ["message_id", "thread_id", "from", "to", "subject", "snippet", "received_at"] },
  { id: "spotify.track_added_to_playlist", kind: "trigger", service: "spotify", label: "Morceau ajouté à une playlist",
    description: "Se déclenche quand un morceau est ajouté à une playlist.",
    params: [text("playlist_id", "Playlist")],
    outputs: ["track_name", "artists", "track_uri", "track_url", "added_by", "added_at"] },
  { id: "twitch.stream_online", kind: "trigger", service: "twitch", label: "Live lancé",
    description: "Se déclenche quand une chaîne passe en live.",
    params: [text("broadcaster_login", "Chaîne")],
    outputs: ["broadcaster_name", "title", "game_name", "started_at", "url"] },

  // --- Réactions
  { id: "discord.send_message", kind: "reaction", service: "discord", label: "Envoyer un message",
    description: "Publie un message dans un salon Discord (2 000 caractères max).",
    params: [text("guild_id", "Serveur"), text("channel_id", "Salon"), area("content", "Message")],
    outputs: ["message_id", "url"] },
  { id: "discord.create_thread", kind: "reaction", service: "discord", label: "Créer un fil",
    description: "Crée un fil de discussion dans un salon.",
    params: [text("guild_id", "Serveur"), text("channel_id", "Salon"), text("name", "Nom du fil"), area("first_message", "Premier message")],
    outputs: ["thread_id", "url"] },
  { id: "github.create_issue", kind: "reaction", service: "github", label: "Créer une issue",
    description: "Crée une issue sur un dépôt.",
    params: [text("repository", "Dépôt"), text("title", "Titre"), area("body", "Contenu"), text("labels", "Labels (facultatif)", false)],
    outputs: ["number", "url"] },
  { id: "github.add_label", kind: "reaction", service: "github", label: "Ajouter un label",
    description: "Ajoute un label à une issue ou une pull request.",
    params: [text("repository", "Dépôt"), text("number", "Numéro"), text("label", "Label")],
    outputs: ["labels"] },
  { id: "gmail.send_email", kind: "reaction", service: "gmail", label: "Envoyer un e-mail",
    description: "Envoie un e-mail depuis le compte Gmail connecté.",
    params: [text("to", "Destinataire"), text("subject", "Objet"), area("body", "Message")],
    outputs: ["message_id", "thread_id"] },
  { id: "spotify.add_to_playlist", kind: "reaction", service: "spotify", label: "Ajouter à une playlist",
    description: "Cherche un morceau et l'ajoute à une playlist.",
    params: [text("playlist_id", "Playlist"), text("query", "Morceau (titre artiste)")],
    outputs: ["track_uri", "track_name", "playlist_url"] },
  { id: "twitch.create_clip", kind: "reaction", service: "twitch", label: "Créer un clip",
    description: "Crée un clip du live en cours (échoue si la chaîne est hors ligne).",
    params: [text("broadcaster_login", "Chaîne")],
    outputs: ["clip_id", "edit_url"] },

  // --- Logique
  { id: "logic.condition", kind: "condition", service: "logic", label: "Condition (si / sinon)",
    description: "Envoie l'exécution dans la branche « Oui » ou « Non ».",
    params: [
      text("left", "Valeur à tester", true, "{{ trigger.labels }}"),
      { key: "operator", label: "Opérateur", type: "select", required: true, options: [
        { value: "equals", label: "est égal à" },
        { value: "not_equals", label: "est différent de" },
        { value: "contains", label: "contient" },
        { value: "not_contains", label: "ne contient pas" },
      ] },
      text("right", "Valeur attendue", true, "critique"),
    ],
    outputs: [] },
];