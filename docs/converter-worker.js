import { heicTo } from './heic-to.js';

self.onmessage = async ({data: {file, settings}}) => {
  let bitmap;
  try {
    try { bitmap = await heicTo({blob:file,type:'bitmap'}); } catch(error) { try { bitmap=await createImageBitmap(file); } catch { throw error; } }
    if(typeof OffscreenCanvas==='undefined'||!OffscreenCanvas.prototype.convertToBlob){const transferred=bitmap;bitmap=null;self.postMessage({bitmap:transferred},[transferred]);return;}
    const sourceWidth = bitmap.width, sourceHeight = bitmap.height;
    const ratio = settings.edge ? Math.min(1, settings.edge / Math.max(sourceWidth, sourceHeight)) : 1;
    const width = Math.max(1, Math.round(sourceWidth * ratio));
    const height = Math.max(1, Math.round(sourceHeight * ratio));
    const mime = settings.format === 'png' ? 'image/png' : settings.format === 'webp' ? 'image/webp' : 'image/jpeg';
    const canvas = new OffscreenCanvas(width, height);
    const context = canvas.getContext('2d', {alpha: mime !== 'image/jpeg'});
    if (!context) throw new Error('Could not allocate image canvas.');
    if (mime === 'image/jpeg') { context.fillStyle = '#ffffff'; context.fillRect(0, 0, width, height); }
    context.imageSmoothingQuality = 'high';
    context.drawImage(bitmap, 0, 0, width, height);
    const result = await canvas.convertToBlob({type:mime,quality:settings.quality/100});
    if (!result.size || result.type !== mime) throw new Error('The requested output format could not be encoded.');
    const thumbnailScale = Math.min(1, 320 / Math.max(width, height));
    const thumb = new OffscreenCanvas(Math.max(1,Math.round(width*thumbnailScale)),Math.max(1,Math.round(height*thumbnailScale)));
    thumb.getContext('2d').drawImage(canvas, 0, 0, thumb.width, thumb.height);
    const thumbnail = await thumb.convertToBlob({type:'image/png'});
    canvas.width = canvas.height = 1;
    self.postMessage({result, thumbnail, sourceWidth, sourceHeight, width, height});
  } catch (error) {
    const detail=error?.message||String(error);
    const message=/HEIF image not found|HEIF processing error|Unsupported image type|Unsupported feature/i.test(detail)?'This HEIC/HEIF file is damaged or uses an unsupported image encoding.':detail||'Could not decode this HEIC/HEIF image.';
    self.postMessage({error:message});
  } finally {
    bitmap?.close();
  }
};
