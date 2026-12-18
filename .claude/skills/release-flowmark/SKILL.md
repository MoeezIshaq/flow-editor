---
name: release-flowmark
description: Release an update of the Flowmark VS Code extension to the Marketplace. Use whenever a change to Flowmark (features, fixes, UI, settings, README, icon) is finished and tests pass, or when the user says release, publish, ship or upload Flowmark. Bumps the version, packages, uploads the new VSIX through Chrome to the SAME existing extension, then commits and pushes.
---

# Release Flowmark

Flowmark is already live as `moeezishaq.flowmark`. Every update is a **new version of that same extension**. Never create a new extension, never use "New extension", never change `name` or `publisher` in `package.json`.

The user authorised uploading each update through this skill, so do not ask again before the upload step. Still stop and tell the user if anything below fails.

## 1. Check
- Privacy: before releasing, scan the tree, history and the VSIX for the user's real name, personal email and `/Users/` paths (see CLAUDE.md Privacy). Fix anything found before pushing.
- `npx tsc --noEmit -p .` and `npx jest` must pass. If not, fix or stop. Do not release failing code.
- `git status`: commit the finished work first (small, clear message).

## 2. Version
- Read `version` in `package.json`. The Marketplace rejects a version it already has.
- Bump it: patch (`0.0.x`) for fixes, minor (`0.x.0`) for features. Use `npm version <patch|minor> --no-git-tag-version`.
- Add an entry to `CHANGELOG.md` (newest first): version, date, one line per user-visible change.

## 3. Build and package
```
node esbuild.mjs
npx @vscode/vsce package --skip-license --no-dependencies \
  --baseContentUrl https://github.com/MoeezIshaq/flow-editor/raw/main \
  --baseImagesUrl https://github.com/MoeezIshaq/flow-editor/raw/main \
  -o flowmark-<version>.vsix
```
- The browser upload tool accepts at most about 10.4 MB. If the file is larger, find what grew (`unzip -lv`) before uploading. Do not drop features to fit.
- If the UI changed visibly, refresh `media/screenshots/` first (see git history for how: headless Chrome on the built webview).

## 4. Upload through Chrome (same extension)
1. Load the Chrome tools (ToolSearch select: tabs_context_mcp, navigate, computer, find, file_upload, tabs_close_mcp). Call `tabs_context_mcp`, then use a new tab.
2. Open `https://marketplace.visualstudio.com/manage/publishers/moeezishaq`. If it asks for sign-in, stop and ask the user to sign in. Never type passwords or tokens.
3. On the Flowmark row, open the `⋯` menu and choose **Update**. Do not use "New extension".
4. Use `find` for the hidden file input in the upload dialog and `file_upload` with the new `.vsix`. Do not click the native file picker.
5. Click **Upload**. Confirm the row shows the new version as verifying or published. If an error appears (version exists, manifest problem), report it verbatim and stop.
6. Close the tab you opened.

## 5. Record
- Commit `package.json`, `package-lock.json`, `CHANGELOG.md` (and any screenshots) as `Release <version>`, tag `v<version>`, `git push origin main --tags`.
- Tell the user the new version, that verification takes a few minutes, and where to check: the publisher page above. Mention anything unverified.
