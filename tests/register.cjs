const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { registerHooks } = require('node:module');
const ts = require('typescript');

registerHooks({
  resolve(specifier, context, nextResolve) {
    const resolved = specifier.startsWith('@/') ? join(__dirname, '../src', specifier.slice(2)) : specifier;
    return nextResolve(resolved, context);
  },
});

require.extensions['.ts'] = (module, filename) => {
  const { outputText } = ts.transpileModule(readFileSync(filename, 'utf8'), {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
    },
    fileName: filename,
  });
  module._compile(outputText, filename);
};
