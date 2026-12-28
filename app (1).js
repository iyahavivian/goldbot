const {useState:S,useEffect:E,useRef:R,useMemo:M}=React,html=htm.bind(React.createElement);
const URL_="wss://api.derivws.com/trading/v1/options/ws/public";
const TF={"1m":[60,900],"5m":[300,3600],"15m":[900,3600],"30m":[1800,14400],"1H":[3600,14400],"4H":[14400,86400],"1D":[86400,604800],"1W":[604800,604800]};
const SIGNAL_PAIRS=["XAUUSD","EURUSD","GBPUSD","USDJPY","USDCHF","USDCAD","AUDUSD","NZDUSD","EURGBP","EURJPY","GBPJPY","AUDJPY","EURAUD","EURCHF","XAGUSD"].map(p=>"frx"+p);
const nameOf=s=>s.slice(3,6)+"/"+s.slice(6);
let installEvt=null;addEventListener("beforeinstallprompt",e=>{e.preventDefault();installEvt=e});
navigator.serviceWorker?.register("sw.js");
const dec=p=>p>1000?2:p>20?3:5;
const load=(k,v)=>{try{return localStorage.getItem(k)||v}catch{return v}},save=(k,v)=>{try{localStorage.setItem(k,v)}catch{}};
const req=(sym,g,id,sub)=>JSON.stringify({ticks_history:sym,style:"candles",granularity:Math.min(g,86400),count:g==604800?2000:400,end:"latest",req_id:id,...(sub&&{subscribe:1})});

function useFeed(sym,tf,nonce){const [d,set]=S({raw:[],htf:[],status:"Connecting…"});
 E(()=>{let ws,dead,timer,live=true,raw=[],htf=[],at=Date.now();const [g,hg]=TF[tf];const key=sym+tf;set({key,raw,htf,status:"Connecting…"});
  const push=status=>set({key,raw:[...raw],htf,status,at});
  const open=()=>{ws=new WebSocket(URL_);ws.onopen=()=>{ws.send(req(sym,g,1,live));ws.send(req(sym,hg,2))};
   ws.onmessage=e=>{const m=JSON.parse(e.data);if(dead)return;
    if(m.error){if(live&&m.req_id==1){live=false;ws.send(req(sym,g,1))}else set(x=>({...x,status:"⚠️ "+m.error.message}));return}
    if(m.candles){if(m.req_id==1)raw=parse(m.candles);else htf=agg(parse(m.candles),hg)}
    if(m.ohlc){const c=parse([m.ohlc])[0],p=raw[raw.length-1];if(p&&p.t==c.t)raw[raw.length-1]=c;else raw.push(c);if(raw.length>2100)raw.shift()}
    if(m.candles||m.ohlc){at=Date.now();push(live?"🟢 Live":"⏸ Market closed or no stream: last prices")}};
   ws.onclose=()=>{if(!dead){set(x=>({...x,status:"Reconnecting…"}));timer=setTimeout(open,3000)}}};
  open();const ping=setInterval(()=>{if(ws.readyState!=1)return;if(Date.now()-at>60000){live=true;ws.close()}else ws.send('{"ping":1}')},20000);
  return()=>{dead=true;clearInterval(ping);clearTimeout(timer);ws.close()}},[sym,tf,nonce]);
 return d.key==sym+tf?d:{raw:[],htf:[],status:"Connecting…"}}

