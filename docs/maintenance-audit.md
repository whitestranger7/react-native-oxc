# Maintenance audit of react-native-oxc

**28 December 2026** · [Revision 72d9d4a](https://github.com/whitestranger7/react-native-oxc/commit/72d9d4a874a2a117f61896bf2e8c7063f8ef5b45) · [Roadmap to v1](../ROADMAP.md)

**The biggest release risk is a successful bundle containing the wrong code.** The example bundled on three React Native lines. A package with conditional exports exposed a different result. On iOS, stock Metro included the package's import and require entry points. The existing adapter with the latest Oxc Resolver included only its legacy main file. Enabling exports alone selected the web file.

> This audit describes the starting revision before milestone 0.2. See the [0.2 results](../ROADMAP.md#02-establish-the-baseline) for the package fixes, automated checks and native app runs that followed.

## Starting revision

The checkout has three commits from 29–30 August 2024 and no local release tags. The only library source is [`src/index.ts`](https://github.com/whitestranger7/react-native-oxc/blob/72d9d4a874a2a117f61896bf2e8c7063f8ef5b45/src/index.ts). Its 58 lines run in **Node on the development or CI host**. There is no Rust crate, native mobile module, Metro transformer or minifier in the library. The native projects belong to the example. React Native's Babel preset still transforms its code.

1. Importing the package captures `process.cwd()/tsconfig.json` if it exists. Each call to `createOxcResolver(options)` creates a map of factories.
2. The first request on each platform sets main fields and extension order for that platform. Caller options can override all defaults. The synchronous resolver receives the importer's directory.
3. Any returned path becomes a Metro `sourceFile`. Only a miss or the asset guard reaches `context.resolveRequest`. An incorrect hit bypasses Metro completely.

The [manifest](https://github.com/whitestranger7/react-native-oxc/blob/72d9d4a874a2a117f61896bf2e8c7063f8ef5b45/package.json) points at `oblador/react-native-oxc`, while this checkout tracks `whitestranger7/react-native-oxc`. [npm metadata](https://registry.npmjs.org/react-native-oxc) lists one release, 0.1.0, published from `91f1a56` on 29 August 2024, with `oblador` as maintainer. The published source matched this checkout byte for byte. [Upstream issue #1](https://github.com/oblador/react-native-oxc/issues/1) requests a newer resolver. GitHub access to the fork establishes no npm publishing rights. Confirm the release channel before promising an in-place upgrade.

## What ran

I used disposable directories on macOS arm64. The baseline came from `git archive HEAD`, with vendored Yarn 3.6.1, an immutable install and dependency build scripts disabled. The modern probes used separate npm installations with lifecycle scripts disabled. No project lockfile or application files were changed.

| Environment | Checks | Result |
| --- | --- | --- |
| Node 24.19.0, RN 0.75.2, Metro 0.80.10, resolver 1.11.0 | Root lint, root and example TypeScript, Bob build, Android and iOS production JS bundles with assets and source maps | Passed. Yarn reported Babel peers and a failed built-in TS patch. ESLint warned about React detection and stale browser data. |
| Published 0.1.0, npm-selected resolver 1.12.0, plus separately packed local build | CommonJS, ESM, standalone TypeScript consumer with library checks enabled | Both JS entry points loaded. Both declaration checks failed with TS2307 for `metro-resolver`, which is only a dev dependency. A hoisted Metro installation can hide this. |
| RN 0.88.2, React 19.3.0, Metro 0.87.4, resolver 11.25.1 | Android and iOS via `Metro.runBuild` on Node 24.19.0 and 26.15.1 | All four production bundles passed. Both also passed via CLI 20.2.0 on Node 24. |
| RN 0.89.1, React 19.3.0, Metro 0.88.2, resolver 11.25.1 | Android and iOS via Community CLI on the same two Node versions | All four production bundles passed. RN's `hermesc` also compiled both Node 24 outputs to bytecode with warnings about globals. |

For both modern apps I copied the example entry point, app metadata and source, used the matching RN Babel preset and Metro defaults, and loaded a temporary Bob build of the **unchanged resolver source**. Only build settings and dependencies changed for that build. The 0.89 app used the RN TypeScript preset with the example alias. The 0.88 app used the original path configuration. I checked the maps for the matching platform file, `TSConfigAlias.tsx` and the logo. Metro 0.88 emitted indexed maps, so checks must follow `sections[].map` as well as flat `sources`.

**Strict consumer type checks.** I also tested the modern build with matching Metro resolver packages available. TS 7.1.2 checked `.cts` and `.mts` consumers using both NodeNext and bundler resolution with `skipLibCheck: false`. Metro 0.88.2 passed. The 0.87.4 resolver declarations import a private Metro type, pulling in missing Babel and Connect declarations in the minimal app. Making `@types/babel__core` 7.20.5, `@types/babel__traverse` 7.28.0 and `@types/connect` 3.4.38 available there cleared both checks. Keep this workaround in the older fixture and verify a clean consumer before prescribing extra dependencies to users.

These are JS and compiler checks. I did not compile the native shells, launch a device, exercise a live Fast Refresh session, run hosted CI or test other host operating systems. The modern probes do not establish that the current Yarn workspace upgrades without changes.

<details>
<summary>Reproduce the locked baseline from a clean checkout</summary>

Run from the root of a disposable checkout of `72d9d4a`. The final two commands exercise both platforms even though the checked-in bundle script only covers Android.

```sh
node .yarn/releases/yarn-3.6.1.cjs install --immutable --mode=skip-build
node .yarn/releases/yarn-3.6.1.cjs lint
node .yarn/releases/yarn-3.6.1.cjs typecheck
node .yarn/releases/yarn-3.6.1.cjs tsc -p example
node .yarn/releases/yarn-3.6.1.cjs prepare
output=$(mktemp -d)
cd example
node node_modules/react-native/cli.js bundle --platform android --dev false --entry-file index.js --bundle-output "$output/android.js" --sourcemap-output "$output/android.map" --assets-dest "$output/android-assets" --max-workers 2
node node_modules/react-native/cli.js bundle --platform ios --dev false --entry-file index.js --bundle-output "$output/ios.js" --sourcemap-output "$output/ios.map" --assets-dest "$output/ios-assets" --max-workers 2
```

</details>

## Failures a dependency update leaves behind

I compared the real `metro-resolver@0.88.2` with the adapter using both 1.11.0 and 11.25.1, using files on disk and a controlled Metro context. The first case was also reproduced with a real iOS bundle. The table shows default behavior unless specified.

| Fixture | Stock Metro | Adapter on both resolver versions | Cause in [source](https://github.com/whitestranger7/react-native-oxc/blob/72d9d4a874a2a117f61896bf2e8c7063f8ef5b45/src/index.ts) |
| --- | --- | --- | --- |
| Package has legacy main plus browser, import, require and default conditions | `esm.js` for import, `cjs.js` for require | `main.js` for both. With 11.25.1 and only `exportsFields: ['exports']`, both select `web.js` | Lines 7–10 disable exports and assert browser everywhere. Import kind is ignored. |
| Package-local `#thing` with import, require and default | Distinct ESM and CJS files | Default file for both | Same missing conditions affect `imports`. |
| `icon.png` and `icon@2x.png` | `assetFiles` with two paths | One `sourceFile` | Lines 23–24 compare `.png` with `png`. The real bundle still collected both scales later. The resolver contract is wrong even when the image ships. |
| File exists on disk but Metro lookup hides it | Resolution error | Returns hidden file | Lines 50–53 bypass the file map. |
| Only an ancestor dependency exists and hierarchical lookup is disabled | Resolution error | Returns ancestor package | Search rules are ignored. |
| Reuse one iOS resolver, switch `preferNativePlatform` from true to false | `back.native.js`, then `back.js` | Native file both times | Lines 21–44 key factories only by platform. |
| Create `old.ios.js` after resolving `old.js`, or rename `gone.js` to `gone.ios.js` | New path on next call | Old path, even when deleted | No invalidation of Oxc's internal cache between calls. This was a direct repeat-call test. |
| `btn.js` competes with `btn.ios.ts` | `btn.js` | `btn.js` | Lines 27–40 correctly prioritize extension order. Preserve this positive case. |

**Smallest bundle reproduction.** Put this manifest and four distinct entry files plus `main.js` in a fixture's `node_modules/dual`. In one entry file use both `import value from 'dual'` and `require('dual')` and log both. Build iOS with the same RN defaults in all three modes above. Compare the package paths in each source map.

```json
{
  "name": "dual",
  "main": "./main.js",
  "exports": {
    ".": {
      "browser": "./web.js",
      "import": "./esm.js",
      "require": "./cjs.js",
      "default": "./default.js"
    }
  }
}
```

### Integration and maintenance risks

- **Workspace paths.** Starting Metro from the repository root and starting in `example/` select different configs. The alias exists only in [the example config](https://github.com/whitestranger7/react-native-oxc/blob/72d9d4a874a2a117f61896bf2e8c7063f8ef5b45/example/tsconfig.json). With two sibling configs and the same alias, Oxc 11's `resolveFileSync(importer, request)` plus `tsconfig: 'auto'` chose each local file. Directory-based `sync` missed both in auto mode. Lines 46–49 also assume POSIX separators. Use the importer API or `path.dirname` for directory mode.
- **Metro versions.** Exports became the default in Metro 0.82. The defaults for `unstable_resolveExportsFromPackageRoot` and `unstable_applyBrowserSpecAfterExports` were both false on 0.87.4 and true on 0.88.2. The latter also uses `metro:` specifiers internally. A single fixed set of Oxc options cannot model every context. [Metro exports](https://metrobundler.dev/docs/package-exports/) and [RN 0.89 changes](https://reactnative.dev/blog/2026/12/09/react-native-0.89).
- **Watch mode.** Metro can reuse results across importers in the same directory. It requires invalidation when any project file changes. Its incremental tracking sees only reads through the context. Checking the winning path misses newly created higher-priority candidates. Per-file tsconfig selection also needs a same-directory test. [Resolution and caching](https://metrobundler.dev/docs/resolution/) and [incremental resolution](https://metrobundler.dev/docs/configuration/#unstable_incrementalresolution).
- **Publishing and onboarding.** The source field points to a nonexistent `src/index.tsx`. The [README](https://github.com/whitestranger7/react-native-oxc/blob/72d9d4a874a2a117f61896bf2e8c7063f8ef5b45/README.md) uses an em dash in the require string, never exports a merged configuration and advertises an unverified speedup. [The example](https://github.com/whitestranger7/react-native-oxc/blob/72d9d4a874a2a117f61896bf2e8c7063f8ef5b45/example/metro.config.js) loads the built root with `require('..')`. A source edit needs a rebuild, despite [the contributor guide](https://github.com/whitestranger7/react-native-oxc/blob/72d9d4a874a2a117f61896bf2e8c7063f8ef5b45/CONTRIBUTING.md).
- **Automation.** [CI](https://github.com/whitestranger7/react-native-oxc/blob/72d9d4a874a2a117f61896bf2e8c7063f8ef5b45/.github/workflows/ci.yml) labels an [Android-only script](https://github.com/whitestranger7/react-native-oxc/blob/72d9d4a874a2a117f61896bf2e8c7063f8ef5b45/example/package.json) as iOS. There is no library test command, no app typecheck in CI, no installed-package check and no native build job. [Setup](https://github.com/whitestranger7/react-native-oxc/blob/72d9d4a874a2a117f61896bf2e8c7063f8ef5b45/.github/actions/setup/action.yml) skips installation on a cache hit and caches linked dependencies. [Lefthook](https://github.com/whitestranger7/react-native-oxc/blob/72d9d4a874a2a117f61896bf2e8c7063f8ef5b45/lefthook.yml) uses inconsistent globs and `npx`. The [iOS test](https://github.com/whitestranger7/react-native-oxc/blob/72d9d4a874a2a117f61896bf2e8c7063f8ef5b45/example/ios/OxcExampleTests/OxcExampleTests.m) waits for text the example never renders. A tracked `.xcode.env.local` points to a temporary Node binary.

## Performance check

The [README](https://github.com/whitestranger7/react-native-oxc/blob/72d9d4a874a2a117f61896bf2e8c7063f8ef5b45/README.md) claims 10× faster rebuilds for large apps. There is no benchmark in the repository. I made a small control by replacing the example's alias with the same relative import in both variants. Android production `Metro.runBuild` used RN 0.89.1, Node 24.19.0, two workers, minification, assets and inline maps, with Watchman off. Each run started a fresh Node process. I timed resolver setup and the build after loading the base config. Each variant had its own file and transform caches. I alternated the order of pairs.

| Mode | First build, one sample | Warm median, 10 samples | Warm range |
| --- | ---: | ---: | ---: |
| Stock Metro 0.88.2 | 2,732 ms | 168 ms | 166–183 ms |
| Existing adapter with Oxc Resolver 11.25.1 | 2,779 ms | 167 ms | 164–183 ms |

The final outputs were byte-identical with 521 source entries and one asset each. The 1 ms gap is inside the observed variation. This measures a small full bundle with warm caches. Large projects, in-process edits and Fast Refresh remain unmeasured. Remove the multiplier until those workloads have reproducible results.

## Upgrade matrix

Current versions come from the [lockfile](https://github.com/whitestranger7/react-native-oxc/blob/72d9d4a874a2a117f61896bf2e8c7063f8ef5b45/yarn.lock), [root](https://github.com/whitestranger7/react-native-oxc/blob/72d9d4a874a2a117f61896bf2e8c7063f8ef5b45/package.json) and [example](https://github.com/whitestranger7/react-native-oxc/blob/72d9d4a874a2a117f61896bf2e8c7063f8ef5b45/example/package.json) manifests and native files. The targets are a dated snapshot from npm's stable tags, compatible release lines, official releases and the published RN templates. Recheck before each upgrade and record the versions actually validated. In particular, do not install every package's `latest` tag together.

### Package and developer tooling

| Component | Current | Proposed target and constraint |
| --- | --- | --- |
| Host Node | [20.11.0](https://github.com/whitestranger7/react-native-oxc/blob/72d9d4a874a2a117f61896bf2e8c7063f8ef5b45/.node-version), example `>=18` | Develop on [26.15.1 LTS](https://nodejs.org/en/blog/release/v26.15.1). Test 24.24.0 and 22.24.0 too. Node 20 is EOL. [Release status](https://nodejs.org/en/about/previous-releases) and [patch index](https://nodejs.org/dist/index.json). |
| Yarn workspaces | 3.6.1 and two vendored plugins | [4.19.0](https://repo.yarnpkg.com/tags) with explicit [Corepack 0.37.0](https://registry.npmjs.org/corepack/0.37.0). [Node 26 does not bundle Corepack](https://github.com/nodejs/corepack#installation). Verified that both plugins are built into Yarn 4. Keep `node-modules` and workspace hoisting limits for the migration. |
| Oxc Resolver | 1.11.0, peer `^1` | [11.25.1](https://registry.npmjs.org/oxc-resolver/11.25.1). Use the [Node binding API](https://github.com/oxc-project/oxc-resolver), test the native optional packages and handle incompatible public options explicitly. |
| Metro resolver and config | 0.80.10 | [0.88.2](https://github.com/react/metro/releases/tag/v0.88.2) with RN 0.89.1, [0.87.4](https://registry.npmjs.org/metro-resolver/0.87.4) with RN 0.88.2. Keep the app's Metro packages on one line. Remove unused root dependencies after checking tests and emitted types. |
| Library build | Bob 0.30.0 in both workspaces | [Bob 0.44.2](https://registry.npmjs.org/react-native-builder-bob/0.44.2) in the root. Keep both JS formats and their declarations. The probe used RN's normal Babel preset in the app, without the Bob wrapper. |
| TypeScript and Node types | 5.5.4, transitive Node types 22.5.1 | [TS 7.1.2](https://registry.npmjs.org/typescript/7.1.2) with explicit [Node types 24.19.5](https://registry.npmjs.org/@types/node/24.19.5) as tested. Check the lowest supported Node API too. RN's template still specifies TS 6.0.3. |
| Lint | ESLint 8.57.0, RN config 0.73.2 | [Oxlint 1.100.0](https://registry.npmjs.org/oxlint/1.100.0) with [oxlint-tsgolint 7.1.2000](https://registry.npmjs.org/oxlint-tsgolint/7.1.2000). Evaluate [tsrs 7.1.0](https://registry.npmjs.org/tsrs/7.1.0) separately. Each backend passed a type-aware check on the copied library. Bare Oxlint lacked a backend. |
| Format | Prettier 3.3.3, eslint-config-prettier 9.1.0 and eslint-plugin-prettier 5.2.1 | [Oxfmt 0.85.0](https://registry.npmjs.org/oxfmt/0.85.0). Its defaults flagged `src/index.ts`. Import preferences, check the diff and remove both bridges when format checking is independent. |
| Hooks | @evilmartians/lefthook 1.7.14 | [Lefthook 2.3.3](https://registry.npmjs.org/lefthook/2.3.3). Run the same pinned scripts locally and in CI. Verify hook installation after Yarn migration. |
| GitHub Actions | checkout, setup-node and cache all v3 | [checkout 7.0.1](https://github.com/actions/checkout/releases/tag/v7.0.1), [setup-node 7.2.0](https://github.com/actions/setup-node/releases/tag/v7.2.0), [cache 6.1.0](https://github.com/actions/cache/releases/tag/v6.1.0) if needed and [upload-artifact 7.0.2](https://github.com/actions/upload-artifact/releases/tag/v7.0.2) for reports. Pin reviewed commits. |

**Build fixes verified in the scratch copy.** TS 7 rejected `noImplicitUseStrict` and `noStrictGenericChecks` and could not see Node globals. Remove both obsolete keys from [the root config](https://github.com/whitestranger7/react-native-oxc/blob/72d9d4a874a2a117f61896bf2e8c7063f8ef5b45/tsconfig.json), declare Node types and set `types: ["node"]`. Bob rejected `targets[2][1].esm`. Remove it from the TypeScript target only and correct `source`. The two JS targets and both declaration trees then built on Node 24 and 26.

The [app config](https://github.com/whitestranger7/react-native-oxc/blob/72d9d4a874a2a117f61896bf2e8c7063f8ef5b45/example/tsconfig.json) also failed TS 7 because `baseUrl` was removed. Extend `@react-native/typescript-config` directly, retain relative path targets and include app sources only. Its default types include Jest. With `types: ["react"]` for the app without Jest, the scratch app passed TS 6.0.3 and 7.1.2.

**Compatibility exceptions.** [RN ESLint config 0.89.1](https://registry.npmjs.org/@react-native/eslint-config/0.89.1) accepts ESLint 8 or 9. ESLint 10.17.0 is outside that peer range. If the [Oxlint migration](https://oxc.rs/docs/guide/usage/linter/migrate-from-eslint) leaves RN or hooks rules uncovered, try the relevant JS plugins or isolate a compatible check with ESLint 9.39.5. Prettier 3.10.3, config 10.2.0 and plugin 5.5.7 are fallback versions only. Follow the [Oxfmt migration guide](https://oxc.rs/docs/guide/usage/formatter/migrate-from-prettier) and retain independent `tsc` checks.

### Example and native builds

Use the [two active RN lines](https://reactnative.dev/releases/overview). I inspected the published [0.89.1 template](https://registry.npmjs.org/@react-native-community/template/0.89.1) and [0.88.2 template](https://registry.npmjs.org/@react-native-community/template/0.88.2). They differ in CLI dependencies and Metro behavior.

| Area | Current | Target |
| --- | --- | --- |
| React Native, React, React types | 0.75.2, 18.3.1, 18.3.4 | [RN 0.89.1](https://registry.npmjs.org/react-native/0.89.1), React 19.3.0 and types 19.3.4. Both tested RN renderers and templates use 19.3.0. Recheck before adopting React 19.3.1. |
| RN tooling | Preset, Metro and TS config 0.75.2, transitive CLI 14.0.0 | Align all three and `@react-native/community-cli-plugin` with RN 0.89.1. Declare CLI 21.1.2. The compatibility app follows 0.88.2 with CLI and platform packages 20.2.0. Remove unused Jest config or adopt the matching RN Jest preset with its supported test stack. |
| Babel core, preset-env, runtime | 7.25.2, 7.25.4, 7.25.6 | Tested 7.29.21, 7.29.20, 7.29.20. Babel 8 is available. [RN preset](https://registry.npmjs.org/@react-native/babel-preset/0.89.1), [Metro worker](https://registry.npmjs.org/metro-transform-worker/0.88.2) and Bob still use Babel 7. |
| [Android](https://github.com/whitestranger7/react-native-oxc/blob/72d9d4a874a2a117f61896bf2e8c7063f8ef5b45/example/android/build.gradle) | Gradle 8.8, AGP 8.5.0, Kotlin 1.9.24, min SDK 23, compile/target 34, build tools 34.0.0, NDK 26.1.10909125 | Follow template and [RN Gradle plugin](https://registry.npmjs.org/@react-native/gradle-plugin/0.89.1). Gradle 9.4.1, AGP 9.2.1, Kotlin 2.3.21, min 24, compile/target 37, tools 37.0.0, NDK 28.2.13676358. Start with [JDK 17](https://reactnative.dev/docs/set-up-your-environment). Include AGP flags and new host initialization. |
| [iOS](https://github.com/whitestranger7/react-native-oxc/tree/72d9d4a874a2a117f61896bf2e8c7063f8ef5b45/example/ios) | 13.4 target, Objective-C++ delegate, CocoaPods | Template target 15.1, Swift app and scene delegates. Use [Swift Package Manager as in new RN 0.89 apps](https://reactnative.dev/blog/2026/12/09/react-native-0.89), with an Xcode runner validated against the installed SDK. Existing apps retain CocoaPods until migrated. |
| [Ruby tooling](https://github.com/whitestranger7/react-native-oxc/blob/72d9d4a874a2a117f61896bf2e8c7063f8ef5b45/example/Gemfile.lock) | Ruby 3.0.3, Bundler 2.2.32, CocoaPods 1.15.2, xcodeproj 1.25.0 | Retire the Pod setup after SwiftPM builds pass. For a retained Pod job, use a supported Ruby and test [Bundler 4.1.4](https://rubygems.org/gems/bundler/versions/4.1.4). The template pins `xcodeproj <1.26`, conflicting with [CocoaPods 1.17.0](https://rubygems.org/gems/cocoapods/versions/1.17.0) requiring `>=1.28.1`. Resolve and validate as one set. |

The [Android properties](https://github.com/whitestranger7/react-native-oxc/blob/72d9d4a874a2a117f61896bf2e8c7063f8ef5b45/example/android/gradle.properties) turn off the New Architecture. [RN 0.82 and later require it](https://reactnative.dev/blog/2025/10/08/react-native-0.82). Rebase the example shells together with their lockfiles and keep RN's Hermes version. Review the [CLI configuration](https://github.com/whitestranger7/react-native-oxc/blob/72d9d4a874a2a117f61896bf2e8c7063f8ef5b45/example/react-native.config.js) for obsolete automatic pod installation and native linking of this Node-only package.

## Oxc integration experiments

| Capability | Evidence and consequence |
| --- | --- |
| Resolver 11.25.1 | Distinct import and require conditions selected the correct package files in a direct Oxc probe. With Metro-ordered extensions, `resolveFileSync` also selected the iOS TSX file and app alias. This does not cover Metro's package fallback rules. The binding adds auto and auto-strict config discovery, config inspection, package metadata and declaration resolution. `descriptionFiles` and manual arrays for `tsconfig.references` from v1 of the binding are absent from its new types. |
| [Parser](https://oxc.rs/docs/guide/usage/parser) and [transformer](https://oxc.rs/docs/guide/usage/transformer) 0.165.1 | Both accepted `App.tsx` and rejected RN's `index.js` and `Libraries/Components/View/View.js` with Flow diagnostics. The transformer emitted JSX runtime calls, Refresh registration and a source map for the app. Isolated declaration emit worked for the library but retained the external type imports. |
| [React Compiler](https://oxc.rs/docs/guide/usage/transformer/react-compiler) | The separate `oxc-transform-react` 0.164.0 emitted a `react/compiler-runtime` import and a map for `App.tsx`. Test this path independently. A compiler already enabled in Babel must not run twice. |
| [Minifier](https://oxc.rs/docs/guide/usage/minifier) 0.165.1 | A wrapped module retained the reserved dependency map name and produced an encoded map. [Metro expects composition and decoded mappings](https://metrobundler.dev/docs/configuration/#minifierpath). RN's [Android task configuration](https://github.com/react/react-native/blob/v0.89.1/packages/gradle-plugin/react-native-gradle-plugin/src/main/kotlin/com/facebook/react/TaskConfiguration.kt) and [iOS bundling script](https://github.com/react/react-native/blob/v0.89.1/packages/react-native/scripts/react-native-xcode.sh) normally disable Metro minification for Hermes release builds. |

The transform and minifier results above are standalone probes. No adapter was installed in Metro for these features. [Metro's Babel hook](https://metrobundler.dev/docs/configuration/#babeltransformerpath) consumes a Babel AST and metadata, while Oxc emits code and maps. Re-parsing, metadata preservation and map composition must be included in any performance comparison.
