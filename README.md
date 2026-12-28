# react-native-oxc

Use [Oxc Resolver](https://github.com/oxc-project/oxc-resolver) for module resolution in React Native's Metro bundler. The adapter runs in Node, resolves TypeScript path aliases and delegates misses to Metro. Your app keeps its existing transformer and minifier.

## Installation

The example uses React Native 0.75.2 and Metro 0.80.10. For an app on this Metro line, install the adapter and its peers alongside your existing React Native tooling.

```sh
npm install --save-dev react-native-oxc oxc-resolver@^1 metro-resolver@^0.80.10
```

Keep `metro-resolver` aligned with your app's Metro version. Install optional dependencies so Oxc can load the native binding for your development or CI host.

The npm command installs the published package. To try the unreleased changes in this fork, follow the [local development instructions](CONTRIBUTING.md).

## Configure Metro

In the app's `metro.config.js`, merge the resolver with React Native's defaults.

```js
const { getDefaultConfig, mergeConfig } = require('@react-native/metro-config');
const { createOxcResolver } = require('react-native-oxc');

const config = {
  resolver: {
    resolveRequest: createOxcResolver(),
  },
};

module.exports = mergeConfig(getDefaultConfig(__dirname), config);
```

Start Metro from your app directory. The adapter looks for `tsconfig.json` in the working directory when Node loads the module. To choose a file explicitly, pass an absolute path.

```js
const path = require('node:path');
const resolveRequest = createOxcResolver({
  tsconfig: { configFile: path.join(__dirname, 'tsconfig.json') },
});
```

Use that function as `resolver.resolveRequest`. If you already have a custom resolver, assigning a new function replaces it.

## Current limitations

- The adapter disables package exports by default. A successful lookup can select a different file from Metro for conditional exports, imports or restricted lookup paths.
- An image can be reported as a single source file even when Metro would return multiple densities. Check emitted assets in your app.
- A running Metro server can keep a stale resolution after files or settings change. Restart Metro after changing aliases, resolver options or platform files.

To return to stock Metro, remove the hook, restore any previous resolver and restart Metro. Replace aliases that depended on Oxc before switching back.

See the [example app](example/README.md), [resolver comparisons](test/resolver.test.js) and [roadmap to v1](ROADMAP.md).

## Contributing

See the [contributing guide](CONTRIBUTING.md) for setup, tests and review steps.

## License

[MIT](LICENSE)
