# Git

This page explains how we use Git on AREA: how to name branches, how to write commit messages, and which type to use for each kind of change. How changes reach `dev` and `main` is covered in [merge requests](./merge_request.md).

**Contents:**

- [Why it matters](#why-it-matters)
- [Main branches](#main-branches)
- [Workflow at a glance](#workflow-at-a-glance)
- [Commit messages](#commit-messages)
- [Commit types](#commit-types)
- [Scopes](#scopes)
- [Branches](#branches)
- [Good habits](#good-habits)
- [Checklist](#checklist)

---

## Why it matters

- **The history is evidence.** The repository history supports each member's explanation of their own contribution. A readable history makes that easy (a pile of `fix stuff` commits makes it hard).
- **Everyone reads the same way.** With one convention, anyone can tell from `git log --oneline` what changed, where, and whether it is a feature, a fix or housekeeping.
- **It feeds the review.** A merge request whose commits are clean is faster to review (see [how to review](./merge_request.md#how-to-review)).

We follow the [Conventional Commits](https://www.conventionalcommits.org/en/v1.0.0/) standard, which is the most widely used commit norm.

---

## Main branches

The repository has two long-lived branches. Nobody pushes to either of them directly: every change goes through a merge request.

| Branch | Role                                                                                     | Receives merge requests from                                   |
| ------ | ---------------------------------------------------------------------------------------- | -------------------------------------------------------------- |
| `main` | **Production.** The version we deliver and that gets evaluated. Always builds and works. | `dev` only (a [release](./merge_request.md#releasing-to-main)) |
| `dev`  | **Development.** Where finished work is put together and tested before a release.        | Your work branches                                             |

- **Every work branch starts from `dev`** and its merge request targets `dev`. Never branch from `main` for normal work.
- **`main` only moves by releases:** when `dev` is stable, typically before each milestone delivery, the team merges `dev` into `main`.
- **`dev` can be briefly imperfect** (two features that work alone but clash together), but it must always build. If you break it, fixing it comes first.

Why two branches: `main` stays a version we can show or deliver at any moment, while `dev` gives us a place to integrate several members' work and catch problems before they reach it.

---

## Workflow at a glance

```bash
git switch dev
git pull                                  # start from an up-to-date dev
git checkout -b feat/github-push-action   # one branch per change
# ...work, then commit in small steps:
git add <files>
git commit -m "feat(server): add GitHub push action"
git push -u origin feat/github-push-action
# then open a merge request into dev, see merge_request.md
```

---

## Commit messages

### Format

```text
<type>(<scope>): <summary>

<body: optional, explains why>

<footer: optional, BREAKING CHANGE or issue reference>
```

| Part      | Rule                                                                                               |
| --------- | -------------------------------------------------------------------------------------------------- |
| `type`    | One of the [commit types](#commit-types) below, in lowercase.                                      |
| `scope`   | Optional. The part of the project touched, from the [scopes](#scopes) list, in parentheses.        |
| `summary` | Lowercase, imperative mood ("add", not "added" or "adds"), no final period, 72 characters at most. |
| `body`    | Optional. Separated by a blank line. Says **why** the change was needed, not what the diff shows.  |
| `footer`  | Optional. `BREAKING CHANGE: <what breaks>`, or `Refs: #12` to point to an issue.                   |

A good test for the summary: it should complete the sentence "If applied, this commit will …".

### Examples

```text
feat(server): add GitHub push action
fix(web): keep reaction order after drag and drop
docs: explain how to install Docker on WSL
refactor(server): move token encryption into its own module
test(server): cover duplicate hook events
chore: bump nestjs to 11.1
```

With a body:

```text
fix(server): refresh OAuth2 token before it expires

Tokens were refreshed only after a 401, so the first call of every
hour failed and the run was marked as failed. We now refresh when
less than five minutes remain.
```

### Breaking changes

Add `!` after the type or scope, and explain it in the footer. Use it when a change forces others to adapt: an API route renamed, a field removed, a migration that can't be rolled back.

```text
feat(server)!: rename /services to /catalog

BREAKING CHANGE: clients must call /catalog for service discovery.
```

### What to avoid

| Don't write                 | Why                                   | Write instead                                     |
| --------------------------- | ------------------------------------- | ------------------------------------------------- |
| `update`                    | Says nothing                          | `docs: add Windows setup to dependencies`         |
| `fix bug`                   | Which bug, where?                     | `fix(mobile): save server address on restart`     |
| `feat: Added login.`        | Past tense, capital, period           | `feat(web): add login form`                       |
| `feat: login, i18n and CSS` | Three changes in one commit           | Three commits, one per change                     |
| `wip`                       | Unfinished work in the shared history | Commit when a step works, or amend before pushing |

---

## Commit types

Pick the type that describes the **main** effect of the commit. If you hesitate between two, the commit probably does two things: split it.

| Type       | Use it when you…                                                                   | Example                                      |
| ---------- | ---------------------------------------------------------------------------------- | -------------------------------------------- |
| `feat`     | add something a user or a client can see or use: a route, an action, a screen      | `feat(server): add Discord message reaction` |
| `fix`      | correct behaviour that was wrong                                                   | `fix(web): show error when save fails`       |
| `docs`     | change documentation only (`docs/`, READMEs, code comments)                        | `docs: add merge request guide`              |
| `style`    | change formatting only: whitespace, semicolons, lint auto-fixes. No logic change.  | `style(web): apply prettier`                 |
| `refactor` | restructure code without changing what it does                                     | `refactor(server): split workflow validator` |
| `perf`     | make something faster or lighter without changing what it does                     | `perf(db): add index on queued jobs`         |
| `test`     | add or fix tests, with no change to the code under test                            | `test(server): cover token refresh failure`  |
| `build`    | change how the project is built: Dockerfiles, Compose, dependencies                | `build(docker): add mobile APK build stage`  |
| `ci`       | change the CI pipelines (GitHub Actions…)                                          | `ci: run tests on every merge request`       |
| `chore`    | do maintenance that fits nowhere else: tooling config, `.gitignore`, version bumps | `chore: ignore local env files`              |
| `revert`   | undo a previous commit (`git revert` writes the message for you)                   | `revert: feat(server): add Discord reaction` |

### Common hesitations

- **New feature with its tests:** `feat`. Tests that come with the code belong to the same commit; use `test` only for tests added on their own.
- **Fix with its test:** `fix`, same reason.
- **Adding a dependency for a feature:** part of the `feat` commit. Upgrading a dependency on its own: `chore`, or `build` if it changes how images are built.
- **Docs that come with a feature:** the same `feat` commit, or a separate `docs` commit in the same merge request. Both are fine; what matters is that they land together.
- **Renaming a file:** `refactor` if code, `docs` if documentation.

---

## Scopes

The scope is optional, but use it whenever a commit touches only one part of the project. It lets anyone filter the history (`git log --oneline --grep "(mobile)"`).

| Scope    | Part of the project            |
| -------- | ------------------------------ |
| `server` | NestJS API and worker          |
| `web`    | React web client               |
| `mobile` | Expo Android client            |
| `db`     | Schema, migrations, queries    |
| `docker` | Dockerfiles and `compose.yaml` |

The scopes follow the Compose services described in [tools](../technical/tools.md#docker-compose). If the project gains a new part, add its scope here. Leave the scope out for changes that span the whole repository (`docs: …`, `chore: …`).

---

## Branches

### Naming

Branches use the same types as commits: `<type>/<short-description>`, in lowercase with dashes.

| Branch                        | For           |
| ----------------------------- | ------------- |
| `feat/github-push-action`     | A new feature |
| `fix/token-refresh`           | A bug fix     |
| `docs/init-project-docs`      | Documentation |
| `refactor/workflow-validator` | Restructuring |
| `chore/update-dependencies`   | Maintenance   |

Keep the description short (two to four words) and specific. If a branch starts to cover several unrelated things, split it.

### Lifetime

- One branch per change, created from an up-to-date `dev`.
- Keep it short-lived: a few days at most. Long branches drift away from `dev` and are painful to merge.
- Delete it once its merge request is merged, keeping an archive tag: run `archive_branch` (see [archiving a merged branch](./branch_archive.md)).

### Keeping up with `dev`

When `dev` moves while you work, bring its changes into your branch before asking for a review:

```bash
git fetch origin
git rebase origin/dev           # replay your commits on top of dev
# fix conflicts if any, then: git add <files> && git rebase --continue
git push --force-with-lease     # rebase rewrites your branch, so a plain push is refused
```

Only force-push **your own** branch, and always with `--force-with-lease`, which refuses if someone else pushed in the meantime. If someone else works on the same branch, use `git merge origin/dev` instead and push normally.

---

## Good habits

- **Commit small and often.** One commit = one logical step that works. It is easier to review, to revert and to explain.
- **Review before committing.** `git diff --staged` shows exactly what goes in. Stage with `git add <files>` or `git add -p` rather than `git add .`.
- **Never commit secrets.** No `.env`, tokens, passwords or keys. If one slips in, tell the team: deleting it in a later commit doesn't remove it from the history, it has to be revoked.
- **Fix your last commit** before pushing with `git commit --amend`. After pushing, add a new commit instead, unless the branch is only yours.
- **Pull before you start**, not only before you push.

---

## Checklist

Before pushing:

- [ ] I am on my own branch, created from `dev` (not `dev` or `main` itself), and its name follows `<type>/<short-description>`.
- [ ] Each commit message follows `<type>(<scope>): <summary>`, in lowercase and in the imperative.
- [ ] Each commit does one thing, and its type matches that thing.
- [ ] No secret, no generated file, no unrelated change is staged.
- [ ] My branch is up to date with `dev`.
