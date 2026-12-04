# Security

Report suspected vulnerabilities using this repository's **Security → Report a vulnerability** page when private reporting is enabled. Avoid posting credentials, org exports, customer records, or exploitable details in public issues. If private reporting is unavailable, open an issue requesting a private reporting channel without including sensitive details.

Authenticate locally with the Salesforce CLI. Never commit `.sf/`, `.sfdx/`, environment files, access tokens, refresh tokens, private keys, or exported org schemas. Environment variables prefixed with `VITE_` are included in browser assets and must not contain secrets.

Use synthetic fixtures with reserved `example.com` domains. Generated bundles, browser reports, and data-import output stay local. Review changes before committing; `.gitignore` does not remove files already present in Git history.

This app can modify Salesforce records, merge duplicates, and abort Apex jobs. Deploy to a development org first and review permission sets before granting access.

Run `gitleaks git --redact --log-opts=--all` to check reachable history and `gitleaks dir --redact` to check files locally. CI also scans every branch and tag available to its checkout. If a real credential is committed, revoke it immediately, then remove it from history. Cached commits and pull request references may require GitHub Support to purge.