function Chart({id,bars,set,T,fc,lines}){const el=R(),o=R({});
 E(()=>{const c=LightweightCharts.createChart(el.current,{autoSize:true,layout:{background:{color:"#121826"},textColor:"#e6e9f0"},grid:{vertLines:{color:"#1b2337"},horzLines:{color:"#1b2337"}},timeScale:{timeVisible:true}});
  const line=(color,style)=>c.addLineSeries({color,lineWidth:1,lineStyle:style,priceLineVisible:false,lastValueVisible:false});
  o.current={c,s:c.addCandlestickSeries(),e:[["#f5a623",20],["#3b82f6",50],["#a78bfa",200]].map(([col,n])=>[line(col),n]),f:line("#fff",2),pl:[],key:null};return()=>c.remove()},[]);
 E(()=>{const x=o.current;if(!bars.length){x.s.setData([]);x.f.setData([]);x.e.forEach(([s])=>s.setData([]));x.key=null;return}
  const data=bars.map(b=>({time:b.t,open:b.o,high:b.h,low:b.l,close:b.c})),d=dec(last(bars).c),key=id+bars.length+last(bars).t;
  if(x.key!=key){x.s.applyOptions({priceFormat:{type:"price",precision:d,minMove:10**-d}});x.s.setData(data);if(!x.key)x.c.timeScale().fitContent();x.key=key}else x.s.update(last(data));
  const cl=bars.map(b=>b.c);x.e.forEach(([s,n])=>s.setData(lines?ema(cl,n).map((v,i)=>({time:bars[i].t,value:v})):[]));
  const step=last(bars).t-bars[bars.length-2].t;x.f.setData(fc&&lines?[last(bars).c,...fc].map((v,i)=>({time:last(bars).t+i*step,value:v})):[]);
  x.pl.forEach(p=>x.s.removePriceLine(p));
  const L=[...(set?[[set.entry,"#3b82f6","ENTRY"],[set.sl,"#ea3943","SL"],...set.tp.map((p,i)=>[p,"#16c784","TP"+(i+1)])]:[]),...(lines&&T?[...T.sup.map(p=>[p,"#16c78488","S"]),...T.res.map(p=>[p,"#ea394388","R"])]:[])];
  x.pl=L.map(([price,color,title])=>x.s.createPriceLine({price,color,title,lineStyle:2,lineWidth:1}))},[bars,set,fc,lines]);
 return html`<div class="c"><div id="chart" ref=${el}></div></div>`}

const api=async body=>{const r=await fetch("/.netlify/functions/api",{method:"POST",body:JSON.stringify(body)}),j=await r.json().catch(()=>({error:"Server not reachable"}));if(!r.ok||j.error)throw Object.assign(Error(j.error),{status:r.status});return j};
const dur=ms=>{const m=Math.floor(Math.max(0,ms)/6e4),h=Math.floor(m/60);return h?`${h}h ${m%60}m`:`${m}m`};
const PAIRS={frxXAUUSD:["XAU/USD",2,1,.3],frxEURUSD:["EUR/USD",5,1000,.00012],frxGBPUSD:["GBP/USD",5,1000,.00018],frxAUDUSD:["AUD/USD",5,1000,.00015],frxUSDJPY:["USD/JPY",3,1000,.015]};
const manPnl=(t,p)=>t.e==null||!p?0:((t.d=="BUY"?p-t.e:t.e-p)-PAIRS[t.s][3])*PAIRS[t.s][2]/(t.s=="frxUSDJPY"?p:1);
function useTicks(){const [px,setPx]=S({});E(()=>{let ws,timer,done=false;const open=()=>{ws=new WebSocket("wss://api.derivws.com/trading/v1/options/ws/public");
  ws.onopen=()=>Object.keys(PAIRS).forEach(s=>ws.send(JSON.stringify({ticks:s,subscribe:1})));
  ws.onmessage=e=>{const t=JSON.parse(e.data).tick;t&&setPx(p=>({...p,[t.symbol]:t.quote}))};
  ws.onclose=()=>{if(!done)timer=setTimeout(open,3000)}};open();return()=>{done=true;clearTimeout(timer);ws.close()}},[]);return px}
