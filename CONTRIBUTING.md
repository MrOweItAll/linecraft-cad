# Contributing to Linecraft CAD

Thanks for your interest. Linecraft is a small, independent, MIT-licensed project, so focused contributions and clear bug reports help a lot.

Use a small, focused change with a reproducible problem and actual validation. Bug reports, minimal synthetic drawings, command compatibility observations, documentation fixes and code are welcome. A report or contribution does not promise a response, merge or release date.

## Ways to help

- **Try it and report bugs.** Use [Issues](https://github.com/MrOweItAll/linecraft-cad/issues/new) with: Linecraft version, Windows version, the exact commands you typed, what you expected and what happened. Synthetic sample drawings are welcome; please don't attach confidential or proprietary drawings.
- **Docs and examples.** Command-sequence examples, clearer usage steps and typo fixes are great first contributions.
- **Code.** Bug fixes, small command options and tests.

## Development setup (Windows x64)

Normal installed users need no developer tools. Contributors need **Node.js 24 or later** and the current review source. A code editor is sufficient; Visual Studio is not required for the normal JavaScript/Electron workflow.

The default GitHub branch `main` is the older v1.8.0 stable line. Do not branch from `main` for current work. Use the current review branch:

```powershell
git clone --branch codex/dec2026-cad-quality-integration https://github.com/MrOweItAll/linecraft-cad.git
cd linecraft-cad
git checkout -b my-change
npm ci --no-audit --no-fund
node node_modules/electron/install.js
npm run dev
```

If that integration branch is not yet the clone default, use the pull-request head branch instead of `main` or an older review tip. Tagged `v1.36.0` remains the published beta installer source.

Lockfiles pin the runtime/build/test dependencies. The explicit Electron install step obtains its pinned executable when npm installation has not supplied it. Reuse the development host for iteration; rebuild/reinstall only for release qualification. Main/preload changes may require restarting the host. See [DEVELOPER-GUIDE.md](DEVELOPER-GUIDE.md) for the full loop and optional test dependencies.

Start with relevant self-contained checks, for example:

```powershell
node --test tests/ordinary-grip-input.test.mjs
npm test
```

Use the generated public-gate entrypoint documented in DEVELOPER-GUIDE.md for the public checkout; do not assume a historical private-fixture qualification command is a supported public gate. Actual desktop/PDF and full Windows release checks have additional documented prerequisites. Python test readers are not CAD runtime requirements. Record the exact commands, actual results and checks not run; passing engine tests alone is not installed Windows qualification.

## Change boundaries

- Preserve native persistence, existing architectural ownership, layouts/physical viewport scales and grouped Undo/Redo. Explain any intentional compatibility change.
- Prefer pure previews and the existing validated engine operations over direct document replacement. Scripting should edit the open drawing through the checked protocol.
- Test in disposable synthetic drawings and isolated profiles. Preserve older reference bytes and failed-run evidence. Do not close, replace or upgrade another person's active project as a test setup shortcut.
- Implement original code and interface assets. Describe observed command behavior or link published references; do not extract Autodesk code, fonts, artwork or proprietary blocks.
- Keep client drawings, addresses, credentials, machine-specific project paths, profiles and temporary control descriptors out of commits and attachments. Review generated files before submitting.
- Keep third-party licensing/source notices with their components. Original contributions use the project's [MIT license](LICENSE); do not import incompatible or unreviewed material.

## Pull requests

1. Branch from the current review/integration branch, not from stale `main` (v1.8.0).
2. Keep PRs focused; describe the concrete before/after behavior, changed scope, meaningful test results and remaining limits.
3. Add or update tests for behavior changes. Run `npm test` at minimum.
4. Don't add Autodesk code, artwork, fonts or other assets, and don't include private/proprietary drawings or screenshots.
5. Include synthetic screenshots or sample files only when they help review. Separate source, packaged, visible installed and PDF evidence; explicitly identify any inherited unchanged test stages.
6. By contributing you agree your contribution is licensed under the project's [MIT License](LICENSE). Bundled third-party components (GNU LibreDWG, libiconv) keep their own licenses.

Security-sensitive details belong in the [security reporting flow](SECURITY.md).

## Conduct

Be kind and constructive. Harassment or personal attacks aren't welcome.
