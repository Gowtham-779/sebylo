import { build } from 'esbuild';
import { cp, mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const base = dirname(fileURLToPath(import.meta.url));
const web = join(base, 'www');
await mkdir(web, { recursive: true });
await cp(join(base, '../docs'), web, { recursive: true });
await build({ entryPoints: [join(base, 'native-bridge.mjs')], bundle: true, format: 'iife', target: ['es2020'], outfile: join(web, 'mobile-bridge.js') });
const page = join(web, 'index.html');
let html = await readFile(page, 'utf8');
html = html.replace('initial-scale=1"', 'initial-scale=1, viewport-fit=cover"')
    .replace('<script src="browser.js">', '<script src="mobile-bridge.js"></script><script src="browser.js">')
    .replace('<script src="install.js"></script>', '');
await writeFile(page, html);
