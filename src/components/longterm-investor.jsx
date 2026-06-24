import { useState, useCallback } from "react";
import {
  AreaChart, Area, LineChart, Line, BarChart, Bar,
  XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, ReferenceLine, ComposedChart
} from "recharts";

const API_KEY = "ce13daa76ae740dcb00179aeba7fe97c";
const BASE    = "https://api.twelvedata.com";

// ── Quality long-term stocks ─────────────────────────────────────
const LT_PICKS = {
  US: ["AAPL","MSFT","GOOGL","BRK/B","JNJ","V","JPM","COST","LLY","AMZN","WM","PG","KO","PEP","HD"],
  HK: ["0700","1299","0005","0388","0823","2318","0941","1177","0002","0003"],
};

// ── Thresholds (long-term lens) ──────────────────────────────────
const LT_RULES = {
  rsi:        { strongBuy: 35, buy: 45, sell: 65, strongSell: 75 },
  ma200pct:   { buy: -5,  sell: 20 },          // % deviation from MA200
  drawdown:   { opportunity: -20, deep: -35 }, // % from 52w high
  momentum:   { bull: 0, bear: 0 },            // 12m price change
  dividendYld:{ attractive: 2.5 },
};

// ── Math helpers ─────────────────────────────────────────────────
const sma = (arr, n) =>
  arr.map((_, i) => i < n - 1 ? null : arr.slice(i-n+1,i+1).reduce((s,v)=>s+v,0)/n);

const ema = (arr, n) => {
  const k=2/(n+1), out=[];
  arr.forEach((v,i)=>{ i===0 ? out.push(v) : out.push(v*k+out[i-1]*(1-k)); });
  return out.map((v,i)=>i<n-1?null:v);
};

const rsiCalc = (closes, period=14) => {
  const out=Array(closes.length).fill(null);
  for(let i=period;i<closes.length;i++){
    let g=0,l=0;
    for(let j=i-period+1;j<=i;j++){
      const d=closes[j]-closes[j-1];
      d>0?g+=d:l-=d;
    }
    const rs=l===0?100:g/l;
    out[i]=100-100/(1+rs);
  }
  return out;
};

const macdCalc = (closes) => {
  const e12=ema(closes,12), e26=ema(closes,26);
  const line=closes.map((_,i)=>e12[i]!=null&&e26[i]!=null?e12[i]-e26[i]:null);
  const sig=ema(line.map(v=>v??0),9);
  return { line, sig, hist: line.map((v,i)=>v!=null&&sig[i]!=null?v-sig[i]:null) };
};

const cagr = (start, end, years) =>
  years > 0 ? (Math.pow(end/start, 1/years) - 1)*100 : 0;

