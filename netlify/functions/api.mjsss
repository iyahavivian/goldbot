import {getStore} from "@netlify/blobs";
import {createHmac,timingSafeEqual} from "node:crypto";
import engine from "../../engine.js";
const K={start:200,spread:.3,arm:2,keep:.7,trend:5,max:10,pause:100};
const TF={"1m":60,"5m":300,"15m":900,"30m":1800,"1H":3600,"4H":14400,"1D":86400,"1W":604800};
const fresh=()=>({bal:K.start,on:false,tf:"1m",open:[],hist:[],bar:0,note:"Press Start to begin"});
const store=()=>getStore({name:"gold-bot",consistency:"strong"});
const pnl=(t,p)=>(t.d=="BUY"?p-t.e:t.e-p)-K.spread;
export function candles(g,count,sym="frxXAUUSD"){return new Promise((ok,no)=>{const ws=new WebSocket("wss://api.derivws.com/trading/v1/options/ws/public");
 const end=(f,v)=>{clearTimeout(timer);ws.close();f(v)},timer=setTimeout(()=>end(no,Error("Price feed timed out")),8000);
 ws.onopen=()=>ws.send(JSON.stringify({ticks_history:sym,style:"candles",granularity:Math.min(g,86400),count:g==604800?2000:count,end:"latest"}));
 ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.candles)end(ok,engine.agg(engine.parse(m.candles),g));else if(m.error)end(no,Error(m.error.message))};
 ws.onerror=()=>end(no,Error("Price feed unavailable"))})}
// Saves only if nobody else changed the account meanwhile, so devices and the bot never overwrite each other.
export async function update(n,change){const s=store(),key="user"+n;
 for(let i=0;i<5;i++){const cur=await s.getWithMetadata(key,{type:"json"}),u=change(cur?cur.data:fresh());
  const r=await s.setJSON(key,u,cur?{onlyIfMatch:cur.etag}:{onlyIfNew:true});if(r.modified)return u}
 throw Error("Busy, try again")}
export const read=async n=>await store().get("user"+n,{type:"json"})||fresh();
const shut=(u,t,p,v=pnl(t,p))=>({...u,bal:u.bal+v,open:u.open.filter(x=>x.id!=t.id),hist:[{...t,x:p,v,at:Date.now()},...u.hist].slice(0,500)});
// Trailing profit: arms at $1, then closes when profit falls back to 70% of its peak.
function trail(t,mins){const last=mins[mins.length-1],buy=t.d=="BUY";let peak=t.peak||0,seen=t.seen||Math.floor(t.id/1000);
 for(const c of mins.slice(0,-1)){if(c.t<=seen)continue;const level=Math.max(K.arm,peak*K.keep);
  if(peak>=K.arm&&pnl(t,buy?c.l:c.h)<=level)return{exit:Math.min(level,pnl(t,c.o)),peak};
  peak=Math.max(peak,pnl(t,buy?c.h:c.l));seen=c.t}
 const v=pnl(t,last.c);if(peak>=K.arm&&v<=Math.max(K.arm,peak*K.keep))return{exit:v,peak};
 if(v>peak){peak=v;seen=last.t}
 return{peak,seen}}
export function step(u,mins,dirs,bar,side,now=Date.now()){
 const last=mins[mins.length-1],price=last.c;
 if(now/1000-last.t>180)return{...u,note:u.on?"Market closed, waiting":u.note};
 let n=u;
 for(const t of u.open){const r=trail(t,mins);
  if(r.exit===undefined)n={...n,open:n.open.map(x=>x.id==t.id?{...x,peak:r.peak,seen:r.seen}:x)};
  else n=shut(n,{...t,peak:r.peak},t.d=="BUY"?t.e+r.exit+K.spread:t.e-r.exit-K.spread,r.exit)}
 const equity=n.bal+n.open.reduce((a,t)=>a+pnl(t,price),0)+(n.mf||0);
 if(equity<=0){for(const t of n.open)n=shut(n,t,price);return{...n,on:false,note:"Account wiped out: all trades closed"}}
 if(!n.on)return n;
 // New round on a trend change, or once a used-up set of 5 has fully closed, so the bot keeps running.
 if(n.side!=side||(n.with>=K.trend&&!n.open.some(t=>t.d==side)))n={...n,side,with:0,against:0};
 if(equity<K.pause)return{...n,note:`No new trades while equity is under $${K.pause}`};
 if(n.open.length>=K.max)return{...n,note:`${K.max} trades open`};
 const hedge=n.with>=K.trend||n.open.filter(t=>t.d==side).length>=K.trend,want=hedge?(side=="BUY"?"SELL":"BUY"):side,label=`15m trend ${side=="BUY"?"up":"down"} (${n.with}/${K.trend}, opposite ${n.against})`;
 if(bar==n.bar||!dirs.includes(want))return{...n,note:`${label}: waiting for a ${want} setup`};
 return{...n,bar,with:n.with+(hedge?0:1),against:n.against+(hedge?1:0),open:[...n.open,{id:now,d:want,e:price}],note:`Opened ${want}. ${label}`}}
