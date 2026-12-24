import engine from "../../engine.js";
import {candles,read,update,step,manual} from "./api.mjs";
const ema200=c=>c.reduce((e,x)=>e+(x.c-e)*2/201,c[0].c);
export default async()=>{const mins=await candles(60,240),m15=(await candles(900,1000)).slice(0,-1);
 const side=m15[m15.length-1].c>ema200(m15)?"BUY":"SELL";
 for(const n of [1,2]){const u=await read(n);if(u.man?.length){const data={};for(const s of new Set(u.man.map(t=>t.s)))data[s]=await candles(60,240,s);await update(n,u=>manual(u,data))}
  if(!u.on&&!u.open.length)continue;
  const c=(await candles(u.tf=="5m"?300:60,400)).slice(0,-1);
  const dirs=[engine.crt(c),engine.reversal(c).set,engine.trend(c).set].filter(Boolean).map(s=>s.dir);
  await update(n,u=>step(u,mins,dirs,c[c.length-1].t,side))}};
export const config={schedule:"* * * * *"};
