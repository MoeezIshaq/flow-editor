## Agent skills

### Issue tracker

Local markdown under `.scratch/<feature>/`. See `docs/agents/issue-tracker.md`.

### Domain docs

Single-context: one `GLOSSARY.md` and `docs/adr/` at the repo root. See `docs/agents/domain.md`.

### Releasing Flowmark

Flowmark is live on the VS Code Marketplace as `moeezishaq.flowmark` (publisher `moeezishaq`). After any finished change to the extension (features, fixes, UI, settings, README, icon), use the `release-flowmark` skill (`.claude/skills/release-flowmark/SKILL.md`). It bumps the version, packages the VSIX and uploads it through Chrome as an update to the **same** extension, then commits and pushes. Never create a new extension or change `name`/`publisher` in `package.json`.

### Privacy

Never put personal information on GitHub: no real name, personal email or local paths in files, commits or screenshots. Commits use the GitHub noreply email and the handle `MoeezIshaq`. A local pre-commit hook enforces this; do not bypass it. The handle and publisher id `moeezishaq` are public and fine.
