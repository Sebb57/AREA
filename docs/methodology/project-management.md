# Project management

This document explains how the AREA team organizes, prioritizes, assigns and tracks its work throughout the project.

## Why GitHub Projects?

We use [GitHub Projects](https://github.com/orgs/EpitechPGE3-2026/projects/719) as our central project management tool.

Since our source code, documentation, issues and pull requests are already hosted on GitHub, using the same platform avoids maintaining a separate task list. It also makes it easier to connect planned work with its implementation and review.

We chose a lightweight **Kanban approach** because it provides a clear view of progress without introducing unnecessary management overhead for a four-person team. The board allows everyone to see what needs to be done, what is currently being developed, what is waiting for review, and what has been completed.

## Project organization

The initial backlog contains 20 tasks covering the common requirements of AREA: 4 for Plan, 10 for MVP and 6 for Final Product. These tasks are grouped into three milestones:

| Milestone | Deadline | Objective |
| --- | --- | --- |
| Plan | 2026-11-30 | Finalize technical choices, conduct proofs of concept, and organize the project. |
| MVP | 2026-12-21 | Deliver a functional end-to-end product with a trigger, at least two reactions and one condition. |
| Final Product | 2027-01-17 | Complete the product, verify the requirements, finish documentation and prepare the defense. |

The backlog is not a fixed contract. Tasks and estimates can be adjusted when new information, experiments or technical constraints change the initial plan. The team must select at least eight difficulty points of additional requirements during Plan; this selection can be revised at MVP and is then finalized.

## Board columns

Each issue has a status that determines its position on the Kanban board.

| Status | Meaning |
| --- | --- |
| Backlog | The task has been identified but is not yet ready to start. Its scope, priority or dependencies may still need clarification. |
| Ready | The task is clearly defined and can be started. Its essential prerequisites are available. |
| In progress | A team member is actively working on the task. |
| In review | The work is ready for peer review and verification. For code changes, the associated pull request should be ready for review. |
| Done | The acceptance criteria have been met, the work has been reviewed, and the relevant tests or other evidence confirm that it is complete. |

A task normally moves from Backlog to Ready, then to In progress, In review and Done. If a review reveals a problem, the task returns to In progress.

## Issue fields

Each issue contains an objective and a **Done when** checklist describing the conditions that must be satisfied before the task can be considered complete.

The following fields support planning and tracking:

| Field | Purpose |
| --- | --- |
| Status | Current stage of the task on the board. |
| Assignees | Team members responsible for completing the task. |
| Priority / Board Priority | Relative importance and urgency of the task. |
| Size | Estimated effort and complexity. |
| Target date / Board Target date | Planned completion date of the task. |
| Milestone | Project delivery stage to which the task contributes. |

### Priority

| Priority | Meaning |
| --- | --- |
| P0 | Critical task, including blocking work and essential milestone requirements. |
| P1 | Important planned work that must be completed to deliver the product. |
| P2 | Lower-urgency work that can be scheduled after more pressing tasks. |

A lower priority does not make a mandatory requirement optional.

### Size

Sizes are relative estimates that account for implementation, testing and documentation. They are not fixed durations.

| Size | Estimated effort |
| --- | --- |
| XS | Very small, isolated change. |
| S | Small, clearly defined task. |
| M | Standard task with moderate complexity. |
| L | Large task requiring several components or significant integration work. |
| XL | Complex task spanning several parts of the product. It may need to be split if it becomes difficult to track. |

## Dependencies

Dependencies describe the work that must be completed before another task can start or be finished. They are identified using GitHub issue relationships and links between the relevant issues.

For example, the workflow engine depends on the service discovery and authentication foundations. The MVP demonstration depends on the availability of the workflow engine, connectors, web client and Android client.

Only useful dependencies should be recorded. A task that cannot start because a prerequisite is missing should remain in Backlog until it becomes Ready. If a task becomes blocked during development, the responsible team member should make the blocker visible and discuss it with the team.

## Task assignment

Tasks are assigned manually according to team members' interests, technical responsibilities, availability and workload.

Each task should have a clearly identified owner, even when several members contribute. The owner is responsible for keeping the issue up to date, coordinating with other contributors and ensuring that its acceptance criteria are met.

Work is distributed fairly across the team, and each member contributes to at least one significant architectural decision that they can explain during the individual defense.

## Working with the board

Team members follow these steps when working on a task:

1. Select a Ready issue and agree on its assignment.
2. Move it to In progress when work begins.
3. Create a work branch and link the pull request to the issue.
4. Check the relevant acceptance criteria as they are verified.
5. Move the task to In review when it is ready for feedback.
6. Move it to Done only after the work has been reviewed and validated.

For code changes, the team follows the [Git conventions](./git.md) and [merge request process](./merge_request.md). Relevant automated checks must pass before the change is considered complete.

The team reviews the backlog regularly and before each milestone to identify blockers, redistribute work when necessary, and keep dates and estimates realistic. The board provides both a daily overview of the project and a clear record of progress for the milestone evaluations.
