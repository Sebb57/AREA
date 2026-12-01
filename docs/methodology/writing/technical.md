# Writing technical documentation

This page explains how to write and maintain the pages in [`docs/technical/`](../../technical/README.md): what belongs there, how a page is laid out, and the conventions every page follows so the folder reads as one document.

**Contents:**

- [Why it matters](#why-it-matters)
- [What goes in the technical docs](#what-goes-in-the-technical-docs)
- [Where pages live](#where-pages-live)
- [Page structure](#page-structure)
- [Writing style](#writing-style)
- [Formatting conventions](#formatting-conventions)
- [Architecture decision records](#architecture-decision-records)
- [Keeping docs up to date](#keeping-docs-up-to-date)
- [Checklist](#checklist)

---

## Why it matters

The technical documentation is graded, and it is what lets someone else take over the project. The subject asks that "following your documentation allows anyone to build and run the project".

It is also the evidence for each member's architecture defense: by the Final milestone, everyone must explain one decision they contributed to, with the need, alternatives, evidence, decision, trade-offs and observed result. If that reasoning is written down as it happens, the defense is mostly done.

---

## What goes in the technical docs

The technical docs are for people who **build, run or extend** AREA. Things written for other readers go elsewhere:

| Content                                                         | Where it goes                                  |
| --------------------------------------------------------------- | ---------------------------------------------- |
| How the product is built, how it works inside, and why          | [`docs/technical/`](../../technical/README.md) |
| How to use AREA as an end user                                  | [`docs/user/`](../../user/README.md)           |
| How the team works: Git, merge requests, planning, writing docs | [`docs/methodology/`](../README.md)            |
| Setup, operation and public API, in short                       | `README.md` at the repository root             |
| How to add services, actions, reactions and workflow nodes      | `HOWTOCONTRIBUTE.md` at the repository root    |

The subject requires the technical docs to cover, at least:

- the workflow model and its failure semantics;
- the persistence model and important data structures;
- the selected additional requirements, and where each acceptance criterion can be observed;
- important architectural decisions, including alternatives considered, consequences and later revisions.

Each of these has a row in the [technical README](../../technical/README.md#contents). If you write one, update its row.

---

## Where pages live

- One subject per file, in `docs/technical/`.
- File names are lowercase English words separated by underscores: `workflow_model.md`, `persistence_model.md`. The only exception is `README.md`, which is the folder's summary. See [file and folder names](./file_format.md) for the full rules.
- Architecture decision records go in `docs/technical/decisions/` (see [below](#architecture-decision-records)).
- Technology selection documents go in `docs/technical/selection/`, with a summary in its `README.md`.
- Every page is linked from the [Contents table](../../technical/README.md#contents) of the technical README, with a one-line description and a status. A page nobody can reach from the README doesn't exist.
- Images and diagrams go next to the page that uses them, in an `assets/` folder, and are referenced with a relative path.

---

## Page structure

Every page follows the same skeleton, so readers always know where to look:

```markdown
# Page title

One or two sentences: what this page covers and who it is for.

**Contents:**

- [First section](#first-section)
- [Second section](#second-section)

---

## First section

...

---

## Second section

...
```

- **Title**: a single `#` heading, short, naming the subject (`# Persistence model`, not `# How we store things in the database`).
- **Introduction**: say what the page covers and, if useful, what it doesn't and where to find that instead.
- **Contents**: a bullet list of links to the `##` sections. Skip it on pages with fewer than three sections.
- **Sections**: `##` for the main sections, separated by a `---` line; `###` and `####` inside them. Don't skip levels.
- **Links to other pages** instead of copying their content. If two pages need the same table, one owns it and the other links to it (the technology choices, for example, live in the [technology selection summary](../../technical/selection/README.md)).

---

## Writing style

- **English**, plain and direct. Short sentences. Assume the reader is a student who just joined the team.
- **Talk to the reader** as "you" for instructions, and use "we" for the team's choices ("We use PostgreSQL because…").
- **Give the reason**, not only the rule or the choice. "Clone inside the WSL file system, because file watching is much faster there" is useful; "Clone inside WSL" is not enough.
- **Say what is decided and what isn't.** If something is still open, write it, and link the question or merge request where it will be settled.
- **Be concrete.** Name the file, the command, the endpoint, the table. Prefer an example to a paragraph.
- **Be honest about limits.** If a figure comes from a project's own benchmark, or a feature isn't tested, say so. The [benchmarks we used](../../technical/selection/README.md#benchmarks-we-used) for the technology selection show how: each one comes with its setup and date.
- **Use the project's words** consistently: _service_, _action_, _reaction_, _workflow_, _node_, _hook_, _run_. Don't call the same thing two names on two pages.

---

## Formatting conventions

| Element                       | Convention                                                                                                                                                                                                                                 |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Commands                      | In a fenced code block with its language (`bash`, `powershell`), one command per line, with a short `#` comment if needed.                                                                                                                 |
| Expected output               | Say what the reader should see after the command ("should print `v24…`").                                                                                                                                                                  |
| File, command, key            | In backticks: `compose.yaml`, `docker compose up`, `DATABASE_URL`.                                                                                                                                                                         |
| Comparisons, lists of options | A table. Keep columns aligned in the source so it stays readable without rendering.                                                                                                                                                        |
| Steps in order                | A numbered list.                                                                                                                                                                                                                           |
| Checklists                    | `- [ ]` items, in a final `## Checklist` section.                                                                                                                                                                                          |
| Emphasis                      | `**bold**` for words the reader must not miss, `_italics_` for terms and status markers. Use both sparingly.                                                                                                                               |
| Notes and warnings            | A `>` quote block, starting with a bold word: `> **Note:**`, `> **Warning:**`, or `> **Choice:**` for a decision summary.                                                                                                                  |
| Links                         | Relative paths starting with `./` or `../` inside the repository, full URLs for external sites. Link to official docs.                                                                                                                     |
| Link text                     | The name of the page or section (`[Tools](./tools.md)`, `[installation steps](./dependencies.md#how-to-install)`), never a bare file name or "here". Use a path in backticks only when you mean the folder itself (``[`docs/user/`](…)``). |
| Placeholders                  | `<like-this>` inside commands (`<repository-url>`), `_to fill_` inside tables.                                                                                                                                                             |

### Status markers

Docs are often written before the code exists. Mark it, rather than leaving an empty heading or describing something that doesn't work yet:

| Marker      | Where                             | Meaning                                                  |
| ----------- | --------------------------------- | -------------------------------------------------------- |
| _(planned)_ | After a section title or sentence | Describes what we intend to build; it doesn't exist yet. |
| _to fill_   | In a table cell                   | The value is not known yet (a port, a path, a version).  |
| To write    | Status column of the README       | The page is required but doesn't exist yet.              |
| Written     | Status column of the README       | The page exists and matches the code.                    |

When the thing exists, remove the marker in the same merge request that adds it.

---

## Architecture decision records

An architecture decision record (ADR) is a short page that captures **one** important decision. It is the main evidence for the individual architecture defense, so every member should write or co-write at least one.

Write one when a choice is hard to undo or affects several members: a technology, a data model, how the worker claims jobs, how tokens are stored, the shape of the service discovery endpoint…

Files are numbered in order: `docs/technical/decisions/0001_nestjs_for_the_back_end.md`. Never reuse a number. Use this template:

```markdown
# 0001. NestJS for the back-end

- **Status:** Proposed | Accepted | Superseded by [0007](./0007_...md)
- **Date:** YYYY-MM-DD
- **Authors:** names of the members who contributed

## Need

What problem we had to solve, and the constraints (subject requirements, team, time).

## Alternatives

The options we considered, including the one we rejected first.

## Evidence

What we measured or tried: benchmarks, prototypes, documentation. Link to them.

## Decision

What we chose, in one or two sentences.

## Trade-offs

What we gain, what it costs us, and what becomes harder.

## Observed result

Filled in later: how it worked out in practice. Leave it as _to fill_ until then.

## Revisions

Dated notes when the decision is revisited.
```

Don't rewrite history: if a decision changes, mark the old record _Superseded_ and write a new one that links back to it. The subject explicitly asks for "later revisions".

---

## Keeping docs up to date

- A change that makes a page wrong updates it **in the same merge request**. Reviewers check it (see [what to check](../merge_request.md#what-to-check)).
- When you add a page, add its row to the [technical README](../../technical/README.md#contents). When you finish one, change its status.
- When you rename a heading, search the docs for links to its anchor: `grep -rn "#old-heading" docs/`.
- If you notice a page is out of date and can't fix it now, open an issue rather than leaving it silently wrong.

---

## Checklist

Before opening a merge request that touches `docs/technical/`:

- [ ] The page has a title, an introduction, and a Contents list if it has three sections or more.
- [ ] It is linked from the technical README, with the right status.
- [ ] Every command was run at least once, and its expected result is stated.
- [ ] Unfinished parts are marked _(planned)_ or _to fill_.
- [ ] Choices come with their reason; open questions are stated as open.
- [ ] All relative links and anchors work.
- [ ] No secret, token or personal data in examples. Use placeholders.