function Manual({px,list,call}){const [f,setF]=S({s:"frxXAUUSD",entry:"",tp:"",sl:""}),set=k=>e=>setF({...f,[k]:e.target.value});
 const fmt=(s,v)=>v?v.toFixed(PAIRS[s][1]):"…",send=d=>call("open",{...f,d});
 return html`<div class="c"><b>Manual trading</b><div><select value=${f.s} onChange=${e=>setF({s:e.target.value,entry:"",tp:"",sl:""})}>${Object.keys(PAIRS).map(s=>html`<option value=${s}>${PAIRS[s][0]}</option>`)}</select> Live: <b>${fmt(f.s,px[f.s])}</b></div>
  <input type="number" step="any" placeholder="Entry point (blank = now)" value=${f.entry} onInput=${set("entry")}/><input type="number" step="any" placeholder="Take profit price" value=${f.tp} onInput=${set("tp")}/><input type="number" step="any" placeholder="Stop loss price" value=${f.sl} onInput=${set("sl")}/>
  <div><button class="go" onClick=${()=>send("BUY")}>Buy</button><button class="halt" onClick=${()=>send("SELL")}>Sell</button></div>
  <b>Current positions</b>${list.length?list.map(t=>html`<div key=${t.id}><b class=${t.d}>${t.d}</b> ${PAIRS[t.s][0]} ${t.e==null?`pending at ${fmt(t.s,t.entry)}`:`entry ${fmt(t.s,t.e)}`} · now ${fmt(t.s,px[t.s])} · TP ${t.tp||"—"} · SL ${t.sl||"—"} · P/L $${manPnl(t,px[t.s]).toFixed(2)} <button onClick=${()=>call("close",{id:t.id})}>${t.e==null?"Cancel":"Close"}</button></div>`):html`<div>None</div>`}</div>`}
function Bitget({bot,x,call,err}){const mode=bot.api||"off",cfg={amount:5,lev:3,tp:.6,sl:.4,...bot.cfg};
 const [c,setC]=S(cfg),[f,setF]=S({s:"XAUUSDT",tp:"",sl:""}),[busy,setBusy]=S(false);
 const run=async(a,e)=>{if(busy)return;setBusy(true);await call(a,e);setBusy(false)};
 const pick=api=>{if(api==mode)api="off";if(api=="real"&&!confirm("Turn on REAL trading? Orders will use real money and can lose it."))return;run("api",{api,confirm:api=="real"?"REAL":""})};
 const set=(st,fn,k)=>e=>fn({...st,[k]:e.target.value});
 const field=(label,st,fn,k)=>html`<label><small>${label}</small><input type="number" step="any" style=${{width:"90px"}} value=${st[k]} onInput=${set(st,fn,k)}/></label> `;
 const order=d=>confirm(`${d} ${f.s} with ${c.amount} USDT at ${c.lev}x on your ${mode.toUpperCase()} account?`)&&run("xopen",{...f,d,amount:c.amount,lev:c.lev,api:mode});
 return html`<div class=${"c"+(mode=="real"?" w":"")}><b>Bitget account</b><div class="down">${err}</div><div>
   <button disabled=${busy} class=${mode=="demo"?"on":""} onClick=${()=>pick("demo")}>Demo API: ${mode=="demo"?"ON":"OFF"}</button>
   <button disabled=${busy} class=${mode=="real"?"halt":""} onClick=${()=>pick("real")}>Real API: ${mode=="real"?"ON":"OFF"}</button></div>
  <small>${mode=="off"?"Both off: paper trading.":"Switching stops the bot. Open Bitget positions stay open with their TP/SL."}</small>
  ${mode!="off"&&html`<div>${x?.error?html`<div class="down">${x.error}</div>`:x?html`Equity <b>$${x.equity.toFixed(2)}</b> · Available <b>$${x.available.toFixed(2)}</b>`:"Loading…"}</div>
   <div>${field("Margin USDT",c,setC,"amount")}<select value=${c.lev} onChange=${set(c,setC,"lev")}>${[3,5,10].map(v=>html`<option value=${v}>${v}x</option>`)}</select></div>
   <div>${field("Bot TP %",c,setC,"tp")}${field("Bot SL %",c,setC,"sl")}<button disabled=${busy} onClick=${()=>run("config",c)}>Save bot settings</button></div>
   <small>Bot uses saved values: ${cfg.amount} USDT, ${cfg.lev}x, TP ${cfg.tp}%, SL ${cfg.sl}%. One XAUUSDT trade at a time.</small>
   <div><b>Manual order</b> <select value=${f.s} onChange=${e=>setF({s:e.target.value,tp:"",sl:""})}>${["XAUUSDT","BTCUSDT","ETHUSDT","SOLUSDT","XRPUSDT"].map(s=>html`<option value=${s}>${s}</option>`)}</select></div>
   <div>${field("Take profit price",f,setF,"tp")}${field("Stop loss price (required)",f,setF,"sl")}</div>
   <button class="go" disabled=${busy} onClick=${()=>order("BUY")}>Buy</button><button class="halt" disabled=${busy} onClick=${()=>order("SELL")}>Sell</button>
   <div><b>Open positions on Bitget</b>${x?.positions?.length?x.positions.map(p=>html`<div key=${p.s+p.side}><b class=${p.side=="long"?"up":"down"}>${p.side}</b> ${p.s} ${p.size} at ${p.e} · ${p.lev}x · TP ${p.tp||"see Bitget"} · SL ${p.sl||"see Bitget"} · <b class=${p.pnl<0?"down":"up"}>$${p.pnl.toFixed(2)}</b> <button disabled=${busy} onClick=${()=>confirm(`Close ${p.side} ${p.s}?`)&&run("xclose",{s:p.s,side:p.side,api:mode})}>Close</button></div>`):html`<div>None</div>`}</div>`}</div>`}
