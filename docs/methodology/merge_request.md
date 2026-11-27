# Merge requests

This page explains why, when and how you make your merge requests, and how to review someone else's. Branch names and commit messages are covered in [Git](./git.md).

> **Note:** our repository is on GitHub, which calls them _pull requests_. It is the same thing: in this documentation we say _merge request_.

**Contents:**

- [Why](#why)
- [When](#when)
- [How to open one](#how-to-open-one)
- [How to review](#how-to-review)
- [Answering a review](#answering-a-review)
- [Merging](#merging)
- [Releasing to main](#releasing-to-main)
- [Checklist](#checklist)

---

## Why

Merge requests are how every change reaches `dev`, and how `dev` reaches `main`: features, fixes, documentation, configuration. Nobody pushes to `dev` or `main` directly (see [main branches](./git.md#main-branches)).

- **`dev` and `main` keep working.** Each change is checked by someone else before it lands.
- **Knowledge is shared.** The reviewer learns the code they review; nobody is the only person who knows a part of the project.
- **It leaves evidence.** The description, comments and decisions stay attached to the change. They are part of what each member uses to explain their contribution at the defense.

---

## When

### Ready to merge

Open a merge request when the change on your branch is done. "Done" means:

- [ ] It does what it says, and you tried it yourself (see [Make sure it works](#make-sure-it-works)).
- [ ] The whole stack still builds and runs with `docker compose up --build`.
- [ ] Tests pass, and new behaviour comes with tests.
- [ ] Linters and type checks pass.
- [ ] Documentation that the change makes wrong is updated in the same merge request (see [writing technical docs](./writting/technical.md#keeping-docs-up-to-date)).
- [ ] Commits follow the [Git conventions](./git.md#commit-messages), and the branch is up to date with `dev`.

Until the project is scaffolded, the build, test and lint items apply as soon as the corresponding [scripts](../technical/tools.md#packagejson-scripts) exist.

### Draft merge requests

Want feedback before it is done, for example on an approach? Open it as a **draft** (on GitHub: _Create draft pull request_) and say in the description what you want feedback on. Drafts can't be merged. Mark it _Ready for review_ when it meets the list above.

### Size

Keep merge requests small: one feature, one fix, one topic. As a rough guide, if the diff is more than a few hundred lines, or if the Changes list mixes unrelated items, split it. A small merge request is reviewed the same day; a big one waits.

---

## How to open one

### 1. Push your branch

```bash
git fetch origin
git rebase origin/dev         # see git.md, "Keeping up with dev"
git push -u origin <branch>
```

### 2. Create the merge request

On GitHub, use the _Compare & pull request_ button that appears after the push, and check that the **base branch is `dev`**. Or use the command line:

```bash
gh pr create --base dev --title "<title>" --body-file <description.md>
```

### 3. Write the title

The title follows the same format as a [commit message](./git.md#format): `<type>(<scope>): <summary>`. It describes the whole merge request.

```text
feat(server): add GitHub push action
docs: add Git and merge request guides
```

### 4. Write the description

Every description uses this format. `# Changes` is required; `# How to test` is required as soon as there is something to run; `# Notes` is optional.

```markdown
# Changes

- First change, in one line
- Second change
- ...

# How to test

1. Step to reproduce
2. What you should see

# Notes

Anything the reviewer should know: decisions taken, known limits, follow-ups.
```

| Section         | What to write                                                                                                                                                                      |
| --------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `# Changes`     | One bullet per change, starting with a verb ("Add", "Fix", "Move"). Name the file, route or screen concerned. A reviewer should know what to expect in the diff before opening it. |
| `# How to test` | Numbered steps a reviewer can follow, with the expected result. Commands in code blocks.                                                                                           |
| `# Notes`       | Why you chose this approach, what you left out on purpose, what still needs doing. Link related issues or merge requests.                                                          |

Example:

```markdown
# Changes

- Add `docs/methodology/git.md`: commit and branch conventions
- Add `docs/methodology/merge_request.md`: how to open and review merge requests
- Link both pages from the methodology README

# How to test

1. Open each new page on GitHub and check that it renders.
2. Click every link: they should all open the right page and section.

# Notes

Commit types follow Conventional Commits, so older `doc:` commits use a different spelling than the new `docs:`.
```

### 5. Ask for a review

- Assign **at least one reviewer**, ideally someone who works near the code you changed, and from time to time someone who doesn't, to spread knowledge.
- Assign yourself as the author.
- Tell the reviewer if it is urgent; otherwise, reviews are expected within one working day.

---

## How to review

Reviewing is real work, and it counts as much as writing code. Take the time to do it properly.

### Read every file

1. Read the description first: the `# Changes` list tells you what to expect.
2. Open the _Files changed_ tab and read **each file**, all the way through. Mark each one as _Viewed_ when you're done so you don't lose track.
3. Check that the diff matches the Changes list: nothing missing, nothing unexpected.

### Leave comments

Comment directly on the line concerned (click the `+` next to it), so the author sees exactly what you mean. To comment on several lines, drag over them.

Start each comment with its kind, so the author knows what is expected:

| Prefix        | Meaning                                                         | Blocks the merge? |
| ------------- | --------------------------------------------------------------- | ----------------- |
| `blocking:`   | A bug, a security issue, a broken requirement                   | Yes               |
| `question:`   | You don't understand something; the answer may lead to a change | Until answered    |
| `suggestion:` | A better way to do it, up to the author                         | No                |
| `nit:`        | A small detail: naming, typo, formatting                        | No                |

Write comments that help:

- **Be specific.** "This query runs once per reaction, could it be one query for the workflow?" rather than "this is slow".
- **Say why.** Point to the doc, the convention or the risk.
- **Talk about the code, not the person.** "This function…", not "you…".
- **Say what is good, too.** It tells the author what to keep doing.

GitHub's _Add a suggestion_ button lets you propose the exact replacement for a line; the author can apply it in one click.

### Make sure it works

Reading is not enough: run the change.

```bash
gh pr checkout <number>            # or: git fetch origin && git switch <branch>
docker compose up --build          # the whole stack still builds and starts
```

Then:

- Follow the `# How to test` steps and check you get the expected result.
- Try at least one case the author didn't list: an empty field, a wrong value, a service that fails.
- Run the tests and linters (see [scripts](../technical/tools.md#packagejson-scripts)).
- For a front-end change, check the keyboard navigation and both languages on the screens touched.

### What to check

| Area          | Questions                                                                                       |
| ------------- | ----------------------------------------------------------------------------------------------- |
| Correctness   | Does it do what the description says? What happens on errors, empty input, retries?             |
| Security      | Is input validated? Are secrets kept out of the code and the logs? Are tokens stored encrypted? |
| Tests         | Do the important success and failure paths have tests? Do they fail if the code is broken?      |
| Readability   | Could you maintain this code tomorrow? Are names clear?                                         |
| Conventions   | Do commits, title and description follow [Git](./git.md) and this page?                         |
| Documentation | Is every page the change makes wrong updated? Are new pages linked from their README?           |

### Submit the review

When you have gone through every file, click _Review changes_ and pick one:

| Choice              | When                                                           |
| ------------------- | -------------------------------------------------------------- |
| **Approve**         | No `blocking:` comment left. Suggestions and nits are fine.    |
| **Request changes** | At least one `blocking:` comment.                              |
| **Comment**         | Only questions, or you reviewed part of it and say which part. |

---

## Answering a review

- **Answer every comment**, even with "Done" or a short reason why you disagree. Silence leaves the reviewer guessing.
- **Push fixes as new commits** on the same branch, so the reviewer can see what changed since their review. Don't force-push during a review unless you need to rebase on `dev`.
- **Let the reviewer resolve** the conversations they opened, once they've checked your answer.
- **Disagree openly.** If you and the reviewer can't agree, ask a third member or bring it to the next team meeting rather than going back and forth.
- When everything is answered, click _Re-request review_.

---

## Merging

- A merge request needs **at least one approval** and no unresolved `blocking:` comment.
- The **author** merges into `dev`, once it is approved and up to date with `dev`.
- Use **Create a merge commit** so every commit stays in the history of `dev`, then `main`, with its author. The history is evidence of each member's contribution, so we don't squash it away. Clean up messy commits _before_ asking for a review instead (see [Git](./git.md#good-habits)).
- Delete the branch after merging (GitHub offers a button).
- If something breaks on `dev` after a merge, the author fixes it first, or reverts it with `git revert` and a new merge request.

---

## Releasing to main

`main` is production: it only receives `dev`, through a release merge request.

### When

When `dev` is stable and the team agrees, typically before each milestone delivery. Don't wait for a milestone to release if `dev` has a working version worth keeping.

### How

1. Check that `dev` meets [ready to merge](#ready-to-merge) as a whole: full stack builds with `docker compose up --build`, tests pass, docs are up to date.
2. Open a merge request from `dev` into `main`:

   ```bash
   gh pr create --base main --head dev --title "chore: release <milestone or summary>"
   ```

3. In `# Changes`, list the merge requests included since the last release (GitHub links them if you write `#<number>`).
4. It needs the approval of **at least two members**, since it changes what gets delivered.
5. Merge with a merge commit. Do not delete `dev`.

### Urgent fix on main

If `main` itself is broken and can't wait for the next release, branch from `main` (`fix/<description>`), open a merge request into `main`, then merge `main` back into `dev` so the fix isn't lost:

```bash
git switch dev && git pull
git merge origin/main
git push
```

---

## Checklist

Before asking for a review:

- [ ] The change meets [ready to merge](#ready-to-merge), and the base branch is `dev`.
- [ ] The title follows `<type>(<scope>): <summary>`.
- [ ] The description has `# Changes`, and `# How to test` if there is anything to run.
- [ ] At least one reviewer is assigned.

Before approving:

- [ ] I read every file in the diff.
- [ ] I ran the change and followed the `# How to test` steps.
- [ ] Every comment I left has a prefix, and no `blocking:` one is unanswered.
