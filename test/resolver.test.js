const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { test } = require('node:test');
const Metro = require('metro-resolver');
const { createOxcResolver } = require('..');

function fixture(t) {
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'oxc-')));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const file = (name) => path.join(dir, name);
  const source = (name) => ({ type: 'sourceFile', filePath: file(name) });
  const write = (name, contents = '') => {
    fs.mkdirSync(path.dirname(file(name)), { recursive: true });
    fs.writeFileSync(file(name), contents);
  };
  write('App.tsx');
  const context = {
    originModulePath: file('App.tsx'),
    sourceExts: ['js', 'jsx', 'json', 'ts', 'tsx'],
    assetExts: new Set(['png']),
    mainFields: ['react-native', 'browser', 'main'],
    preferNativePlatform: true,
    allowHaste: false,
    disableHierarchicalLookup: false,
    nodeModulesPaths: [],
    customResolverOptions: {},
    unstable_enablePackageExports: true,
    unstable_conditionNames: ['react-native'],
    unstable_conditionsByPlatform: { web: ['browser'] },
    unstable_logWarning: (message) => assert.fail(message),
    redirectModulePath: (name) => name,
    doesFileExist: (name) =>
      fs.statSync(name, { throwIfNoEntry: false })?.isFile() ?? false,
    getPackage: (name) => JSON.parse(fs.readFileSync(name, 'utf8')),
    getPackageForModule: (candidate) => {
      let rootPath = candidate;
      while (rootPath === dir || rootPath.startsWith(dir + path.sep)) {
        const manifest = path.join(rootPath, 'package.json');
        if (fs.existsSync(manifest)) {
          return {
            rootPath,
            packageJson: context.getPackage(manifest),
            packageRelativePath: path.relative(rootPath, candidate),
          };
        }
        rootPath = path.dirname(rootPath);
      }
      return null;
    },
    resolveAsset: (root, name, ext) =>
      ['', '@2x']
        .map((scale) => path.join(root, name + scale + ext))
        .filter(context.doesFileExist),
  };
  // Exercise Metro's actual custom resolver dispatch and fallback, with the
  // same files and context for both paths. Ignore the checkout's tsconfig.
  const resolver = createOxcResolver({ tsconfig: undefined });
  const metro = (name, overrides, platform = 'ios') =>
    Metro.resolve({ ...context, ...overrides }, name, platform);
  const oxc = (name, overrides, platform) =>
    metro(name, { ...overrides, resolveRequest: resolver }, platform);
  return { context, file, source, write, metro, oxc };
}

test('extension order takes precedence over platform specificity', (t) => {
  const { write, source, metro, oxc } = fixture(t);
  write('Button.js');
  write('Button.ios.ts');
  assert.deepEqual(metro('./Button'), source('Button.js'));
  assert.deepEqual(oxc('./Button'), metro('./Button'));
});

test('platform, native and generic files resolve in order', (t) => {
  const { write, source, metro, oxc } = fixture(t);
  write('Screen.ios.tsx');
  write('Screen.native.tsx');
  write('Screen.tsx');
  for (const [platform, expected] of [
    ['ios', 'Screen.ios.tsx'],
    ['android', 'Screen.native.tsx'],
    [null, 'Screen.native.tsx'],
  ]) {
    assert.deepEqual(metro('./Screen', {}, platform), source(expected));
    assert.deepEqual(oxc('./Screen', {}, platform), source(expected));
  }
  const web = { preferNativePlatform: false };
  assert.deepEqual(oxc('./Screen', web, 'web'), source('Screen.tsx'));
});

test('an Oxc miss delegates once and preserves the exact Metro result', (t) => {
  const { context } = fixture(t);
  const result = { type: 'empty' };
  let calls = 0;
  context.resolveRequest = (received, name, platform) => {
    calls++;
    assert.equal(received, context);
    assert.equal(name, './missing');
    assert.equal(platform, 'android');
    return result;
  };
  assert.equal(createOxcResolver()(context, './missing', 'android'), result);
  assert.equal(calls, 1);
});

test('an explicit tsconfig resolves aliases unavailable to stock Metro', (t) => {
  const { file, source, write, metro } = fixture(t);
  write('local.ts');
  write(
    'tsconfig.json',
    JSON.stringify({
      compilerOptions: { paths: { '@test/local': ['./local.ts'] } },
    })
  );
  const resolveRequest = createOxcResolver({
    tsconfig: { configFile: file('tsconfig.json') },
  });
  assert.throws(() => metro('@test/local'), Metro.FailedToResolveNameError);
  assert.deepEqual(
    metro('@test/local', { resolveRequest }),
    source('local.ts')
  );
});

