// バックアップの書き出しと読み込み。APIキーは含めない。
import {MAX} from './photos.js';
const str=(v,n)=>v==null?'':String(v).slice(0,n),arr=v=>Array.isArray(v)?v:[],rate=v=>Math.min(5,Math.max(0,Math.trunc(+v)||0));
const date=v=>/^\d{4}-\d\d-\d\d$/.test(v||'')?v:'',time=v=>/^\d\d:\d\d$/.test(v||'')?v:'',num=v=>Number.isFinite(parseFloat(v))?String(parseFloat(v)):'';
const url=v=>/^https?:\/\//.test(v||'')?str(v,400):'';
const check=c=>({status:['open','closed'].includes(c?.status)?c.status:'unknown',exact:c?.exact===true,hours:str(c?.hours,120),reason:str(c?.reason,400),crowd:str(c?.crowd,300),at:+c?.at||0,
 sources:arr(c?.sources).slice(0,5).map(s=>({url:url(s?.url),title:str(s?.title,120)})).filter(s=>s.url)});
// 外から来たデータを、アプリが扱える形だけに整える
export const clean=s=>({
 id:str(s.id,100)||crypto.randomUUID(),name:str(s.name,80),area:str(s.area,80),rate:rate(s.rate),hot:num(s.hot),cold:num(s.cold),
 o:time(s.o),c:time(s.c),wo:time(s.wo),wc:time(s.wc),days:[...new Set(arr(s.days).map(Number))].filter(d=>Number.isInteger(d)&&d>=0&&d<=6),
 closedNote:str(s.closedNote,120),price:str(s.price,120),url:url(s.url),tags:arr(s.tags).map(t=>str(t,40)),memo:str(s.memo,2000),created:+s.created||Date.now(),
 visits:arr(s.visits).filter(v=>date(v?.date)).map(v=>({id:str(v.id,100)||crypto.randomUUID(),date:v.date,crowd:str(v.crowd,20),rate:rate(v.rate),memo:str(v.memo,2000),...(v.by?{by:str(v.by,20)}:{})})),
 checks:Object.fromEntries(Object.entries(s.checks||{}).filter(([d])=>date(d)).sort((a,b)=>(+b[1]?.at||0)-(+a[1]?.at||0)).slice(0,15).map(([d,c])=>[d,check(c)])),
});
const toText=u=>{let s='';for(let i=0;i<u.length;i+=8192)s+=String.fromCharCode(...u.subarray(i,i+8192));return btoa(s)};
const toBytes=t=>Uint8Array.from(atob(t),c=>c.charCodeAt(0));
const isJpeg=u=>u[0]===0xff&&u[1]===0xd8&&u[2]===0xff&&u.length<=MAX;
export function cleanPhoto(p){
 if(!p||!(p.data instanceof Uint8Array)||!isJpeg(p.data)||!p.id||!p.sauna)return null;
 return{id:str(p.id,100),sauna:str(p.sauna,100),at:Number.isFinite(+p.at)?+p.at:0,...(p.by?{by:str(p.by,20)}:{}),data:p.data};
}
export const serialize=(items,photos=[])=>JSON.stringify({app:'sauna-log',version:1,exportedAt:new Date().toISOString(),saunas:items,photos:photos.map(p=>({...p,data:toText(p.data)}))},null,1);
export function parse(text){
 const j=JSON.parse(text);if(j?.app!=='sauna-log'||!Array.isArray(j.saunas))throw new Error('format');
 const saunas=j.saunas.filter(s=>s&&typeof s==='object'&&str(s.name,80).trim()).map(clean),ids=new Set(saunas.map(s=>s.id));
 const photos=arr(j.photos).map(p=>{try{return cleanPhoto({...p,data:toBytes(p.data)})}catch{return null}}).filter(p=>p&&ids.has(p.sauna));
 return{saunas,photos};
}
