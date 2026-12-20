'use strict';
let browserDirectory=null;
async function browserRequest(action,data={}){
  switch(action){
    case 'confirmDiscard':return {confirmed:confirm(`Discard ${data.count} unsaved converted image(s)? Originals are preserved.`)};
    case 'chooseFolder':if(!window.showDirectoryPicker)return {selected:false};try{browserDirectory=await window.showDirectoryPicker({mode:'readwrite'});return {selected:true,name:browserDirectory.name,path:browserDirectory.name};}catch(error){if(error.name==='AbortError')return {selected:false};throw error;}
    case 'restoreFolder':return {selected:false};
    case 'setBusy':case 'setTheme':return {ok:true};
    default:throw Error('This action is unavailable in the browser.');
  }
}
async function browserSave(blob,name,batch){
  if(window.SebyloMobile)return window.SebyloMobile.save(blob,name);
  if(batch&&browserDirectory){const used=new Set();for await(const key of browserDirectory.keys())used.add(key.toLowerCase());name=uniqueName(name,used);const handle=await browserDirectory.getFileHandle(name,{create:true});const stream=await handle.createWritable();try{await stream.write(blob);await stream.close();}catch(error){await stream.abort().catch(()=>{});throw error;}return {name,path:browserDirectory.name+'/'+name};}
  const url=URL.createObjectURL(blob),link=document.createElement('a');link.href=url;link.download=name;document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);return {name,path:name};
}
// Portable icon glyphs so the interface does not depend on Windows font files.
const glyphs={E72E:'M5 10h14v11H5z M8 10V7a4 4 0 0 1 8 0v3',E70D:'M5 9l7 7 7-7',E73E:'M5 12l4 4L19 6',E708:'M20 15A9 9 0 0 1 9 4a9 9 0 1 0 11 11z',E706:'M12 2v3 M12 19v3 M2 12h3 M19 12h3 M5 5l2 2 M17 17l2 2 M5 19l2-2 M17 7l2-2 M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10',E8B7:'M3 6h7l2 2h9v12H3z',E710:'M12 4v16 M4 12h16',E74D:'M4 6h16 M9 6V3h6v3 M7 6l1 15h8l1-15 M10 10v7 M14 10v7',EB9F:'M3 3h18v18H3z M3 17l6-6 4 4 3-3 5 5 M16 6h1',E721:'M10 3a7 7 0 1 0 0 14 7 7 0 1 0 0-14 M15 15l6 6',E76C:'M9 5l7 7-7 7',E8A7:'M12 4h8v8 M20 4l-9 9 M16 14v6H4V8h6',E946:'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18 M12 11v6 M12 7v1',E895:'M3 12a9 9 0 0 1 15-6l3 3 M21 3v6h-6 M21 12a9 9 0 0 1-15 6l-3-3 M3 21v-6h6',E712:'M5 12h1 M11 12h1 M17 12h1',E8A5:'M4 3h10l6 6v12H4z M14 3v6h6',E74E:'M4 3h14l2 2v16H4z M8 3v7h8V3 M8 21v-7h8v7',E7B8:'M3 5h18v5H3z M5 10v11h14V10 M9 14h6',E9F9:'M4 3h10l6 6v12H4z M14 3v6h6 M8 16v2 M12 13v5 M16 11v7',E711:'M5 5l14 14 M19 5L5 19'};
function normalizeIcons(){for(const el of document.querySelectorAll('.icon')){const text=el.textContent.trim();if(!text||text.length!==1)continue;const key=text.charCodeAt(0).toString(16).toUpperCase();if(!glyphs[key])continue;const svg=document.createElementNS('http://www.w3.org/2000/svg','svg'),path=document.createElementNS(svg.namespaceURI,'path');svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('width','100%');svg.setAttribute('height','100%');svg.setAttribute('fill','none');svg.setAttribute('stroke','currentColor');svg.setAttribute('stroke-width','1.8');svg.setAttribute('stroke-linecap','round');svg.setAttribute('stroke-linejoin','round');path.setAttribute('d',glyphs[key]);svg.append(path);el.replaceChildren(svg);el.style.width='1em';el.style.height='1em';}}