// ── Long-term scoring engine ─────────────────────────────────────
function computeLTSignals(data, meta) {
  if (!data || data.length < 50) return null;
  const closes = data.map(d=>d.close);
  const vols   = data.map(d=>d.volume);
  const n      = closes.length;
  const last   = closes[n-1];

  const ma50arr  = sma(closes,50);
  const ma200arr = sma(closes,200);
  const ma50     = ma50arr[n-1];
  const ma200    = ma200arr[n-1];
  const rsiArr   = rsiCalc(closes);
  const rsiV     = rsiArr[n-1];
  const { line: macdLine, sig: macdSig, hist: macdHist } = macdCalc(closes);

  // 52-week stats
  const yr252 = closes.slice(-252);
  const high52 = Math.max(...yr252);
  const low52  = Math.min(...yr252);
  const drawdown = ((last - high52)/high52)*100;
  const fromLow  = ((last - low52)/low52)*100;

  // Momentum: 12m, 6m, 3m, 1m
  const mom12 = closes.length>252 ? ((last/closes[n-252])-1)*100 : null;
  const mom6  = closes.length>126 ? ((last/closes[n-126])-1)*100 : null;
  const mom3  = closes.length>63  ? ((last/closes[n-63])-1)*100  : null;

  // MA deviation
  const ma200pct = ma200 ? ((last-ma200)/ma200)*100 : null;
  const ma50pct  = ma50  ? ((last-ma50)/ma50)*100   : null;

  // Volume trend (20d avg vs 50d avg)
  const vol20 = vols.slice(-20).reduce((a,b)=>a+b,0)/20;
  const vol50 = vols.slice(-50).reduce((a,b)=>a+b,0)/50;
  const volTrend = vol20/vol50;

  // CAGR (if enough data)
  const years = Math.min(data.length/252, 5);
  const startPx = closes[Math.max(0, n-Math.round(years*252))];
  const cagrVal = cagr(startPx, last, years);

  // ── Long-term vote system ──────────────────────────────────────
  const votes = [];
  const vote  = (label, signal, weight, reason, category) =>
    votes.push({ label, signal, weight, reason, category });

  // 1. Valuation via price vs MA200
  if (ma200pct != null) {
    if      (ma200pct < -20) vote("MA200 Deviation","STRONG BUY",4,"Price >20% below MA200 — deep value entry","Valuation");
    else if (ma200pct < -5)  vote("MA200 Deviation","BUY",2,"Price below MA200 — undervalued vs long trend","Valuation");
    else if (ma200pct < 10)  vote("MA200 Deviation","HOLD",1,"Price near MA200 — fair value zone","Valuation");
    else if (ma200pct < 25)  vote("MA200 Deviation","CAUTION",2,"Price 10-25% above MA200 — stretched","Valuation");
    else                     vote("MA200 Deviation","SELL",3,"Price >25% above MA200 — significantly overextended","Valuation");
  }

  // 2. 52-week drawdown (opportunity)
  if (drawdown < -35)     vote("52W Drawdown","STRONG BUY",4,`${drawdown.toFixed(1)}% from high — major dislocation opportunity`,"Price Action");
  else if (drawdown < -20) vote("52W Drawdown","BUY",3,`${drawdown.toFixed(1)}% from 52W high — meaningful discount`,"Price Action");
  else if (drawdown < -10) vote("52W Drawdown","HOLD",1,`${drawdown.toFixed(1)}% from 52W high — mild pullback`,"Price Action");
  else                     vote("52W Drawdown","CAUTION",1,`Only ${Math.abs(drawdown).toFixed(1)}% from 52W high — near peak`,"Price Action");

  // 3. RSI (longer-term view — use monthly thresholds)
  if (rsiV != null) {
    if      (rsiV < 35) vote("RSI","STRONG BUY",3,`RSI ${rsiV.toFixed(1)} — historically oversold, accumulate`,"Momentum");
    else if (rsiV < 45) vote("RSI","BUY",2,`RSI ${rsiV.toFixed(1)} — approaching oversold, good entry zone`,"Momentum");
    else if (rsiV < 60) vote("RSI","HOLD",0,`RSI ${rsiV.toFixed(1)} — neutral, wait for better entry`,"Momentum");
    else if (rsiV < 75) vote("RSI","CAUTION",2,`RSI ${rsiV.toFixed(1)} — overbought, reduce or wait`,"Momentum");
    else                vote("RSI","SELL",3,`RSI ${rsiV.toFixed(1)} — extreme overbought, trim position`,"Momentum");
  }

  // 4. Long-term momentum
  if (mom12 != null) {
    if      (mom12 > 30)  vote("12M Momentum","CAUTION",2,`+${mom12.toFixed(1)}% past year — may be due for mean reversion`,"Momentum");
    else if (mom12 > 10)  vote("12M Momentum","HOLD",1,`+${mom12.toFixed(1)}% past year — healthy uptrend`,"Momentum");
    else if (mom12 > -10) vote("12M Momentum","BUY",2,`${mom12.toFixed(1)}% past year — base building, accumulate`,"Momentum");
    else if (mom12 > -25) vote("12M Momentum","BUY",3,`${mom12.toFixed(1)}% past year — significant weakness, opportunity`,"Momentum");
    else                  vote("12M Momentum","STRONG BUY",4,`${mom12.toFixed(1)}% past year — severe correction, highest conviction buy`,"Momentum");
  }

  // 5. MA50 vs MA200 (Golden/Death cross — strongest LT signal)
  if (ma50 && ma200) {
    if   (ma50 > ma200) vote("MA Trend","BUY",2,"MA50 above MA200 — long-term uptrend intact","Trend");
    else                vote("MA Trend","SELL",2,"MA50 below MA200 — long-term downtrend, be patient","Trend");
  }

  // 6. Volume confirmation
  if (volTrend > 1.3) vote("Volume","BUY",1,"Rising volume — institutional accumulation likely","Volume");
  else if (volTrend < 0.7) vote("Volume","CAUTION",1,"Declining volume — weakening conviction","Volume");
  else vote("Volume","HOLD",0,"Volume normal","Volume");

  // 7. MACD long-term
  const macdNow = macdLine[n-1], sigNow = macdSig[n-1];
  if (macdNow != null) {
    if   (macdNow > sigNow) vote("MACD","BUY",1,"MACD above signal — momentum positive","Momentum");
    else                    vote("MACD","CAUTION",1,"MACD below signal — momentum weakening","Momentum");
  }

  // Tally
  const buyW  = votes.filter(v=>v.signal==="STRONG BUY"||v.signal==="BUY").reduce((s,v)=>s+v.weight,0);
  const sellW = votes.filter(v=>v.signal==="SELL"||v.signal==="STRONG SELL"||v.signal==="CAUTION").reduce((s,v)=>s+v.weight,0);
  const net   = buyW - sellW;
  const maxW  = votes.reduce((s,v)=>s+v.weight,0)||1;
  const confidence = Math.round(Math.min(95, 50 + Math.abs(net)/maxW*60));

  let verdict, action, actionDetail;
  if      (net >= 10) { verdict="STRONG BUY";  action="Accumulate aggressively"; actionDetail="Deploy 50–100% of intended allocation. Add on any further weakness."; }
  else if (net >= 5)  { verdict="BUY";          action="Start building position"; actionDetail="Deploy 30–50% now. Add 20% tranches on further dips over 3–6 months."; }
  else if (net >= 2)  { verdict="MILD BUY";     action="Small initial position";  actionDetail="Deploy 15–20% as a starter. Wait for better entry before adding more."; }
  else if (net <= -10){ verdict="SELL";          action="Exit or reduce heavily";  actionDetail="Trim to 0–20% of position. Redeploy into better-valued opportunities."; }
  else if (net <= -5) { verdict="REDUCE";        action="Trim position";           actionDetail="Reduce to 30–50% of full position. Set limit orders to re-enter lower."; }
  else if (net <= -2) { verdict="CAUTION";       action="Hold, avoid adding";      actionDetail="Hold existing shares. Do not add at current levels. Set alert at -15%."; }
  else                { verdict="HOLD";          action="Hold existing position";   actionDetail="Fair value zone. No action needed. Reinvest dividends if applicable."; }

  // Ideal long-term entry: MA200 or recent support
  const supportLevel = ma200 ? +(ma200 * 0.98).toFixed(2) : null;
  const targetEntry  = ma200 ? +(ma200 * 1.02).toFixed(2) : null;
  const fairValue    = ma200 ? +(ma200 * 1.15).toFixed(2) : null;
  const overvalued   = ma200 ? +(ma200 * 1.30).toFixed(2) : null;

  // Chart data — monthly view (use every 5th day proxy)
  const step = Math.max(1, Math.floor(data.length / 200));
  const chartData = data.filter((_,i)=>i%step===0).map((d,i,arr)=>{
    const idx = data.indexOf(d);
    return {
      date: d.date || d.datetime?.slice(0,10),
      close: d.close,
      volume: d.volume,
      ma50:  ma50arr[idx],
      ma200: ma200arr[idx],
      rsi:   rsiArr[idx],
      macd:  macdLine[idx],
      signal:macdSig[idx],
      hist:  macdHist[idx],
    };
  });

  return {
    verdict, action, actionDetail, confidence, votes, net,
    last, ma50, ma200, ma50pct, ma200pct,
    rsiV, high52, low52, drawdown, fromLow,
    mom12, mom6, mom3, cagrVal, years,
    volTrend, supportLevel, targetEntry, fairValue, overvalued,
    chartData,
  };
}

// ── Verdict colours ──────────────────────────────────────────────
const V_COLOR = {
  "STRONG BUY":"#22c55e","BUY":"#4ade80","MILD BUY":"#86efac",
  "HOLD":"#94a3b8",
  "CAUTION":"#fbbf24","REDUCE":"#fb923c","SELL":"#ef4444",
};
const V_BG = {
  "STRONG BUY":"#052e16","BUY":"#052e16","MILD BUY":"#0a1f0a",
  "HOLD":"#0f172a",
  "CAUTION":"#1c1204","REDUCE":"#1c0a00","SELL":"#1c0505",
};

