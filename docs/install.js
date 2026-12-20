'use strict';
let installPrompt;
window.addEventListener('beforeinstallprompt',event=>{event.preventDefault();installPrompt=event;});
$('install-app').onclick=async()=>{if(installPrompt){await installPrompt.prompt();installPrompt=null;}else alert('Install from your browser menu. On iPhone or iPad, choose Share > Add to Home Screen. On macOS Safari, choose File > Add to Dock.');};
if(!isNative&&'serviceWorker' in navigator&&location.protocol!=='file:')navigator.serviceWorker.register('./sw.js').catch(error=>console.warn('Offline setup:',error));
