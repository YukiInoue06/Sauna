// ClaudeのWeb検索。利用者自身のAPIキーで、ブラウザからAnthropicのAPIへ直接送る。
export const MODELS=[['claude-opus-5-6','Claude Opus 5.6（標準）'],['claude-sonnet-5-6','Claude Sonnet 5.6（料金が安い）']];
const KEY='sauna.apiKey',MODEL='sauna.model';
export const getKey=()=>localStorage.getItem(KEY)||'';
export const setKey=k=>k?localStorage.setItem(KEY,k):localStorage.removeItem(KEY);
export const getModel=()=>{const m=localStorage.getItem(MODEL);return MODELS.some(x=>x[0]===m)?m:MODELS[0][0]};
export const setModel=m=>localStorage.setItem(MODEL,m);

let sdk;
const load=()=>sdk??=import('./vendor/anthropic.js').catch(e=>{sdk=null;throw e});

// Web検索つきで質問し、{text, sources:[{url,title}]} を返す
export async function ask(prompt,{signal}={}){
 const{default:Anthropic}=await load();
 const client=new Anthropic({apiKey:getKey(),dangerouslyAllowBrowser:true});
 const messages=[{role:'user',content:prompt}],blocks=[];let container,res;
 for(let i=0;i<5;i++){
  try{res=await client.beta.messages.stream({
   model:getModel(),max_tokens:16000,output_config:{effort:'medium'},
   tools:[{type:'web_search_20260318',name:'web_search',max_uses:6,user_location:{type:'approximate',country:'JP',timezone:'Asia/Tokyo'}}],
   betas:['server-side-fallback-2026-07-01'],fallbacks:'default',
   messages,...(container?{container}:{}),
  },{signal}).finalMessage()}catch(e){throw signal?.aborted?{code:'timeout'}:e}
  blocks.push(...res.content);container=res.container?.id||container;
  if(res.stop_reason!=='pause_turn')break;
  messages.push({role:'assistant',content:res.content});
 }
 if(res.stop_reason!=='end_turn')throw Object.assign(new Error('stopped: '+res.stop_reason),{code:res.stop_reason});
 // 本文で引用された出典を優先し、なければ検索結果を使う
 const cited=blocks.flatMap(b=>b.type==='text'?(b.citations||[]).filter(c=>c.url):[]);
 const found=blocks.flatMap(b=>b.type==='web_search_tool_result'&&Array.isArray(b.content)?b.content:[]);
 const seen=new Set(),sources=[...cited,...found].filter(s=>s.url&&!seen.has(s.url)&&seen.add(s.url)).map(s=>({url:s.url,title:s.title||''}));
 return{text:blocks.filter(b=>b.type==='text').map(b=>b.text).join(''),sources};
}

export function why(e){
 if(e?.code==='timeout')return'時間がかかりすぎたため中止しました。もう一度お試しください。';
 if(e?.status===401)return'APIキーが正しくありません。「設定」で確認してください。';
 if(e?.status===402||e?.type==='billing_error')return'APIの残高または支払い設定に問題があります。Claude Consoleで確認してください。';
 if(e?.status===403)return'このAPIキーでは利用できません。Claude Consoleで権限を確認してください。';
 if(e?.status===429)return'利用上限に達しました。時間をおいてお試しください。';
 if(e?.status>=500)return'Claudeが混み合っています。時間をおいてお試しください。';
 if(e?.status===400)return'APIに受け付けられませんでした：'+String(e.apiMessage||'').slice(0,200);
 if(!navigator.onLine)return'インターネットに接続していません。';
 return'調べられませんでした。もう一度お試しいただくか、公式サイトを確認してください。';
}
