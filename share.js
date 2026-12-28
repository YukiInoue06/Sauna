// 共有の記録帳。Firebase（匿名ログインとFirestore）に保存し、招待された人どうしで同期する。
import * as F from './vendor/firebase.js';
import {firebaseConfig} from './firebase-config.js';
import {clean,cleanPhoto} from './backup.js';

const KEY='sauna.share';
export const current=()=>{try{return JSON.parse(localStorage.getItem(KEY))}catch{return null}};
const remember=v=>v?localStorage.setItem(KEY,JSON.stringify(v)):localStorage.removeItem(KEY);
const random=n=>{const C='ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789',out=[];while(out.length<n)for(const b of crypto.getRandomValues(new Uint8Array(n)))if(b<C.length*4&&out.length<n)out.push(C[b%C.length]);return out.join('')};

let app,auth,fs;
async function connect(){
 if(!app){
  const{emulators:e,...config}=firebaseConfig;
  app=F.initializeApp(config);
  auth=F.initializeAuth(app,{persistence:F.indexedDBLocalPersistence});
  fs=F.initializeFirestore(app,{ignoreUndefinedProperties:true,localCache:F.persistentLocalCache({tabManager:F.persistentMultipleTabManager()})});
  if(e){F.connectAuthEmulator(auth,e.auth,{disableWarnings:true});F.connectFirestoreEmulator(fs,e.host,e.port)}
 }
 await auth.authStateReady();
 if(!auth.currentUser)await F.signInAnonymously(auth);
 return auth.currentUser.uid;
}
const limit=p=>Promise.race([p,new Promise((_,ng)=>setTimeout(()=>ng({code:'timeout'}),20000))]);
const bookRef=()=>F.doc(fs,'books',current().id),memberRef=uid=>F.doc(bookRef(),'members',uid),saunaRef=id=>F.doc(bookRef(),'saunas',id);

// 訪問は1件ずつ別々に保存できるよう、保存時だけ {訪問ID: 内容} の形にする（同時に書き込んでも消えない）
const visitData=({id,...v})=>v;
const toCloud=({id,visits=[],...s})=>({...s,visits:Object.fromEntries(visits.map(v=>[v.id,visitData(v)]))});
const fromCloud=d=>{const s=d.data();return clean({...s,id:d.id,visits:Object.entries(s.visits||{}).map(([id,v])=>({...v,id}))})};

// 電波がなくても画面を止めないよう、送信の完了は待たない。失敗だけをあとから知らせる
let onFail=()=>{};
const send=p=>{p.catch(e=>onFail(e))};
async function putAll(items){for(let i=0;i<items.length;i+=100){const b=F.writeBatch(fs);items.slice(i,i+100).forEach(s=>b.set(saunaRef(s.id),toCloud(s)));send(b.commit())}}
const photosRef=()=>F.collection(bookRef(),'photos'),photoRef=id=>F.doc(photosRef(),id);
const photoFrom=d=>{const p=d.data();return cleanPhoto({...p,id:d.id,data:p.data?.toUint8Array?.()})},photosFrom=s=>s.docs.map(photoFrom).filter(Boolean);
export const store={
 allPhotos:async()=>photosFrom(await F.getDocs(photosRef())),
 putPhotos:async L=>L.forEach(({id,...p})=>send(F.setDoc(photoRef(id),{...p,data:F.Bytes.fromUint8Array(p.data)}))),
 removePhotos:async ids=>ids.forEach(id=>send(F.deleteDoc(photoRef(id)))),
 watchPhotos:(sauna,fn,fail)=>F.onSnapshot(F.query(photosRef(),F.where('sauna','==',sauna)),s=>fn(photosFrom(s)),fail),
 set:async(id,data)=>send(F.setDoc(saunaRef(id),toCloud({...data,id}))),
 update:async(id,patch)=>send(F.updateDoc(saunaRef(id),patch)),
 setMany:putAll,
 remove:async id=>send(F.deleteDoc(saunaRef(id))),
 putVisit:async(id,v)=>send(F.updateDoc(saunaRef(id),new F.FieldPath('visits',v.id),visitData(v))),
 removeVisit:async(id,vid)=>send(F.updateDoc(saunaRef(id),new F.FieldPath('visits',vid),F.deleteField())),
 putCheck:async(id,date,c,drop)=>send(F.updateDoc(saunaRef(id),new F.FieldPath('checks',date),c,...drop.flatMap(d=>[new F.FieldPath('checks',d),F.deleteField()]))),
};

// 記録帳を開いて変更を受け取り続ける。戻り値を呼ぶと止まる
export async function open({items,book,fail,writeFail}){
 onFail=writeFail;
 const uid=await connect(),info={id:current().id,uid,me:current().me,name:current().name,members:[]};let first=true;
 const stops=[
  F.onSnapshot(F.collection(bookRef(),'saunas'),{includeMetadataChanges:true},s=>{if(first&&s.empty&&s.metadata.fromCache)return;if(first||s.docChanges().length)items(s.docs.map(fromCloud));first=false},fail),
  F.onSnapshot(bookRef(),d=>{if(!d.exists())return;Object.assign(info,{name:String(d.data().name),code:String(d.data().code)});remember({...current(),name:info.name});book({...info})},fail),
  F.onSnapshot(F.collection(bookRef(),'members'),s=>{info.members=s.docs.map(d=>({uid:d.id,name:String(d.data().name)}));book({...info})},fail),
 ];
 return()=>stops.forEach(f=>f());
}

export async function create(name,me){
 const uid=await connect(),id=random(20),code=random(24),ref=F.doc(fs,'books',id),b=F.writeBatch(fs);
 b.set(ref,{name,code,created:F.serverTimestamp()});b.set(F.doc(ref,'members',uid),{name:me,code,joined:F.serverTimestamp()});
 await limit(b.commit());remember({id,name,me});
}
export const parseInvite=t=>{const m=/(?:^|#join=)([A-Za-z0-9]{20})\.([A-Za-z0-9]{24})$/.exec(String(t).trim());return m&&{id:m[1],code:m[2]}};
export async function join({id,code},me){
 const uid=await connect();
 await limit(F.setDoc(F.doc(fs,'books',id,'members',uid),{name:me,code,joined:F.serverTimestamp()}));
 remember({id,name:'',me});
}
export async function leave(){
 try{const uid=await connect();await limit(F.deleteDoc(memberRef(uid)))}catch(e){if(e?.code!=='permission-denied')throw e}
 remember(null);
}
// 招待コードを作り直す。uidを渡すと、その人を外すのも同時に行う
export async function renew(uid){
 const b=F.writeBatch(fs);b.update(bookRef(),{code:random(24)});if(uid)b.delete(memberRef(uid));await limit(b.commit());
}
export function why(e){
 const c=String(e?.code||'').replace(/^(auth|firestore)\//,'');
 if(c==='permission-denied')return'招待リンクが無効です。作り直されている可能性があるので、新しいリンクをもらってください。';
 if(['timeout','unavailable','network-request-failed'].includes(c))return'サーバーにつながりませんでした。通信を確認して、もう一度お試しください。';
 if(['admin-restricted-operation','operation-not-allowed','configuration-not-found'].includes(c))return'Firebaseで匿名ログインが有効になっていません。';
 return'うまくいきませんでした。もう一度お試しください。'+(c?`（${c}）`:'');
}
