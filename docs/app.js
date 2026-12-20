'use strict';
const $ = id => document.getElementById(id);
const items = [];
const pendingMessages = new Map();
let requestId = 0, activeJob = null, running = false, saving = false, cancelled = false, filter = 'all', folder = null, previewUrl = null, lastHostState = '';
const rowCache = new Map();
const defaults = {format:'jpg',quality:95,edge:'0',customSize:1600,suffix:'',autoSave:false,theme:'light',palette:'aurora'};
const formats = ['jpg','jpeg','png','webp'];
const palettes=['aurora','ocean','orchid','sunset','mint'];
const labels = {ready:'Ready',converting:'Converting',done:'Converted',saved:'Saved',failed:'Failed',cancelled:'Cancelled'};

const isNative=!!window.chrome?.webview;
const isMobileApp=!!window.SebyloMobile;
const canChooseFolder=isNative||(!isMobileApp&&!!window.showDirectoryPicker);
if(isNative)window.chrome.webview.addEventListener('message', ({data:response}) => {
  const pending = pendingMessages.get(response.id);
  if (!pending) return;
  pendingMessages.delete(response.id);
  if(response.ok) pending.resolve(response); else pending.reject(new Error(response.error));
});
function desktopRequest(action, data={}) {
  if(!isNative)return browserRequest(action,data);
  return new Promise((resolve,reject) => {
    const id = ++requestId;
    pendingMessages.set(id,{resolve,reject});
    try { window.chrome.webview.postMessage({action,id,...data}); }
    catch(error) { pendingMessages.delete(id); reject(error); }
  });
}
function prefs() {
  try { return {...defaults,...JSON.parse(localStorage.getItem('heic-settings-v2') || '{}')}; }
  catch { return {...defaults}; }
}
function applyPrefs(settings) {
  document.querySelector(`input[name="format"][value="${formats.includes(settings.format)?settings.format:'jpg'}"]`).checked = true;
  $('quality').value = Number.isFinite(Number(settings.quality))?Math.max(10,Math.min(100,Number(settings.quality))):defaults.quality;
  const edges = [...$('edge').options].map(option=>option.value);
  $('edge').value = edges.includes(String(settings.edge)) ? String(settings.edge) : '0';
  $('customSize').value = Number.isInteger(Number(settings.customSize))&&Number(settings.customSize)>=1&&Number(settings.customSize)<=16384?Number(settings.customSize):defaults.customSize;
  $('suffix').value = typeof settings.suffix==='string'?settings.suffix.slice(0,40):defaults.suffix;
  $('autoSave').checked = settings.autoSave===true&&canChooseFolder;
  document.documentElement.dataset.theme = settings.theme==='dark'?'dark':'light';
  document.documentElement.dataset.palette=palettes.includes(settings.palette)?settings.palette:'aurora';
  updatePaletteControls();
  refreshControls();
}
function updatePaletteControls(){document.querySelectorAll('.palette-choice').forEach(button=>{const selected=button.dataset.palette===document.documentElement.dataset.palette;button.setAttribute('aria-pressed',String(selected));});}
function selectedFormat() { return document.querySelector('input[name="format"]:checked').value; }
function persist() {
  const data={format:selectedFormat(),quality:Number($('quality').value),edge:$('edge').value,customSize:$('customSize').value,suffix:$('suffix').value,autoSave:$('autoSave').checked,theme:document.documentElement.dataset.theme,palette:document.documentElement.dataset.palette,folderPath:folder?.path||''};
  try { localStorage.setItem('heic-settings-v2',JSON.stringify(data)); } catch {}
}
function getSettings() {
  const edge = $('edge').value === 'custom' ? Number($('customSize').value) : Number($('edge').value);
  const suffix = $('suffix').value.trim();
  if(!Number.isInteger(edge) || edge < 0 || edge > 16384 || ($('edge').value==='custom' && edge===0)) throw new Error('Enter a custom size between 1 and 16384 pixels.');
  if(/[<>:"/\\|?*\u0000-\u001f]/.test(suffix) || /[ .]$/.test(suffix)) throw new Error('The filename suffix contains an invalid Windows filename character.');
  return {format:selectedFormat(),quality:Number($('quality').value),edge,suffix};
}
function currentSignature() { try { return JSON.stringify(getSettings()); } catch { return ''; } }
function refreshControls() {
  $('qualityValue').textContent=$('quality').value+'%';
  $('quality-panel').hidden=selectedFormat()==='png';
  $('png-note').hidden=selectedFormat()!=='png';
  $('custom-edge').hidden=$('edge').value!=='custom';
  const dark=document.documentElement.dataset.theme==='dark'; $('theme').title=dark?'Use light theme':'Use dark theme'; $('theme').setAttribute('aria-label',$('theme').title); $('themeIcon').textContent=dark?'\uE706':'\uE708';if(!isNative)normalizeIcons();
}
function bytes(value) {
  if (!value) return '0 B';
  if(value<1024) return value+' B';
  if(value<1024**2) return Math.round(value/1024)+' KB';
  if(value<1024**3) return (value/1024**2).toFixed(1)+' MB';
  return (value/1024**3).toFixed(2)+' GB';
}
function setStatus(title, detail) { $('run-title').textContent=title; $('run-status').textContent=detail; }
function progress(value) { const percent=Math.max(0,Math.min(100,Math.round(value))); $('progress-value').textContent=percent+'%'; $('progress-bar').style.width=percent+'%'; $('progress-bar').parentElement.setAttribute('aria-valuenow',percent); }
function hasResult(item) { return item.state==='done'||item.state==='saved'; }
function completed() { return items.filter(item=>item.result); }
function unsaved() { return items.filter(item=>item.result&&item.state!=='saved'); }
function pendingItems() { const signature=currentSignature(); return items.filter(item=>!hasResult(item)||item.signature!==signature); }
function matchesFilter(item) {
  const matches=filter==='all'||(filter==='done'?hasResult(item):filter==='ready'?['ready','cancelled','converting'].includes(item.state):item.state==='failed'||!!item.error);
  return matches && (item.file.name+' '+(item.file.webkitRelativePath||'')).toLowerCase().includes($('search').value.toLowerCase());
}
function releaseItem(item) { if(item.thumbnailUrl) URL.revokeObjectURL(item.thumbnailUrl); item.thumbnailUrl=null; item.result=null; }
function resetEmptyQueue(){if(!items.length){progress(0);setStatus('Ready to convert','Add images to begin.');}}
async function discardItems(selected){
  if(running||saving||!selected.length)return;
  const count=selected.filter(item=>item.result&&item.state!=='saved').length;
  if(count){
    saving=true;render();
    try{const result=await desktopRequest('confirmDiscard',{count});if(!result.confirmed)return;}
    catch(error){setStatus('Could not clear files',error.message);return;}
    finally{saving=false;render();}
  }
  for(const item of selected){const index=items.indexOf(item);if(index>=0){releaseItem(item);rowCache.delete(item);items.splice(index,1);}}
  resetEmptyQueue();render();
}
function removeItem(item){return discardItems([item]);}
function clearItems(predicate){return discardItems(items.filter(predicate));}
function createButton(text,title,handler,disabled=false) { const button=document.createElement('button'); button.textContent=text;button.title=title;button.setAttribute('aria-label',title);button.onclick=handler;button.disabled=disabled;return button; }
function cellText(cell,text,className='') { const node=document.createElement('span');node.textContent=text;if(className)node.className=className;cell.append(node);return node; }
function render() {
  const busy=running||saving, total=items.length, done=items.filter(hasResult).length, failed=items.filter(item=>item.state==='failed'||!!item.error).length;
  const count=$('queue-number');if(count.textContent!==String(total)){count.textContent=total;if(!matchMedia('(prefers-reduced-motion: reduce)').matches)count.animate([{transform:'translateY(3px) scale(.94)',opacity:.65},{transform:'translateY(0) scale(1)',opacity:1}],{duration:260,easing:'cubic-bezier(.2,.75,.22,1)'});} $('queue-unit').textContent=total===1?'image':'images'; $('queue-subtitle').textContent=total?`${done} completed${failed?' · '+failed+' failed':''}`:'No images added';
  $('file-total').textContent=`${bytes(items.reduce((sum,item)=>sum+item.file.size,0))} total`;
  document.querySelector('.queue-panel').classList.toggle('is-empty',!total);document.body.classList.toggle('is-running',running);document.body.classList.toggle('is-saving',saving); $('queue-tools').hidden=!total; $('table-wrap').hidden=!total;
  $('clear').disabled=busy||!total; $('removeDone').disabled=busy||!done;
  ['add','addFolder','files','directory','quality','edge','customSize','suffix','autoSave','resetSettings','chooseFolder'].forEach(id=>$(id).disabled=busy);
  document.querySelectorAll('input[name="format"]').forEach(input=>input.disabled=busy);
  $('convert').disabled=busy||!total;
  const pending=pendingItems().length;
  $('convert').textContent=running?'Converting…':!total?'Convert images':pending?`Convert ${pending} image${pending===1?'':'s'}`:`Convert again (${total})`;
  $('cancel').hidden=!running||cancelled;
  $('save-actions').hidden=!items.some(hasResult); $('saveFolder').disabled=busy||!unsaved().length; if(!canChooseFolder)$('saveFolder').hidden=true; $('zip').disabled=busy||!items.some(hasResult);
  $('report').disabled=busy||!items.some(item=>item.attempted||item.result);
  $('openFolder').disabled=busy||!folder||!isNative; if(!canChooseFolder){$('chooseFolder').disabled=true;$('autoSave').disabled=true;} syncQuickActions();
  $('folder-name').textContent=folder?folder.name:(!canChooseFolder?(isMobileApp?'Save to device':'Browser downloads'):'Choose a folder'); $('folder-path').textContent=folder?folder.path:(!canChooseFolder?(isMobileApp?'Save or share individual images or a ZIP':'Download images or a ZIP archive'):'Save converted images here'); $('folder-path').title=folder?.path||'';
  const rows=[];
  for(const item of items.filter(matchesFilter)) {
    const key=JSON.stringify([busy,item.state,item.thumbnailUrl,item.sourceWidth,item.sourceHeight,item.error,item.saveError,item.outputName,item.outputSize,item.width,item.height,item.savedName,item.savedPath,!!item.result]);
    const cached=rowCache.get(item);
    if(cached&&cached.key===key){rows.push(cached.row);continue;}
    const row=document.createElement('tr'), imageCell=document.createElement('td'), statusCell=document.createElement('td'), outputCell=document.createElement('td'), actionCell=document.createElement('td');
    const box=document.createElement('div');box.className='image-cell';const thumb=document.createElement(item.thumbnailUrl?'button':'span');thumb.className='thumb';
    if(item.thumbnailUrl) {const image=document.createElement('img');image.src=item.thumbnailUrl;image.alt='';thumb.append(image);thumb.onclick=()=>showPreview(item);thumb.title='Preview '+item.file.name;thumb.setAttribute('aria-label',thumb.title);} else thumb.textContent=item.file.name.split('.').pop().toUpperCase();
    const details=document.createElement('div');details.className='file-details';const name=cellText(details,item.file.name,'filename');name.title=item.file.webkitRelativePath||item.file.name;cellText(details,`${bytes(item.file.size)}${item.sourceWidth?' · '+item.sourceWidth+' × '+item.sourceHeight:''}`,'small');box.append(thumb,details);imageCell.append(box);
    cellText(statusCell,labels[item.state],'badge '+item.state);
    if(item.error||item.saveError) { const message=cellText(statusCell,item.error||item.saveError,'small error-text');message.title=item.error||item.saveError; }
    if(item.outputName) { const output=cellText(outputCell,item.savedName||item.outputName,'filename');output.title=item.savedPath||item.outputName;cellText(outputCell,`${bytes(item.outputSize)} · ${item.width} × ${item.height}`,'small'); } else cellText(outputCell,'—','small');
    const actions=document.createElement('div');actions.className='row-actions';
    if(item.result&&item.state!=='saved') actions.append(createButton('Save','Save '+item.outputName,()=>saveIndividual(item),busy));
    const remove=createButton('×','Remove '+item.file.name,()=>removeItem(item),busy);remove.className='remove';actions.append(remove);actionCell.append(actions);row.append(imageCell,statusCell,outputCell,actionCell);if(!item.appeared){row.classList.add('row-enter');item.appeared=true;}rowCache.set(item,{key,row});rows.push(row);
  }
  const list=$('list'), wanted=new Set(rows);
  for(const row of [...list.children])if(!wanted.has(row))row.remove();
  rows.forEach((row,index)=>{if(list.children[index]!==row)list.insertBefore(row,list.children[index]||null);});
  $('empty-filter').hidden=rows.length>0;notifyBusy();
}
function notifyBusy(){const state={busy:running||saving,unsaved:unsaved().length},signature=JSON.stringify(state);if(signature!==lastHostState){lastHostState=signature;desktopRequest('setBusy',state).catch(()=>{lastHostState='';});}}
function addFiles(files) {
  if(running||saving)return;
  let accepted=0, rejected=0;
  for(const file of files) {
    if(!/\.(heic|heif)$/i.test(file.name)) { rejected++;continue; }
    items.push({file,state:'ready'});accepted++;
  }
  if(accepted) {filter='all';document.querySelectorAll('.tab').forEach(tab=>tab.classList.toggle('active',tab.dataset.filter==='all'));$('search').value='';}
  render();
  setStatus(accepted?'Ready to convert':'No images added',`${accepted} image${accepted===1?'':'s'} added${rejected?` · ${rejected} unsupported file${rejected===1?'':'s'} skipped`:''}.`);
}
$('add').onclick=event=>{event.stopPropagation();$('files').click();};$('addFolder').onclick=event=>{event.stopPropagation();$('directory').click();};
$('drop').onclick=()=>{if(!running&&!saving)$('files').click();};$('drop').onkeydown=event=>{if(event.target===$('drop')&&['Enter',' '].includes(event.key)){event.preventDefault();$('drop').click();}};
for(const id of ['files','directory']) $(id).onchange=event=>{addFiles(event.target.files);event.target.value='';};
for(const type of ['dragenter','dragover']) $('drop').addEventListener(type,event=>{event.preventDefault();if(!running&&!saving)$('drop').classList.add('active');});
for(const type of ['dragleave','drop']) $('drop').addEventListener(type,event=>{event.preventDefault();$('drop').classList.remove('active');});
window.addEventListener('dragover',event=>event.preventDefault());window.addEventListener('drop',event=>{event.preventDefault();addFiles(event.dataTransfer.files);});
$('clear').onclick=()=>clearItems(()=>true);$('removeDone').onclick=()=>clearItems(hasResult);
for(const tab of document.querySelectorAll('.tab')) tab.onclick=()=>{filter=tab.dataset.filter;document.querySelectorAll('.tab').forEach(button=>button.classList.toggle('active',button===tab));render();};
$('search').oninput=render;
for(const input of document.querySelectorAll('input[name="format"],#edge,#customSize,#suffix,#autoSave')) input.onchange=()=>{refreshControls();persist();render();};
$('quality').oninput=()=>{refreshControls();persist();render();}; $('customSize').oninput=$('suffix').oninput=()=>{persist();render();};
const popovers = {appearance:{button:$('appearance-toggle'),panel:$('appearance-menu')},quick:{button:$('quick-toggle'),panel:$('quick-menu')}};
// Keep the floating tray at the viewport level so its backdrop blurs the workspace beneath it.
document.body.append(popovers.quick.panel);
function positionQuickMenu(){const entry=popovers.quick,rect=entry.button.getBoundingClientRect(),width=Math.min(352,innerWidth-24);entry.panel.style.width=width+'px';entry.panel.style.left=Math.min(Math.max(12,rect.right-width),innerWidth-width-12)+'px';entry.panel.style.bottom=Math.max(12,innerHeight-rect.top+11)+'px';}
window.addEventListener('resize',()=>{if(popovers.quick.button.getAttribute('aria-expanded')==='true')positionQuickMenu();});
function setPopover(name,open,returnFocus=false){
  const entry=popovers[name];
  if(open)for(const key of Object.keys(popovers))if(key!==name)setPopover(key,false);
  if(entry.button.getAttribute('aria-expanded')===String(open))return;
  entry.animation?.cancel();clearTimeout(entry.timer);entry.button.setAttribute('aria-expanded',String(open));
  if(open){entry.panel.hidden=false;entry.panel.inert=false;if(name==='quick')positionQuickMenu();const focusTarget=entry.panel.querySelector('[aria-pressed=true]')||entry.panel.querySelector('button:not(:disabled)');focusTarget?.focus({preventScroll:true});}
  else{entry.panel.inert=true;if(returnFocus)entry.button.focus({preventScroll:true});}
  if(matchMedia('(prefers-reduced-motion: reduce)').matches){entry.panel.hidden=!open;return;}
  const movement=name==='quick'?'translateY(9px) scale(.94)':'translateY(-7px) scale(.96)';
  const closed={opacity:0,transform:movement},shown={opacity:1,transform:'translateY(0) scale(1)'};
  const animation=entry.panel.animate(open?[closed,shown]:[shown,closed],{duration:open?310:190,easing:'cubic-bezier(.2,.75,.22,1)',fill:'none'});
  entry.animation=animation;
  const finish=()=>{if(entry.animation===animation){clearTimeout(entry.timer);entry.panel.hidden=!open;entry.animation=null;if(!open&&returnFocus)entry.button.focus({preventScroll:true});}};animation.onfinish=finish;entry.timer=setTimeout(finish,open?420:320);
}
for(const [name,entry] of Object.entries(popovers))entry.button.onclick=()=>setPopover(name,entry.button.getAttribute('aria-expanded')!=='true');
document.addEventListener('pointerdown',event=>{for(const [name,entry] of Object.entries(popovers))if(!entry.panel.contains(event.target)&&!entry.button.contains(event.target))setPopover(name,false);});
document.addEventListener('keydown',event=>{if(event.key==='Escape'){for(const [name,entry] of Object.entries(popovers))if(entry.button.getAttribute('aria-expanded')==='true'){event.preventDefault();setPopover(name,false,true);}}});
function syncQuickActions(){document.querySelectorAll('.quick-action').forEach(button=>{button.disabled=$(button.dataset.target).disabled;});}
document.querySelectorAll('.quick-action').forEach(button=>button.onclick=()=>{const target=$(button.dataset.target);setPopover('quick',false);if(!target.disabled)target.click();});
document.querySelectorAll('.palette-choice').forEach(button=>button.onclick=()=>{document.documentElement.dataset.palette=button.dataset.palette;updatePaletteControls();persist();syncNativeTheme();});
function syncNativeTheme(){const color=getComputedStyle(document.documentElement).getPropertyValue('--caption-color').trim();const hex=/^#([0-9a-f]{6})$/i.test(color)?color.slice(1):'e7edf8';const caption=parseInt(hex.slice(0,2),16)|(parseInt(hex.slice(2,4),16)<<8)|(parseInt(hex.slice(4,6),16)<<16);desktopRequest('setTheme',{dark:document.documentElement.dataset.theme==='dark',caption}).catch(()=>{});} $('theme').onclick=()=>{document.documentElement.dataset.theme=document.documentElement.dataset.theme==='dark'?'light':'dark';refreshControls();persist();syncNativeTheme();};
function selectSettingsTab(destination) {
  const selected=destination?$('destinationTab'):$('conversionTab');
  const other=destination?$('conversionTab'):$('destinationTab');
  selected.classList.add('active');other.classList.remove('active');selected.setAttribute('aria-selected','true');other.setAttribute('aria-selected','false');selected.tabIndex=0;other.tabIndex=-1;
  $('conversionPane').hidden=destination;$('destinationPane').hidden=!destination;
  document.querySelector('.settings-tabs').dataset.selected=destination?'destination':'conversion';document.querySelector('.settings-scroll').scrollTop=0;
}
$('conversionTab').onclick=()=>selectSettingsTab(false);$('destinationTab').onclick=()=>selectSettingsTab(true);
for(const tab of [$('conversionTab'),$('destinationTab')])tab.onkeydown=event=>{if(['ArrowLeft','ArrowRight','Home','End'].includes(event.key)){event.preventDefault();const destination=event.key==='End'||(event.key!=='Home'&&tab===$('conversionTab'));selectSettingsTab(destination);(destination?$('destinationTab'):$('conversionTab')).focus();}};
$('resetSettings').onclick=()=>{applyPrefs({...defaults,theme:document.documentElement.dataset.theme,palette:document.documentElement.dataset.palette});persist();render();};
async function chooseFolder() {
  const response=await desktopRequest('chooseFolder');
  if(response.selected){folder={name:response.name,path:response.path};persist();}
  render();return response.selected;
}
$('chooseFolder').onclick=()=>withSaving(async()=>{if(await chooseFolder())setStatus('Output folder selected',folder.name);else setStatus('Folder selection cancelled','Your previous location is unchanged.');});
$('openFolder').onclick=async()=>{try{await desktopRequest('openFolder');}catch(error){setStatus('Could not open folder',error.message);}};
function uniqueName(name,used) {
  const dot=name.lastIndexOf('.');let candidate=name,index=2;
  while(used.has(candidate.toLowerCase()))candidate=name.slice(0,dot)+' ('+index+++')'+name.slice(dot);
  used.add(candidate.toLowerCase());return candidate;
}
function makeName(file,settings,used) {
  const stem=file.name.replace(/\.[^.]+$/,'').replace(/[<>:"/\\|?*\u0000-\u001f]/g,'_').replace(/[ .]+$/,'')||'image';
  let base=(stem+settings.suffix).slice(0,180).replace(/[\uD800-\uDBFF]$/,'').replace(/[ .]+$/,'')||'image';
  if(/^(con|prn|aux|nul|com[1-9¹²³]|lpt[1-9¹²³]|conin\$|conout\$)(?:\.|$)/i.test(base))base='_'+base;
  return uniqueName(base+'.'+settings.format,used);
}
async function encodeBitmapOnMain(bitmap,settings){
  const sourceWidth=bitmap.width,sourceHeight=bitmap.height,ratio=settings.edge?Math.min(1,settings.edge/Math.max(sourceWidth,sourceHeight)):1;
  const width=Math.max(1,Math.round(sourceWidth*ratio)),height=Math.max(1,Math.round(sourceHeight*ratio));
  const mime=settings.format==='png'?'image/png':settings.format==='webp'?'image/webp':'image/jpeg';
  const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;
  const thumb=document.createElement('canvas');
  const encode=(c,type,quality)=>new Promise((resolve,reject)=>c.toBlob(blob=>blob&&blob.type===type?resolve(blob):reject(Error('This browser cannot encode the requested format.')),type,quality));
  try{const ctx=canvas.getContext('2d');if(!ctx)throw Error('Canvas unavailable');if(mime==='image/jpeg'){ctx.fillStyle='#fff';ctx.fillRect(0,0,width,height);}ctx.imageSmoothingQuality='high';ctx.drawImage(bitmap,0,0,width,height);const result=await encode(canvas,mime,settings.quality/100);const scale=Math.min(1,320/Math.max(width,height));thumb.width=Math.max(1,Math.round(width*scale));thumb.height=Math.max(1,Math.round(height*scale));thumb.getContext('2d').drawImage(canvas,0,0,thumb.width,thumb.height);const thumbnail=await encode(thumb,'image/png');return {result,thumbnail,sourceWidth,sourceHeight,width,height};}finally{bitmap.close();canvas.width=canvas.height=thumb.width=thumb.height=1;}
}
class Cancelled extends Error {}
function convertImage(file,settings) {
  return new Promise((resolve,reject)=>{
    const worker=new Worker('converter-worker.js',{type:'module'});
    let ended=false, timer;
    const finish=(error,result)=>{if(ended)return;ended=true;clearTimeout(timer);worker.terminate();activeJob=null;error?reject(error):resolve(result);};
    worker.onmessage=async({data})=>{if(data.error){finish(new Error(data.error));return;}try{finish(null,data.bitmap?await encodeBitmapOnMain(data.bitmap,settings):data);}catch(error){finish(error);}};
    worker.onerror=event=>{event.preventDefault();finish(new Error(event.message||'The image decoder stopped unexpectedly.'));};
    activeJob={cancel:()=>finish(new Cancelled('Conversion cancelled.'))};
    timer=setTimeout(()=>finish(new Error('Conversion timed out. Try a smaller image or retry.')),180000);
    try{worker.postMessage({file,settings});}catch(error){finish(error);}
  });
}
async function writeBlobChunks(blob) {
  const chunkSize=192*1024;
  for(let offset=0;offset<blob.size;offset+=chunkSize) {
    const array=new Uint8Array(await blob.slice(offset,offset+chunkSize).arrayBuffer());let binary='';
    for(let index=0;index<array.length;index++)binary+=String.fromCharCode(array[index]);
    await desktopRequest('writeChunk',{data:btoa(binary)});
  }
}
async function saveBlob(blob,name,batch) {
  if(!isNative)return browserSave(blob,name,batch);
  const began=await desktopRequest('beginFile',{name,batch});if(!began.selected)return null;
  try { await writeBlobChunks(blob);return await desktopRequest('finishFile'); }
  catch(error) { await desktopRequest('abortFile').catch(()=>{});throw error; }
}
function recordSave(item,response,release=false) {
  item.savedName=response.name;item.savedPath=response.path;item.state='saved';item.saveError=null;
  if(release&&isNative)item.result=null;
}
async function convertAll() {
  if(running||saving||!items.length)return;
  let settings;
  try{settings=getSettings();}catch(error){setStatus('Check conversion settings',error.message);return;}
  const auto=$('autoSave').checked&&canChooseFolder;
  if(auto&&!folder){saving=true;render();try{if(!await chooseFolder()){setStatus('Folder required','Choose an output folder to save automatically.');return;}}catch(error){setStatus('Could not select folder',error.message);return;}finally{saving=false;render();}}
  const pending=pendingItems(),jobs=pending.length?pending:[...items];
  const signature=JSON.stringify(settings),used=new Set(items.filter(item=>item.outputName).map(item=>item.outputName.toLowerCase()));
  running=true;cancelled=false;progress(0);render();let processed=0,converted=0,failures=0;
  try {
    for(const item of jobs) {
      if(cancelled)break;
      const previous=hasResult(item)?{...item}:null;
      Object.assign(item,{state:'converting',attempted:true,error:null,saveError:null});
      setStatus('Converting images',`${processed+1} of ${jobs.length} · ${item.file.name}`);render();
      try {
        const data=await convertImage(item.file,settings);
        if(!(data.result instanceof Blob)||!data.result.size||!(data.thumbnail instanceof Blob))throw new Error('The decoder returned an invalid image.');
        const thumbnailUrl=URL.createObjectURL(data.thumbnail);
        if(item.outputName)used.delete(item.outputName.toLowerCase());
        const outputName=makeName(item.file,settings,used);
        releaseItem(item);
        Object.assign(item,{...data,thumbnailUrl,outputName,outputSize:data.result.size,state:'done',savedPath:null,savedName:null,signature,error:null,saveError:null});delete item.thumbnail;
        converted++;
        if(auto&&!cancelled) {
          try {const saved=await saveBlob(item.result,item.outputName,true);if(saved)recordSave(item,saved,true);else item.saveError='Save cancelled.';}
          catch(error){item.saveError='Could not save: '+error.message;}
        }
      } catch(error){
        if(previous){Object.assign(item,previous);if(!(error instanceof Cancelled)){item.error='Reconversion failed: '+(error.message||String(error));item.signature=null;}}
        else{item.state=error instanceof Cancelled?'cancelled':'failed';item.error=error instanceof Cancelled?null:error.message||String(error);item.signature=null;}
        if(error instanceof Cancelled)break;
        failures++;
      }
      processed++;progress(processed/jobs.length*100);render();
    }
  } finally {running=false;notifyBusy();render();const saveFailures=jobs.filter(item=>item.saveError).length;setStatus(cancelled?'Conversion cancelled':'Conversion complete',`${converted} converted · ${failures} failed${saveFailures?` · ${saveFailures} not saved`:''}${cancelled?' · Remaining images can be retried.':'.'}`);}
}
$('convert').onclick=convertAll;$('cancel').onclick=()=>{cancelled=true;activeJob?.cancel();setStatus('Cancelling','Finishing the current operation…');render();};
async function withSaving(callback){if(running||saving)return;saving=true;notifyBusy();render();try{await callback();}catch(error){setStatus('Save failed',error.message);}finally{saving=false;notifyBusy();render();}}
async function saveIndividual(item){return withSaving(async()=>{const saved=await saveBlob(item.result,item.outputName,false);if(saved){recordSave(item,saved);setStatus(isNative?'Image saved':isMobileApp?'Image exported':'Download requested',saved.name);}else setStatus('Save cancelled',item.outputName);});}
$('saveFolder').onclick=()=>withSaving(async()=>{if(!canChooseFolder){const result=await saveArchive();setStatus(result?'ZIP download started':'Save cancelled',result?.name||'');return;}if(!folder&&!await chooseFolder()){setStatus('Save cancelled','No folder selected.');return;}let saved=0,failed=0;for(const item of unsaved()){try{setStatus('Saving images',item.outputName);const response=await saveBlob(item.result,item.outputName,true);if(response){recordSave(item,response);saved++;}}catch(error){item.saveError=error.message;failed++;}render();}setStatus('Folder save complete',`${saved} saved · ${failed} failed`);});
async function saveArchive(name='converted-images.zip') {
  if(!isNative){const zip=new JSZip(),used=new Set();for(const item of items.filter(hasResult)){if(!item.result)throw Error('Convert the image again before exporting it.');zip.file(uniqueName(item.savedName||item.outputName,used),item.result);}const blob=await zip.generateAsync({type:'blob',compression:'STORE'},p=>setStatus('Preparing ZIP',Math.round(p.percent)+'%'));return browserSave(blob,name,false);}
  const archiveItems=items.filter(hasResult);
  const began=await desktopRequest('beginZip',{name});if(!began.selected)return null;
  try {
    const used=new Set();
    for(const [index,item] of archiveItems.entries()){
      setStatus('Creating ZIP',`${index+1} of ${archiveItems.length} · ${item.outputName}`);
      const name=uniqueName(item.savedName||item.outputName,used);
      if(item.result){await desktopRequest('beginZipEntry',{name});await writeBlobChunks(item.result);await desktopRequest('finishZipEntry');}
      else if(item.savedPath){await desktopRequest('beginZipEntry',{name,path:item.savedPath});}
      else throw new Error('No output is available for '+item.file.name+'.');
    }
    return await desktopRequest('finishZip');
  } catch(error){await desktopRequest('abortFile').catch(()=>{});throw error;}
}
$('zip').onclick=()=>withSaving(async()=>{setStatus('Preparing ZIP','Collecting converted images…');const result=await saveArchive();setStatus(result?(isNative?'ZIP saved':isMobileApp?'ZIP exported':'ZIP download requested'):'Save cancelled',result?.name||'');});
function csvField(value){let text=String(value??'');if(/^[\s]*[=+\-@]|^[\t\r\n]/.test(text))text="'"+text;return '"'+text.replace(/"/g,'""')+'"';}
function reportBlob(){const rows=[['Source','Status','Output','Source bytes','Output bytes','Width','Height','Saved path','Error'],...items.map(item=>[item.file.webkitRelativePath||item.file.name,labels[item.state],item.savedName||item.outputName,item.file.size,item.outputSize,item.width,item.height,item.savedPath,item.error||item.saveError])];const csv='\uFEFF'+rows.map(row=>row.map(csvField).join(',')).join('\r\n');return new Blob([csv],{type:'text/csv'});}
$('report').onclick=()=>withSaving(async()=>{const saved=await saveBlob(reportBlob(),'conversion-report.csv',false);setStatus(saved?(isNative?'Report saved':isMobileApp?'Report exported':'Report download requested'):'Save cancelled',saved?.name||'');});
function showPreview(item){if(previewUrl)URL.revokeObjectURL(previewUrl);previewUrl=item.result?URL.createObjectURL(item.result):null;$('preview-image').src=previewUrl||item.thumbnailUrl;$('preview-title').textContent=item.outputName||item.file.name;$('preview-info').textContent=`${item.width} × ${item.height} · ${bytes(item.outputSize)}${item.result?'':' · Thumbnail'}`;$('preview-dialog').showModal();}
$('close-preview').onclick=()=>$('preview-dialog').close();$('preview-dialog').onclose=()=>{if(previewUrl)URL.revokeObjectURL(previewUrl);previewUrl=null;$('preview-image').removeAttribute('src');};
const storedPrefs=prefs();applyPrefs(storedPrefs);render();syncNativeTheme();
if(isNative&&storedPrefs.folderPath) desktopRequest('restoreFolder',{path:storedPrefs.folderPath}).then(response=>{if(response.selected&&!folder){folder={name:response.name,path:response.path};render();}else if(!response.selected&&!folder)persist();}).catch(()=>{});
window.addEventListener('keydown',event=>{if(event.ctrlKey&&event.key.toLowerCase()==='o'&&!running&&!saving){event.preventDefault();(event.shiftKey?$('directory'):$('files')).click();}else if(event.ctrlKey&&event.key==='Enter'&&!running&&!saving){event.preventDefault();convertAll();}});

if(!isNative){
  $('install-app').hidden=isMobileApp||matchMedia('(display-mode: standalone)').matches;
  if(isMobileApp||!('webkitdirectory' in $('directory'))){$('addFolder').hidden=true;document.querySelector('[data-target=addFolder]').hidden=true;}
  if(!canChooseFolder){$('folder-name').textContent=isMobileApp?'Save to device':'Browser downloads';$('folder-path').textContent=isMobileApp?'Save or share individual images or a ZIP':'Download images or a ZIP archive';$('autoSave').checked=false;}
  window.addEventListener('beforeunload',event=>{if(running||saving||unsaved().length){event.preventDefault();event.returnValue='';}});
}
