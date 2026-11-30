# Services, Actions et REActions

> Document de référence des services intégrés à l'application AREA.
> Il décrit, pour chaque service : son cas d'usage, son mode d'authentification, les Actions détectées, les REActions exécutées, les données publiées pour les workflows, la stratégie de détection (hook) et les limites connues.
>
> **Statut :** Milestone 1 (Plan). Ce document est vivant : toute modification d'un service (ajout, retrait, changement de stratégie de hook) doit être reportée ici, avec sa raison.
>
> **Dernière vérification des API :** novembre 2026.

---

## Sommaire

1. [Vue d'ensemble](#1-vue-densemble)
2. [Vocabulaire et modèle commun](#2-vocabulaire-et-modèle-commun)
3. [Authentification et accès délégué](#3-authentification-et-accès-délégué)
4. [Discord](#4-discord)
5. [GitHub](#5-github)
6. [Gmail](#6-gmail)
7. [Spotify](#7-spotify)
8. [Twitch](#8-twitch)
9. [Stratégie des hooks](#9-stratégie-des-hooks)
10. [Exemples de workflows](#10-exemples-de-workflows)
11. [Conformité avec le sujet](#11-conformité-avec-le-sujet)
12. [Risques et points à vérifier par PoC](#12-risques-et-points-à-vérifier-par-poc)
13. [Ajouter un nouveau service](#13-ajouter-un-nouveau-service)

---

## 1. Vue d'ensemble

Le thème du produit est **l'automatisation pour les communautés en ligne et les équipes de développement** : un serveur Discord qui vit au rythme d'un dépôt GitHub, d'une chaîne Twitch, d'une playlist commune et de la boîte mail de ses responsables.

| Service | Pourquoi ce service | Auth | Actions | REActions | Détection |
|---|---|---|---|---|---|
| **Discord** | Point central de la communauté : là où l'on notifie et où l'on discute | OAuth2 + bot | 3 | 2 | Gateway (WebSocket) du bot |
| **GitHub** | Suivi du code, des bugs et des contributions | OAuth2 | 3 | 3 | Polling (webhooks en amélioration) |
| **Gmail** | Communication formelle (responsables, alertes, partenaires) | OAuth2 (Google) | 2 | 2 | Polling incrémental (`historyId`) |
| **Spotify** | Playlists communes de la communauté et des streams | OAuth2 | 2 | 2 | Polling |
| **Twitch** | Lives de la communauté | OAuth2 / OIDC | 3 | 3 | EventSub (webhook) ou polling |
| **Total** | | **5 services OAuth2** | **13** | **12** | |

---

## 2. Vocabulaire et modèle commun

| Terme | Définition dans notre produit |
|---|---|
| **Service** | Plateforme tierce sur laquelle l'utilisateur possède un compte et à laquelle il « s'abonne » en connectant ce compte. |
| **Action** | Événement survenant dans un service et détecté par le serveur (ex. : une issue est ouverte). |
| **REAction** | Tâche exécutée par le serveur dans un service en réponse à une Action (ex. : envoyer un message). |
| **Hook** | Composant serveur qui détecte une Action sans qu'aucun client soit ouvert, puis déclenche le workflow. |
| **Connexion de service** | Lien entre un utilisateur local et son compte sur un service, avec les identifiants délégués (tokens) nécessaires. |

### 2.1 Convention d'identifiants

Chaque composant a un identifiant stable de la forme `<service>.<nom_en_snake_case>` :

```
discord.message_posted      github.create_issue      twitch.stream_online
```

Ces identifiants sont **persistés dans les workflows des utilisateurs** : on ne les renomme jamais. Pour changer le comportement d'un composant de façon incompatible, on crée un nouvel identifiant (`..._v2`) et on garde l'ancien jusqu'à la migration.

### 2.2 Description d'un composant

Chaque Action et chaque REAction déclare :

- `id`, `name`, `description` (traduisibles côté client à partir de l'id) ;
- `params` : paramètres saisis par l'utilisateur dans le builder (type, obligatoire ou non, valeur par défaut, source des choix possibles) ;
- `outputs` : **les clés que le nœud publie**. Seules ces clés peuvent être référencées par les nœuds suivants (`{{ trigger.subject }}`, `{{ node_2.issue_url }}`). Une référence à une clé non déclarée est **rejetée à l'enregistrement du workflow** ;
- `scopes` : permissions OAuth nécessaires (pour prévenir l'utilisateur si sa connexion ne les couvre pas).

Les paramètres texte des REActions acceptent des références `{{ ... }}`. La substitution remplace **uniquement des données** : aucune expression n'est évaluée (pas de `eval`, pas de moteur de template exécutant du code).

### 2.3 Découverte des services (endpoint machine-readable)

Le serveur expose le catalogue via `GET /services` (décrit dans l'OpenAPI). Les clients web et mobile construisent leurs écrans **uniquement** à partir de cette réponse : rien n'est codé en dur.

```json
{
  "schema_version": "1.0",
  "services": [
    {
      "id": "github",
      "name": "GitHub",
      "auth": { "type": "oauth2", "scopes": ["repo", "read:user"] },
      "actions": [
        {
          "id": "github.issue_opened",
          "name": "Nouvelle issue",
          "description": "Se déclenche quand une issue est ouverte sur un dépôt.",
          "params": [
            { "key": "repository", "type": "string", "required": true, "options_endpoint": "/services/github/repositories" },
            { "key": "label", "type": "string", "required": false }
          ],
          "outputs": [
            { "key": "number", "type": "number" },
            { "key": "title", "type": "string" },
            { "key": "body", "type": "string" },
            { "key": "url", "type": "string" },
            { "key": "author", "type": "string" },
            { "key": "labels", "type": "string[]" }
          ]
        }
      ],
      "reactions": [ "..." ]
    }
  ]
}
```

`schema_version` suit le versionnement sémantique : un champ ajouté fait monter la version mineure, un champ retiré ou renommé fait monter la version majeure.

### 2.4 Valeurs manquantes à l'exécution

Le sujet impose un comportement **déterministe**. Proposition, à valider en groupe puis à documenter dans la doc du modèle de workflow :

- clé déclarée mais absente ou `null` dans la donnée réelle → remplacée par une **chaîne vide**, et un avertissement est ajouté au journal d'exécution ;
- paramètre **obligatoire** d'une REAction vide après substitution → le nœud **échoue** avec l'erreur `MISSING_REQUIRED_PARAM` et l'exécution s'arrête (pas de message Discord vide envoyé « au hasard »).

---

## 3. Authentification et accès délégué

Le sujet distingue deux problèmes :

- **OIDC** répond à *qui est l'utilisateur* (connexion à notre application) ;
- **OAuth 2.0** répond à *ce que notre application a le droit de faire en son nom* (exécuter les hooks et les REActions sans lui).

### 3.1 Qui fait quoi

| Fournisseur | Connexion à l'application (OIDC) | Accès délégué (OAuth2) |
|---|---|---|
| Google | ✅ OIDC standard (`openid email profile`) | ✅ Gmail |
| Twitch | ✅ OIDC supporté (scope `openid`) | ✅ Twitch |
| Discord | ⚠️ OAuth2 uniquement (pas d'`id_token`) | ✅ Discord |
| GitHub | ⚠️ OAuth2 uniquement (pas d'`id_token`) | ✅ GitHub |
| Spotify | ⚠️ OAuth2 uniquement | ✅ Spotify |

**Conséquence :** pour satisfaire l'exigence « authentification via un fournisseur d'identité OIDC », la connexion sociale doit au minimum proposer **Google**, et éventuellement Twitch. Better Auth gère ces fournisseurs. Une connexion « avec Discord » reste possible, mais elle relève de l'OAuth2 : on ne doit pas la présenter comme l'implémentation OIDC.

### 3.2 Identité de connexion ≠ connexion de service

Deux notions à ne pas confondre dans le modèle de données :

| | Identité de connexion | Connexion de service |
|---|---|---|
| Rôle | Se connecter à l'application | Agir sur un service pour les hooks et les REActions |
| Géré par | Better Auth (tables `user`, `account`, `session`) | Notre code métier (table `service_connection`) |
| Scopes | Minimaux (`openid email profile`) | Ceux qu'exigent les composants utilisés |
| Exemple | « Se connecter avec Google » | « Connecter mon Gmail pour envoyer des mails » |

Table proposée :

```
service_connection
  id                    uuid (PK)
  user_id               FK -> user.id
  service_id            'discord' | 'github' | 'gmail' | 'spotify' | 'twitch'
  external_account_id   id du compte côté service
  external_account_name pseudo / adresse affichée dans les clients
  scopes                text[]
  access_token          chiffré
  refresh_token         chiffré (nullable)
  expires_at            timestamp (nullable)
  status                'active' | 'expired' | 'revoked' | 'error'
  created_at, updated_at
  UNIQUE (user_id, service_id, external_account_id)
```

### 3.3 Cycle de vie des tokens

1. **Création :** flux *Authorization Code* (avec PKCE si le fournisseur le permet), paramètre `state` vérifié contre les attaques CSRF. Le callback est toujours reçu par le **serveur** : le mobile ouvre le navigateur, puis reçoit seulement le résultat.
2. **Stockage :** tokens chiffrés en base, jamais renvoyés aux clients ni écrits dans les logs.
3. **Rafraîchissement :** avant chaque appel, si `expires_at` est dépassé ou proche, le token est rafraîchi. Si le fournisseur renvoie un nouveau `refresh_token`, il remplace l'ancien.
4. **Échec :** un refresh refusé (`invalid_grant`) passe la connexion en `expired`. Les workflows qui en dépendent sont suspendus et l'utilisateur voit « Reconnecter » dans les clients.
5. **Déconnexion :** révocation côté fournisseur quand l'API le permet, puis suppression des tokens.

---

## 4. Discord

### 4.1 Cas d'usage

Discord est le **cœur de la communauté** : c'est là que les membres voient ce qui se passe ailleurs (nouvelle issue, live qui commence, nouvelle musique dans la playlist) et d'où ils déclenchent des actions (une réaction ✅ qui crée une tâche, par exemple).

### 4.2 Authentification

Discord demande deux mécanismes différents :

| Mécanisme | Sert à | Portée |
|---|---|---|
| **OAuth2 utilisateur** (`identify`, `guilds`) | Savoir qui est l'utilisateur et sur quels serveurs il a les droits d'administration | Par utilisateur |
| **Bot** (scope `bot` + entier de permissions) | Lire les événements et envoyer des messages | Un seul token bot pour toute l'application, stocké comme secret serveur |

Pour « s'abonner » à Discord, l'utilisateur suit un flux OAuth2 qui **ajoute notre bot à son serveur** (scope `bot` combiné à `identify guilds`).

**Règle de sécurité :** le bot est présent sur les serveurs de plusieurs utilisateurs. À l'enregistrement d'un workflow, le serveur vérifie que l'utilisateur a bien la permission `MANAGE_GUILD` sur le serveur ciblé (via `guilds`). Sinon, n'importe qui pourrait faire écrire le bot dans le serveur d'un autre.

**Intents à activer** dans le portail développeur : `GUILD_MESSAGES`, `GUILD_MESSAGE_REACTIONS`, ainsi que les intents privilégiés `MESSAGE_CONTENT` (lire le texte des messages) et `GUILD_MEMBERS` (arrivées de membres). Pour un bot présent sur moins de 100 serveurs, il suffit de les cocher.

### 4.3 Actions

| id | Description | Paramètres | Outputs | Clé de déduplication |
|---|---|---|---|---|
| `discord.message_posted` | Un message est posté dans un salon | `guild_id`, `channel_id`, `contains` (optionnel) | `message_id`, `content`, `author_name`, `author_id`, `channel_name`, `url`, `posted_at` | `message_id` |
| `discord.reaction_added` | Un emoji précis est ajouté à un message | `guild_id`, `channel_id`, `emoji` | `message_id`, `message_content`, `message_author`, `reacted_by`, `emoji`, `url` | `message_id + user_id + emoji` |
| `discord.member_joined` | Un nouveau membre rejoint le serveur | `guild_id` | `user_id`, `username`, `joined_at`, `member_count` | `guild_id + user_id + joined_at` |

**Détection :** connexion permanente du bot à la Gateway Discord (WebSocket) dans un processus dédié. Les événements `MESSAGE_CREATE`, `MESSAGE_REACTION_ADD` et `GUILD_MEMBER_ADD` sont filtrés puis transmis au moteur de workflows. Le bot ignore les messages écrits par lui-même, pour éviter les boucles.

### 4.4 REActions

| id | Description | Paramètres | Outputs |
|---|---|---|---|
| `discord.send_message` | Envoie un message dans un salon | `guild_id`, `channel_id`, `content` (template) | `message_id`, `url` |
| `discord.create_thread` | Crée un fil de discussion dans un salon | `guild_id`, `channel_id`, `name` (template), `first_message` (template) | `thread_id`, `url` |

API utilisée : REST `POST /channels/{channel_id}/messages` et `POST /channels/{channel_id}/threads`, avec le token bot.

### 4.5 Limites et pièges

- Rate limits par route (en-têtes `X-RateLimit-*`) : respecter `retry_after` sur une erreur `429`.
- Message limité à 2000 caractères : tronquer le contenu après substitution.
- Si le bot est expulsé d'un serveur, le workflow passe en erreur avec un message clair.
- Un événement Gateway reçu pendant une coupure est perdu : à la reconnexion, on reprend la session (`RESUME`) ; sinon on accepte la perte et on la documente.

---

## 5. GitHub

### 5.1 Cas d'usage

Relier le travail de développement à la communauté : prévenir Discord à chaque bug signalé, créer une issue depuis une réaction Discord, prévenir les mainteneurs par mail d'une PR urgente.

### 5.2 Authentification

- **OAuth App** GitHub, flux Authorization Code.
- Scopes : `read:user`, `repo` (dépôts privés compris) ou `public_repo` (dépôts publics uniquement : choix plus sobre si on ne vise que des dépôts publics).
- Les tokens d'une OAuth App **n'expirent pas** tant qu'ils ne sont pas révoqués. C'est simple, mais il faut les protéger d'autant plus (chiffrement obligatoire).
- Alternative étudiée : une **GitHub App** (permissions plus fines, tokens qui expirent au bout de 8 h avec refresh). C'est plus sûr mais plus long à mettre en place ; à reconsidérer si on prend `SEC-AUTH` ou `SEC-CRYPTO`.

### 5.3 Actions

| id | Description | Paramètres | Outputs | Clé de déduplication |
|---|---|---|---|---|
| `github.issue_opened` | Une issue est ouverte | `repository`, `label` (optionnel) | `number`, `title`, `body`, `url`, `author`, `labels` | `issue.id` |
| `github.pull_request_opened` | Une pull request est ouverte | `repository`, `base_branch` (optionnel) | `number`, `title`, `url`, `author`, `head_branch`, `base_branch` | `pull_request.id` |
| `github.push` | Des commits sont poussés sur une branche | `repository`, `branch` | `commit_sha`, `commit_message`, `author`, `commit_url`, `commit_count` | `head_commit.sha` |

**Détection :**

- **MVP :** polling, par exemple toutes les 60 s, de `GET /repos/{owner}/{repo}/issues?since=...` (et équivalents), avec l'en-tête `If-None-Match` (ETag). Une réponse `304 Not Modified` **ne consomme pas le quota**.
- **Amélioration :** webhooks de dépôt créés par l'API (scope `admin:repo_hook`), avec la signature `X-Hub-Signature-256` vérifiée. Cela demande une URL HTTPS publique : en local, on passe par un relais de type smee.io.

### 5.4 REActions

| id | Description | Paramètres | Outputs |
|---|---|---|---|
| `github.create_issue` | Crée une issue | `repository`, `title` (template), `body` (template), `labels` (optionnel) | `number`, `url` |
| `github.comment_issue` | Commente une issue ou une PR | `repository`, `number` (template), `body` (template) | `comment_id`, `url` |
| `github.add_label` | Ajoute un label à une issue ou une PR | `repository`, `number` (template), `label` | `labels` |

### 5.5 Limites et pièges

- 5 000 requêtes par heure et par utilisateur authentifié : le polling avec ETag tient largement dans ce budget.
- L'endpoint `/issues` renvoie aussi les PR : filtrer celles qui ont un champ `pull_request`.
- La liste des dépôts proposée dans le builder (`options_endpoint`) vient de `GET /user/repos`.

---

## 6. Gmail

### 6.1 Cas d'usage

Faire le lien entre la communauté et le monde « officiel » : un mail d'un partenaire ou d'un sponsor relayé sur Discord, un mail automatique aux responsables quand un bug critique est signalé.

### 6.2 Authentification

- Projet Google Cloud, écran de consentement OAuth, flux Authorization Code avec `access_type=offline` (pour obtenir un refresh token) et `prompt=consent`.
- Scopes :
  - `https://www.googleapis.com/auth/gmail.readonly` (lecture) : **scope restreint** ;
  - `https://www.googleapis.com/auth/gmail.send` (envoi) : **scope sensible**.
- Le même fournisseur Google sert aussi à la **connexion OIDC**, mais dans un flux distinct et avec des scopes minimaux (voir §3.2).

**Contraintes de l'écran de consentement :**

- En statut **« Testing »** : 100 utilisateurs de test maximum, à déclarer à la main, et **les refresh tokens expirent au bout de 7 jours**. Il faut donc reconnecter Gmail chaque semaine, à prévoir pour la démo.
- En **production non vérifiée** : l'avertissement « application non validée » s'affiche et le nombre d'utilisateurs reste plafonné. La vérification complète (audit de sécurité pour les scopes restreints) n'est pas réaliste dans le cadre du projet.

### 6.3 Actions

| id | Description | Paramètres | Outputs | Clé de déduplication |
|---|---|---|---|---|
| `gmail.email_received` | Un mail correspondant à un filtre arrive | `from` (optionnel), `subject_contains` (optionnel), `label` (optionnel) | `message_id`, `thread_id`, `from`, `to`, `subject`, `snippet`, `received_at`, `has_attachment` | `message_id` |
| `gmail.email_starred` | Un mail est marqué comme suivi (étoile) | aucun | `message_id`, `from`, `subject`, `snippet` | `message_id + "STARRED"` |

**Détection :** polling incrémental. On mémorise le dernier `historyId` connu pour chaque connexion, puis on appelle `users.history.list?startHistoryId=...` qui renvoie uniquement les changements. Si l'`historyId` est trop ancien (erreur `404`), on se resynchronise sans redéclencher les anciens mails.
Alternative étudiée : `users.watch` + Google Cloud Pub/Sub (push). C'est plus réactif, mais il faut configurer Pub/Sub et exposer un endpoint public : écarté pour le MVP.

### 6.4 REActions

| id | Description | Paramètres | Outputs |
|---|---|---|---|
| `gmail.send_email` | Envoie un mail depuis le compte de l'utilisateur | `to`, `subject` (template), `body` (template) | `message_id`, `thread_id` |
| `gmail.reply_email` | Répond dans un fil existant | `thread_id` (template), `body` (template) | `message_id` |

L'envoi passe par `users.messages.send`, avec un message MIME encodé en base64url. Les en-têtes (`To`, `Subject`) sont **nettoyés des retours à la ligne** pour empêcher l'injection d'en-têtes via une valeur substituée.

### 6.5 Limites et pièges

- Quotas d'unités par utilisateur et par seconde : le polling incrémental en consomme très peu.
- Vérifier que `to` est une adresse valide après substitution, avant tout envoi.
- Ne jamais stocker le corps complet des mails : on ne publie que les clés déclarées (minimisation des données, utile si on prend `SEC-GDPR`).

---

## 7. Spotify

### 7.1 Cas d'usage

La musique de la communauté : une playlist collaborative du serveur dont chaque ajout est annoncé sur Discord, ou une playlist créée automatiquement pour chaque live Twitch.

### 7.2 Authentification

- Application déclarée sur le Spotify Developer Dashboard, flux Authorization Code. Access token valable 1 h, rafraîchi par refresh token.
- Scopes : `playlist-read-private`, `playlist-read-collaborative`, `playlist-modify-public`, `playlist-modify-private`.

**⚠️ Contrainte forte (règles du Development Mode depuis février 2026) :**

- le **propriétaire de l'application doit avoir un abonnement Spotify Premium** actif, sinon l'application cesse de fonctionner ;
- **5 utilisateurs autorisés maximum** par application, à déclarer à la main dans le dashboard ;
- une partie des endpoints a été retirée ou modifiée (voir §7.5).

En pratique, seuls les comptes de l'équipe pourront connecter Spotify, et un évaluateur ne pourra pas connecter le sien. À présenter honnêtement en soutenance et à couvrir par l'enregistrement de secours.

### 7.3 Actions

| id | Description | Paramètres | Outputs | Clé de déduplication |
|---|---|---|---|---|
| `spotify.track_added_to_playlist` | Un titre est ajouté à une playlist | `playlist_id` (playlist possédée ou collaborative) | `track_name`, `artists`, `track_uri`, `track_url`, `added_by`, `added_at` | `playlist_id + track_uri + added_at` |
| `spotify.track_played` | L'utilisateur a écouté un titre | aucun | `track_name`, `artists`, `track_url`, `played_at` | `played_at + track_uri` |

**Détection :** polling (Spotify ne propose pas de webhooks).

- `track_added_to_playlist` : `GET /playlists/{id}/items`, en comparant avec le dernier `added_at` vu.
- `track_played` : `GET /me/player/recently-played?after=<timestamp>` (scope `user-read-recently-played`). **Disponibilité en Development Mode à confirmer par un PoC.**

### 7.4 REActions

| id | Description | Paramètres | Outputs |
|---|---|---|---|
| `spotify.add_to_playlist` | Ajoute un titre à une playlist | `playlist_id`, `query` (template, recherche « titre artiste ») ou `track_uri` | `track_uri`, `track_name`, `playlist_url` |
| `spotify.create_playlist` | Crée une playlist | `name` (template), `description` (template), `public` | `playlist_id`, `playlist_url` |

### 7.5 Changements d'API à respecter (Development Mode 2026)

| Ancien endpoint | À utiliser maintenant |
|---|---|
| `GET/POST /playlists/{id}/tracks` | `GET/POST /playlists/{id}/items` |
| `POST /users/{user_id}/playlists` | `POST /me/playlists` |
| `/me/tracks`, `/me/albums` (sauvegarde) | `PUT /me/library`, `DELETE /me/library` (URIs Spotify) |
| `GET /search` limité à 50 résultats | `limit` limité à **10** (5 par défaut) |

Le champ `email` n'est plus renvoyé par `GET /me` : Spotify ne peut donc pas servir à identifier un utilisateur par son adresse.

---

## 8. Twitch

### 8.1 Cas d'usage

Les lives des membres : annoncer automatiquement un live sur Discord, souhaiter la bienvenue aux nouveaux followers dans le chat, créer un clip quand quelqu'un le demande sur Discord.

### 8.2 Authentification

- Application déclarée sur la Twitch Developer Console, flux Authorization Code. Les **user access tokens** expirent après quelques heures et se rafraîchissent avec le refresh token.
- Twitch supporte **OIDC** (scope `openid`) : c'est un second fournisseur possible pour la connexion.
- Twitch **impose de valider les tokens régulièrement** (`GET https://id.twitch.tv/oauth2/validate`, au moins une fois par heure pour une session active) : à intégrer dans le worker des hooks.
- Scopes selon les composants : `moderator:read:followers`, `user:write:chat`, `channel:manage:broadcast`, `clips:edit`.

### 8.3 Actions

| id | Description | Paramètres | Outputs | Clé de déduplication |
|---|---|---|---|---|
| `twitch.stream_online` | Une chaîne commence un live | `broadcaster_login` | `broadcaster_name`, `title`, `game_name`, `started_at`, `url` | `stream.id` |
| `twitch.stream_offline` | Un live se termine | `broadcaster_login` | `broadcaster_name`, `ended_at` | `broadcaster_id + ended_at` |
| `twitch.new_follower` | Quelqu'un suit la chaîne de l'utilisateur | aucun (chaîne connectée) | `follower_name`, `followed_at` | `follower_id + followed_at` |

**Détection :**

- **EventSub** (`stream.online`, `stream.offline`, `channel.follow` v2) via le transport **webhook** : abonnements créés avec un **app access token**, callback HTTPS sur le port 443, signature `Twitch-Eventsub-Message-Signature` vérifiée, défi de vérification (`webhook_callback_verification`) traité, et `Twitch-Eventsub-Message-Id` utilisé pour dédupliquer les renvois.
- **Repli en local** (sans URL publique) : polling de `GET /helix/streams?user_login=...` (et `GET /channels/followers`), en comparant avec l'état précédent.

### 8.4 REActions

| id | Description | Paramètres | Outputs |
|---|---|---|---|
| `twitch.send_chat_message` | Envoie un message dans le chat d'une chaîne | `broadcaster_login`, `message` (template) | `message_id` |
| `twitch.update_stream_title` | Modifie le titre du live de l'utilisateur | `title` (template) | `title` |
| `twitch.create_clip` | Crée un clip du live en cours | `broadcaster_login` | `clip_id`, `edit_url` |

`create_clip` échoue si la chaîne n'est pas en live : on renvoie l'erreur explicite `CHANNEL_OFFLINE` plutôt qu'un échec générique.

---

## 9. Stratégie des hooks

### 9.1 Choix par service

| Service | MVP | Cible | Raison |
|---|---|---|---|
| Discord | Gateway (bot) | Gateway | Seule façon de recevoir les messages en temps réel |
| GitHub | Polling + ETag | Webhooks | Les webhooks demandent une URL publique |
| Gmail | Polling `historyId` | Polling `historyId` | Pub/Sub trop coûteux à configurer pour le gain |
| Spotify | Polling | Polling | Pas de webhooks chez Spotify |
| Twitch | Polling | EventSub webhook | Même raison que GitHub |

### 9.2 Ne jamais traiter deux fois le même événement

Exigence du sujet : un hook ne doit pas considérer indéfiniment la même occurrence comme un nouvel événement.

1. Chaque Action définit une **clé de déduplication** (colonne « Clé de déduplication » des tableaux ci-dessus).
2. Avant de déclencher un workflow, on insère `(workflow_id, event_key)` dans une table `processed_event` munie d'une **contrainte d'unicité**. Si l'insertion échoue, l'événement a déjà été traité et on l'ignore. Cela reste vrai même si deux workers voient l'événement en même temps.
3. Chaque hook de polling persiste un **curseur** (`historyId`, `since`, `added_at`, ETag) dans `hook_state`. Après un redémarrage du serveur, on repart du curseur au lieu de tout relire.
4. **Premier lancement d'un workflow :** le curseur est initialisé à « maintenant ». Les événements antérieurs à l'activation ne déclenchent rien (sinon l'activation d'un workflow GitHub enverrait 300 messages Discord).

### 9.3 Intervalle de polling

Proposition : 60 s par défaut, configurable par variable d'environnement. Un hook désactivé (workflow off, connexion expirée) n'est plus interrogé.

---

## 10. Exemples de workflows

Chaque workflow doit faire gagner un temps réel à son utilisateur. Ceux-ci servent de démonstration.

### 10.1 Tri des bugs (workflow de démonstration : 4 REActions)

```
[github.issue_opened  repo=team/app  label=bug]
            │
   [condition : {{ trigger.labels }} contient "critical"]
        │ oui                                   │ non
        ├─ discord.send_message  #urgences      └─ discord.send_message  #bugs
        │    "🔴 {{ trigger.title }} {{ trigger.url }}"
        ├─ gmail.send_email  lead@team.dev
        │    sujet "Bug critique #{{ trigger.number }}"
        ├─ github.add_label  "triage-en-cours"
        └─ github.comment_issue
             "Pris en charge, l'équipe est prévenue."
```

Gain : personne n'a besoin de surveiller GitHub ; les bugs critiques arrivent tout de suite aux bonnes personnes par le bon canal.

### 10.2 Annonce de live (MVP : 1 trigger, 2 REActions, 1 condition)

```
[twitch.stream_online  broadcaster=membre_x]
   ├─ discord.send_message  #lives  "🎥 {{ trigger.broadcaster_name }} est en live : {{ trigger.title }} {{ trigger.url }}"
   └─ [condition : {{ trigger.game_name }} == "Just Chatting"]
          oui → spotify.create_playlist  "Stream du {{ trigger.started_at }}"
          non → twitch.send_chat_message  "Bon live à tous !"
```

### 10.3 De Discord à GitHub (AREA simple)

```
[discord.reaction_added  emoji=✅  #idées]  →  github.create_issue  title="{{ trigger.message_content }}"
```

### 10.4 Playlist de la communauté (AREA simple)

```
[spotify.track_added_to_playlist  playlist=Playlist du serveur]  →  discord.send_message  "🎵 {{ trigger.added_by }} a ajouté {{ trigger.track_name }} - {{ trigger.artists }}"
```

---

## 11. Conformité avec le sujet

| Exigence | Valeur | Statut |
|---|---|---|
| S ≥ 1 + M | S = 5 | ✅ si **M ≤ 4**. Avec 5 membres ou plus, il faut un 6e service. |
| Au moins la moitié des services en OAuth2 | 5 / 5 | ✅ |
| A + R ≥ 2M + 2 | A + R = 13 + 12 = **25** | ✅ (le minimum est 12 pour M = 5) |
| Chaque service a au moins 2 composants | min. 4 par service | ✅ |
| Authentification OIDC | Google (et Twitch) | ✅ à implémenter via Better Auth |
| Catalogue exposé et découvrable | `GET /services` | ✅ (§2.3) |
| Workflow à 4 REActions minimum | §10.1 | ✅ |

> Rappel du sujet : le décompte se fait sur le client **le moins complet**. Un composant disponible sur le web mais pas sur le mobile ne compte pas. Ne pas oublier non plus que le mobile doit **lister, activer et désactiver** les workflows qui utilisent ces composants, et montrer ce qu'ils ont fait.

---

## 12. Risques et points à vérifier par PoC

| Risque | Impact | Mitigation | PoC à faire |
|---|---|---|---|
| Spotify : Premium obligatoire, 5 utilisateurs max | Démo limitée aux comptes de l'équipe | Un membre Premium propriétaire de l'app ; enregistrement vidéo de secours | Connexion OAuth + `GET /playlists/{id}/items` + `recently-played` en Development Mode |
| Gmail : refresh tokens expirés au bout de 7 jours en « Testing » | Hooks Gmail cassés en pleine démo | Reconnexion la veille ; état « Reconnecter » visible dans les clients | Mesurer la durée de vie réelle du refresh token |
| Discord : bot présent sur les serveurs de plusieurs utilisateurs | Un utilisateur pourrait cibler le serveur d'un autre | Vérifier `MANAGE_GUILD` à l'enregistrement | Bot qui lit un message et répond |
| Webhooks GitHub et Twitch : URL publique nécessaire | Pas de réception en local | Polling pour le MVP ; relais smee.io ou tunnel pour la démo | Vérification de signature sur un webhook reçu |
| Twitch : validation horaire des tokens | Non-respect des règles Twitch | Tâche planifiée de validation | Appel `oauth2/validate` |
| Évolution des API tierces | Composant cassé sans changement de notre côté | Tests de contrat par service + date de vérification en tête de doc | — |

---

## 13. Ajouter un nouveau service

Résumé (le détail sera dans `HOWTOCONTRIBUTE.md`) :

1. Créer le module `server/src/services/<service>/` qui implémente l'interface commune `ServiceProvider` (métadonnées, flux OAuth, liste des Actions et REActions).
2. Pour chaque Action, déclarer `params`, `outputs` et la **clé de déduplication**, puis implémenter le hook (polling, webhook ou socket).
3. Pour chaque REAction, déclarer `params` et `outputs`, puis implémenter `execute(context)`.
4. Enregistrer le module dans le registre des services : il apparaît automatiquement dans `GET /services`, sans modification des clients.
5. Ajouter les traductions (`<service>.<composant>.name` / `.description`) dans les clients web et mobile.
6. Ajouter les tests (unitaires sur le mapping des outputs, de contrat sur l'OpenAPI) et **compléter ce document**.

---

## Sources

- Discord Developer Docs — OAuth2, Gateway, intents : https://discord.com/developers/docs
- GitHub REST API — Issues, Pull requests, Webhooks, rate limits : https://docs.github.com/rest
- Gmail API — `users.history`, `users.messages.send`, scopes : https://developers.google.com/gmail/api
- Google — vérification des applications OAuth et statut « Testing » : https://support.google.com/cloud/answer/13463073
- Spotify — Migration guide, février 2026 : https://developer.spotify.com/documentation/web-api/tutorials/february-2026-migration-guide
- Spotify — Update on Developer Access and Platform Security (06/02/2026) : https://developer.spotify.com/blog/2026-02-06-update-on-developer-access-and-platform-security
- Twitch — EventSub, Managing Subscriptions : https://dev.twitch.tv/docs/eventsub/manage-subscriptions/
- Twitch — Authentication, OIDC, validation des tokens : https://dev.twitch.tv/docs/authentication
