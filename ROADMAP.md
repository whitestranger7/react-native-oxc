# Roadmap to react-native-oxc 1.0

**28 December 2026** · [Investigation and test results](docs/maintenance-audit.md) · [Version matrix](docs/maintenance-audit.md#upgrade-matrix)

**First, make resolution trustworthy on current React Native.** The example bundled on both active React Native lines after a toolchain upgrade. Keeping the adapter's logic unchanged still selected the wrong package entry points in an iOS test. On the small Android control, ten warm builds per variant had medians of 168 ms with stock Metro and 167 ms with Oxc. Correct resolution, usable TypeScript paths and predictable behavior after edits are the reasons to ship v1. Any speed claim needs a measured workload.

The recommended 1.0 contract covers the resolver and its integration with Metro. Develop the Oxc transformer, React Compiler and minifier alongside it as separate opt-ins. Promote each when it passes its own tests. Consumers who enable only resolution should keep their existing Babel and minification settings and install only the resolver binding.

## Release sequence

| Milestone | Work to merge | Exit condition |
| --- | --- | --- |
| [0.2](#02-establish-the-baseline) | Reproducible tests, accurate docs, package identity | Clean checkout and installed-consumer checks can reproduce today's behavior. |
| [0.3](#03-upgrade-the-toolchain-and-example) | Node, Yarn, Bob, TS, Oxc developer tools, CI and current RN shells | New toolchain builds both package formats and exercises Android and iOS. |
| [0.4](#04-upgrade-resolution-and-preserve-metro-behavior) | Resolver 11, Metro compatibility, workspace config and cache lifecycle | All known wrong-result cases pass on both supported Metro lines. |
| [0.5 beta](#05-beta-test-the-optional-oxc-integrations) | Opt-in transformation, React Compiler and minification, diagnostics | Each feature has an integration test, a documented fallback and a decision on whether to ship. |
| [1.0 RC](#10-release-candidate) | Compatibility runs, upgrade guide and performance report | An external consumer can install, upgrade and roll back the packed candidate. |
| [1.0 and maintenance](#10-and-maintenance) | Prepare the upstream handoff and maintenance plan | The tested artifact, documentation and results are ready for upstream review. |

Each milestone is **one pull request into `v1`** in [the fork](https://github.com/whitestranger7/react-native-oxc). Merge after review, then start the next milestone from the updated branch. These milestones track development. The fork will keep the existing package name and will not publish to npm. Once v1 is complete, propose the whole branch to [the upstream project](https://github.com/oblador/react-native-oxc).

## 0.2 Establish the baseline

- [x] **Characterize the resolver.** [The comparison suite](test/resolver.test.js) uses real Metro and disk fixtures on the locked stack. Four checks cover extension order, platform selection, fallback and aliases. Nine capture [known differences](docs/maintenance-audit.md#failures-a-dependency-update-leaves-behind). Convert those to correctness assertions in 0.4.
- [x] **Verify the package as consumers use it.** Corrected `source`, declared the Metro resolver peer and retained both JS and declaration exports. [Isolated npm installs](test/consumer.test.js) checked `require`, ESM and strict NodeNext and Bundler types with Metro Resolver 0.80.10 / Oxc Resolver 1.5.4 and 0.80.12 / 1.12.0. The host fixtures supply Metro and its ambient types.
- [x] **Check the example and instructions.** [Both production bundle checks](example/scripts/check-bundle.js) inspect the selected platform, alias and image output. The [README](README.md) shows a merged React Native config and describes the limits of this adapter. The [contributor guide](CONTRIBUTING.md) covers building before launch and running all checks. Removed the unsupported speed claim.
- [x] **Keep the upstream package identity.** Retain `react-native-oxc`, upstream repository links, author attribution and the MIT license. Any release of [the existing package](https://registry.npmjs.org/react-native-oxc) remains with the upstream maintainer.

A clean install on macOS arm64 with Node 20.11.0 and Yarn 3.6.1 passed lint, both typechecks, the two test suites and both bundles. The React Native 0.75.2 release app showed the logo, correct platform and resolved alias on both an Android API 37 emulator and an iOS 26.5 simulator. Android used 16 KB compatibility mode. The iOS build used a local Node path and a temporary deployment target of 15.1. See the [app instructions](example/README.md#baseline-release-checks) for the commands and limitations.

## 0.3 Upgrade the toolchain and example

Use the [exact versions and constraints](docs/maintenance-audit.md#upgrade-matrix) as a starting point. Keep dependency updates, native template changes and formatting in separate diffs.

1. **Bootstrap and CI.** Pin Node 26.15.1 and Yarn 4.19.0. Install and enable Corepack explicitly before invoking Yarn. Remove the old `yarnPath`, Yarn 3 binary and vendored copies of the two plugins now built into Yarn. Keep workspaces and the current node-modules linker. Regenerate the lockfile and require immutable installs. Upgrade the [setup action](.github/actions/setup/action.yml) and [workflow](.github/workflows/ci.yml). Cache package downloads, always run install and test a cold checkout.
2. **Build and types.** Upgrade Bob to 0.44.2 and TS to 7.1.2 with explicit Node types. Apply the [verified configuration changes](docs/maintenance-audit.md#package-and-developer-tooling). Separate library emit, test checks and app checks. Add explicit build, test and prepack scripts. Keep the app's config independent of the root source alias. Verify declaration paths and loading from the tarball after a clean build.
3. **Development checks.** Migrate ESLint rules to Oxlint with one [type-aware backend](https://oxc.rs/docs/guide/usage/linter/type-aware). Inventory RN, React hooks and TypeScript rules before removing old checks. Migrate Prettier preferences to Oxfmt, ignore generated files and run formatting in its own commit. Update Lefthook to 2.3.3, align staged globs and call workspace scripts. CI should run lint, format check, both typechecks and tests independently.
4. **Create the modern fixture.** Match RN 0.89.1, React 19.3.0, CLI 21.1.2 and Metro 0.88.2. Follow the template's Babel 7 line. Keep an RN 0.88.2 / Metro 0.87.4 fixture for compatibility. Include the [strict consumer type checks](docs/maintenance-audit.md#what-ran) for both Metro versions. Run the identical example code and packed adapter against each. Record the known conditional export failure until 0.4.
5. **Replace the example's native scaffolding from the pinned template.** Preserve `OxcExample`, application IDs and the diagnostic UI. Update Android host, Gradle wrapper, AGP, Kotlin, SDK and NDK together. Adopt the New Architecture and RN-provided Hermes. For iOS, migrate to Swift delegates and SwiftPM, remove the tracked temporary Node path and ignore future local overrides. Drop old Pod and Ruby files only after clean simulator builds work. Replace the stale welcome-screen test with assertions for the platform and alias labels.

**Pass when** a fresh install builds a usable tarball, both app variants bundle, and the current RN app launches on an Android emulator and iOS simulator. Capture a release-mode Hermes smoke test for both platforms. A successful `bundle` command alone cannot close this milestone.

## 0.4 Upgrade resolution and preserve Metro behavior

### Public contract

- Keep `createOxcResolver(options?)` synchronous and usable as `resolver.resolveRequest`. Move `oxc-resolver` from the `^1` peer to a regular dependency starting at `^11.25.1`, with the tested patch locked in development. Document removal of the old peer, changed defaults, removed `descriptionFiles` and migration from explicit reference arrays to supported project references.
- Add a typed `withOxc(config, options?)` helper to retain [RN defaults](https://reactnative.dev/docs/metro), take the project root from config and compose any existing resolver. Preserve the existing hook's priority. Its delegation should reach Oxc, then Metro, at most once each. Test a resolver that rewrites, returns a virtual module, delegates, or throws. Never replace a custom hook silently.
- Offer explicit config selection, automatic discovery and an off switch. Separate Metro integration settings from raw Oxc options. Reject unsafe conflicts or mark them clearly as overrides. Offer opt-in local diagnostics for the selected config, request kind, Oxc hits, delegation reasons and errors. Keep normal builds quiet.

### Implementation order

1. **Route requests first.** Delegate asset requests including compound extensions, density variants and asset targets reached through aliases. Preserve `assetFiles`, `empty` and `virtualModule`. Delegate `metro:`, other registered schemes, Haste hits and unsupported custom lookup behavior. Respect redirects, `false` mappings, extra module paths, disabled ancestor searches, symlinks, watch folders and block lists. Accept only real files visible through `context.fileSystemLookup`. Disable incidental `NODE_PATH` lookup by default.
2. **Follow Metro's package decisions.** Check exact paths before extension variants. For each extension, try platform, native if preferred, then generic. Honor the exports switch, `isESMImport`, configured condition names and per-platform conditions. Preserve package key order and exact export targets. Test `#imports`, self-references, nested manifests, wildcard subpaths and post-exports redirects. Delegate unsupported cases to preserve Metro's warnings and legacy fallback. Compare both [Metro versions](https://metrobundler.dev/docs/package-exports/) independently.
3. **Resolve workspace aliases from the importer.** Use `resolveFileSync` with `tsconfig: 'auto'` where selection is consistent within a directory. Test explicit config, `auto-strict`, no config, `extends`, references, sibling workspaces, symlinks, Windows paths and launches from different directories. Use `findTsconfigSync` to explain choices. Keep declaration resolution out of runtime bundles.
4. **Make edits reliable before optimizing.** Begin with no cross-request Oxc cache in watch mode. Use config-level knowledge to delegate when Metro's incremental tracking cannot observe the necessary reads. Test add, delete, rename, config edits, package changes and two importers in one directory during one server session. If alias graph changes require a restart, disclose that limit and provide a reset path. Only reuse factories when every relevant option matches and invalidation on project changes is proven. Clear shared caches only between operations.

**Pass when** the [fixture table](docs/maintenance-audit.md#failures-a-dependency-update-leaves-behind) has no outstanding failures, the iOS dual-package reproduction includes both expected files, deliberate alias differences are documented and repeated edits produce current paths or an actionable diagnostic. Missing native bindings must produce an installation hint and a documented way to return to stock Metro.

## 0.5 beta Test the optional Oxc integrations

Prototype each integration behind a separate exported entry point with lazy loading and an explicit dependency recipe. Verify that a resolver-only installation works without compiler or minifier packages.

| Work | Implementation | Promotion test |
| --- | --- | --- |
| App transforms | Start with `oxc-transform` 0.165.1 for selected app TS/TSX, then JS/JSX. Retain the RN transformer for Flow, codegen, dependencies and Babel-dependent plugins such as worklets. Preserve module boundaries, JSX runtime, target semantics and locations. Verify any emitted `@oxc-project/runtime` imports against 0.165.1. | Compare dependencies, import vs require, dynamic imports, inline requires, stack traces and breakpoints with stock RN. Exercise dev, production and a state-preserving Fast Refresh edit. |
| React Compiler | Test `oxc-transform-react` 0.164.0 separately with React 19, compiler diagnostics and opt-outs. Ensure one compiler and one Refresh pass. | Verify runtime imports, component state and hook behavior on both platforms. Do not silently drop a project's existing Babel features. |
| Production minification | Wrap `oxc-minify` 0.165.1 at `transformer.minifierPath`. Pass reserved names, preserve Metro's wrapper, keep property mangling off, compose the input map and return decoded mappings. | Compare explicit `minify: true` with Terser and a normal Hermes release with minification off. Verify execution, symbolication and JS/bytecode sizes. Never force a second minifier into Hermes builds. |
| Supporting tools | Use `oxc-parser` for fixture analysis and diagnostics where useful. Test isolated declaration output against Bob's public types. Evaluate decorators, styled-components, target lowering and define/inject options with dedicated fixtures. | Keep parser work out of ordinary resolution. Adopt new switches only with an example, a test and an explicit compatibility boundary. |

The transformer must satisfy [Metro's AST and metadata interface](https://metrobundler.dev/docs/configuration/#babeltransformerpath). Prototype Oxc output through a Babel-compatible bridge and measure the extra parse. Preserve Metro's function maps, import locations and caller plugins. Include tool versions, options and config inputs in cache keys. If correctness or end-to-end performance falls short, keep that integration experimental and ship the verified resolver independently.

## 1.0 Release candidate

### Compatibility and CI

| Frequency | Required evidence |
| --- | --- |
| Every pull request | Immutable install, lint, formatting, library and example types, resolver comparisons, build and packed-consumer tests. Run JS bundles for iOS and Android against both RN pairs. Check map contents and emitted assets. |
| Platform checks | Exercise Node 22.24.0, 24.24.0 and 26.15.1 on Linux. Cover Windows x64 and macOS arm64 with resolver, native binding and tarball smoke tests. Check a strict pnpm consumer as well as npm and Yarn. Set the published engine and peer ranges from passing results. |
| Nightly and RC | Run native Android and iOS builds, launch and watch-mode tests, a workspace fixture, optional integration tests and benchmarks. Exercise a clean dependency cache and a warm one. Save failures, maps and timings as artifacts. |
| Separate compatibility work | Test [Expo SDK 58](https://docs.expo.dev/versions/latest/) with its own [Metro resolver chain](https://docs.expo.dev/versions/latest/config/metro/), aliases, web and server handling. Test Linux musl and other host architectures before listing support. Keep unverified platforms out of the support table. |

### Performance and release gates

- [ ] Compare stock Metro, resolver only and each optional integration in isolation, then combined. Use a small app, a generated large dependency graph and a workspace with aliases. Normalize imports so the stock graph is equivalent. Fail comparisons with unexpected module, asset or runtime differences.
- [ ] Measure cold startup and full bundle, warm full bundle, in-process one-file edits and resolution-changing edits separately. Record host, versions, workers, cache policy, graph size, fallback counts, peak memory, bundle sizes and raw samples. Alternate run order. Report medians and p95 with at least 30 measured runs per advertised workload. Investigate repeatable regressions before promotion.
- [ ] Write the 0.1 migration guide with exact install commands for the chosen name, peer changes, config examples, option replacements, supported versions and limitations. Include rollback by removing the wrapper or restoring the previous resolver and restarting Metro. Test the README examples from the packed tarball in a clean app.
- [ ] Require passing resolver fixtures, current native smoke tests and no unresolved wrong-path or stale-build failures. Test the packed candidate outside the monorepo. Exclude unfinished integrations from the stable exports and document their status.

## 1.0 and maintenance

After review of the final milestone in the fork, open one upstream pull request with the tested v1 branch, migration instructions, compatibility matrix, performance results and remaining limitations.

**Upstream release checklist.** Only the authorized upstream release owner should publish. Verify publishing access, package identity and the repository first. Use a protected release workflow with minimal permissions and [npm trusted publishing](https://docs.npmjs.com/trusted-publishers/) where available. Review the tarball file list, test the exact 1.0.0 artifact before publication, then install from the registry and verify provenance, tags, types and both JS entry points. Keep the prior verified version available and document dist-tag rollback. Record compatibility and performance results in the release notes.

| Cadence | Maintainer action |
| --- | --- |
| Weekly | Triage reproducible failures using Node, OS/architecture, package manager, RN/Metro/Oxc versions, config and failing specifier. Automate separate update PRs for the resolver, compiler packages, developer tools, RN template family and Actions. Review native optional dependencies and lockfile churn. |
| Monthly | Refresh the version matrix, run clean installs and dependency audits, review benchmark trends and expire obsolete compatibility workarounds. Assign a reviewer and follow-up date to each deferred integration. |
| Each RN or Metro release | Add the new pair in a nonblocking job, diff template and resolver defaults, then promote after the full suite. Track the active RN lines. Announce support removals and handle breaking changes through a major release. |
| Each Oxc major or compiler minor | Diff Node binding declarations, platform packages, config and cache behavior. Run the package, alias and edit fixtures. Revalidate source maps and helpers for pre-1.0 compiler packages before updating. |
| Each release | Repeat the installed-consumer smoke test, publish a changelog and update compatibility docs. Rehearse rollback when publishing or package layout changes. |
