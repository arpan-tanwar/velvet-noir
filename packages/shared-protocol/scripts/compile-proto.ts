// Generates static protobuf code. Reflection (`Root.fromJSON`) builds encoders with `Function()`,
// which the production CSP (no 'unsafe-eval') blocks, so the code is generated ahead of time.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const pkgRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outDir = path.join(pkgRoot, 'src', 'generated');
const outPath = path.join(outDir, 'tableProtocol.js');
const require = createRequire(import.meta.url);
const pbjs = path.join(path.dirname(require.resolve('protobufjs-cli/package.json')), 'bin', 'pbjs');

fs.mkdirSync(outDir, { recursive: true });
execFileSync(
  process.execPath,
  [pbjs, '-t', 'static-module', '-w', 'es6', '--no-comments', '--no-delimited', '--no-service', '-o', outPath, path.join(pkgRoot, 'proto', 'table_protocol.proto')],
  { stdio: 'inherit' }
);

// Node's ESM loader cannot take a namespace import of this CommonJS module.
const code = fs.readFileSync(outPath, 'utf8');
const fixed = code.replace(/import \* as \$protobuf from "protobufjs\/minimal";/, 'import $protobuf from "protobufjs/minimal.js";');
if (fixed === code) throw new Error('pbjs output changed: protobufjs import not found');
fs.writeFileSync(outPath, fixed, 'utf8');
console.log(`Generated ${path.relative(pkgRoot, outPath)}`);
