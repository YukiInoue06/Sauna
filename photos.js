// 施設の写真。小さく変換してから保存する。端末内では記録とは別のデータベースに置く。
// 1枚は {id, sauna:施設ID, at:追加日時, by?:追加した人, data:JPEGのUint8Array}
export const MAX=600000; // 1枚の上限（バイト）。共有先のFirestoreは1件1MBまで

// 長辺1280pxまでのJPEGにする。撮影場所などの付加情報もここで消える
export async function shrink(file){
 const url=URL.createObjectURL(file),img=new Image();
 try{
  img.src=url;await img.decode();
  for(const [edge,q] of [[1280,.8],[1280,.6],[960,.6],[640,.6]]){
   const k=Math.min(1,edge/Math.max(img.naturalWidth,img.naturalHeight)),c=document.createElement('canvas');
   c.width=Math.max(1,Math.round(img.naturalWidth*k));c.height=Math.max(1,Math.round(img.naturalHeight*k));
   const g=c.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,c.width,c.height);g.drawImage(img,0,0,c.width,c.height);
   const b=await new Promise(ok=>c.toBlob(ok,'image/jpeg',q));c.width=c.height=0;
   if(b&&b.size<=MAX)return new Uint8Array(await b.arrayBuffer());
  }
  throw new Error('too large');
 }finally{URL.revokeObjectURL(url)}
}

const DB='sauna-photos',STORE='photos';let conn;
const open=()=>conn??=new Promise((ok,ng)=>{
 const r=indexedDB.open(DB,1);
 r.onupgradeneeded=()=>r.result.createObjectStore(STORE,{keyPath:'id'}).createIndex('sauna','sauna');
 r.onsuccess=()=>{r.result.onversionchange=()=>{r.result.close();conn=null};ok(r.result)};
 r.onerror=()=>{conn=null;ng(r.error)};
});
async function tx(mode,fn){
 const t=(await open()).transaction(STORE,mode);
 return new Promise((ok,ng)=>{let r;t.oncomplete=()=>ok(r?.result);t.onerror=t.onabort=()=>ng(t.error);r=fn(t.objectStore(STORE))});
}
const watching=new Set(),channel='BroadcastChannel'in self?new BroadcastChannel(DB):null,refresh=()=>watching.forEach(f=>f());
if(channel)channel.onmessage=refresh;
const changed=()=>{channel?.postMessage(1);refresh()};
export const allPhotos=()=>tx('readonly',s=>s.getAll());
export const putPhotos=async L=>{await tx('readwrite',s=>{L.forEach(p=>s.put(p))});changed()};
export const removePhotos=async ids=>{await tx('readwrite',s=>{ids.forEach(id=>s.delete(id))});changed()};
export function watchPhotos(sauna,fn,fail){
 const f=()=>tx('readonly',s=>s.index('sauna').getAll(sauna)).then(L=>watching.has(f)&&fn(L)).catch(fail);
 watching.add(f);f();return()=>watching.delete(f);
}