// Manual trades. units = 0.01 lot.
const PAIR={frxXAUUSD:[1,.3],frxEURUSD:[1000,.00012],frxGBPUSD:[1000,.00018],frxAUDUSD:[1000,.00015],frxUSDJPY:[1000,.015]};
const mpnl=(t,p)=>((t.d=="BUY"?p-t.e:t.e-p)-PAIR[t.s][1])*PAIR[t.s][0]/(t.s=="frxUSDJPY"?p:1);
const mclose=(u,t,p)=>{const v=mpnl(t,p);return{...u,bal:u.bal+v,man:u.man.filter(x=>x.id!=t.id),hist:[{...t,x:p,v,at:Date.now()},...u.hist].slice(0,500)}};
export function manual(u,data,now=Date.now()){let n=u,mf=0;
 for(const o of u.man||[]){const m=data[o.s];if(!m)continue;const last=m[m.length-1];if(now/1000-last.t>180){continue}
  let t={...o},exit;const buy=t.d=="BUY";
  const bars=[...m.slice(0,-1).filter(c=>c.t>t.seen),{t:t.seen,o:last.c,h:last.c,l:last.c}];
  for(const c of bars){
   if(t.e==null){if(t.up?c.h>=t.entry:c.l<=t.entry)t.e=t.up?Math.max(t.entry,c.o):Math.min(t.entry,c.o)}
   else if(t.sl&&(buy?c.l<=t.sl:c.h>=t.sl))exit=buy?Math.min(t.sl,c.o):Math.max(t.sl,c.o);
   else if(t.tp&&(buy?c.h>=t.tp:c.l<=t.tp))exit=t.tp;
   t.seen=c.t;if(exit)break}
  n={...n,man:n.man.map(x=>x.id==t.id?t:x)};
  if(exit)n=mclose(n,t,exit);else if(t.e!=null)mf+=mpnl(t,last.c)}
 return{...n,mf}}
async function openManual(n,b){
 if(!PAIR[b.s]||!["BUY","SELL"].includes(b.d))throw Error("Choose a pair and direction");
 const m=await candles(60,2,b.s),c=m[m.length-1];
 if(Date.now()/1000-c.t>180)throw Error("Market is closed");
 const entry=+b.entry||0,tp=+b.tp||0,sl=+b.sl||0,ref=entry||c.c,k=b.d=="BUY"?1:-1;
 if([entry,tp,sl].some(v=>v<0)||(tp&&(tp-ref)*k<=0)||(sl&&(ref-sl)*k<=0))throw Error("Take profit or stop loss is on the wrong side of the entry");
 return update(n,u=>{if((u.man||[]).length>=10)throw Error("10 manual trades already");
  return{...u,man:[...(u.man||[]),{id:Date.now(),s:b.s,d:b.d,e:entry?null:c.c,entry,up:entry>c.c,tp,sl,seen:Math.floor(Date.now()/60000)*60}]}})}
const users=()=>[1,2].map(n=>({n,name:process.env["USER"+n],pass:process.env["PASS"+n]})).filter(x=>x.name&&x.pass);
const sign=x=>x.n+"."+createHmac("sha256",x.pass).update("session:"+x.n+x.name).digest("hex");
const same=(a,b)=>{const x=Buffer.from(String(a)),y=Buffer.from(String(b));return x.length==y.length&&timingSafeEqual(x,y)};
export default async req=>{try{
 const b=await req.json();
 if(b.action=="login"){const x=users().find(x=>same(x.name,b.name)&&same(x.pass,b.pass));
  if(!x){await new Promise(r=>setTimeout(r,1500));return Response.json({error:"Wrong username or password"},{status:401})}
  return Response.json({token:sign(x)})}
 const x=users().find(x=>same(sign(x),b.token));
 if(!x)return Response.json({error:"Please log in again"},{status:401});
 let u;
 if(b.action=="start")u=await update(x.n,u=>({...u,on:true,tf:b.tf=="5m"?"5m":"1m",note:"Started. First check within a minute"}));
 else if(b.action=="stop")u=await update(x.n,u=>({...u,on:false,note:"Stopped. Open trades still trail"}));
 else if(b.action=="reset")u=await update(x.n,u=>u.on?u:fresh());
 else if(b.action=="open")u=await openManual(x.n,b);
 else if(b.action=="close"&&(await read(x.n)).man?.some(t=>t.id==b.id)){const o=(await read(x.n)).man.find(t=>t.id==b.id);let p;
  if(o.e!=null){const m=await candles(60,2,o.s),c=m[m.length-1];if(Date.now()/1000-c.t>180)throw Error("Market is closed");p=c.c}
  u=await update(x.n,u=>{const t=u.man.find(t=>t.id==b.id);if(!t)return u;if(t.e==null)return{...u,man:u.man.filter(x=>x!==t)};if(!p)throw Error("Order just filled, press Close again");return mclose(u,t,p)})}
 else if(b.action=="close"){const m=await candles(60,2),c=m[m.length-1];
  if(Date.now()/1000-c.t>180)return Response.json({error:"Market is closed"},{status:409});
  u=await update(x.n,u=>{const t=u.open.find(t=>t.id==b.id);return t?shut(u,t,c.c):u})}
 else u=await read(x.n);
 return Response.json({user:x.name,bot:u});
}catch(e){return Response.json({error:e.message},{status:500})}};
