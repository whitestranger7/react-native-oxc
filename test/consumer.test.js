const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { test } = require('node:test');
const { name, peerDependencies } = require('../package.json');

const root = path.resolve(__dirname, '..');
const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';

test('install and use the npm tarball outside the workspace', async (t) => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'oxc-package-'));
  t.after(() => fs.rmSync(tmp, { recursive: true, force: true }));
  const pack = execFileSync(
    npm,
    ['pack', '--json', '--ignore-scripts', '--pack-destination', tmp],
    { cwd: root, encoding: 'utf8' }
  );
  const [{ filename }] = JSON.parse(pack);
  const ranges = {
    // 1.5.4 is the first published 1.x version of oxc-resolver.
    minimum: { 'metro-resolver': '0.80.10', 'oxc-resolver': '1.5.4' },
    latest: peerDependencies,
  };
  for (const [label, peers] of Object.entries(ranges)) {
    await t.test(label + ' supported peers', (consumer) => {
      const cwd = path.join(tmp, label);
      fs.mkdirSync(cwd);
      const options = {
        cwd,
        stdio: 'inherit',
        env: { ...process.env, NODE_PATH: '' },
      };
      // Metro 0.80's declarations import Metro itself and reference these
      // ambient types. Install them in the host, never via workspace hoisting.
      const dependencies = {
        [name]: 'file:../' + filename,
        ...peers,
        'metro': peers['metro-resolver'],
        '@types/node': '20',
        '@types/babel__core': '7',
        '@types/babel__traverse': '7',
        '@types/connect': '3',
        '@types/yargs': '17',
        '@types/ws': '8',
      };
      fs.writeFileSync(
        path.join(cwd, 'package.json'),
        JSON.stringify({ private: true, dependencies })
      );
      execFileSync(
        npm,
        [
          'install',
          '--ignore-scripts',
          '--no-audit',
          '--no-fund',
          '--strict-peer-deps',
        ],
        options
      );

      const readManifest = (dependency) =>
        JSON.parse(
          fs.readFileSync(
            path.join(cwd, 'node_modules', dependency, 'package.json'),
            'utf8'
          )
        );
      const installed = path.join(cwd, 'node_modules', name);
      const pkg = readManifest(name);
      for (const peer of ['metro-resolver', 'oxc-resolver']) {
        assert.ok(pkg.peerDependencies[peer], 'Missing peer ' + peer);
        consumer.diagnostic(peer + '@' + readManifest(peer).version);
      }
      assert.deepEqual(pkg.peerDependencies, peerDependencies);
      assert.equal(pkg.source, './src/index.ts');
      assert.ok(fs.existsSync(path.join(installed, pkg.source)));
      for (const kind of ['import', 'require']) {
        const entry = pkg.exports['.'][kind];
        for (const target of [entry.default, entry.types]) {
          assert.ok(fs.existsSync(path.join(installed, target)), target);
        }
      }

      fs.copyFileSync(
        path.join(__dirname, 'fixtures/consumer.js'),
        path.join(cwd, 'consumer.js')
      );
      execFileSync(process.execPath, ['consumer.js'], options);
      const code = [
        "import { createOxcResolver } from 'react-native-oxc';",
        "import type { CustomResolver } from 'metro-resolver';",
        "const resolve: CustomResolver = createOxcResolver({ extensions: ['.ts'] });",
        '// @ts-expect-error The public options require string extensions.',
        'createOxcResolver({ extensions: [42] });',
      ].join('\n');
      fs.writeFileSync(path.join(cwd, 'consumer.cts'), code);
      fs.writeFileSync(path.join(cwd, 'consumer.mts'), code);
      for (const [module, resolution] of [
        ['NodeNext', 'NodeNext'],
        ['Preserve', 'Bundler'],
      ]) {
        execFileSync(
          process.execPath,
          [
            require.resolve('typescript/bin/tsc'),
            '--strict',
            '--noEmit',
            '--skipLibCheck',
            'false',
            '--target',
            'ES2022',
            '--module',
            module,
            '--moduleResolution',
            resolution,
            'consumer.cts',
            'consumer.mts',
          ],
          options
        );
      }
    });
  }
});