// ── AI briefing ──────────────────────────────────────────────────
async function getAIBriefing(symbol, sig) {
  const { verdict, confidence, votes, last, rsiV, ma200pct, drawdown, mom12, cagrVal, years, action, actionDetail, supportLevel, fairValue, overvalued } = sig;
  const vStr = votes.map(v=>`${v.label}: ${v.signal} — ${v.reason}`).join("; ");
  const prompt = `You are a senior long-term investment analyst (think Warren Buffett philosophy meets modern portfolio theory). Stock: ${symbol}. Current price: ${last?.toFixed(2)}.

Long-term technical signals: ${vStr}.
Verdict: ${verdict} (${confidence}% confidence). RSI: ${rsiV?.toFixed(1)}, Price vs MA200: ${ma200pct?.toFixed(1)}%, 52W drawdown: ${drawdown?.toFixed(1)}%, 12M momentum: ${mom12?.toFixed(1)}%, CAGR (${years?.toFixed(1)}yr): ${cagrVal?.toFixed(1)}%.
Support/entry: ${supportLevel}, Fair value: ${fairValue}, Overvalued above: ${overvalued}.
Recommended action: ${action} — ${actionDetail}.

Write a professional long-term investor briefing in exactly 5 sentences:
1. Long-term thesis and current verdict
2. Why this is or isn't a good price to buy (value assessment)
3. Key risk that long-term investors must watch
4. Exact buy/hold/sell action with price targets and timeline
5. Position sizing and portfolio allocation suggestion for a diversified long-term portfolio

Be direct, use specific numbers, think in 3–5 year horizons. No fluff.`;

  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method:"POST",
    headers:{"Content-Type":"application/json"},
    body: JSON.stringify({
      model:"claude-sonnet-4-6",
      max_tokens:1000,
      messages:[{ role:"user", content:prompt }],
    }),
  });
  const data = await res.json();
  return data.content?.find(c=>c.type==="text")?.text || "Analysis unavailable.";
}

// ── Alert item ───────────────────────────────────────────────────
function AlertItem({ sym, sig, onRemove, onSelect }) {
  const vc = V_COLOR[sig.verdict] || "#94a3b8";
  return (
    <div onClick={()=>onSelect(sym,sig)}
      style={{ background:"#0a0f1e", border:`1px solid ${vc}33`,
        borderRadius:12, padding:"14px 16px", cursor:"pointer",
        transition:"border-color 0.2s", display:"flex",
        alignItems:"center", gap:14 }}>
      <div style={{ flex:1 }}>
        <div style={{ display:"flex", alignItems:"center", gap:8, marginBottom:4 }}>
          <span style={{ fontWeight:900, fontSize:15, letterSpacing:1, color:"#f1f5f9" }}>{sym}</span>
          <span style={{ fontSize:10, fontWeight:800, padding:"2px 8px", borderRadius:4,
            background: V_BG[sig.verdict], color:vc, letterSpacing:1 }}>{sig.verdict}</span>
        </div>
        <div style={{ fontSize:11, color:"#475569" }}>
          Price {sig.last?.toFixed(2)} · RSI {sig.rsiV?.toFixed(1)} · MA200 {sig.ma200pct?.toFixed(1)}%
          · {sig.drawdown?.toFixed(1)}% from high
        </div>
      </div>
      <div style={{ textAlign:"right" }}>
        <div style={{ fontSize:18, fontWeight:900, color:vc }}>{sig.confidence}%</div>
        <div style={{ fontSize:9, color:"#334155", letterSpacing:1 }}>CONFIDENCE</div>
      </div>
      <button onClick={e=>{e.stopPropagation();onRemove(sym);}}
        style={{ background:"transparent", border:"none", color:"#334155",
          fontSize:18, cursor:"pointer", padding:"0 4px", lineHeight:1 }}>×</button>
    </div>
  );
}

// ── Mini sparkline ───────────────────────────────────────────────
function Spark({ data, color }) {
  if (!data?.length) return null;
  const vals = data.map(d=>d.close).filter(Boolean);
  const mn = Math.min(...vals), mx = Math.max(...vals);
  return (
    <ResponsiveContainer width="100%" height={60}>
      <AreaChart data={data.slice(-60)} margin={{top:4,bottom:4,left:0,right:0}}>
        <Area type="monotone" dataKey="close" stroke={color} fill={`${color}22`} strokeWidth={1.5} dot={false} />
        <YAxis domain={[mn*0.98, mx*1.02]} hide />
        <XAxis hide />
      </AreaChart>
    </ResponsiveContainer>
  );
}

