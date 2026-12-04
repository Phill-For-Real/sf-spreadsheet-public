# Contributing

Application commands run in `force-app/main/default/uiBundles/sfspreadsheet`:

```bash
npm ci
npm run build
npm run lint
npm run test -- --run
npm run dev
```

Open the development URL with `?mock=1` to work without Salesforce credentials. Keep sample data synthetic and use `example.com` domains. Read [SECURITY.md](SECURITY.md) before adding fixtures, exports, or environment configuration.

Describe the behavior changed and the validation performed in your pull request. For Salesforce changes, document required metadata and permissions and verify them in your own development org. Keep generated org schemas, build output, test reports, and local worktrees out of commits.
