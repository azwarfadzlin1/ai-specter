# Change verification and publishing

The user has authorized this workflow for changes to this game:

- Run `npm.cmd run build` and the complete `npm.cmd test` suite after changes. Build first because integration tests use `dist/`.
- Fix failures before publishing. Also run `git diff --check`.
- Commit the task's changes and push to the GitHub branch connected to Vercel (currently `main` on `origin`). Do not force-push or overwrite unrelated work.
- Check GitHub CI and deployment status when access is available. Report what was verified; a successful push alone does not confirm that Vercel deployed successfully.
- Call out any required Supabase SQL migrations separately. A GitHub push does not apply database migrations.
- Never commit credentials, `.env`, local databases, or ignored source assets.
