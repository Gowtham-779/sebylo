import { chromium, firefox, webkit } from 'playwright';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { resolve, extname } from 'node:path';

const root = resolve('docs');
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
let offline = false;
const server = createServer(async (req, res) => {
    if (offline) {
        req.socket.destroy();
        return;
    }
    try {
        const url = new URL(req.url, 'http://localhost');
        const file = resolve(root, '.' + (url.pathname === '/' ? '/index.html' : url.pathname));
        if (!file.startsWith(root)) throw Error();
        const bytes = await readFile(file);
        res.writeHead(200, { 'Content-Type': mime[extname(file)] || 'application/octet-stream' });
        res.end(bytes);
    } catch {
        res.writeHead(404);
        res.end();
    }
});
await new Promise(resolve => server.listen(8766, '127.0.0.1', resolve));
const fixture = Array.from(await readFile('tests/rainbow.heic'));

try {
    for (const [name, platform] of Object.entries({ chromium, firefox, webkit })) {
        const browser = await platform.launch({ headless: true });
        try {
            const context = await browser.newContext({ viewport: { width: 390, height: 844 }, acceptDownloads: true });
            const page = await context.newPage();
            await page.goto('http://127.0.0.1:8766/');
            await page.waitForFunction(() => typeof convertAll === 'function');
            if (await page.locator('#personal-greeting, #profile-settings, #profile-dialog').count()) throw Error('Personalization should be removed');
            await page.evaluate(async bytes => {
                if (document.documentElement.scrollWidth > innerWidth + 1) throw Error('Mobile layout overflow');
                addFiles([new File([new Uint8Array(bytes)], 'fixture.heic')]);
                for (const format of ['jpg', 'jpeg', 'png', 'webp']) {
                    document.querySelector('input[value=' + format + ']').click();
                    await convertAll();
                    const result = items[0];
                    if (result.state !== 'done' || !result.result || result.width !== 451 || result.height !== 461) throw Error(format + ': ' + result.error);
                }
            }, fixture);
            await page.evaluate(() => navigator.serviceWorker.ready);
            await page.waitForFunction(() => !!navigator.serviceWorker.controller);
            offline = true;
            await page.goto('http://127.0.0.1:8766/?launch=qa');
            await page.waitForFunction(() => typeof convertAll === 'function' && !!navigator.serviceWorker.controller);
            console.log('PASS', name, '4 formats, phone viewport, offline reload');
        } finally {
            offline = false;
            await browser.close();
        }
    }
} finally {
    server.close();
}
