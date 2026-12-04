# Branch protection (manual setup)

GitHub settings cannot be committed, so configure these once in the repository settings. Use a
**ruleset** (Settings → Rules → Rulesets → New branch ruleset) targeting the default branch `main`.

## Ruleset for `main`

| Setting                                   | Value                                             |
| ----------------------------------------- | ------------------------------------------------- |
| Enforcement status                        | Active                                            |
| Bypass list                               | Empty. Admins follow the rules too.               |
| Restrict deletions                        | ✅                                                |
| Block force pushes                        | ✅                                                |
| Require linear history                    | ✅ (squash merges)                                |
| Require a pull request before merging     | ✅                                                |
| → Required approvals                      | 1 once there is a second maintainer; 0 while solo |
| → Dismiss stale approvals on new commits  | ✅                                                |
| → Require conversation resolution         | ✅                                                |
| Require status checks to pass             | ✅, with "require branches to be up to date"      |
| Block commits without verified signatures | Recommended                                       |

### Required status checks

Add these after the workflows have run at least once, so that GitHub knows their names:

- `CI passed` (from `ci.yml`; it already depends on quality, integration, build and e2e)
- `CodeQL (JavaScript/TypeScript)`
- `Secret scan (Gitleaks)`
- `Dependency audit`
- `Dependency review` (PR-only job)

On a private repository without GitHub Advanced Security, `CodeQL` and `Dependency review` are skipped
(see [workflows](workflows.md#securityyml)). GitHub treats a skipped required check as passing, so you can
list them now and they start enforcing once `ADVANCED_SECURITY_ENABLED` is set.

Requiring the single aggregate `CI passed` check means jobs can be added to or renamed in `ci.yml` without
editing branch protection.

## Repository settings

- **General → Pull Requests:** allow squash merging only; default the commit message to the PR title.
  Enable "Automatically delete head branches".
- **Code security:**
  - enable the dependency graph, Dependabot alerts and Dependabot security updates;
  - enable secret scanning and **push protection**;
  - enable private vulnerability reporting;
  - for Code scanning, leave the default setup **off**. CodeQL runs from `security.yml`, and the two conflict.
- **Actions → General:**
  - set "Workflow permissions" to **Read repository contents**;
  - do not allow Actions to create or approve pull requests;
  - optionally restrict usage to verified creators plus the actions pinned in the workflows.
- **Environments:** create `production` with required reviewers before turning `deploy.yml` into a real
  deployment.
