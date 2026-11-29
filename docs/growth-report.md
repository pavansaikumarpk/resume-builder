# Private growth report

Run from the backend directory with dependencies installed and a local MONGO_URI pointing to the same database as production. Prefer read-only database credentials. Do not commit or share credentials, connection strings, account IDs or raw customer records.

```bash
cd backend
npm ci
npm run growth:report -- --days 30
```

Optionally repeat `--exclude-user <MongoDB account ID>` for each founder/test account. Use a 7-day report for weekly review. Copy only the aggregate JSON output, not credentials.

The command reads existing users, resume timestamps and daily AI usage. It creates no indexes, cookies, collections, public endpoints or tracking events and prints only aggregate counts. Requires MongoDB 5.0+ for the lookup syntax.

- **New accounts:** registered in the reporting window.
- **Resume activity accounts:** existing accounts with at least one currently stored resume updated in the window (including creation).
- **AI usage accounts:** existing accounts with at least one recorded AI provider request in the date window.
- **Active accounts:** unique accounts with either signal, counted once even if both apply.
- **New active accounts:** accounts created during the window with either signal.
- **New-account activity rate:** new active accounts divided by new accounts; null when there are none.

Windows include today and the preceding requested number of UTC calendar dates (today is partial). This is not a verified-human count, unique visitor count, PDF completion rate or successful tailoring count. Blank resumes and test accounts can inflate activity; deleted resumes and unrecorded usage may undercount it. No campaign attribution is collected. Do not use these counts as proof of human acquisition. Use observed student tests and separately record source, successful completion and test exclusions. No database access is needed for unit tests; live report execution must be verified with an authorized connection.

The first acquisition goal remains 100 distinct genuine users, with a budget ceiling of INR 2,000. Track genuine activated users separately from account-activity proxies.
