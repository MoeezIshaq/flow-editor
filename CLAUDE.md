## Agent skills

### Issue tracker

Local markdown under `.scratch/<feature>/`. See `docs/agents/issue-tracker.md`.

### Domain docs

Single-context: one `GLOSSARY.md` and `docs/adr/` at the repo root. See `docs/agents/domain.md`.

### Releasing Flowmark

Flowmark is live on the VS Code Marketplace as `moeezishaq.flowmark` (publisher `moeezishaq`). After any finished change to the extension (features, fixes, UI, settings, README, icon), use the `release-flowmark` skill (`.claude/skills/release-flowmark/SKILL.md`). It bumps the version, packages the VSIX and uploads it through Chrome as an update to the **same** extension, then commits and pushes. Never create a new extension or change `name`/`publisher` in `package.json`.
