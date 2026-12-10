// SPDX-License-Identifier: AGPL-3.0-or-later WITH AdditionRef-AIOMetadata-FSL-linking
// Copyright (C) 2021-2026 cedya77 and AIOMetadata contributors, see NOTICE
const { readFileSync } = require('node:fs');
const { resolve } = require('node:path');
const { runInNewContext } = require('node:vm');
const ts = require('typescript');

// Load source with isolated dependencies to avoid initializing the live database,
// provider clients or redis when testing a backend module under node --test.
const repoFile = path => resolve(__dirname, '../../..', path);
const compileTs = source => ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
function loadAiTestModule(path, dependencies, context = {}) {
  const unit = { exports: {} };
  const load = name => {
    if (typeof dependencies === 'function') return dependencies(name);
    if (!(name in dependencies)) throw new Error(`Unexpected dependency: ${name}`);
    return dependencies[name];
  };
  runInNewContext(compileTs(readFileSync(repoFile(path), 'utf8')), {
    module: unit, exports: unit.exports, require: load, process,
    URL, fetch: (input, init) => global.fetch(input, init), AbortSignal, ...context,
  });
  return unit.exports;
}
module.exports = { repoFile, compileTs, loadAiTestModule };
