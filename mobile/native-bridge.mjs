import { Capacitor, registerPlugin } from '@capacitor/core';
import { Filesystem, Directory } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';

const NativeExport = registerPlugin('SebyloExport');
const NativeUpdates = registerPlugin('SebyloUpdates');
const cache = Directory.Cache;
const chunkSize = 192 * 1024;

async function encode(blob) {
    const array = new Uint8Array(await blob.arrayBuffer());
    let binary = '';
    for (const byte of array) binary += String.fromCharCode(byte);
    return btoa(binary);
}

async function save(blob, name) {
    const directory = 'sebylo-export-' + Array.from(crypto.getRandomValues(new Uint8Array(16)), byte => byte.toString(16).padStart(2, '0')).join('');
    const path = directory + '/' + name.replace(/[\\/\u0000-\u001f]/g, '_');
    try {
        await Filesystem.mkdir({ directory: cache, path: directory });
        await Filesystem.writeFile({ directory: cache, path, data: await encode(blob.slice(0, chunkSize)) });
        for (let offset = chunkSize; offset < blob.size; offset += chunkSize) {
            await Filesystem.appendFile({ directory: cache, path, data: await encode(blob.slice(offset, offset + chunkSize)) });
        }
        const { uri } = await Filesystem.getUri({ directory: cache, path });
        if (Capacitor.getPlatform() === 'android') {
            const result = await NativeExport.save({ uri, name, mime: blob.type || 'application/octet-stream' });
            return result.saved ? { name: result.name || name, path: result.name || name } : null;
        }
        const result = await Share.share({ title: 'Export ' + name, files: [uri], dialogTitle: 'Save or share' });
        return result ? { name, path: name } : null;
    } catch (error) {
        if (/cancel/i.test(error?.message || '')) return null;
        throw error;
    } finally {
        await Filesystem.rmdir({ directory: cache, path: directory, recursive: true }).catch(() => {});
    }
}

if (Capacitor.isNativePlatform()) {
    window.SebyloMobile = { save, platform: Capacitor.getPlatform() };
    document.documentElement.dataset.mobileApp = Capacitor.getPlatform();
    if (Capacitor.getPlatform() === 'android') {
        document.addEventListener('DOMContentLoaded', () => {
            const button = document.getElementById('check-updates');
            button.hidden = false;
            button.onclick = () => NativeUpdates.check({ manual: true }).catch(() => alert('Could not open the updater.'));
            NativeUpdates.check({ manual: false }).catch(() => {});
        }, { once: true });
    }
}
