# Security Policy

## Reporting a vulnerability

**Do not open a public issue for security problems.**

Report vulnerabilities privately with GitHub's **"Report a vulnerability"** button on this repository's
Security tab (private vulnerability reporting). Include:

- what is affected (URL, endpoint, package) and the impact you expect,
- steps to reproduce or a proof of concept,
- any logs or screenshots. Remove real personal data and secrets first.

We aim to acknowledge reports within 3 business days and to agree a disclosure timeline with you.
Please give us reasonable time to fix the issue before disclosing it publicly, and do not access, change
or delete other people's data while testing.

## Supported versions

ADNOVA is in early development. Only the latest commit on `main` receives security fixes.

## How the code is protected

The [security model](docs/security/overview.md) describes authentication, authorization, tenant isolation,
secret handling and the automated checks (CodeQL, Gitleaks, dependency audit, Dependabot).