function Backtest({token,tf}){const [r,setR]=S(null),[msg,setMsg]=S(""),g=tf=="5m"?"5m":"1m",usd=v=>(v<0?"-$":"$")+Math.abs(v).toFixed(2);
 const run=()=>{setR(null);setMsg("Testing…");api({action:"backtest",token,tf:g}).then(j=>{setR(j.test);setMsg("")}).catch(e=>setMsg(e.message))};
 return html`<div class="c"><b>Backtest (paper rules, $200 start)</b><div><button disabled=${msg=="Testing…"} onClick=${run}>Test ${g} entries</button> ${msg}</div>
  ${r&&html`<div>${r.tf}, last ${r.days.toFixed(1)} days<br/><b class=${r.net<0?"down":"up"}>Net after spread: ${usd(r.net)}</b> (includes ${r.open} still open)<br/>${r.trades} closed, ${r.trades?Math.round(r.wins/r.trades*100):0}% won<br/>Average win ${usd(r.avgWin)}, average loss ${usd(r.avgLoss)}<br/>Biggest drop from a high: ${usd(r.drop)}</div><small>A few days of history is a small sample. Slippage and swap fees are not included.</small>`}</div>`}
function Root(){const [token,setToken]=S(load("token","")),[name,setName]=S(""),[pass,setPass]=S(""),[err,setErr]=S("");
 const keep=t=>{save("token",t);setToken(t)},go=()=>api({action:"login",name,pass}).then(j=>{setPass("");setErr("");keep(j.token)}).catch(e=>setErr(e.message));
 if(token)return html`<${App} token=${token} logout=${()=>keep("")}/>`;
 return html`<div class="c"><h2>Emevine Gold Bot</h2><input placeholder="Username" value=${name} onInput=${e=>setName(e.target.value)}/><input type="password" placeholder="Password" value=${pass} onInput=${e=>setPass(e.target.value)} onKeyDown=${e=>e.key=="Enter"&&go()}/><button class="go" onClick=${go}>Log in</button><div class="down">${err}</div></div>`}
