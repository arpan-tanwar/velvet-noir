import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import protobuf from 'protobufjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const pkgRoot = path.resolve(__dirname, '..');
const protoPath = path.join(pkgRoot, 'proto', 'table_protocol.proto');
const outPath = path.join(pkgRoot, 'src', 'generated', 'tableProtocolDescriptor.ts');

const root = new protobuf.Root();
root.loadSync(protoPath, { keepCase: false });
root.resolveAll();

const descriptorJson = root.toJSON({ keepComments: false });

fs.mkdirSync(path.dirname(outPath), { recursive: true });
const banner = `// Auto-generated from proto/table_protocol.proto — do not edit manually.\n`;
const body = `${banner}export const TABLE_PROTOCOL_DESCRIPTOR = ${JSON.stringify(descriptorJson, null, 2)} as const;\n`;

fs.writeFileSync(outPath, body, 'utf8');
console.log(`Generated ${path.relative(pkgRoot, outPath)}`);