// ═══════════════════════════════════════════════════════════════
//  MAIN APP
// ═══════════════════════════════════════════════════════════════
export default function App() {
  const [query,    setQuery]    = useState("");
  const [exchange, setExchange] = useState("US");
  const [loading,  setLoading]  = useState(false);
  const [error,    setError]    = useState("");
  const [portfolio, setPortfolio] = useState({});     // sym -> {sig, chartData}
  const [selected,  setSelected]  = useState(null);   // {sym, sig}
  const [aiText,    setAiText]    = useState("");
  const [aiLoading, setAiLoading] = useState(false);
  const [tab,       setTab]       = useState("portfolio");
  const [chartView, setChartView] = useState("price");
  const [alerts,    setAlerts]    = useState([]);

  const pushAlert = (sym, verdict, price) => {
    setAlerts(prev => [{
      id: Date.now(), sym, verdict, price,
      time: new Date().toLocaleTimeString(), date: new Date().toLocaleDateString(),
    }, ...prev].slice(0,50));
  };

  const fetchAndAdd = useCallback(async (sym, exch) => {
    if (!sym) return;
    setLoading(true); setError("");
    const fullSym = exch==="HK" ? `${sym.padStart(4,"0")}:HKEX` : sym;

    try {
      // Fetch 5 years of weekly data for long-term analysis
      const url = `${BASE}/time_series?symbol=${fullSym}&interval=1week&outputsize=500&apikey=${API_KEY}`;
      const r   = await fetch(url);
      const j   = await r.json();
      if (j.status==="error" || !j.values) throw new Error(j.message || "No data");

      const raw = j.values.reverse().map(v=>({
        datetime: v.datetime,
        date: v.datetime?.slice(0,10),
        open:+v.open, high:+v.high, low:+v.low, close:+v.close, volume:+v.volume,
      }));

      const sig = computeLTSignals(raw, {});
      if (!sig) throw new Error("Not enough data for analysis (need 50+ weeks)");

      setPortfolio(prev => ({ ...prev, [fullSym]: sig }));
      pushAlert(fullSym, sig.verdict, sig.last);
      setSelected({ sym: fullSym, sig });
      setTab("detail");
      setAiText("");
    } catch(e) {
      setError(e.message || "Failed");
    }
    setLoading(false);
  }, []);

  const handleSearch = () => {
    const s = query.trim().toUpperCase();
    if (s) fetchAndAdd(s, exchange);
  };

  const removeStock = (sym) => {
    setPortfolio(prev => { const n={...prev}; delete n[sym]; return n; });
    if (selected?.sym === sym) { setSelected(null); setTab("portfolio"); }
  };

  const selectStock = (sym, sig) => {
    setSelected({ sym, sig });
    setTab("detail");
    setAiText("");
  };

  const handleAI = async () => {
    if (!selected) return;
    setAiLoading(true);
    const txt = await getAIBriefing(selected.sym, selected.sig);
    setAiText(txt);
    setAiLoading(false);
  };

  const sig   = selected?.sig;
  const vc    = sig ? (V_COLOR[sig.verdict] || "#94a3b8") : "#94a3b8";
  const vbg   = sig ? (V_BG[sig.verdict]   || "#0f172a") : "#0f172a";

  const portfolioKeys = Object.keys(portfolio);
  const buyCount  = portfolioKeys.filter(k=>portfolio[k].verdict.includes("BUY")).length;
  const sellCount = portfolioKeys.filter(k=>["SELL","REDUCE","CAUTION"].includes(portfolio[k].verdict)).length;

  const priceDomain = sig?.chartData ? (() => {
    const vals = sig.chartData.flatMap(d=>[d.close,d.ma50,d.ma200].filter(Boolean));
    const mn=Math.min(...vals), mx=Math.max(...vals);
    const pad=(mx-mn)*0.06;
    return [mn-pad, mx+pad];
  })() : ["auto","auto"];

  return (
    <div style={{ minHeight:"100vh", background:"#050b14", color:"#e2e8f0",
      fontFamily:"'Inter',-apple-system,sans-serif" }}>

      {/* ── HEADER ── */}
      <div style={{ background:"linear-gradient(160deg,#050b14 0%,#0a1628 60%,#0d1f3c 100%)",
        borderBottom:"1px solid #0f2040", padding:"18px 20px 0" }}>
        <div style={{ maxWidth:1100, margin:"0 auto" }}>
          <div style={{ display:"flex", alignItems:"center", gap:16, flexWrap:"wrap", marginBottom:16 }}>
            <div style={{ flex:1 }}>
              <div style={{ fontSize:9, letterSpacing:4, color:"#3b82f6", fontWeight:800, marginBottom:3 }}>
                LONG-TERM INVESTMENT SYSTEM
              </div>
              <div style={{ fontSize:20, fontWeight:900, color:"#f8fafc", letterSpacing:-0.5 }}>
                Portfolio Intelligence
              </div>
            </div>
            {/* Summary chips */}
            <div style={{ display:"flex", gap:8 }}>
              <div style={{ background:"#052e16", border:"1px solid #22c55e33", borderRadius:8,
                padding:"6px 14px", textAlign:"center" }}>
                <div style={{ fontSize:18, fontWeight:900, color:"#22c55e", lineHeight:1 }}>{buyCount}</div>
                <div style={{ fontSize:9, color:"#4ade80", letterSpacing:1 }}>BUY SIGNALS</div>
              </div>
              <div style={{ background:"#1c0505", border:"1px solid #ef444433", borderRadius:8,
                padding:"6px 14px", textAlign:"center" }}>
                <div style={{ fontSize:18, fontWeight:900, color:"#ef4444", lineHeight:1 }}>{sellCount}</div>
                <div style={{ fontSize:9, color:"#fca5a5", letterSpacing:1 }}>SELL/TRIM</div>
              </div>
              <div style={{ background:"#0f172a", border:"1px solid #1e293b", borderRadius:8,
                padding:"6px 14px", textAlign:"center" }}>
                <div style={{ fontSize:18, fontWeight:900, color:"#94a3b8", lineHeight:1 }}>{portfolioKeys.length}</div>
                <div style={{ fontSize:9, color:"#64748b", letterSpacing:1 }}>TRACKED</div>
              </div>
            </div>
          </div>

          {/* Search */}
          <div style={{ display:"flex", gap:8, flexWrap:"wrap", marginBottom:12 }}>
            <div style={{ display:"flex", background:"#0a1628", borderRadius:8,
              border:"1px solid #0f2040", overflow:"hidden" }}>
              {["US","HK"].map(ex=>(
                <button key={ex} onClick={()=>setExchange(ex)} style={{
                  padding:"10px 20px", border:"none", cursor:"pointer", fontWeight:800, fontSize:12,
                  background: exchange===ex ? "#1d4ed8" : "transparent",
                  color: exchange===ex ? "#fff" : "#475569", transition:"all 0.2s",
                }}>{ex==="US"?"🇺🇸 US":"🇭🇰 HK"}</button>
              ))}
            </div>
            <input value={query} onChange={e=>setQuery(e.target.value.toUpperCase())}
              onKeyDown={e=>e.key==="Enter"&&handleSearch()}
              placeholder={exchange==="HK"?"HK code e.g. 0700, 9988":"US ticker e.g. AAPL, BRK/B"}
              style={{ flex:1, minWidth:180, background:"#0a1628", border:"1px solid #0f2040",
                borderRadius:8, padding:"10px 16px", color:"#e2e8f0",
                fontSize:14, fontWeight:700, outline:"none", letterSpacing:0.5 }} />
            <button onClick={handleSearch} disabled={loading} style={{
              background:"linear-gradient(135deg,#1d4ed8,#6366f1)", color:"#fff",
              border:"none", borderRadius:8, padding:"0 28px", fontWeight:800,
              fontSize:13, cursor:"pointer", opacity:loading?0.6:1, whiteSpace:"nowrap" }}>
              {loading ? "Fetching…" : "Add to Portfolio"}
            </button>
          </div>

          {/* Quick picks */}
          <div style={{ display:"flex", gap:5, flexWrap:"wrap", paddingBottom:12 }}>
            {LT_PICKS[exchange].map(s=>(
              <button key={s} onClick={()=>{setQuery(s);fetchAndAdd(s,exchange);}}
                style={{ background:"#0a1628", border:"1px solid #0f2040",
                  borderRadius:6, padding:"3px 10px", fontSize:11, fontWeight:700,
                  color:"#475569", cursor:"pointer" }}>{s}</button>
            ))}
          </div>

          {/* Nav tabs */}
          <div style={{ display:"flex", gap:2 }}>
            {["portfolio","detail","alerts","guide"].map(t=>(
              <button key={t} onClick={()=>setTab(t)} style={{
                padding:"10px 20px", borderRadius:"8px 8px 0 0", border:"none",
                cursor:"pointer", fontWeight:700, fontSize:12, letterSpacing:0.5,
                background: tab===t ? "#0d1f3c" : "transparent",
                color: tab===t ? "#60a5fa" : "#334155",
                borderBottom: tab===t ? "2px solid #3b82f6" : "2px solid transparent",
                transition:"all 0.2s",
              }}>{t.charAt(0).toUpperCase()+t.slice(1)}</button>
            ))}
          </div>
        </div>
      </div>

      {/* ── BODY ── */}
      <div style={{ maxWidth:1100, margin:"0 auto", padding:"20px 16px" }}>
        {error && (
          <div style={{ background:"#1c0505", border:"1px solid #dc2626", borderRadius:10,
            padding:14, marginBottom:14, color:"#fca5a5", fontSize:13 }}>
            ⚠️ {error}
          </div>
        )}

        {/* ── PORTFOLIO TAB ── */}
        {tab==="portfolio" && (
          <div>
            {portfolioKeys.length === 0 ? (
              <div style={{ textAlign:"center", padding:"80px 20px" }}>
                <div style={{ fontSize:56, marginBottom:16 }}>🏦</div>
                <div style={{ fontSize:17, fontWeight:700, color:"#1e3a5f" }}>
                  Your portfolio is empty
                </div>
                <div style={{ fontSize:13, color:"#1e293b", marginTop:8 }}>
                  Add stocks above — US or HK. Weekly data · 5-year analysis · Long-term signals.
                </div>
              </div>
            ) : (
              <div>
                {/* Category sections */}
                {[
                  { keys:["STRONG BUY","BUY","MILD BUY"], label:"Buy Opportunities", color:"#22c55e" },
                  { keys:["HOLD"],                         label:"Hold",              color:"#94a3b8" },
                  { keys:["CAUTION","REDUCE","SELL"],      label:"Review / Trim",     color:"#ef4444" },
                ].map(section => {
                  const items = portfolioKeys.filter(k=>section.keys.includes(portfolio[k].verdict));
                  if (!items.length) return null;
                  return (
                    <div key={section.label} style={{ marginBottom:24 }}>
                      <div style={{ fontSize:11, fontWeight:800, letterSpacing:2,
                        color:section.color, marginBottom:10, display:"flex",
                        alignItems:"center", gap:8 }}>
                        <div style={{ width:8, height:8, borderRadius:"50%",
                          background:section.color }} />
                        {section.label.toUpperCase()} · {items.length} stock{items.length!==1?"s":""}
                      </div>
                      <div style={{ display:"grid", gridTemplateColumns:"repeat(auto-fill,minmax(300px,1fr))", gap:10 }}>
                        {items.map(sym => (
                          <div key={sym}>
                            <AlertItem sym={sym} sig={portfolio[sym]}
                              onRemove={removeStock} onSelect={selectStock} />
                            <Spark data={portfolio[sym].chartData} color={V_COLOR[portfolio[sym].verdict]||"#94a3b8"} />
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* ── DETAIL TAB ── */}
        {tab==="detail" && sig && (
          <div>
            {/* Hero verdict */}
            <div style={{ background:vbg, border:`1px solid ${vc}33`,
              borderRadius:16, padding:"20px 24px", marginBottom:20,
              boxShadow:`0 0 80px ${vc}0a` }}>
              <div style={{ display:"flex", alignItems:"flex-start",
                gap:20, flexWrap:"wrap" }}>
                <div style={{ flex:1 }}>
                  <div style={{ fontSize:9, color:"#475569", letterSpacing:3, fontWeight:700 }}>
                    {selected.sym} · WEEKLY · LONG-TERM
                  </div>
                  <div style={{ fontSize:40, fontWeight:900, color:vc,
                    letterSpacing:-1, lineHeight:1.1, margin:"6px 0" }}>
                    {sig.verdict}
                  </div>
                  <div style={{ fontSize:13, color:"#64748b", marginBottom:8 }}>
                    {sig.action}
                  </div>
                  <div style={{ fontSize:12, color:"#94a3b8", lineHeight:1.7,
                    maxWidth:500, background:"#00000033", borderRadius:8,
                    padding:"10px 14px" }}>
                    {sig.actionDetail}
                  </div>
                </div>
                <div style={{ display:"flex", flexDirection:"column", gap:10, minWidth:180 }}>
                  <div style={{ fontSize:28, fontWeight:900, color:"#f8fafc", textAlign:"right" }}>
                    {sig.last?.toFixed(2)}
                    <div style={{ fontSize:10, color:"#475569", fontWeight:400 }}>Current Price</div>
                  </div>
                  <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:8 }}>
                    {[
                      { l:"Entry Zone", v:sig.targetEntry?.toFixed(2), c:"#22c55e" },
                      { l:"Fair Value", v:sig.fairValue?.toFixed(2), c:"#60a5fa" },
                      { l:"Support", v:sig.supportLevel?.toFixed(2), c:"#a78bfa" },
                      { l:"Overvalued", v:sig.overvalued?.toFixed(2), c:"#ef4444" },
                    ].map(i=>(
                      <div key={i.l} style={{ background:"#020617", borderRadius:8,
                        padding:"8px 12px", textAlign:"center" }}>
                        <div style={{ fontSize:9, color:"#475569", fontWeight:700, letterSpacing:1 }}>{i.l}</div>
                        <div style={{ fontSize:14, fontWeight:800, color:i.c }}>{i.v??"-"}</div>
                      </div>
                    ))}
                  </div>
                  <div style={{ textAlign:"center", padding:"8px 0" }}>
                    <div style={{ fontSize:11, color:"#475569" }}>Confidence</div>
                    <div style={{ fontSize:24, fontWeight:900, color:vc }}>{sig.confidence}%</div>
                  </div>
                </div>
              </div>
            </div>

            {/* Stats row */}
            <div style={{ display:"grid", gridTemplateColumns:"repeat(auto-fill,minmax(130px,1fr))",
              gap:8, marginBottom:20 }}>
              {[
                { l:"RSI (Weekly)",   v:sig.rsiV?.toFixed(1),          c: sig.rsiV<40?"#22c55e":sig.rsiV>65?"#ef4444":"#94a3b8" },
                { l:"vs MA200",       v:`${sig.ma200pct?.toFixed(1)}%`, c: sig.ma200pct<0?"#22c55e":"#f59e0b" },
                { l:"vs MA50",        v:`${sig.ma50pct?.toFixed(1)}%`,  c: sig.ma50pct<0?"#22c55e":"#f59e0b" },
                { l:"52W Drawdown",   v:`${sig.drawdown?.toFixed(1)}%`, c: sig.drawdown<-20?"#22c55e":"#94a3b8" },
                { l:"12M Momentum",   v:sig.mom12!=null?`${sig.mom12?.toFixed(1)}%`:"N/A", c: sig.mom12>0?"#4ade80":"#ef4444" },
                { l:"6M Momentum",    v:sig.mom6!=null?`${sig.mom6?.toFixed(1)}%`:"N/A",  c: sig.mom6>0?"#4ade80":"#ef4444" },
                { l:"3M Momentum",    v:sig.mom3!=null?`${sig.mom3?.toFixed(1)}%`:"N/A",  c: sig.mom3>0?"#4ade80":"#ef4444" },
                { l:`CAGR ${sig.years?.toFixed(0)}yr`,v:`${sig.cagrVal?.toFixed(1)}%`, c: sig.cagrVal>10?"#22c55e":sig.cagrVal>0?"#f59e0b":"#ef4444" },
                { l:"52W High",       v:sig.high52?.toFixed(2), c:"#94a3b8" },
                { l:"52W Low",        v:sig.low52?.toFixed(2),  c:"#94a3b8" },
                { l:"MA200",          v:sig.ma200?.toFixed(2),  c:"#94a3b8" },
                { l:"Vol Trend",      v:sig.volTrend?.toFixed(2)+"x", c:sig.volTrend>1.1?"#22c55e":"#f59e0b" },
              ].map(s=>(
                <div key={s.l} style={{ background:"#0a1628", border:"1px solid #0f2040",
                  borderRadius:10, padding:"10px 12px" }}>
                  <div style={{ fontSize:9, color:"#334155", fontWeight:700, letterSpacing:1 }}>{s.l}</div>
                  <div style={{ fontSize:16, fontWeight:800, color:s.c, marginTop:2 }}>{s.v}</div>
                </div>
              ))}
            </div>

            {/* Chart controls */}
            <div style={{ display:"flex", gap:6, marginBottom:10 }}>
              {["price","rsi","macd"].map(ct=>(
                <button key={ct} onClick={()=>setChartView(ct)} style={{
                  padding:"6px 14px", borderRadius:6,
                  border:`1px solid ${chartView===ct?"#3b82f6":"#0f2040"}`,
                  background: chartView===ct?"#1e3a5f":"transparent",
                  color: chartView===ct?"#60a5fa":"#475569",
                  fontSize:11, fontWeight:700, cursor:"pointer" }}>
                  {ct.toUpperCase()}
                </button>
              ))}
            </div>

            {/* Charts */}
            <div style={{ background:"#0a1628", borderRadius:14, border:"1px solid #0f2040",
              padding:"16px 8px", marginBottom:16 }}>

              {chartView==="price" && (
                <ResponsiveContainer width="100%" height={300}>
                  <ComposedChart data={sig.chartData} margin={{left:0,right:10}}>
                    <CartesianGrid strokeDasharray="2 4" stroke="#0f2040" />
                    <XAxis dataKey="date" tick={{fill:"#334155",fontSize:10}} tickLine={false}
                      tickFormatter={v=>v?.slice(0,7)} interval={Math.floor(sig.chartData.length/8)} />
                    <YAxis domain={priceDomain} tick={{fill:"#334155",fontSize:10}}
                      tickLine={false} tickFormatter={v=>v.toFixed(0)} width={55} />
                    <Tooltip contentStyle={{background:"#0a1628",border:"1px solid #1e293b",
                      borderRadius:8,fontSize:12}} labelStyle={{color:"#94a3b8"}} />
                    <Area type="monotone" dataKey="close" stroke="#3b82f6"
                      fill="#1d4ed822" strokeWidth={2} dot={false} name="Price" />
                    <Line type="monotone" dataKey="ma50"  stroke="#f59e0b" strokeWidth={1.5} dot={false} name="MA50" />
                    <Line type="monotone" dataKey="ma200" stroke="#ef4444" strokeWidth={2} dot={false} name="MA200" />
                    {sig.supportLevel && <ReferenceLine y={sig.supportLevel} stroke="#22c55e"
                      strokeDasharray="5 3" label={{value:"Entry",fill:"#22c55e",fontSize:9}} />}
                    {sig.fairValue    && <ReferenceLine y={sig.fairValue}    stroke="#60a5fa"
                      strokeDasharray="5 3" label={{value:"Fair",fill:"#60a5fa",fontSize:9}} />}
                    {sig.overvalued   && <ReferenceLine y={sig.overvalued}   stroke="#ef4444"
                      strokeDasharray="5 3" label={{value:"Sell",fill:"#ef4444",fontSize:9}} />}
                  </ComposedChart>
                </ResponsiveContainer>
              )}

              {chartView==="rsi" && (
                <ResponsiveContainer width="100%" height={260}>
                  <ComposedChart data={sig.chartData} margin={{left:0,right:10}}>
                    <CartesianGrid strokeDasharray="2 4" stroke="#0f2040" />
                    <XAxis dataKey="date" tick={{fill:"#334155",fontSize:10}} tickLine={false}
                      tickFormatter={v=>v?.slice(0,7)} interval={Math.floor(sig.chartData.length/8)} />
                    <YAxis domain={[0,100]} tick={{fill:"#334155",fontSize:10}} tickLine={false} width={35} />
                    <Tooltip contentStyle={{background:"#0a1628",border:"1px solid #1e293b",borderRadius:8,fontSize:12}} />
                    <ReferenceLine y={75} stroke="#ef4444" strokeDasharray="4 3"
                      label={{value:"Overbought",fill:"#ef4444",fontSize:9}} />
                    <ReferenceLine y={35} stroke="#22c55e" strokeDasharray="4 3"
                      label={{value:"LT Buy Zone",fill:"#22c55e",fontSize:9}} />
                    <Area type="monotone" dataKey="rsi" stroke="#6366f1" fill="#6366f122"
                      strokeWidth={2} dot={false} name="RSI" />
                  </ComposedChart>
                </ResponsiveContainer>
              )}

              {chartView==="macd" && (
                <ResponsiveContainer width="100%" height={260}>
                  <ComposedChart data={sig.chartData} margin={{left:0,right:10}}>
                    <CartesianGrid strokeDasharray="2 4" stroke="#0f2040" />
                    <XAxis dataKey="date" tick={{fill:"#334155",fontSize:10}} tickLine={false}
                      tickFormatter={v=>v?.slice(0,7)} interval={Math.floor(sig.chartData.length/8)} />
                    <YAxis tick={{fill:"#334155",fontSize:10}} tickLine={false}
                      width={55} tickFormatter={v=>v?.toFixed(2)} />
                    <Tooltip contentStyle={{background:"#0a1628",border:"1px solid #1e293b",borderRadius:8,fontSize:12}} />
                    <ReferenceLine y={0} stroke="#1e293b" />
                    <Bar dataKey="hist" fill="#6366f1" opacity={0.6} name="Histogram" />
                    <Line type="monotone" dataKey="macd"   stroke="#60a5fa" strokeWidth={2} dot={false} name="MACD" />
                    <Line type="monotone" dataKey="signal" stroke="#f59e0b" strokeWidth={1.5} dot={false} name="Signal" />
                  </ComposedChart>
                </ResponsiveContainer>
              )}
            </div>

            {/* Signal breakdown */}
            <div style={{ fontSize:10, color:"#334155", fontWeight:700, letterSpacing:2, marginBottom:10 }}>
              SIGNAL BREAKDOWN
            </div>
            <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:8, marginBottom:16 }}>
              {sig.votes.map((v,i)=>{
                const sc = v.signal==="STRONG BUY"||v.signal==="BUY" ? "#22c55e"
                  : v.signal==="CAUTION"||v.signal==="REDUCE" ? "#fbbf24"
                  : v.signal==="SELL"||v.signal==="STRONG SELL" ? "#ef4444" : "#94a3b8";
                return (
                  <div key={i} style={{ background:"#0a1628", border:"1px solid #0f2040",
                    borderRadius:10, padding:"10px 14px" }}>
                    <div style={{ display:"flex", justifyContent:"space-between", marginBottom:3 }}>
                      <span style={{ fontSize:11, color:"#475569", fontWeight:700 }}>{v.label}</span>
                      <span style={{ fontSize:10, fontWeight:800, color:sc }}>{v.signal}</span>
                    </div>
                    <div style={{ fontSize:11, color:"#64748b" }}>{v.reason}</div>
                    <div style={{ fontSize:9, color:"#1e3a5f", marginTop:3 }}>
                      Category: {v.category} · Weight: {v.weight}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* AI Briefing */}
            <div style={{ background:"#0a1628", border:"1px solid #0f2040",
              borderRadius:14, padding:20 }}>
              <div style={{ display:"flex", justifyContent:"space-between",
                alignItems:"center", marginBottom:14 }}>
                <div>
                  <div style={{ fontSize:11, fontWeight:800, color:"#3b82f6", letterSpacing:2 }}>
                    AI LONG-TERM BRIEFING
                  </div>
                  <div style={{ fontSize:11, color:"#334155", marginTop:2 }}>
                    Warren Buffett–style analysis · 3–5 year horizon
                  </div>
                </div>
                <button onClick={handleAI} disabled={aiLoading} style={{
                  background:"linear-gradient(135deg,#1d4ed8,#6366f1)", color:"#fff",
                  border:"none", borderRadius:10, padding:"10px 22px",
                  fontWeight:800, fontSize:12, cursor:"pointer", opacity:aiLoading?0.7:1 }}>
                  {aiLoading ? "Analysing…" : "Get AI Briefing"}
                </button>
              </div>
              {aiText ? (
                <div style={{ fontSize:13, color:"#cbd5e1", lineHeight:2,
                  borderLeft:"2px solid #1d4ed8", paddingLeft:16 }}>
                  {aiText}
                </div>
              ) : (
                <div style={{ textAlign:"center", padding:"32px 0", color:"#1e3a5f" }}>
                  <div style={{ fontSize:32, marginBottom:8 }}>🧠</div>
                  <div style={{ fontSize:12 }}>
                    Click "Get AI Briefing" for a full long-term investment thesis with specific buy/hold/sell targets.
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {tab==="detail" && !sig && (
          <div style={{ textAlign:"center", padding:"80px 20px", color:"#1e3a5f" }}>
            <div style={{ fontSize:40, marginBottom:12 }}>📊</div>
            <div style={{ fontSize:14 }}>Add a stock to your portfolio first, then select it to view detailed analysis.</div>
          </div>
        )}

        {/* ── ALERTS TAB ── */}
        {tab==="alerts" && (
          <div>
            <div style={{ fontSize:10, color:"#334155", fontWeight:700, letterSpacing:2, marginBottom:14 }}>
              SIGNAL LOG — {alerts.length} events
            </div>
            {alerts.length === 0 ? (
              <div style={{ textAlign:"center", padding:"60px 20px", color:"#1e3a5f" }}>
                <div style={{ fontSize:36, marginBottom:10 }}>🔔</div>
                <div style={{ fontSize:13 }}>No alerts yet. Add stocks to generate signals.</div>
              </div>
            ) : (
              <div style={{ display:"flex", flexDirection:"column", gap:8 }}>
                {alerts.map(a=>{
                  const ac = V_COLOR[a.verdict] || "#94a3b8";
                  return (
                    <div key={a.id} style={{ background:"#0a1628", border:`1px solid ${ac}22`,
                      borderRadius:10, padding:"12px 16px",
                      display:"flex", alignItems:"center", gap:14 }}>
                      <div style={{ width:8, height:8, borderRadius:"50%", background:ac, flexShrink:0 }} />
                      <div style={{ flex:1 }}>
                        <div style={{ fontSize:13, fontWeight:700, color:"#e2e8f0" }}>
                          {a.sym}
                          <span style={{ fontSize:10, fontWeight:800, marginLeft:8,
                            color:ac }}>{a.verdict}</span>
                        </div>
                        <div style={{ fontSize:11, color:"#334155" }}>
                          Price: {a.price?.toFixed(2)} · {a.date} {a.time}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* ── GUIDE TAB ── */}
        {tab==="guide" && (
          <div style={{ display:"flex", flexDirection:"column", gap:16 }}>
            {/* Buy signals guide */}
            <div style={{ background:"#0a1628", border:"1px solid #0f2040",
              borderRadius:14, padding:20 }}>
              <div style={{ fontSize:11, fontWeight:800, color:"#22c55e", letterSpacing:2, marginBottom:14 }}>
                WHEN TO BUY — Long-Term Entry Signals
              </div>
              {[
                { signal:"STRONG BUY", condition:"Price >20% below MA200 + RSI <35 + 52W drawdown >35%", action:"Deploy 50–100% of target allocation immediately. Rare opportunity." },
                { signal:"BUY",        condition:"Price 5–20% below MA200 OR RSI 35–45 + negative 12M momentum", action:"Start building: deploy 30–50% now, remainder over 3–6 months on dips." },
                { signal:"MILD BUY",   condition:"Price near MA200, RSI 40–50, mild pullback",              action:"Small starter 15–20%. Wait for better entry to add more." },
              ].map(r=>(
                <div key={r.signal} style={{ marginBottom:14, paddingBottom:14,
                  borderBottom:"1px solid #0f2040" }}>
                  <div style={{ display:"flex", gap:10, alignItems:"center", marginBottom:6 }}>
                    <span style={{ fontSize:11, fontWeight:800, padding:"2px 10px",
                      borderRadius:4, background:V_BG[r.signal], color:V_COLOR[r.signal] }}>
                      {r.signal}
                    </span>
                  </div>
                  <div style={{ fontSize:12, color:"#64748b", marginBottom:4 }}>
                    <span style={{ color:"#334155" }}>Condition: </span>{r.condition}
                  </div>
                  <div style={{ fontSize:12, color:"#4ade80" }}>
                    <span style={{ color:"#334155" }}>Action: </span>{r.action}
                  </div>
                </div>
              ))}
            </div>

            {/* Sell signals guide */}
            <div style={{ background:"#0a1628", border:"1px solid #0f2040",
              borderRadius:14, padding:20 }}>
              <div style={{ fontSize:11, fontWeight:800, color:"#ef4444", letterSpacing:2, marginBottom:14 }}>
                WHEN TO SELL — Long-Term Exit Signals
              </div>
              {[
                { signal:"SELL",    condition:"Price >30% above MA200 + RSI >75 + strong 12M momentum",    action:"Exit 80–100% of position. Redeploy into better-valued opportunities." },
                { signal:"REDUCE",  condition:"Price 15–30% above MA200 + RSI 65–75",                       action:"Trim to 40–60% of position. Set re-entry alerts at MA200." },
                { signal:"CAUTION", condition:"Price 10–15% above MA200 or RSI 60–70, weakening momentum", action:"Hold existing. No new buying. Set alert at -10% for re-evaluation." },
              ].map(r=>(
                <div key={r.signal} style={{ marginBottom:14, paddingBottom:14,
                  borderBottom:"1px solid #0f2040" }}>
                  <div style={{ display:"flex", gap:10, alignItems:"center", marginBottom:6 }}>
                    <span style={{ fontSize:11, fontWeight:800, padding:"2px 10px",
                      borderRadius:4, background:V_BG[r.signal]||"#1c0a00", color:V_COLOR[r.signal]||"#fb923c" }}>
                      {r.signal}
                    </span>
                  </div>
                  <div style={{ fontSize:12, color:"#64748b", marginBottom:4 }}>
                    <span style={{ color:"#334155" }}>Condition: </span>{r.condition}
                  </div>
                  <div style={{ fontSize:12, color:"#fca5a5" }}>
                    <span style={{ color:"#334155" }}>Action: </span>{r.action}
                  </div>
                </div>
              ))}
            </div>

            {/* Long-term investor rules */}
            <div style={{ background:"#050b14", border:"1px solid #0f2040",
              borderRadius:14, padding:20 }}>
              <div style={{ fontSize:11, fontWeight:800, color:"#3b82f6", letterSpacing:2, marginBottom:14 }}>
                THE 8 RULES OF LONG-TERM INVESTING
              </div>
              {[
                ["Time horizon is 3–5+ years minimum. Never sell quality on short-term noise.", "#3b82f6"],
                ["The MA200 weekly is your anchor. Buy below it. Be cautious far above it.", "#6366f1"],
                ["RSI below 35 on weekly chart = accumulate. RSI above 75 = consider trimming.", "#a78bfa"],
                ["A 30%+ drawdown on a quality stock is a gift. Deploy maximum capital.", "#22c55e"],
                ["Never deploy 100% at once. Always keep dry powder for further dips.", "#4ade80"],
                ["Reinvest dividends automatically. Time in market beats timing the market.", "#f59e0b"],
                ["Don't check prices daily. Set price alerts. Review monthly.", "#fb923c"],
                ["Position size: max 10% in one stock. Diversify across sectors and geographies.", "#94a3b8"],
              ].map(([rule, color], i) => (
                <div key={i} style={{ display:"flex", gap:12, marginBottom:12,
                  alignItems:"flex-start" }}>
                  <div style={{ width:24, height:24, borderRadius:"50%", background:"#0a1628",
                    color, fontWeight:900, fontSize:11, display:"flex",
                    alignItems:"center", justifyContent:"center", flexShrink:0 }}>
                    {i+1}
                  </div>
                  <div style={{ fontSize:12, color:"#64748b", lineHeight:1.7, paddingTop:3 }}>{rule}</div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      <style>{`* { box-sizing:border-box }
        ::-webkit-scrollbar { width:4px }
        ::-webkit-scrollbar-track { background:#050b14 }
        ::-webkit-scrollbar-thumb { background:#0f2040; border-radius:2px }
        input::placeholder { color:#1e3a5f }
      `}</style>
    </div>
  );
}
