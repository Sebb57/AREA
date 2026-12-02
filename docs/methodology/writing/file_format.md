# File and folder names

This page explains how to name the files and folders inside [`docs/`](../../). It covers names only: how to write the content of a page is described in [writing technical docs](./technical.md).

**Contents:**

- [Naming rules](#naming-rules)
- [Examples](#examples)
- [Exceptions](#exceptions)
- [Renaming a file](#renaming-a-file)
- [Checklist](#checklist)

---

## Naming rules

These rules apply to every file and folder in `docs/`, at any depth.

| Rule                                    | Do                      | Don't                                           |
| --------------------------------------- | ----------------------- | ----------------------------------------------- |
| Lowercase only                          | `final_architecture.md` | `Final_Architecture.md`, `FinalArchitecture.md` |
| Words separated by an underscore `_`    | `merge_request.md`      | `merge request.md`, `merge-request.md`          |
| English words, ASCII letters and digits | `project_management.md` | `gestion_de_projet.md`, `cohérence.md`          |
| Short, naming the subject               | `persistence.md`        | `how_we_chose_the_database_for_area.md`         |
| No dates or versions in the name        | `orm.md`                | `orm_v2.md`, `orm_2026_11.md`                   |
| Markdown pages end in `.md`             | `tools.md`              | `tools.markdown`, `tools.txt`                   |

Additional points:

- **One subject per file.** If a page needs two names joined by `and`, it is probably two pages.
- **Folders follow the same rules** and are named after what they group, usually as a noun: `selection/`, `architecture/`, `decisions/`.
- **Names of people are allowed** when the page belongs to someone (a proposal, for example), but stay lowercase (example: `architecture_yanis.md`).
- **Ordered files start with a number** padded with zeros, so they sort correctly: `0001_nestjs_for_the_back_end.md`. This is used for [architecture decision records](./technical.md#architecture-decision-records).

---

## Exceptions

| File                                                            | Why it keeps its name                                                                |
| --------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| `README.md`                                                     | Uppercase by convention: GitHub shows it automatically as the summary of its folder. |
| `README.md`, `HOWTOCONTRIBUTE.md` at the repository root        | Names required by the subject.                                                       |
| Files we didn't write, like the subject PDFs in `docs/project/` | They keep the name they were given, so they can be matched with the original.        |

Anything else that doesn't follow the rules should be renamed.
