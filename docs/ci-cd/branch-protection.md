# Branch protection

The rules these settings enforce are explained in [pull request governance](pull-request-governance.md).
GitHub settings cannot be committed to the repository, so they are configured in the GitHub UI.

## Current state (inspected 2026-12-04)

Read with `gh api` by the repository admin:

| Setting                      | Value                                                                |
| ---------------------------- | -------------------------------------------------------------------- |
| Repository                   | `abdulqayoom77/adnova`, **private**, owned by a **personal account** |
| Rulesets / branch protection | **Unavailable** (HTTP 403, quoted below)                             |
| Merge methods allowed        | merge commit, squash, rebase (all three)                             |
| Delete head branch on merge  | off                                                                  |
| Merge queue                  | unavailable (organization-owned repositories only)                   |

The rulesets and branch-protection endpoints both answered: "Upgrade to GitHub Pro or make this repository
public to enable this feature."

**`main` is not protected today.** Direct pushes and force pushes are technically possible. CI still runs on every
push to `main` and every pull request, but nothing stops a merge or push that skips it. Until one of the options
below is taken, the rules are followed by discipline, not enforced by GitHub.

### Enabling protection

Pick one:

1. **Upgrade the account to GitHub Pro.** Rulesets and branch protection then work on private repositories.
2. **Make the repository public.** Free, and CodeQL and dependency review also start running. Only if the code
   may be public.
3. **Move the repository into an organization on GitHub Team.** Protection, plus team-based CODEOWNERS. An
   organization on Enterprise Cloud also gets the merge queue.

Then apply the ruleset below and verify it (see [verification](#verify-the-configuration)).

## Ruleset for `main`

Settings → Rules → Rulesets → **New ruleset → New branch ruleset**:

| Setting                                           | Value                                                  |
| ------------------------------------------------- | ------------------------------------------------------ |
| Ruleset name                                      | `main`                                                 |
| Enforcement status                                | **Active**                                             |
| Bypass list                                       | **Empty.** Admins follow the rules too.                |
| Target branches                                   | Include default branch                                 |
| Restrict creations                                | off                                                    |
| Restrict updates                                  | off (updates arrive through merged PRs)                |
| Restrict deletions                                | ✅                                                     |
| Require linear history                            | ✅                                                     |
| Require signed commits                            | Recommended once signing is set up                     |
| Require a pull request before merging             | ✅                                                     |
| → Required approvals                              | **0 while solo**; 1 once there is a second maintainer  |
| → Dismiss stale approvals when new commits pushed | ✅                                                     |
| → Require review from Code Owners                 | off while CODEOWNERS is empty; ✅ once it names owners |
| → Require approval of the most recent push        | ✅ once approvals ≥ 1                                  |
| → Require conversation resolution before merging  | ✅                                                     |
| → Allowed merge methods                           | **Squash** only                                        |
| Require status checks to pass                     | ✅                                                     |
| → Require branches to be up to date               | ✅ (this replaces a merge queue; see governance doc)   |
| → Status checks                                   | see below                                              |
| Block force pushes                                | ✅                                                     |
| Require merge queue                               | Not available (personal account)                       |

"Restrict direct pushes" follows from "Require a pull request before merging" with an empty bypass list: nobody,
including the admin, can push to `main` except by merging a PR.

### Required status checks

Add these after the workflows have run at least once, so that GitHub knows their names. Choose "GitHub Actions"
as the source so that a check with the same name from another app cannot satisfy it.

- `CI passed`: aggregates quality (format, lint incl. accessibility, typecheck, architecture, Prisma, unit tests),
  integration (migrations, drift, tenant isolation), build, e2e (incl. axe and responsive), and PR governance.
- `Secret scan (Gitleaks)`
- `Dependency audit`
- `CodeQL (JavaScript/TypeScript)` and `Dependency review`: only once they actually run (public repository, or
  Advanced Security plus `ADVANCED_SECURITY_ENABLED=true`). A required check that is skipped counts as passing, so
  listing them earlier protects nothing; listing them when they cannot run is harmless but misleading.

Requiring the single aggregate `CI passed` means jobs can be added to or renamed in `ci.yml` without editing
the ruleset.

## Repository settings (available now)

These work on the current plan. They are listed here and are **not applied** until the owner authorizes it.

Settings → General → **Pull Requests**:

- Allow merge commits: **off**. Allow rebase merging: **off**. Allow squash merging: **on**, default message
  "Pull request title and description".
- Always suggest updating pull request branches: **on**.
- Allow auto-merge: **off** (merging is a human decision).
- Automatically delete head branches: **on**.

The same through the API:

```bash
gh api -X PATCH repos/abdulqayoom77/adnova \
  -F allow_merge_commit=false -F allow_rebase_merge=false -F allow_squash_merge=true \
  -f squash_merge_commit_title=PR_TITLE -f squash_merge_commit_message=PR_BODY \
  -F allow_update_branch=true -F allow_auto_merge=false -F delete_branch_on_merge=true
```

Other settings:

- **Code security:** dependency graph, Dependabot alerts and security updates, secret scanning with **push
  protection**, private vulnerability reporting. Leave Code scanning's default setup **off**: CodeQL runs from
  `security.yml` and the two conflict.
- **Actions → General:** workflow permissions **Read repository contents**; do not allow Actions to create or
  approve pull requests.
- **Environments:** create `production` with required reviewers before `deploy.yml` deploys anything.

## Verify the configuration

After applying, check what GitHub actually enforces. Do not record protection as active until this passes.

```bash
gh api repos/abdulqayoom77/adnova/rulesets --jq '.[] | {name, enforcement}'
gh api repos/abdulqayoom77/adnova/rules/branches/main --jq '.[].type'
gh api repos/abdulqayoom77/adnova --jq '{allow_merge_commit, allow_rebase_merge, allow_squash_merge, delete_branch_on_merge, allow_auto_merge}'
```

The rules list for `main` should include `deletion`, `non_fast_forward`, `required_linear_history`,
`pull_request` and `required_status_checks`. Then try it: `git push origin HEAD:main` from a scratch commit must be
rejected.

## When a second maintainer joins

1. Put real usernames (or an organization team) in `.github/CODEOWNERS`, high-risk paths first (see
   [risk classification](pull-request-governance.md#risk-classification)).
2. Set required approvals to **1**, and enable **Require review from Code Owners** and **Require approval of the
   most recent push**.
3. For "two approvals on high-risk changes", give high-risk paths a code-owner team of at least two people.
