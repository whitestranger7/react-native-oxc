/* eslint-env node */
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const platform = process.argv[2];
assert.ok(['android', 'ios'].includes(platform), 'Expected android or ios');
const app = path.resolve(__dirname, '..');
const output = path.join(app, 'build', 'bundles', platform);
const assets = path.join(output, 'assets');
const map = path.join(output, 'index.map');

// Keep the app entry point intact. Exercise a real density pair in the
// verification bundle only, using the example's existing launcher icons.
fs.mkdirSync(output, { recursive: true });
const fixture = fs.mkdtempSync(path.join(app, 'build', 'density'));
const icons = path.join(app, 'android/app/src/main/res');
const scales = [
  ['mdpi', 'icon.png'],
  ['xhdpi', 'icon@2x.png'],
];

function sources(sourceMap) {
  if (sourceMap.sections) {
    return sourceMap.sections.flatMap((section) => sources(section.map));
  }
  return sourceMap.sources.map((file) => file.replace(/\\/g, '/'));
}

function checkAsset(source, destination) {
  const copy = path.join(assets, destination);
  assert.ok(fs.readFileSync(copy).equals(fs.readFileSync(source)), destination);
}

try {
  for (const [density, name] of scales) {
    fs.copyFileSync(
      path.join(icons, 'mipmap-' + density, 'ic_launcher.png'),
      path.join(fixture, name)
    );
  }
  const entry = path.join(fixture, 'entry.js');
  fs.writeFileSync(entry, "require('../../index.js'); require('./icon.png');");
  fs.rmSync(assets, { recursive: true, force: true });
  execFileSync(
    process.execPath,
    [
      require.resolve('react-native/cli.js'),
      'bundle',
      '--platform',
      platform,
      '--dev',
      'false',
      '--entry-file',
      path.relative(app, entry),
      '--bundle-output',
      path.join(output, 'index.bundle'),
      '--sourcemap-output',
      map,
      '--assets-dest',
      assets,
      '--max-workers',
      '2',
    ],
    { cwd: app, stdio: 'inherit' }
  );
  const files = sources(JSON.parse(fs.readFileSync(map, 'utf8')));
  const screens = files.filter((file) =>
    /\/src\/PlatformSpecific(\.\w+)?\.tsx$/.test(file)
  );
  assert.deepEqual(
    screens.map((file) => path.basename(file)),
    ['PlatformSpecific.' + platform + '.tsx']
  );
  assert.ok(
    files.some((file) => file.endsWith('/src/TSConfigAlias.tsx')),
    'Missing alias target'
  );
  checkAsset(
    path.join(app, 'src/logo-square.png'),
    platform === 'ios'
      ? 'assets/src/logo-square.png'
      : 'drawable-mdpi/src_logosquare.png'
  );
  const id = path.basename(fixture);
  for (const [density, name] of scales) {
    checkAsset(
      path.join(fixture, name),
      platform === 'ios'
        ? path.join('assets/build', id, name)
        : path.join(
            'drawable-' + density,
            'build_' + id.toLowerCase() + '_icon.png'
          )
    );
  }
  console.log(
    platform + ' passed platform, alias, logo and 1x/2x asset checks'
  );
} finally {
  fs.rmSync(fixture, { recursive: true, force: true });
}
