---
description: Build one phase from SPEC.md with the full git workflow (branch, build, check, commit, push, PR, merge)
argument-hint: <phase number>
---

Build **phase $ARGUMENTS** of the app, following this exact workflow. Don't skip steps.

## 1. Preflight

- Run `git status`. If there are uncommitted changes, STOP and tell me.
- `git switch master` and `git pull`.
- Check that the previous phase was merged into master (its work is present). If not, STOP and tell me.

## 2. Read the context

- Read `CLAUDE.md`, `AGENTS.md`, `SPEC.md` and `TODO.md`.
- Find phase $ARGUMENTS in SPEC.md section 6 and every section it depends on.
- If anything in TODO.md blocks this phase, tell me what and how it affects the phase.

## 3. Branch

- Create a branch from master: `phase-$ARGUMENTS-<short-name>`, e.g. `phase-1-auth`.

## 4. Plan, then wait

- Give me a short plan: the files you'll create or change, any database migrations, any new dependencies (ask before adding them), and anything I must do by hand.
- **Wait for my approval before writing code.**

## 5. Build

- Implement only phase $ARGUMENTS. Don't start the next phase.
- Follow CLAUDE.md strictly.
- Commit in small, logical steps with conventional commit messages (`feat(auth): ...`, `fix: ...`, `chore: ...`).
- If you create a migration, show it to me and tell me to run `npx supabase db push`. Then regenerate the types.

## 6. Check

- Run `npx tsc --noEmit`, `npx expo lint` and `npm test`. Fix every failure and commit the fixes.
- Check the "Done when" column for this phase in SPEC.md section 6.

## 7. Keep the docs current

- If we changed or decided anything that differs from SPEC.md, update SPEC.md.
- If something needs to be done by hand (dashboard settings, accounts, keys), add a detailed task to TODO.md.
- Commit these doc changes.

## 8. Push and open a pull request

- `git push -u origin <branch>`.
- Open a PR into master with `gh pr create`. The description contains:
  - what was built
  - a checklist of things for me to test on my phone
  - anything not verified, or known issues
- Give me the PR link.

## 9. Wait for my test, then merge

- STOP and ask me to test on my phone. **Never merge without my explicit "merge".**
- If I report bugs, fix them on the same branch, re-run step 6 and push.
- When I say "merge":
  - `gh pr merge --merge --delete-branch`
  - `git switch master` and `git pull`
  - Confirm the merge landed: the PR shows as merged (`gh pr view <branch> --json state`) and the phase's commits are on master. Only then continue.

## 10. Delete the phase branch

Only after step 9 confirmed the merge:
- Delete the local branch if it still exists: `git branch -d <branch>`. Use `-d`, never `-D`. If git refuses because the branch isn't fully merged, STOP and tell me instead of forcing it.
- Delete the remote branch if it still exists: `git push origin --delete <branch>`. Skip this if GitHub already deleted it.
- Clean up stale remote references: `git fetch --prune`.
- Check that the branch is gone with `git branch -a`.
- Tell me the phase is done, which branch was deleted, and what the next phase is.
