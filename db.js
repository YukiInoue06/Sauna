// 記録の保存先。端末内のIndexedDBに施設ごとの1件として保存する。
const DB='sauna-log',STORE='saunas';
let conn;
const open=()=>conn??=new Promise((ok,ng)=>{
 const r=indexedDB.open(DB,1);
 r.onupgradeneeded=()=>r.result.createObjectStore(STORE,{keyPath:'id'});
 r.onsuccess=()=>{r.result.onversionchange=()=>{r.result.close();conn=null};ok(r.result)};
 r.onerror=()=>{conn=null;ng(r.error)};
});
async function tx(mode,fn){
 const t=(await open()).transaction(STORE,mode);
 return new Promise((ok,ng)=>{let out;t.oncomplete=()=>ok(out);t.onerror=t.onabort=()=>ng(t.error);fn(t.objectStore(STORE),v=>out=v)});
}
const listeners=new Set(),channel='BroadcastChannel'in self?new BroadcastChannel(DB):null;
const all=()=>tx('readonly',(s,out)=>{const r=s.getAll();r.onsuccess=()=>out(r.result)});
async function notify(){const items=await all();listeners.forEach(f=>f(items))}
if(channel)channel.onmessage=()=>notify().catch(()=>{});
async function write(fn){await tx('readwrite',fn);channel?.postMessage(1);await notify()}

export {allPhotos,putPhotos,removePhotos,watchPhotos} from './photos.js';
export const list=all;
export const set=(id,data)=>write(s=>s.put({...data,id}));
export const setMany=items=>write(s=>items.forEach(x=>s.put(x)));
export const remove=id=>write(s=>s.delete(id));
// 読み込みと書き込みを同じトランザクションで行い、別タブの変更を消さないようにする
const change=(id,fn)=>write(s=>{const r=s.get(id);r.onsuccess=()=>{if(r.result)s.put({...r.result,...fn(r.result),id});else s.transaction.abort()}});
export const update=(id,patch)=>change(id,()=>patch);
export const putVisit=(id,v)=>change(id,s=>({visits:[...(s.visits||[]).filter(x=>x.id!==v.id),v]}));
export const removeVisit=(id,vid)=>change(id,s=>({visits:(s.visits||[]).filter(x=>x.id!==vid)}));
export const putCheck=(id,date,c,drop)=>change(id,s=>({checks:Object.fromEntries(Object.entries({...s.checks,[date]:c}).filter(([d])=>!drop.includes(d)))}));
export async function subscribe(fn){listeners.add(fn);fn(await all());return()=>listeners.delete(fn)}
