// Bitget USDT futures, demo or real. Keys come only from Netlify environment variables.
import {createHmac} from "node:crypto";
export const SYMBOLS=["XAUUSDT","BTCUSDT","ETHUSDT","SOLUSDT","XRPUSDT"];
const PT="USDT-FUTURES";
const keys=mode=>{const p=mode=="demo"?"BITGET_DEMO_":"BITGET_REAL_",e=process.env;
 const k={key:e[p+"KEY"],secret:e[p+"SECRET"],pass:e[p+"PASSPHRASE"]};
 if(!k.key||!k.secret||!k.pass)throw Error(`Add ${p}KEY, ${p}SECRET and ${p}PASSPHRASE in Netlify, then redeploy`);return k};
export async function call(mode,method,path,params={}){
 const query=method=="GET"&&Object.keys(params).length?"?"+new URLSearchParams(params):"",body=method=="POST"?JSON.stringify(params):"";
 const k=keys(mode),ts=String(Date.now()),headers={"Content-Type":"application/json",locale:"en-US","ACCESS-KEY":k.key,"ACCESS-PASSPHRASE":k.pass,"ACCESS-TIMESTAMP":ts,
  "ACCESS-SIGN":createHmac("sha256",k.secret).update(ts+method+path+query+body).digest("base64")};
 if(mode=="demo")headers.paptrading="1";
 const r=await fetch("https://api.bitget.com"+path+query,{method,headers,body:body||undefined,signal:AbortSignal.timeout(7000)});
 const j=await r.json().catch(()=>({msg:"HTTP "+r.status}));
 if(j.code!="00000")throw Object.assign(Error(`Bitget: ${j.msg||"request failed"}${j.code?` (${j.code})`:""}`),{code:j.code});
 return j.data}
// Unified (v3) and Classic (v2) accounts use different endpoints.
const kinds={};
async function account(mode){
 if(kinds[mode]!="classic"){try{const s=await call(mode,"GET","/api/v3/account/settings");kinds[mode]="uta";return{uta:true,hedge:s.holdMode=="hedge_mode"}}
  catch(uta){try{await call(mode,"GET","/api/v2/mix/account/accounts",{productType:PT})}catch{throw uta}kinds[mode]="classic"}}
 const a=await call(mode,"GET","/api/v2/mix/account/account",{symbol:"BTCUSDT",productType:PT,marginCoin:"USDT"});
 return{uta:false,hedge:a.posMode=="hedge_mode"}}
const num=v=>+v||0;
export async function snapshot(mode){
 const a=await account(mode);let equity,available,list;
 if(a.uta){const [s,p]=await Promise.all([call(mode,"GET","/api/v3/account/assets"),call(mode,"GET","/api/v3/position/current-position",{category:PT})]);
  const usdt=(s.assets||[]).find(x=>x.coin=="USDT");equity=num(s.accountEquity);available=num(usdt?.available);
  list=(p?.list||[]).map(x=>({s:x.symbol,side:x.posSide,size:num(x.total),e:num(x.avgPrice),pnl:num(x.unrealisedPnl),lev:num(x.leverage)}))}
 else{const [s,p]=await Promise.all([call(mode,"GET","/api/v2/mix/account/accounts",{productType:PT}),call(mode,"GET","/api/v2/mix/position/all-position",{productType:PT,marginCoin:"USDT"})]);
  const usdt=(s||[]).find(x=>x.marginCoin=="USDT");equity=num(usdt?.accountEquity);available=num(usdt?.available);
  list=(p||[]).map(x=>({s:x.symbol,side:x.holdSide,size:num(x.total),e:num(x.openPriceAvg),pnl:num(x.unrealizedPL),lev:num(x.leverage),tp:num(x.takeProfit),sl:num(x.stopLoss)}))}
 return{equity,available,positions:list.filter(x=>x.size>0)}}
