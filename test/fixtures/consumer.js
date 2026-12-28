/* eslint-env node */
const assert = require('node:assert/strict');

function check({ createOxcResolver }) {
  const resolver = createOxcResolver();
  const context = {
    assetExts: new Set(),
    mainFields: ['main'],
    sourceExts: ['js'],
    originModulePath: __filename,
    resolveRequest: () => assert.fail('Expected a native Oxc hit'),
  };
  assert.deepEqual(resolver(context, './consumer', 'ios'), {
    type: 'sourceFile',
    filePath: __filename,
  });
}

check(require('react-native-oxc'));
import('react-native-oxc').then(check);
