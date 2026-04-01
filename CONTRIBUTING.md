# Contributing Guide

This repository uses a branch-based workflow so multiple developers can work safely in parallel.

## Branch Strategy

- `main`: production-ready, stable branch.
- `dev`: integration branch for feature testing.
- `feature/<area>-<name>`: individual work branches.

Examples:

- `feature/aptitude-rahul`
- `feature/hr-interview-anita`

## First-Time Setup

1. Clone the repository:
   - `git clone <repo-url>`
   - `cd precall`
2. Install dependencies:
   - `cd server && npm.cmd install`
   - `cd ../client && npm.cmd install`

## Daily Team Workflow (Required)

1. Start from latest branch state:
   - If working with `main` flow: `git checkout main && git pull origin main`
   - If working with `dev` flow: `git checkout dev && git pull origin dev`
2. Create a feature branch:
   - `git checkout -b feature/<area>-<name>`
3. Make changes in small, focused commits.
4. Commit your work:
   - `git add .`
   - `git commit -m "feat: short description"`
5. Push branch:
   - `git push -u origin feature/<area>-<name>`
6. Open a Pull Request:
   - Target `dev` (recommended) or `main` (hotfix/small updates).
7. After merge, sync local branch again:
   - `git checkout dev && git pull origin dev` or
   - `git checkout main && git pull origin main`

## Real-Time Sync Habit

Repeat this cycle every time:

- Pull latest -> Branch -> Code -> Commit -> Push -> PR -> Merge -> Pull latest

## Conflict Prevention Rules

- Do not commit directly to `main`.
- Pull before starting work.
- Pull again before opening PR if your branch is old.
- Keep commits small and frequent.
- Avoid editing the same file sections simultaneously when possible.

## Merge Conflict Resolution

If conflict markers appear:

- `<<<<<<< HEAD`
- `=======`
- `>>>>>>> branch-name`

Resolve manually, then run:

- `git add .`
- `git commit -m "chore: resolve merge conflict"`
- `git push`

## Pull Request Checklist

Before requesting review:

- Code runs locally (server + client).
- No obvious lint/runtime errors.
- Scope is focused.
- PR description explains what changed and why.

## Suggested Team Protection Rules (GitHub Settings)

Configure in repository settings:

- Protect `main` branch.
- Require PR before merge.
- Require at least 1 approval.
- Require branch to be up to date before merge.
- Optionally require status checks when CI is added.