export const price=async(mode,symbol)=>+(await call(mode,"GET","/api/v2/mix/market/ticker",{symbol,productType:PT}))[0].lastPr;
export const candles=async(mode,symbol,granularity)=>(await call(mode,"GET","/api/v2/mix/market/candles",{symbol,productType:PT,granularity,limit:"1000"}))
 .map(c=>({t:Math.floor(c[0]/1000),o:+c[1],h:+c[2],l:+c[3],c:+c[4]})).sort((a,b)=>a.t-b.t);
async function rules(mode,symbol){const c=(await call(mode,"GET","/api/v2/mix/market/contracts",{symbol,productType:PT}))?.[0];
 if(!c)throw Error(symbol+" is not available on this Bitget account");return c}
// Market order with take profit and stop loss held on Bitget, isolated margin.
export async function open(mode,{symbol,side,amount,lev,tp,sl,tpPct,slPct,id}){
 const [a,c,px]=[await account(mode),await rules(mode,symbol),await price(mode,symbol)],long=side=="BUY",k=long?1:-1,posSide=long?"long":"short";
 const place=+c.pricePlace,tick=(+c.priceEndStep||1)/10**place,round=v=>(Math.round(v/tick)*tick).toFixed(place);
 const step=+c.sizeMultiplier,vp=+c.volumePlace,qty=(Math.floor(amount*lev/px/step+1e-9)*step).toFixed(vp);
 if(+qty<+c.minTradeNum||+qty*px<+(c.minTradeUSDT||0))throw Error(`Amount too small for ${symbol}: needs about ${(Math.max(+c.minTradeNum*px,+(c.minTradeUSDT||0))/lev*1.05).toFixed(2)} USDT at ${lev}x`);
 tp=tp||(tpPct?px*(1+k*tpPct/100):0);sl=sl||(slPct?px*(1-k*slPct/100):0);
 if((tp&&(tp-px)*k<=0)||(sl&&(px-sl)*k<=0))throw Error("Take profit or stop loss is on the wrong side of the price");
 if(sl&&Math.abs(px-sl)/px>=.8/lev)throw Error(`Stop loss is too far for ${lev}x: liquidation would come first`);
 const T=tp?round(tp):"",S=sl?round(sl):"",order={symbol,side:long?"buy":"sell",orderType:"market",marginMode:"isolated",...(id&&{clientOid:id})};
 if(a.uta){await call(mode,"POST","/api/v3/account/set-leverage",{category:PT,symbol,leverage:String(lev),marginMode:"isolated",posSide});
  await call(mode,"POST","/api/v3/trade/place-order",{...order,category:PT,qty,...(a.hedge&&{posSide}),...(T&&{takeProfit:T}),...(S&&{stopLoss:S})})}
 else{await call(mode,"POST","/api/v2/mix/account/set-leverage",{symbol,productType:PT,marginCoin:"USDT",leverage:String(lev),...(a.hedge&&{holdSide:posSide})});
  await call(mode,"POST","/api/v2/mix/order/place-order",{...order,productType:PT,marginCoin:"USDT",size:qty,...(a.hedge&&{tradeSide:"open"}),...(T&&{presetStopSurplusPrice:T}),...(S&&{presetStopLossPrice:S})})}
 return{s:symbol,side:posSide,tp:+T||0,sl:+S||0}}
export async function close(mode,symbol,side){
 const a=await account(mode),extra=a.hedge?(a.uta?{posSide:side}:{holdSide:side}):{};
 const r=await call(mode,"POST",a.uta?"/api/v3/trade/close-positions":"/api/v2/mix/order/close-positions",a.uta?{category:PT,symbol,...extra}:{symbol,productType:PT,...extra});
 const failed=r?.failureList?.[0]||r?.list?.find(x=>x.code&&x.code!="00000");
 if(failed)throw Error("Bitget: "+(failed.errorMsg||failed.msg||"position not closed"))}