function App({token,logout}){const px=useTicks(),[,tick]=S(0);E(()=>{const t=setInterval(()=>tick(n=>n+1),1000);return()=>clearInterval(t)},[]);
 const [tf,setTf]=S(load("tf","15m")),[nonce,setNonce]=S(0),[tab,setTab]=S("Forecast"),[lines,setLines]=S(true),[sound,setSound]=S(false),[news,setNews]=S([]),[bot,setBot]=S(null),[user,setUser]=S(""),[err,setErr]=S(""),[risk,setRisk]=S(1),[now,setNow]=S(Date.now()),[ex,setEx]=S(null);
 const [sym,setSym]=S(()=>{const s=load("pair","frxXAUUSD");return SIGNAL_PAIRS.includes(s)?s:"frxXAUUSD"}),{raw,htf,status,at}=useFeed(sym,tf,nonce),[g]=TF[tf];
 const bars=M(()=>agg(raw,g),[raw]),closed=bars.slice(0,-1),ready=closed.length>=60;
 const A=M(()=>{if(!ready)return null;const T=trend(closed,/XAU|XAG/.test(sym)?1:.4),V=reversal(closed),c=closed.map(b=>b.c),drift=(last(c)-c[c.length-11])/10,rev=V.conf>=50?(V.dir=="BUY"?1:-1)*T.atr*.15*V.conf/100:0;let y=last(c);
  return{T,V,set:crt(closed)||V.set||T.set,hist:study(closed),fc:Array.from({length:10},(_,k)=>y+=(drift*.5+rev)*.85**k)}},[sym,tf,ready&&last(closed).t]);
 const price=bars.length?last(bars).c:null,prev=R(),dir=price>prev.current?"up":price<prev.current?"down":"";E(()=>{prev.current=price},[price]);
 E(()=>{save("tf",tf)},[tf]);E(()=>{save("pair",sym)},[sym]);
 E(()=>{const t=setInterval(()=>setNow(Date.now()),1000);fetch("/api/news").then(r=>r.json()).then(setNews).catch(()=>{});return()=>clearInterval(t)},[nonce]);
 const set=A&&A.set,sig=set?set.dir:"NO TRADE";
 E(()=>{if(!set)return;const msg=`${nameOf(sym)} ${set.dir}, entry ${set.entry.toFixed(dec(set.entry))}`;
  if(sound){navigator.vibrate?.(200);const a=new AudioContext(),o=a.createOscillator();o.connect(a.destination);o.start();o.stop(a.currentTime+.25);if(window.Notification?.permission=="granted")navigator.serviceWorker.ready.then(r=>r.showNotification(msg,{icon:"icon.png"}))}},[sym,set&&set.entry]);
 const f=v=>v.toFixed(dec(price)),card=(l,v,k="")=>html`<div class="c"><small>${l}</small><b class=${"v "+k}>${v}</b></div>`;
 let ht="Unknown";if(htf.length>50){const c=htf.map(b=>b.c),a=last(ema(c,20)),b=last(ema(c,50));ht=last(c)>a&&a>b?"Bullish":last(c)<a&&a<b?"Bearish":"Ranging"}
 const warns=[];if(A){const {V}=A;if(V.conf>=50)warns.push(`🔄 Possible ${V.dir=="BUY"?"bullish":"bearish"} reversal (${V.conf}%)${V.set?"":", not confirmed"}`);
  if(set&&(set.dir=="BUY"?ht=="Bearish":ht=="Bullish"))warns.push(`⚠️ ${set.dir} is against the higher timeframe (${ht})`);if(set&&(set.dir=="BUY"?price<=set.sl:price>=set.sl))warns.push("⛔ Price passed the stop. Setup invalid.")}
 const left=Math.max(0,g-Math.floor(now/1000-(bars.length?last(bars).t:0))),conf=A?(set?set.conf:Math.max(A.T.conf,A.V.conf)):0;
 const base=sym.slice(3,6),quote=sym.slice(6),codes=/^cry|XAU|XAG/.test(sym)?["USD"]:[base,quote],events=news.filter(e=>codes.includes(e.country)&&Date.parse(e.date)>now-216e5).slice(0,8);
 const call=(action,extra)=>api({action,token,...extra}).then(j=>{setBot(j.bot);setUser(j.user);setEx(j.x?{...j.x,owner:j.owner,api:j.bot.api}:{owner:j.owner});if(action!="state")setErr("")}).catch(e=>e.status==401?logout():setErr(e.message));
 E(()=>{call("state");const t=setInterval(()=>call("state"),5000);return()=>clearInterval(t)},[token]);
 const bal=bot?bot.bal:200;
 const install=async()=>{if(installEvt){installEvt.prompt();await installEvt.userChoice;installEvt=null}else alert(/iphone|ipad|ipod/i.test(navigator.userAgent)?"In Safari: tap Share, then Add to Home Screen.":"Open your browser menu and choose Install app or Add to Home screen.")};
 const installed=matchMedia("(display-mode: standalone)").matches||navigator.standalone;
 const hist=bot?bot.hist:[],open=bot?bot.open:[],wins=hist.filter(h=>h.v>0).length,money=v=>(v<0?"-$":"$")+Math.abs(v).toFixed(2),tone=v=>v<0?"down":"up";
 const gold=px.frxXAUUSD,float=gold?open.reduce((a,t)=>a+((t.d=="BUY"?gold-t.e:t.e-gold)-.3)*(t.q??1),0):0;
 const report=A&&`PAIR: ${nameOf(sym)}\nTIMEFRAME: ${tf}\nSIGNAL: ${sig}${set?`\nENTRY: ${f(set.entry)}\nSL: ${f(set.sl)}\nTP: ${set.tp.map(f).join(" / ")}\nCONFIDENCE: ${conf}%`:""}\nTREND: ${A.T.structure}\n${warns.join("\n")}\nNot financial advice.`;

 return html`<h2>📊 Emevine Gold Bot</h2>
 ${!installed&&html`<button class="on" onClick=${install}>⬇ Install app</button>`}
 <button onClick=${logout}>Log out ${user}</button>
 <div class="c"><small>${bot?.api&&bot.api!="off"?`Bot trading on Bitget ${bot.api.toUpperCase()} · XAUUSDT`:"Paper balance · XAU/USD"}</small><b class="big" style=${{display:"block"}}>${bot?.api&&bot.api!="off"?(ex?.equity!=null?money(ex.equity):"…"):money(bal)}</b>
  <div>Gold live price: <b>${px.frxXAUUSD?px.frxXAUUSD.toFixed(2):"…"}</b> (auto-updating)</div>
  <button class="go" disabled=${!bot||bot.on} onClick=${()=>call("start",{tf})}>▶ Start</button><button class="halt" disabled=${!bot?.on} onClick=${()=>call("stop")}>■ Stop</button>
  <div>${bot?.on?`🟢 Running on ${bot.tf}`:"⚪ Stopped"}: ${bot?bot.note:"Loading…"}</div><div class="down">${err}</div><small>Runs on the server. Paper rules: Entries on 1m or 5m, 15m 200 EMA trend. 0.1 oz per trade, at most 2 open. Stop loss at a $0.50 loss, spread included. Trails from $2 of price, keeps 70% of peak.</small></div>
 <${Backtest} token=${token} tf=${tf}/>
 ${ex?.owner&&bot&&html`<${Bitget} key=${bot.api||"off"} bot=${bot} x=${ex.api==bot.api&&ex.api?ex:null} call=${call} err=${err}/>`}
 <div class="g">${card("Equity",money(bal+float+(bot?.man||[]).reduce((a,t)=>a+manPnl(t,px[t.s]),0)),tone(float))}${card("Open P/L",money(float),tone(float))}${card("Closed trades",hist.length)}${card("Win rate (closed)",hist.length?Math.round(wins/hist.length*100)+"%":"—")}</div>
 ${open.map(t=>{const v=gold?((t.d=="BUY"?gold-t.e:t.e-gold)-.3)*(t.q??1):0;return html`<div key=${t.id} class="c"><b class=${t.d}>${t.d}</b> at ${t.e.toFixed(2)}: <b class=${tone(v)}>${money(v)}</b> · ${dur(Date.now()-t.id)}${t.peak>=2?` · peak ${money(t.peak*(t.q??1))}`:""} <button onClick=${()=>call("close",{id:t.id})}>Close</button></div>`})}
 ${(!bot?.api||bot.api=="off"||bot.man?.length>0)&&html`<${Manual} px=${px} list=${bot?.man||[]} call=${call}/>`}
 ${hist.length>0&&html`<details class="c"><summary>Trade history</summary>${hist.slice(0,30).map(h=>html`<div key=${h.id}>${new Date(h.at).toLocaleString()} ${PAIRS[h.s||"frxXAUUSD"][0]} ${h.d} ${h.e.toFixed(PAIRS[h.s||"frxXAUUSD"][1])} to ${h.x.toFixed(PAIRS[h.s||"frxXAUUSD"][1])} <span class=${tone(h.v)}>${money(h.v)}</span> · ${dur(h.at-h.id)}</div>`)}<button disabled=${bot.on} onClick=${()=>confirm("Reset to $200 and clear history?")&&call("reset")}>Reset account</button></details>`}
 <div class="c"><small>Signal pair</small> <select value=${sym} onChange=${e=>setSym(e.target.value)}>${SIGNAL_PAIRS.map(s=>html`<option key=${s} value=${s}>${nameOf(s)}</option>`)}</select></div>
 <div class="row">${Object.keys(TF).map(k=>html`<button key=${k} class=${k==tf?"on":""} onClick=${()=>setTf(k)}>${k}</button>`)}</div>
 <button onClick=${()=>setNonce(nonce+1)}>🔄</button><button class=${lines?"on":""} onClick=${()=>setLines(!lines)}>Overlays</button>
 <button class=${sound?"on":""} onClick=${()=>{window.Notification?.requestPermission();setSound(!sound)}}>🔔 Alerts</button>
 <div class="c"><small>${nameOf(sym)} · ${status}</small><div class=${"big "+dir}>${price?f(price):"—"} ${dir=="up"?"▲":dir=="down"?"▼":""}</div><small>Candle closes in ${Math.floor(left/3600)}h ${Math.floor(left/60)%60}m ${left%60}s</small></div>
 ${A&&html`<div class="c"><b class=${"v "+sig}>${sig}${set?" · "+set.type:""}</b><small>Confidence score ${conf}%</small><div class="bar"><i style=${{width:conf+"%"}}></i></div></div>
   ${set&&html`<div class="g">${card("Entry",f(set.entry))}${card("Stop Loss",f(set.sl),"down")}${set.tp.map((v,i)=>html`<${React.Fragment} key=${i}>${card("TP"+(i+1),f(v),"up")}<//>`)}${card("R:R to TP2","1 : 2")}</div>`}`}
 ${warns.map(w=>html`<div key=${w} class="c w">${w}</div>`)}
 <${Chart} key=${sym+tf} id=${sym+tf} bars=${bars} set=${set} T=${A?.T} fc=${A?.fc} lines=${lines}/>
 <div class="row">${["Forecast","Analysis","Risk","News"].map(t=>html`<button key=${t} class=${t==tab?"on":""} onClick=${()=>setTab(t)}>${t}</button>`)}</div>
 ${!A?html`<div class="c">Waiting for candle data…</div>`:tab=="Forecast"?html`<div class="c">🔮 Next 10 candles: drifting to about ${f(last(A.fc))} (±${f(A.T.atr*3.2)}). A projection only.<br/>🧪 Last 200 candles: ${A.hist} (ignores spread).</div>`
 :tab=="Analysis"?html`<div class="g">${card("Trend",A.T.structure)}${card("Higher TF",ht)}${card("RSI 14",A.T.rsi.toFixed(1))}${card("Trend score",A.T.score)}</div>
   <div class="c">Support <span class="up">${A.T.sup.map(f).join(" · ")||"none"}</span><br/>Resistance <span class="down">${A.T.res.map(f).join(" · ")||"none"}</span></div>
   <div class="c">${[...A.T.why,...A.V.why].map((w,i)=>html`<div key=${i}>✔ ${w}</div>`)}</div><button onClick=${()=>navigator.clipboard.writeText(report)}>📋 Copy report</button>`
 :tab=="Risk"?html`<div class="c">Balance ${money(bal)}<br/>Risk ${risk}% <input type="range" min="0.25" max="2" step="0.25" value=${risk} onInput=${e=>setRisk(+e.target.value)}/>
   <b class="v">Max loss: ${(bal*risk/100).toFixed(2)}</b>${set&&sym.endsWith("USD")?`Size: ${(bal*risk/100/Math.abs(set.entry-set.sl)).toPrecision(3)} units of ${base} (USD account, before spread)`:"Unit size shows for USD-quoted pairs with an active setup."}</div>`
 :events.length?events.map((e,i)=>{const k=RIPPLE.find(k=>e.title.toLowerCase().includes(k)),inv=k=="unemployment",up=(codes.length==1||e.country==quote)==inv;
   return html`<div key=${i} class="c">${e.impact=="High"?"🔴":"🟠"} <b>${e.country} · ${e.title}</b><br/><small>${new Date(e.date).toLocaleString()} · Forecast ${e.forecast||"n/a"} · Previous ${e.previous||"n/a"}</small>${k&&html`<div>💡 A ${inv?"higher":"stronger"} figure than forecast usually pushes this pair ${up?"UP":"DOWN"}.</div>`}</div>`}):html`<div class="c">No events available.</div>`}
 <small>Educational tool, not financial advice. Confidence is a rule score, not a win probability.</small>`}
ReactDOM.createRoot(document.getElementById("root")).render(html`<${Root}/>`);