// 0.4 must replace the known divergent results below with Metro parity.
// Assert both outcomes now so a different failure cannot pass as a known gap.
for (const kind of ['import', 'require']) {
  test(`known gap: package exports for ${kind} fall back to main`, (t) => {
    const { write, source, metro, oxc } = fixture(t);
    const pkg = 'node_modules/dual/';
    write(
      pkg + 'package.json',
      JSON.stringify({
        name: 'dual',
        main: './main.js',
        exports: {
          '.': { browser: './web.js', import: './esm.js', require: './cjs.js' },
        },
      })
    );
    for (const entry of ['main.js', 'web.js', 'esm.js', 'cjs.js']) {
      write(pkg + entry);
    }
    // Metro 0.80 receives the conditions explicitly, before isESMImport.
    const options = { unstable_conditionNames: ['react-native', kind] };
    assert.deepEqual(
      metro('dual', options),
      source(pkg + (kind === 'import' ? 'esm.js' : 'cjs.js'))
    );
    assert.deepEqual(oxc('dual', options), source(pkg + 'main.js'));
  });
}

test('known gap: package imports ignore the requested condition', (t) => {
  const { write, source, metro, oxc } = fixture(t);
  write(
    'package.json',
    JSON.stringify({
      imports: { '#thing': { import: './esm.js', default: './default.js' } },
    })
  );
  write('esm.js');
  write('default.js');
  const options = { unstable_conditionNames: ['react-native', 'import'] };
  // Metro 0.80 lacks #imports. Modern Metro selects esm.js here.
  assert.throws(() => metro('#thing', options), Metro.FailedToResolveNameError);
  assert.deepEqual(oxc('#thing', options), source('default.js'));
});

test('known gap: an image is returned as source instead of an asset family', (t) => {
  const { write, source, file, metro, oxc } = fixture(t);
  write('icon.png');
  write('icon@2x.png');
  assert.deepEqual(metro('./icon.png'), {
    type: 'assetFiles',
    filePaths: [file('icon.png'), file('icon@2x.png')],
  });
  assert.deepEqual(oxc('./icon.png'), source('icon.png'));
});

test('known gap: Oxc can return files hidden from Metro', (t) => {
  const { write, source, metro, oxc } = fixture(t);
  write('hidden.js');
  const options = { doesFileExist: () => false };
  assert.throws(
    () => metro('./hidden', options),
    Metro.FailedToResolvePathError
  );
  assert.deepEqual(oxc('./hidden', options), source('hidden.js'));
});

test('known gap: disabled hierarchical lookup still searches ancestors', (t) => {
  const { write, file, source, metro, oxc } = fixture(t);
  write('nested/App.js');
  write('node_modules/ancestor/index.js');
  const options = {
    originModulePath: file('nested/App.js'),
    disableHierarchicalLookup: true,
  };
  assert.throws(
    () => metro('ancestor', options),
    Metro.FailedToResolveNameError
  );
  assert.deepEqual(
    oxc('ancestor', options),
    source('node_modules/ancestor/index.js')
  );
});

test('known gap: same-platform cache ignores a native preference change', (t) => {
  const { write, source, metro, oxc } = fixture(t);
  write('Back.js');
  write('Back.native.js');
  assert.deepEqual(oxc('./Back'), source('Back.native.js'));
  const options = { preferNativePlatform: false };
  assert.deepEqual(metro('./Back', options), source('Back.js'));
  assert.deepEqual(oxc('./Back', options), source('Back.native.js'));
});

for (const edit of ['create', 'rename']) {
  test(`known gap: stale path after ${edit} of a platform file`, (t) => {
    const { write, file, source, metro, oxc } = fixture(t);
    write('Item.js');
    assert.deepEqual(oxc('./Item'), source('Item.js'));
    if (edit === 'create') {
      write('Item.ios.js');
    } else {
      fs.renameSync(file('Item.js'), file('Item.ios.js'));
    }
    assert.deepEqual(metro('./Item'), source('Item.ios.js'));
    assert.deepEqual(oxc('./Item'), source('Item.js'));
  });
}
