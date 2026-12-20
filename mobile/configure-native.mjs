import { spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const platform = process.argv[2];
if (!['android', 'ios'].includes(platform)) throw new Error('Choose android or ios');
const python = process.platform === 'win32' ? 'python' : 'python3';
const script = join(dirname(fileURLToPath(import.meta.url)), 'configure-native.py');
const result = spawnSync(python, [script, platform], { stdio: 'inherit' });
if (result.error) throw result.error;
process.exitCode = result.status ?? 1;
