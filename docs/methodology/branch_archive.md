# Archiving a merged branch

This page explains what to do with your branch once its merge request is merged: keep a tag that points to it, then delete it locally and on GitHub. It gives the `archive_branch` shell function that does it in one command, and the Git commands it runs if you prefer to type them.

**Contents:**

- [Why archive](#why-archive)
- [When to archive](#when-to-archive)
- [Install the archive_branch function](#install-the-archive_branch-function)
- [Use it](#use-it)
- [What it does](#what-it-does)
- [Do it by hand](#do-it-by-hand)
- [Find or restore an archived branch](#find-or-restore-an-archived-branch)
- [Troubleshooting](#troubleshooting)
- [Checklist](#checklist)

---

## Why archive

[Git](./git.md#lifetime) asks you to delete a branch once its merge request is merged, so the branch list only shows work in progress. Deleting it outright loses its name and where it ended. An **archive tag** keeps both:

- The tag `archive/<date>-<branch>` points to the last commit of the branch. Anyone can find it with `git tag -l 'archive/*'` and recreate the branch from it.
- The branch list on GitHub and on your machine stays short: `main`, `dev` and the branches being worked on.
- The history of each member's work stays easy to show, which helps during the defense (see [why the history matters](./git.md#why-it-matters)).

---

## When to archive

Archive a branch **after** its merge request is merged into `dev` (or into `main` for an [urgent fix](./merge_request.md#urgent-fix-on-main)), not before. The function checks this for you and refuses an unmerged branch.

Don't archive `main` or `dev`: they live for the whole project. The function refuses them too.

---

## Install the archive_branch function

The function works in `zsh` and `bash`. Copy it into your shell config (`~/.zshrc` or `~/.bashrc`), then open a new terminal or run `source ~/.zshrc` (or `source ~/.bashrc`).

```bash
# archive_branch [-f] [branch] [base]
# Tag a merged branch as archive/<date>-<branch>, push the tag,
# then delete the branch locally and on the remote.
#   branch  defaults to the current branch
#   base    branch it was merged into, defaults to dev
#   -f      archive even if the branch is not merged into base
# Remote: $ARCHIVE_REMOTE, defaults to origin.
archive_branch() {
  local force=0
  if [ "${1:-}" = "-f" ]; then force=1; shift; fi

  local remote="${ARCHIVE_REMOTE:-origin}"
  local branch="${1:-$(git branch --show-current)}"
  local base="${2:-dev}"
  local tag="archive/$(date '+%Y-%m-%d')-$branch"

  git rev-parse --git-dir >/dev/null 2>&1 || { echo "archive_branch: not in a git repository" >&2; return 1; }
  [ -n "$branch" ] || { echo "usage: archive_branch [-f] [branch] [base]" >&2; return 1; }
  case "$branch" in
    main|master|dev|"$base") echo "archive_branch: refusing to archive '$branch'" >&2; return 1 ;;
  esac

  git fetch --prune "$remote" || return 1

  # Commit to archive: the local branch, or the remote one if there is no local copy.
  local tip
  tip=$(git rev-parse --verify --quiet "refs/heads/$branch^{commit}") \
    || tip=$(git rev-parse --verify --quiet "refs/remotes/$remote/$branch^{commit}") \
    || { echo "archive_branch: branch '$branch' not found locally or on $remote" >&2; return 1; }

  if [ "$force" -eq 0 ] && ! git merge-base --is-ancestor "$tip" "$remote/$base"; then
    echo "archive_branch: '$branch' is not merged into $remote/$base (use -f to archive anyway)" >&2
    return 1
  fi

  # Leave the branch before deleting it, and bring base up to date.
  if [ "$(git branch --show-current)" = "$branch" ]; then
    git switch "$base" && git pull --ff-only "$remote" "$base" || return 1
  fi

  # Reuse the tag if a previous run already made it on the same commit.
  if git rev-parse --verify --quiet "refs/tags/$tag" >/dev/null; then
    [ "$(git rev-parse "refs/tags/$tag^{commit}")" = "$tip" ] \
      || { echo "archive_branch: tag '$tag' already exists on another commit" >&2; return 1; }
  else
    git tag -a "$tag" -m "Archive of $branch" "$tip" || return 1
  fi
  git push "$remote" "refs/tags/$tag" || return 1

  if git show-ref --verify --quiet "refs/remotes/$remote/$branch"; then
    git push "$remote" --delete "$branch" || return 1
  fi
  if git show-ref --verify --quiet "refs/heads/$branch"; then
    git branch -D "$branch" || return 1
  fi

  echo "Archived '$branch' as tag '$tag'. Restore it with: git switch -c $branch $tag"
}
```

Check that it is loaded:

```bash
type archive_branch    # should print "archive_branch is a shell function"
```

If your remote for the project repository is not called `origin` (check with `git remote -v`), add `export ARCHIVE_REMOTE=<name>` to your shell config as well.

---

## Use it

Once your merge request is merged, from anywhere in the repository:

```bash
archive_branch                              # archive the branch you are on, merged into dev
archive_branch feat/github-push-action      # archive another branch, merged into dev
archive_branch fix/token-refresh main       # the branch was merged into main (urgent fix)
archive_branch -f feat/abandoned-idea       # archive a branch that was never merged
```

| Argument | Default            | Meaning                                                                                                      |
| -------- | ------------------ | ------------------------------------------------------------------------------------------------------------ |
| `-f`     | off                | Skip the "is it merged?" check. Use it for abandoned work you still want to keep.                            |
| `branch` | the current branch | The branch to archive.                                                                                       |
| `base`   | `dev`              | The branch it was merged into. Used for the merge check, and switched to if you were on the archived branch. |

On success it prints the tag it created and the command to bring the branch back. If you were on the archived branch, you end up on an up-to-date `dev`, ready to [start the next branch](./git.md#workflow-at-a-glance).

---

## What it does

In order, stopping at the first step that fails, so a problem never leaves you halfway without a message:

1. **Checks** that you are in a Git repository and that the branch isn't `main`, `dev` or the base branch.
2. **Fetches** the remote (`git fetch --prune`), so the merge check sees the merged `dev`.
3. **Finds the last commit** of the branch: your local copy, or the remote one if you don't have it locally.
4. **Checks the branch is merged:** its last commit must be part of `origin/<base>`. Otherwise it stops, unless you passed `-f`.
5. **Leaves the branch** if you are on it: switches to `<base>` and pulls it (fast-forward only).
6. **Tags** the last commit as `archive/<date>-<branch>` (an annotated tag, so it records who archived it and when). If a previous run already made this tag on the same commit, it is reused.
7. **Pushes that tag only** to the remote, not every tag you may have locally.
8. **Deletes the branch on the remote**, if it is still there (GitHub may already have deleted it after the merge).
9. **Deletes the local branch**, if you have one.

Because each step checks what is already done, you can run it again after an interrupted run (lost connection, for example): it finishes the job without creating a second tag.

> **Note:** the GitHub repository is mirrored to the Epitech repository by the `mirror to epitech` workflow, tags and deleted branches included. You only push to `origin`: the archive tag and the deletion reach the Epitech repository on their own.

---

## Do it by hand

The same thing without the function, for `feat/github-push-action` merged into `dev`:

```bash
git switch dev
git pull --ff-only                                         # dev now contains the merged branch
git branch --merged dev | grep feat/github-push-action     # prints the branch if it is merged
git tag -a archive/$(date +%F)-feat/github-push-action \
  -m "Archive of feat/github-push-action" feat/github-push-action
git push origin archive/$(date +%F)-feat/github-push-action
git push origin --delete feat/github-push-action           # skip if GitHub already deleted it
git branch -D feat/github-push-action
```

---

## Find or restore an archived branch

```bash
git fetch --tags                                  # get the archive tags pushed by the others
git tag -l 'archive/*'                            # list every archived branch
git log --oneline -5 archive/2026-12-08-feat/x    # look at its last commits
git switch -c feat/x archive/2026-12-08-feat/x    # recreate the branch from the tag
```

A restored branch is a normal branch: push it with `git push -u origin feat/x` if you need it on GitHub again.

---

## Troubleshooting

| Message                                                   | Cause and fix                                                                                                                                                              |
| --------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `'<branch>' is not merged into origin/dev`                | The merge request isn't merged yet, or was merged into another branch: pass it as `base` (`archive_branch <branch> main`). For abandoned work, use `-f`.                   |
| `'<branch>' is not merged` right after a **squash** merge | A squash merge creates a new commit, so Git can't see the branch's commits in `dev`. Check on GitHub that the merge request is merged, then use `-f`.                      |
| `branch '<branch>' not found locally or on origin`        | Typo in the name, or it is already archived: look for it with `git tag -l 'archive/*'`.                                                                                    |
| `tag '<tag>' already exists on another commit`            | A branch with the same name was already archived today. Delete the wrong local tag (`git tag -d <tag>`) only if you are sure it is yours, or ask the team.                 |
| `refusing to archive 'dev'`                               | `main` and `dev` are never archived.                                                                                                                                       |
| `Not possible to fast-forward` when pulling the base      | Your local `dev` has commits that aren't on GitHub. It shouldn't: nobody commits on `dev` directly (see [main branches](./git.md#main-branches)). Ask before resetting it. |
| `command not found: archive_branch`                       | The function isn't loaded: open a new terminal or `source` your shell config, and check it with `type archive_branch`.                                                     |

---

## Checklist

Before running `archive_branch`:

- [ ] The merge request of the branch is merged (or the work is abandoned and you pass `-f`).
- [ ] Nobody else is still committing on the branch.
- [ ] Nothing in your working tree belongs to that branch and still needs committing (`git status`).

After:

- [ ] `git tag -l 'archive/*'` shows the new tag.
- [ ] The branch no longer appears in `git branch -a` nor on GitHub.
