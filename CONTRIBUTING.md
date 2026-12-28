# Contributing

Please read the [code of conduct](CODE_OF_CONDUCT.md). The root workspace contains the Metro adapter. The [example workspace](example/README.md) contains the React Native app.

## Set up the baseline

Use the Node version in [.node-version](.node-version) to reproduce the current baseline. Run these commands from the repository root. Corepack selects Yarn 3.6.1.

```sh
corepack enable
yarn install --immutable
yarn prepare
```

The example's Metro config loads the built library from the repository root. After editing `src/`, run `yarn prepare` again and restart Metro. App-only edits can use Fast Refresh.

## Run the checks

| Command | What it checks |
| --- | --- |
| `yarn lint` | ESLint and Prettier rules. Use `yarn lint --fix` for automatic fixes. |
| `yarn typecheck` | Library types. |
| `yarn typecheck:example` | Example types and aliases. |
| `yarn test` | Rebuilds the library and compares resolver results with Metro using temporary files. |
| `yarn test:package` | Rebuilds and packs the library, then installs it into two temporary npm projects with minimum and latest matching peers. |
| `yarn example bundle` | Checks both production JS bundles. Run `yarn example bundle:android` or `yarn example bundle:ios` for one platform. |

Run these commands sequentially. Both test commands rebuild the same output directory. The package checks require npm and registry access. They exercise CommonJS, ESM and strict TypeScript with NodeNext and Bundler resolution. They install the Metro host and ambient types explicitly, with lifecycle scripts disabled.

Tests marked `known gap` assert the observed results from both Metro and Oxc. A passing test records a difference that still needs a fix. When resolving a gap, update the assertion to require the correct result and remove the marker.

## Try the app

Run `yarn example start`, then `yarn example android` or `yarn example ios` in a second terminal. Follow the [native setup and smoke checks](example/README.md) for platform prerequisites and expected output. Check both platforms for resolver changes.

## Send a pull request

For the [v1 roadmap](ROADMAP.md), open one pull request per milestone against `v1` in the fork. Keep distinct changes in separate commits, include test results and disclose any platform workarounds. Wait for review before merging. The completed v1 branch will be proposed upstream separately. No package is published from the fork.
