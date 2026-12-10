import {AGENTS, analyze, audit, kind, MAX_BYTES, MAX_FILES} from './core.mjs';
import {DEMO} from './demo.mjs';
const $=id=>document.getElementById(id);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let files=DEMO,project='Studio sample',agent=AGENTS[0],selected='AGENTS.md',model,filter='',category='All',scanNote='Synthetic sample • no files from your device',generation=0;
const icons={Instructions:'§',Skill:'✦',Rule:'◇',Knowledge:'▤'};
const badge=s=>`<span class="tag ${s.toLowerCase().replace(' ','-')}"><i></i>${esc(s)}</span>`;
function referencePanel(a){
 const outgoing=model.references.filter(r=>r.from===a.path),incoming=model.references.filter(r=>r.to===a.path&&r.status==='Found');
 const rows=(items,direction)=>items.slice(0,20).map(r=>{const target=direction==='out'?r.to:r.from;const label=direction==='out'?'@'+r.raw:r.from;return `<li><div class="ref-meta"><span>${direction==='out'?'Outgoing':'Incoming'} · line ${r.line}</span><span>${esc(r.status)}</span></div>${r.status==='Found'?`<button class="filelink" data-context-path="${esc(target)}">${esc(label)} ↗</button>`:`<span class="ref-label">${esc(label)}</span>`}</li>`;}).join('')+(items.length>20?`<li class="ref-meta">Showing 20 of ${items.length}</li>`:'');
 return `<div class="divider"></div><h3>File relationships <small>STATIC</small></h3><p class="reason">Standalone @path references found by the limited parser. Found means present in the inventory, not loaded by an agent.</p>${outgoing.length||incoming.length?`<ul class="ref-list">${rows(outgoing,'out')}${rows(incoming,'in')}</ul>`:'<p class="reason">No supported references found in this inventory.</p>'}`;
}
function render(){
 model=analyze(files,{cwd:$('scope').value.trim(),claudeMode:$('claude-mode').value});
 $('project').textContent=project;$('scan-note').textContent=scanNote;
 $('agents').innerHTML=AGENTS.map(a=>`<button class="agent ${agent===a?'active':''}" data-agent="${esc(a)}" aria-pressed="${agent===a}"><span class="agent-icon">${a==='Codex'?'⌘':a==='Claude Code'?'✳':'◈'}</span><span>${esc(a)}<small>${model.artifacts.filter(f=>f.links[a].status==='Expected').length} expected</small></span></button>`).join('');
 $('total').textContent=model.artifacts.length;$('expected').textContent=model.artifacts.filter(a=>a.links[agent].status==='Expected').length;$('issues').textContent=model.warnings.length;
 const visible=model.artifacts.filter(a=>(category==='All'||a.kind===category)&&a.path.toLowerCase().includes(filter.toLowerCase()));
 if(!visible.some(a=>a.path===selected))selected=visible[0]?.path;
 $('map-title').textContent=agent;
 const groups=['Expected','Conditional','On demand','Skipped','Unknown'];
 $('map').innerHTML=groups.map(s=>{const items=visible.filter(a=>a.links[agent].status===s);return items.length?`<section class="group"><div class="group-head">${badge(s)}<span>${items.length}</span></div><div class="nodes">${items.map(a=>`<button class="node ${selected===a.path?'selected':''}" data-path="${esc(a.path)}" aria-pressed="${selected===a.path}"><span class="glyph">${icons[a.kind]}</span><span><b>${esc(a.path.split('/').at(-1))}</b><small>${esc(a.path)}</small></span></button>`).join('')}</div></section>`:'';}).join('')||'<p class="empty">No matching artifacts.</p>';
 $('matrix').innerHTML=visible.map(a=>`<tr><td><button class="filelink" data-path="${esc(a.path)}">${esc(a.path)}</button></td>${AGENTS.map(x=>`<td>${badge(a.links[x].status)}</td>`).join('')}</tr>`).join('');
 $('warnings').innerHTML=model.warnings.map(w=>`<li><strong>${esc(w.path||'Workspace')}</strong><span>${esc(w.message)}</span></li>`).join('')||'<li>No issues in the limited static checks.</li>';
 const a=model.artifacts.find(x=>x.path===selected);$('inspector').innerHTML=a?`<div class="eyebrow">ARTIFACT / ${esc(a.kind.toUpperCase())}</div><h2 tabindex="-1">${esc(a.path.split('/').at(-1))}</h2><p class="path">${esc(a.path)}</p><div class="divider"></div><h3>Why ${esc(agent)}?</h3><p class="ref-meta">Scope: ${esc(model.cwd||'. (root)')}${agent==='Claude Code'?' · Mode: '+esc(model.claudeMode):''}</p>${badge(a.links[agent].status)}<p class="reason">${esc(a.links[agent].reason)}</p><a href="${esc(a.links[agent].source)}" target="_blank" rel="noopener noreferrer">View rule source ↗</a><div class="divider"></div><h3>Across agents</h3>${AGENTS.map(x=>`<div class="compare"><span>${esc(x)}</span>${badge(a.links[x].status)}</div>`).join('')}${referencePanel(a)}<div class="divider"></div><h3>File preview <small>READ ONLY</small></h3><pre>${esc(a.text)}</pre>`:'<p class="empty">Select an artifact.</p>';
}
function reset(name,next,note){files=next;project=name;scanNote=note;selected='AGENTS.md';$('scope').value='';$('search').value='';filter='';category='All';$('category').value='All';render();}
function error(e){$('error').textContent=String(e.message||e);}
$('agents').addEventListener('click',e=>{const b=e.target.closest('[data-agent]');if(b){agent=b.dataset.agent;render();}});
for(const id of ['map','matrix'])$(id).addEventListener('click',e=>{const b=e.target.closest('[data-path]');if(b){selected=b.dataset.path;render();}});
$('inspector').addEventListener('click',e=>{const b=e.target.closest('[data-context-path]');if(!b)return;selected=b.dataset.contextPath;filter='';category='All';$('search').value='';$('category').value='All';render();$('inspector').querySelector('h2')?.focus();});
$('search').addEventListener('input',e=>{filter=e.target.value;render();});$('category').addEventListener('change',e=>{category=e.target.value;render();});
$('scope').addEventListener('change',()=>{try{render();error('');}catch(e){$('scope').value=model.cwd;error(e);}});$('claude-mode').addEventListener('change',()=>{try{render();}catch(e){error(e);}});
$('demo').onclick=()=>{generation++;error('');reset('Studio sample',DEMO,'Synthetic sample • no files from your device');};
$('folder').onchange=async e=>{const token=++generation;error('');try{const input=[...e.target.files];if(!input.length)return;const next=[];let skipped=0;for(const f of input){const p=f.webkitRelativePath.split('/').slice(1).join('/');if(!kind(p))continue;if(f.size>MAX_BYTES||next.length>=MAX_FILES){skipped++;continue;}next.push({path:p,text:await f.text()});}if(token!==generation)return;reset(input[0].webkitRelativePath.split('/')[0],next,`Browser folder scan • ${skipped} capped • hidden files may be omitted; CLI snapshot recommended`);}catch(e){if(token===generation)error(e);}finally{e.target.value='';}};
$('snapshot').onchange=async e=>{const token=++generation;error('');try{const f=e.target.files[0];if(!f)return;if(f.size>MAX_BYTES*MAX_FILES+1000000)throw Error('Snapshot too large');const v=JSON.parse(await f.text());if(v.schema!==1||!Array.isArray(v.files)||v.files.length>MAX_FILES||!v.files.every(x=>x&&kind(x.path)&&typeof x.text==='string'&&new TextEncoder().encode(x.text).length<=MAX_BYTES))throw Error('Invalid snapshot');if(token===generation)reset(String(v.project||'Imported project'),v.files,`CLI snapshot • ${Number(v.skipped)||0} skipped • local file contents loaded`);}catch(e){if(token===generation)error(e);}finally{e.target.value='';}};
$('export').onclick=()=>{const url=URL.createObjectURL(new Blob([JSON.stringify(audit(model),null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='contextcanvas-audit.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};
for(const b of document.querySelectorAll('[data-view]'))b.onclick=()=>{const matrix=b.dataset.view==='matrix';$('matrix-wrap').hidden=!matrix;$('map-wrap').hidden=matrix;for(const x of document.querySelectorAll('[data-view]'))x.setAttribute('aria-pressed',String(x===b));};
render();
