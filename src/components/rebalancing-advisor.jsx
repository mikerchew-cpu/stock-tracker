import { useState, useEffect, useCallback, useRef, useMemo } from "react";
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, Cell, ReferenceLine, ComposedChart,
  Area, AreaChart, Legend
} from "recharts";

// ── API ────────────────────────────────────────────────────────────
const API_KEY = "ce13daa76ae740dcb00179aeba7fe97c";
const BASE    = "https://api.twelvedata.com";

// ── Sector lookup (mirrors shared SECTOR_LOOKUP across suite) ──────
const SECTOR_MAP = {
  AAPL:"Technology",  MSFT:"Technology",  NVDA:"Technology",
  GOOGL:"Technology", META:"Technology",  AMZN:"Cons. Disc.",
  TSLA:"Cons. Disc.", JPM:"Financials",   BAC:"Financials",
  V:"Financials",     MA:"Financials",    JNJ:"Healthcare",
  LLY:"Healthcare",   UNH:"Healthcare",   PFE:"Healthcare",
  XOM:"Energy",       CVX:"Energy",       COST:"Cons. Staples",
  PG:"Cons. Staples", KO:"Cons. Staples", PEP:"Cons. Staples",
  WM:"Industrials",   HD:"Cons. Disc.",   PLD:"Real Estate",
  AMT:"Real Estate",  O:"Real Estate",
  "0700":"Technology","9988":"Cons. Disc.","1299":"Financials",
  "0005":"Financials","0388":"Financials","1211":"Cons. Disc.",
  "0823":"Real Estate","2318":"Financials","0941":"Communication",
  "0001":"Conglomerate","0016":"Real Estate",
};

// ── Template target allocations ───────────────────────────────────
const TEMPLATES = [
  {
    id:"growth",      label:"Growth",       icon:"🚀",
    desc:"High equity, tech-tilted. For long horizons (10+ yrs).",
    color:"#06b6d4",
    weights:{ Technology:35, Financials:15, Healthcare:10,
      "Cons. Disc.":10, Energy:5, "Real Estate":5,
      "Cons. Staples":5, Industrials:5, Other:10 }
  },
  {
    id:"balanced",    label:"Balanced",      icon:"⚖️",
    desc:"Diversified across sectors with income tilt.",
    color:"#f59e0b",
    weights:{ Technology:25, Financials:20, Healthcare:15,
      "Cons. Disc.":10, Energy:5, "Real Estate":10,
      "Cons. Staples":10, Industrials:5 }
  },
  {
    id:"income",      label:"Income",        icon:"💰",
    desc:"Dividend-focused. Maximises stable yield.",
    color:"#22c55e",
    weights:{ Technology:10, Financials:25, Healthcare:15,
      "Cons. Disc.":5, Energy:10, "Real Estate":20,
      "Cons. Staples":15 }
  },
  {
    id:"defensive",   label:"Defensive",     icon:"🛡️",
    desc:"Capital preservation. Low-beta for uncertain markets.",
    color:"#a78bfa",
    weights:{ Technology:15, Financials:15, Healthcare:25,
      "Cons. Disc.":5, Energy:5, "Real Estate":10,
      "Cons. Staples":25 }
  },
  {
    id:"custom",      label:"Custom",        icon:"✏️",
    desc:"Set your own target weights per holding.",
    color:"#64748b",
    weights:{}
  },
];

// ── Default demo holdings (derived from Portfolio Tracker master) ──
const DEMO_HOLDINGS = [
  { id:1, ticker:"AAPL",  exchange:"US", shares:50,  avgCost:165.00, price:195.00 },
  { id:2, ticker:"MSFT",  exchange:"US", shares:30,  avgCost:310.00, price:425.00 },
  { id:3, ticker:"NVDA",  exchange:"US", shares:40,  avgCost:118.00, price:118.00 },
  { id:4, ticker:"0700",  exchange:"HK", shares:200, avgCost:320.00, price:398.00 },
  { id:5, ticker:"JNJ",   exchange:"US", shares:40,  avgCost:158.00, price:155.00 },
  { id:6, ticker:"1299",  exchange:"HK", shares:500, avgCost:68.00,  price:65.00  },
  { id:7, ticker:"JPM",   exchange:"US", shares:25,  avgCost:190.00, price:218.00 },
  { id:8, ticker:"CVX",   exchange:"US", shares:35,  avgCost:148.00, price:148.00 },
  { id:9, ticker:"KO",    exchange:"US", shares:80,  avgCost:58.00,  price:63.00  },
  { id:10,ticker:"O",     exchange:"US", shares:150, avgCost:53.00,  price:55.00  },
];

// ── Helpers ────────────────────────────────────────────────────────
const fmt   = (v, dp=2) => (+v).toLocaleString("en-US",{minimumFractionDigits:dp,maximumFractionDigits:dp});
const fmtK  = v => Math.abs(v)>=1000000?`$${(v/1000000).toFixed(2)}M`:Math.abs(v)>=1000?`$${(v/1000).toFixed(1)}k`:`$${(+v).toFixed(0)}`;
const pct   = v => `${v>=0?"+":""}${(+v).toFixed(1)}%`;
const clamp = (v,min,max) => Math.max(min,Math.min(max,v));

// ── Drift Gauge ────────────────────────────────────────────────────
// The signature element: a horizontal bar showing current vs target
// weight, with the drift amount as the primary readout.
function DriftGauge({ ticker, current, target, drift, maxDrift = 15 }) {
  const absDrift = Math.abs(drift);
  const isOver   = drift > 0;
  const barPct   = clamp((absDrift / maxDrift) * 100, 0, 100);
  const urgent   = absDrift >= 5;
  const color    = urgent ? (isOver?"#f59e0b":"#06b6d4") : "#334155";

  return (
    <div style={{ marginBottom:2 }}>
      <div style={{ display:"flex", alignItems:"center", gap:10 }}>
        {/* Ticker */}
        <div style={{ width:44, fontSize:11, fontWeight:800,
          color: urgent?"#f1f5f9":"#64748b", flexShrink:0 }}>{ticker}</div>

        {/* Left bar: shows underweight drift (blue, grows left) */}
        <div style={{ flex:1, position:"relative", height:6,
          background:"#1e293b", borderRadius:3, overflow:"hidden" }}>
          {!isOver && (
            <div style={{ position:"absolute", right:0, top:0,
              width:`${barPct}%`, height:"100%",
              background:"#06b6d4", borderRadius:3 }} />
          )}
        </div>

        {/* Centre: current vs target */}
        <div style={{ width:100, textAlign:"center", flexShrink:0 }}>
          <span style={{ fontSize:12, fontWeight:800,
            color: urgent?color:"#475569" }}>
            {current.toFixed(1)}%
          </span>
          <span style={{ fontSize:10, color:"#334155", margin:"0 4px" }}>
            vs
          </span>
          <span style={{ fontSize:11, color:"#64748b" }}>
            {target.toFixed(1)}%
          </span>
        </div>

        {/* Right bar: shows overweight drift (amber, grows right) */}
        <div style={{ flex:1, position:"relative", height:6,
          background:"#1e293b", borderRadius:3, overflow:"hidden" }}>
          {isOver && (
            <div style={{ position:"absolute", left:0, top:0,
              width:`${barPct}%`, height:"100%",
              background:"#f59e0b", borderRadius:3 }} />
          )}
        </div>

        {/* Drift label */}
        <div style={{ width:56, textAlign:"right", flexShrink:0 }}>
          <span style={{ fontSize:11, fontWeight:800,
            color: absDrift < 1 ? "#334155" : urgent ? color : "#64748b" }}>
            {absDrift < 0.05 ? "✓" : `${pct(drift)}`}
          </span>
        </div>
      </div>
    </div>
  );
}

// ── Order pill ─────────────────────────────────────────────────────
function OrderPill({ action, ticker, shares, value, reason }) {
  const isBuy  = action === "BUY";
  const color  = isBuy ? "#22c55e" : "#f59e0b";
  const bg     = isBuy ? "#052e16" : "#1c1204";
  return (
    <div style={{ background:bg, border:`1px solid ${color}33`,
      borderRadius:10, padding:"12px 16px", marginBottom:8 }}>
      <div style={{ display:"flex", alignItems:"center",
        justifyContent:"space-between", marginBottom:4 }}>
        <div style={{ display:"flex", alignItems:"center", gap:8 }}>
          <span style={{ fontWeight:900, fontSize:13,
            color, background:`${color}22`, padding:"2px 10px",
            borderRadius:99, letterSpacing:1 }}>{action}</span>
          <span style={{ fontWeight:800, fontSize:14,
            color:"#f1f5f9" }}>{ticker}</span>
        </div>
        <div style={{ textAlign:"right" }}>
          <div style={{ fontWeight:900, fontSize:14, color }}>
            {shares.toFixed(shares < 1 ? 3 : 1)} shares
          </div>
          <div style={{ fontSize:11, color:"#64748b" }}>≈ {fmtK(value)}</div>
        </div>
      </div>
      <div style={{ fontSize:11, color:"#475569", lineHeight:1.6 }}>{reason}</div>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════
// MAIN APP
// ═══════════════════════════════════════════════════════════════════
export default function App() {
  // ── State ────────────────────────────────────────────────────────
  const [holdings,     setHoldings]     = useState([]);
  const [prices,       setPrices]       = useState({});
  const [priceStatus,  setPriceStatus]  = useState("idle");
  const [storageReady, setStorageReady] = useState(false);
  const [syncSource,   setSyncSource]   = useState("demo");
  const [tab,          setTab]          = useState("overview");
  const [templateId,   setTemplateId]   = useState("balanced");
  const [customTargets,setCustomTargets]= useState({}); // ticker -> target %
  const [threshold,    setThreshold]    = useState(5);  // rebalance if drift > N%
  const [cashAvail,    setCashAvail]    = useState(0);  // additional cash to deploy
  const [showCash,     setShowCash]     = useState(false);
  const [aiText,       setAiText]       = useState("");
  const [aiLoading,    setAiLoading]    = useState(false);
  const skipSave = useRef(true);

  // ── Load: try shared portfolio:holdings (master), then local, then demo ──
  useEffect(() => {
    const load = async () => {
      try {
        const master = await window.storage.get("portfolio:holdings");
        if (master?.value) {
          const saved = JSON.parse(master.value);
          if (Array.isArray(saved) && saved.length) {
            setHoldings(saved.map(h=>({...h,price:h.avgCost})));
            setSyncSource("synced");
            setStorageReady(true);
            setTimeout(()=>{ skipSave.current=false; },400);
            return;
          }
        }
      } catch {}
      setHoldings(DEMO_HOLDINGS);
      setSyncSource("demo");
      setStorageReady(true);
      setTimeout(()=>{ skipSave.current=false; },400);
    };
    load();
  }, []);

  // ── Fetch live prices ──────────────────────────────────────────
  const fetchPrices = useCallback(async (list) => {
    if (!list.length) return;
    setPriceStatus("loading");
    const out = {};
    await Promise.all(list.map(async h => {
      const sym = h.exchange==="HK"
        ? `${String(h.ticker).padStart(4,"0")}:HKEX` : h.ticker;
      try {
        const r = await fetch(`${BASE}/price?symbol=${sym}&apikey=${API_KEY}`);
        const j = await r.json();
        if (j.price) out[h.ticker] = +j.price;
      } catch {}
    }));
    setPrices(out);
    setPriceStatus(Object.keys(out).length ? "live" : "error");
  }, []);

  useEffect(() => {
    if (storageReady && holdings.length) fetchPrices(holdings);
  }, [storageReady]);

  // ── Enriched holdings: attach live price + market value ──────────
  const enriched = useMemo(() => holdings.map(h => {
    const price  = prices[h.ticker] || h.price || h.avgCost;
    const value  = price * h.shares;
    const sector = SECTOR_MAP[h.ticker] || "Other";
    return { ...h, price, value, sector };
  }), [holdings, prices]);

  const totalValue = enriched.reduce((s,h)=>s+h.value,0) + cashAvail;

  // ── Current weights ─────────────────────────────────────────────
  const currentWeights = useMemo(() => {
    const map = {};
    enriched.forEach(h => {
      map[h.ticker] = totalValue>0 ? (h.value/totalValue)*100 : 0;
    });
    return map;
  }, [enriched, totalValue]);

  // ── Target weights per holding ──────────────────────────────────
  const template = TEMPLATES.find(t=>t.id===templateId) || TEMPLATES[1];

  const targetWeights = useMemo(() => {
    if (templateId === "custom") return customTargets;
    // Distribute template's sector weights evenly among holdings in that sector
    const sectorCount = {};
    enriched.forEach(h => {
      sectorCount[h.sector] = (sectorCount[h.sector]||0) + 1;
    });
    const map = {};
    enriched.forEach(h => {
      const sectorTarget = template.weights[h.sector] || 0;
      map[h.ticker] = sectorTarget / (sectorCount[h.sector]||1);
    });
    // Normalise to 100% exactly
    const sum = Object.values(map).reduce((s,v)=>s+v,0);
    if (sum > 0) Object.keys(map).forEach(k => { map[k] = (map[k]/sum)*100; });
    return map;
  }, [enriched, templateId, template, customTargets]);

  // ── Drift per holding ───────────────────────────────────────────
  const driftData = useMemo(() => enriched.map(h => {
    const current = currentWeights[h.ticker] || 0;
    const target  = targetWeights[h.ticker]  || 0;
    const drift   = current - target; // positive = overweight
    return { ...h, current, target, drift };
  }), [enriched, currentWeights, targetWeights]);

  const needsRebalance = driftData.some(h => Math.abs(h.drift) >= threshold);
  const maxDrift = Math.max(...driftData.map(h => Math.abs(h.drift)), 0.1);

  // ── Generate trade orders ───────────────────────────────────────
  const orders = useMemo(() => {
    return driftData
      .filter(h => Math.abs(h.drift) >= threshold)
      .sort((a,b) => Math.abs(b.drift)-Math.abs(a.drift))
      .map(h => {
        const targetValue  = (h.target/100) * totalValue;
        const currentValue = h.value;
        const delta        = targetValue - currentValue;
        const action       = delta > 0 ? "BUY" : "SELL";
        const shares       = Math.abs(delta) / h.price;
        const reason = action==="BUY"
          ? `${h.ticker} is underweight by ${Math.abs(h.drift).toFixed(1)}% — buy ${shares.toFixed(shares<1?3:1)} shares at ~$${fmt(h.price)} to reach ${h.target.toFixed(1)}% target`
          : `${h.ticker} is overweight by ${h.drift.toFixed(1)}% — sell ${shares.toFixed(shares<1?3:1)} shares at ~$${fmt(h.price)} to trim to ${h.target.toFixed(1)}% target`;
        return { ticker:h.ticker, action, shares, value:Math.abs(delta), reason,
          price:h.price, drift:h.drift, sector:h.sector };
      });
  }, [driftData, threshold, totalValue]);

  const totalBuys  = orders.filter(o=>o.action==="BUY" ).reduce((s,o)=>s+o.value,0);
  const totalSells = orders.filter(o=>o.action==="SELL").reduce((s,o)=>s+o.value,0);
  const netCash    = totalSells - totalBuys;

  // ── Tax-aware order scoring ─────────────────────────────────────
  // Rank orders by efficiency: sells that also realise losses are best first
  const scoredOrders = useMemo(() => orders.map(o => {
    const h = enriched.find(h=>h.ticker===o.ticker);
    const unrealisedPnl = h ? (h.price - h.avgCost)*h.shares : 0;
    // Prefer: BUY orders (no tax) > SELL at a loss (harvest) > SELL at gain
    const taxScore = o.action==="BUY" ? 2
      : unrealisedPnl < 0 ? 1 : 0;
    return { ...o, unrealisedPnl, taxScore };
  }).sort((a,b) => b.taxScore-a.taxScore), [orders, enriched]);

  // ── Sector drift for summary chart ────────────────────────────
  const sectorDrift = useMemo(() => {
    const current = {}, target = {};
    enriched.forEach(h => {
      const w = currentWeights[h.ticker]||0;
      const t = targetWeights[h.ticker]||0;
      current[h.sector] = (current[h.sector]||0)+w;
      target[h.sector]  = (target[h.sector]||0)+t;
    });
    return Object.keys({...current,...target}).map(sector => ({
      sector, current:+(current[sector]||0).toFixed(1),
      target:+(target[sector]||0).toFixed(1),
      drift:+((current[sector]||0)-(target[sector]||0)).toFixed(1),
    })).sort((a,b)=>Math.abs(b.drift)-Math.abs(a.drift));
  }, [enriched, currentWeights, targetWeights]);

  // ── AI rebalancing strategy ──────────────────────────────────────
  const getAIStrategy = useCallback(async () => {
    setAiLoading(true); setAiText("");
    const holdingsStr = driftData.map(h =>
      `${h.ticker}(current:${h.current.toFixed(1)}%,target:${h.target.toFixed(1)}%,drift:${pct(h.drift)},value:${fmtK(h.value)},unrealised:${h.price>h.avgCost?"+":""}{${((h.price/h.avgCost-1)*100).toFixed(1)}%})`
    ).join("; ");
    const ordersStr = scoredOrders.map(o =>
      `${o.action} ${o.ticker} ${o.shares.toFixed(2)} shares (~${fmtK(o.value)})`
    ).join(", ");
    const prompt = `You are a senior portfolio manager specialising in tax-efficient rebalancing. Analyse this rebalancing scenario:

Portfolio value: ${fmtK(totalValue)}
Template: ${template.label} — ${template.desc}
Threshold: ${threshold}% drift triggers rebalance
Holdings with drift:
${holdingsStr}

Proposed trades: ${ordersStr || "None — all within threshold"}
Total sells: ${fmtK(totalSells)} | Total buys: ${fmtK(totalBuys)} | Net cash: ${fmtK(netCash)}
${cashAvail > 0 ? `New cash to deploy: ${fmtK(cashAvail)}` : ""}

Write a professional rebalancing brief in 6 sentences:
1. Is this rebalancing necessary now, or can it wait? Assess urgency.
2. Largest risk from NOT rebalancing — what specific drift threatens the portfolio?
3. Tax efficiency: which sells should be done first and why (harvest losses before gains)?
4. Execution strategy: spread orders over one day, one week, or use a specific approach?
5. One adjustment to the proposed trades — is there a smarter way to achieve the same rebalance?
6. After this rebalance, what is the one next monitoring trigger to watch for (price level, time, or event)?
Be specific with tickers and percentages. Think like a private wealth manager at Goldman Sachs.`;

    try {
      const res = await fetch("https://api.anthropic.com/v1/messages", {
        method:"POST", headers:{"Content-Type":"application/json"},
        body:JSON.stringify({ model:"claude-sonnet-4-6", max_tokens:1000,
          messages:[{role:"user",content:prompt}] }),
      });
      const data = await res.json();
      setAiText(data.content?.find(c=>c.type==="text")?.text||"Unavailable.");
    } catch { setAiText("AI unavailable."); }
    setAiLoading(false);
  }, [driftData, scoredOrders, totalValue, totalSells, totalBuys, netCash,
      cashAvail, threshold, template]);

  const TABS = ["overview","orders","drift analysis","ai strategy"];

  if (!storageReady) return (
    <div style={{ minHeight:"100vh", background:"#07090f",
      display:"flex", alignItems:"center", justifyContent:"center",
      fontFamily:"'Inter',-apple-system,sans-serif" }}>
      <div style={{ textAlign:"center" }}>
        <div style={{ fontSize:36, marginBottom:16 }}>⚖️</div>
        <div style={{ fontSize:14, color:"#f59e0b",
          fontWeight:700, letterSpacing:2 }}>LOADING PORTFOLIO…</div>
      </div>
    </div>
  );

  return (
    <div style={{ minHeight:"100vh", background:"#07090f",
      color:"#e2e8f0", fontFamily:"'Inter',-apple-system,sans-serif" }}>

      {/* ── HEADER ── */}
      <div style={{
        background:"linear-gradient(160deg,#07090f 0%,#0d0f1a 50%,#111420 100%)",
        borderBottom:"1px solid #1a1d2e", padding:"18px 20px 0" }}>
        <div style={{ maxWidth:1100, margin:"0 auto" }}>

          <div style={{ display:"flex", alignItems:"flex-start",
            justifyContent:"space-between", flexWrap:"wrap",
            gap:12, marginBottom:18 }}>
            <div>
              <div style={{ fontSize:9, letterSpacing:4, color:"#f59e0b",
                fontWeight:800, marginBottom:3 }}>PRECISION REBALANCING</div>
              <div style={{ fontSize:22, fontWeight:900,
                color:"#f8fafc", letterSpacing:-0.5 }}>
                Rebalancing Advisor
              </div>
              <div style={{ fontSize:11, color:"#1e293b", marginTop:2 }}>
                {holdings.length} positions · {syncSource==="synced"
                  ? "🔗 Synced from Portfolio Tracker"
                  : syncSource==="demo" ? "○ Demo data" : "✏️ Manual"}
                {" "}·{" "}
                <span style={{ color:
                  priceStatus==="live"?"#22c55e":
                  priceStatus==="loading"?"#f59e0b":"#475569",
                  fontWeight:700 }}>
                  {priceStatus==="live"?"● Live prices":
                   priceStatus==="loading"?"⏳ Fetching…":
                   "○ Using cost basis"}
                </span>
                {priceStatus!=="loading" && (
                  <> ·{" "}
                    <span style={{ color:"#475569", cursor:"pointer",
                      textDecoration:"underline" }}
                      onClick={()=>fetchPrices(holdings)}>Refresh</span>
                  </>
                )}
              </div>
            </div>

            {/* Rebalance status hero */}
            <div style={{ textAlign:"right" }}>
              <div style={{ fontSize:10, color:"#475569",
                letterSpacing:1, marginBottom:4 }}>REBALANCE STATUS</div>
              <div style={{ fontSize:28, fontWeight:900,
                color: needsRebalance?"#f59e0b":"#22c55e",
                lineHeight:1 }}>
                {needsRebalance
                  ? `${orders.length} trade${orders.length!==1?"s":""} needed`
                  : "In balance ✓"}
              </div>
              <div style={{ fontSize:11, color:"#475569", marginTop:3 }}>
                Threshold: ±{threshold}% · Portfolio: {fmtK(totalValue)}
              </div>
            </div>
          </div>

          {/* Controls strip */}
          <div style={{ display:"flex", gap:10, flexWrap:"wrap",
            marginBottom:14, alignItems:"flex-end" }}>

            {/* Template selector */}
            <div>
              <div style={{ fontSize:9, color:"#334155",
                fontWeight:700, letterSpacing:1, marginBottom:6 }}>
                TARGET TEMPLATE
              </div>
              <div style={{ display:"flex", gap:5, flexWrap:"wrap" }}>
                {TEMPLATES.map(t => (
                  <button key={t.id} onClick={()=>setTemplateId(t.id)}
                    title={t.desc}
                    style={{
                      padding:"6px 12px", borderRadius:7, border:"none",
                      cursor:"pointer", fontWeight:700, fontSize:11,
                      background:templateId===t.id?`${t.color}22`:"#0d0f1a",
                      color:templateId===t.id?t.color:"#334155",
                      border:`1px solid ${templateId===t.id?t.color+"44":"#1a1d2e"}`,
                      transition:"all 0.2s" }}>
                    {t.icon} {t.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Threshold slider */}
            <div style={{ minWidth:140 }}>
              <div style={{ fontSize:9, color:"#334155",
                fontWeight:700, letterSpacing:1, marginBottom:6 }}>
                DRIFT THRESHOLD: ±{threshold}%
              </div>
              <input type="range" min={1} max={15} step={0.5}
                value={threshold} onChange={e=>setThreshold(+e.target.value)}
                style={{ width:"100%", accentColor:"#f59e0b" }} />
            </div>

            {/* Cash to deploy */}
            <div>
              <div style={{ fontSize:9, color:"#334155",
                fontWeight:700, letterSpacing:1, marginBottom:6 }}>
                CASH TO DEPLOY
              </div>
              <div style={{ display:"flex", gap:6, alignItems:"center" }}>
                <button onClick={()=>setShowCash(s=>!s)} style={{
                  padding:"7px 12px", borderRadius:7, border:`1px solid #1a1d2e`,
                  background:showCash?"#1c1204":"#0d0f1a",
                  color:showCash?"#f59e0b":"#475569",
                  cursor:"pointer", fontSize:11, fontWeight:700 }}>
                  {showCash?`$${cashAvail.toLocaleString()}`:"+ Add Cash"}
                </button>
                {showCash && (
                  <input type="number" value={cashAvail}
                    onChange={e=>setCashAvail(Math.max(0,+e.target.value))}
                    placeholder="e.g. 5000"
                    style={{ width:110, background:"#0d0f1a",
                      border:"1px solid #f59e0b44", borderRadius:7,
                      padding:"7px 10px", color:"#f59e0b",
                      fontSize:13, fontWeight:700, outline:"none" }} />
                )}
              </div>
            </div>
          </div>

          {/* Tabs */}
          <div style={{ display:"flex", gap:2, overflowX:"auto" }}>
            {TABS.map(t=>(
              <button key={t} onClick={()=>setTab(t)} style={{
                padding:"10px 16px", borderRadius:"8px 8px 0 0",
                border:"none", cursor:"pointer", fontWeight:700,
                fontSize:11, textTransform:"capitalize", flexShrink:0,
                whiteSpace:"nowrap", letterSpacing:0.3,
                background:tab===t?"#0d0f1a":"transparent",
                color:tab===t?"#f59e0b":"#1e293b",
                borderBottom:tab===t?"2px solid #f59e0b":"2px solid transparent",
                transition:"all 0.2s" }}>{t}</button>
            ))}
          </div>
        </div>
      </div>

      {/* ── BODY ── */}
      <div style={{ maxWidth:1100, margin:"0 auto", padding:"20px 16px" }}>

        {/* ══ OVERVIEW TAB ══ */}
        {tab==="overview" && (
          <div>
            {/* Template description */}
            <div style={{ background:`${template.color}11`,
              border:`1px solid ${template.color}33`,
              borderRadius:12, padding:"12px 18px", marginBottom:16,
              display:"flex", gap:14, alignItems:"center" }}>
              <span style={{ fontSize:28 }}>{template.icon}</span>
              <div>
                <div style={{ fontWeight:800, color:template.color,
                  fontSize:13 }}>{template.label} Portfolio</div>
                <div style={{ fontSize:12, color:"#64748b",
                  marginTop:2 }}>{template.desc}</div>
              </div>
              {needsRebalance ? (
                <div style={{ marginLeft:"auto", textAlign:"right" }}>
                  <div style={{ fontSize:11, color:"#f59e0b",
                    fontWeight:700 }}>⚠️ Rebalancing needed</div>
                  <div style={{ fontSize:10, color:"#475569" }}>
                    {orders.length} position{orders.length!==1?"s":""} outside ±{threshold}%
                  </div>
                </div>
              ) : (
                <div style={{ marginLeft:"auto", fontSize:12,
                  color:"#22c55e", fontWeight:700 }}>✓ All within threshold</div>
              )}
            </div>

            {/* The Drift Gauge — signature element */}
            <div style={{ background:"#0d0f1a", border:"1px solid #1a1d2e",
              borderRadius:14, padding:20, marginBottom:16 }}>
              <div style={{ display:"flex", justifyContent:"space-between",
                alignItems:"center", marginBottom:16 }}>
                <div style={{ fontSize:10, color:"#1e293b",
                  fontWeight:800, letterSpacing:2 }}>DRIFT GAUGE — CURRENT vs TARGET WEIGHT</div>
                <div style={{ display:"flex", gap:16, fontSize:10, color:"#334155" }}>
                  <span>
                    <span style={{ color:"#06b6d4",fontWeight:700 }}>■</span> Underweight
                  </span>
                  <span>
                    <span style={{ color:"#f59e0b",fontWeight:700 }}>■</span> Overweight
                  </span>
                  <span style={{ color:"#334155" }}>
                    Highlighted = &gt;±{threshold}%
                  </span>
                </div>
              </div>

              {/* Column headers */}
              <div style={{ display:"flex", alignItems:"center",
                gap:10, marginBottom:8, fontSize:9,
                color:"#1e293b", fontWeight:700, letterSpacing:1 }}>
                <div style={{ width:44 }}>TICKER</div>
                <div style={{ flex:1, textAlign:"right" }}>← UNDERWEIGHT</div>
                <div style={{ width:100, textAlign:"center" }}>CURRENT / TARGET</div>
                <div style={{ flex:1 }}>OVERWEIGHT →</div>
                <div style={{ width:56, textAlign:"right" }}>DRIFT</div>
              </div>

              {driftData
                .sort((a,b)=>Math.abs(b.drift)-Math.abs(a.drift))
                .map(h=>(
                  <DriftGauge key={h.ticker}
                    ticker={h.ticker}
                    current={h.current}
                    target={h.target}
                    drift={h.drift}
                    maxDrift={Math.max(maxDrift,threshold+2)} />
                ))
              }
            </div>

            {/* Sector vs target bar chart */}
            <div style={{ background:"#0d0f1a", border:"1px solid #1a1d2e",
              borderRadius:14, padding:16, marginBottom:16 }}>
              <div style={{ fontSize:10, color:"#1e293b", fontWeight:800,
                letterSpacing:2, marginBottom:12 }}>
                SECTOR WEIGHTS — CURRENT vs TARGET
              </div>
              <ResponsiveContainer width="100%" height={220}>
                <BarChart data={sectorDrift}
                  margin={{left:0,right:10,top:4,bottom:20}}>
                  <CartesianGrid strokeDasharray="2 4" stroke="#1a1d2e" />
                  <XAxis dataKey="sector"
                    tick={{fill:"#334155",fontSize:9}} tickLine={false}
                    angle={-20} textAnchor="end" interval={0} />
                  <YAxis tick={{fill:"#1e293b",fontSize:9}}
                    tickLine={false} width={30}
                    tickFormatter={v=>`${v}%`} />
                  <Tooltip contentStyle={{background:"#0d0f1a",
                    border:"1px solid #1a1d2e",borderRadius:8,fontSize:11}}
                    formatter={(v,n)=>[`${v.toFixed(1)}%`,n]} />
                  <Legend wrapperStyle={{fontSize:10,color:"#475569"}} />
                  <Bar dataKey="current" name="Current" radius={[3,3,0,0]}>
                    {sectorDrift.map((s,i)=>(
                      <Cell key={i}
                        fill={Math.abs(s.drift)>=threshold?"#f59e0b":"#334155"}
                        opacity={0.85} />
                    ))}
                  </Bar>
                  <Bar dataKey="target" name="Target"
                    radius={[3,3,0,0]} fill="#f59e0b22"
                    stroke="#f59e0b" strokeWidth={1} />
                </BarChart>
              </ResponsiveContainer>
            </div>

            {/* Summary stats */}
            <div style={{ display:"grid",
              gridTemplateColumns:"repeat(auto-fill,minmax(160px,1fr))",
              gap:10 }}>
              {[
                { l:"Portfolio Value",  v:fmtK(totalValue),          c:"#f1f5f9" },
                { l:"Trades Needed",    v:orders.length,              c:orders.length?"#f59e0b":"#22c55e" },
                { l:"Total to Sell",    v:fmtK(totalSells),          c:"#f97316" },
                { l:"Total to Buy",     v:fmtK(totalBuys),           c:"#22c55e" },
                { l:"Net Cash Move",    v:fmtK(Math.abs(netCash)),   c:"#94a3b8" },
                { l:"Max Drift",
                  v:`${maxDrift.toFixed(1)}%`,
                  c:maxDrift>=threshold?"#f59e0b":"#22c55e" },
              ].map(s=>(
                <div key={s.l} style={{ background:"#0d0f1a",
                  border:"1px solid #1a1d2e", borderRadius:10,
                  padding:"12px 14px" }}>
                  <div style={{ fontSize:9, color:"#1e293b",
                    fontWeight:700, letterSpacing:1 }}>{s.l}</div>
                  <div style={{ fontSize:20, fontWeight:900,
                    color:s.c, lineHeight:1, marginTop:3 }}>{s.v}</div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ══ ORDERS TAB ══ */}
        {tab==="orders" && (
          <div>
            {orders.length === 0 ? (
              <div style={{ textAlign:"center", padding:"80px 20px" }}>
                <div style={{ fontSize:48, marginBottom:12 }}>✓</div>
                <div style={{ fontSize:16, fontWeight:800,
                  color:"#22c55e", marginBottom:8 }}>Portfolio is balanced</div>
                <div style={{ fontSize:13, color:"#475569" }}>
                  All positions are within ±{threshold}% of their target weights.
                  <br/>Lower the threshold below to see minor drift.
                </div>
              </div>
            ) : (
              <div>
                {/* Order summary banner */}
                <div style={{ background:"#1c1204",
                  border:"1px solid #f59e0b33",
                  borderRadius:12, padding:"14px 18px", marginBottom:16,
                  display:"flex", gap:20, flexWrap:"wrap" }}>
                  <div>
                    <div style={{ fontSize:9, color:"#92400e",
                      fontWeight:700, letterSpacing:1 }}>EXECUTION PLAN</div>
                    <div style={{ fontSize:13, color:"#f59e0b",
                      marginTop:3 }}>
                      {orders.filter(o=>o.action==="SELL").length} sell
                      {orders.filter(o=>o.action==="SELL").length!==1?"s":""} ·{" "}
                      {orders.filter(o=>o.action==="BUY").length} buy
                      {orders.filter(o=>o.action==="BUY").length!==1?"s":""}
                    </div>
                  </div>
                  <div>
                    <div style={{ fontSize:9, color:"#92400e",
                      fontWeight:700, letterSpacing:1 }}>SELL PROCEEDS</div>
                    <div style={{ fontSize:13, color:"#fb923c",
                      fontWeight:800, marginTop:3 }}>{fmtK(totalSells)}</div>
                  </div>
                  <div>
                    <div style={{ fontSize:9, color:"#065f46",
                      fontWeight:700, letterSpacing:1 }}>BUY SPEND</div>
                    <div style={{ fontSize:13, color:"#22c55e",
                      fontWeight:800, marginTop:3 }}>{fmtK(totalBuys)}</div>
                  </div>
                  <div>
                    <div style={{ fontSize:9, color:"#1e293b",
                      fontWeight:700, letterSpacing:1 }}>NET CASH</div>
                    <div style={{ fontSize:13,
                      color:netCash>0?"#22c55e":"#94a3b8",
                      fontWeight:800, marginTop:3 }}>
                      {netCash>=0?"+":""}{fmtK(netCash)}
                    </div>
                  </div>
                  {cashAvail > 0 && (
                    <div>
                      <div style={{ fontSize:9, color:"#1e293b",
                        fontWeight:700, letterSpacing:1 }}>CASH TO DEPLOY</div>
                      <div style={{ fontSize:13, color:"#f59e0b",
                        fontWeight:800, marginTop:3 }}>+{fmtK(cashAvail)}</div>
                    </div>
                  )}
                </div>

                {/* Tax efficiency note */}
                <div style={{ fontSize:11, color:"#334155",
                  background:"#07090f", borderRadius:8,
                  padding:"8px 14px", marginBottom:16,
                  border:"1px solid #1a1d2e" }}>
                  💡 <strong style={{ color:"#f59e0b" }}>Tax-efficient order:</strong>{" "}
                  Sells are ranked — loss positions first (harvesting losses before gains).
                  Execute sells before buys to use proceeds.
                </div>

                {/* Sells first */}
                {scoredOrders.filter(o=>o.action==="SELL").length > 0 && (
                  <div style={{ marginBottom:16 }}>
                    <div style={{ fontSize:10, color:"#475569",
                      fontWeight:800, letterSpacing:2, marginBottom:10 }}>
                      STEP 1 — SELL (sorted: losses first)
                    </div>
                    {scoredOrders.filter(o=>o.action==="SELL").map(o=>(
                      <OrderPill key={o.ticker} {...o} />
                    ))}
                  </div>
                )}

                {/* Then buys */}
                {scoredOrders.filter(o=>o.action==="BUY").length > 0 && (
                  <div>
                    <div style={{ fontSize:10, color:"#475569",
                      fontWeight:800, letterSpacing:2, marginBottom:10 }}>
                      STEP 2 — BUY (use sell proceeds + any new cash)
                    </div>
                    {scoredOrders.filter(o=>o.action==="BUY").map(o=>(
                      <OrderPill key={o.ticker} {...o} />
                    ))}
                  </div>
                )}

                {/* Post-rebalance preview */}
                <div style={{ background:"#0d0f1a",
                  border:"1px solid #1a1d2e",
                  borderRadius:14, padding:16, marginTop:20 }}>
                  <div style={{ fontSize:10, color:"#1e293b",
                    fontWeight:800, letterSpacing:2, marginBottom:12 }}>
                    POST-REBALANCE WEIGHTS (PROJECTED)
                  </div>
                  {driftData
                    .sort((a,b)=>b.target-a.target)
                    .map(h=>(
                      <div key={h.ticker} style={{ display:"flex",
                        alignItems:"center", gap:10, marginBottom:8 }}>
                        <div style={{ width:48, fontSize:11,
                          fontWeight:800, color:"#94a3b8" }}>{h.ticker}</div>
                        <div style={{ flex:1, height:6,
                          background:"#1a1d2e", borderRadius:3,
                          overflow:"hidden" }}>
                          <div style={{ width:`${Math.min(h.target,40)/40*100}%`,
                            height:"100%", background:"#f59e0b",
                            borderRadius:3, opacity:0.7 }} />
                        </div>
                        <div style={{ fontSize:11, fontWeight:700,
                          color:"#f59e0b", width:40,
                          textAlign:"right" }}>{h.target.toFixed(1)}%</div>
                        <div style={{ fontSize:10, color:"#334155",
                          width:50 }}>
                          {Math.abs(h.drift)>=threshold
                            ? <span style={{ color:"#22c55e" }}>→ ✓</span>
                            : <span style={{ color:"#334155" }}>already ✓</span>}
                        </div>
                      </div>
                    ))
                  }
                </div>
              </div>
            )}
          </div>
        )}

        {/* ══ DRIFT ANALYSIS TAB ══ */}
        {tab==="drift analysis" && (
          <div>
            {/* Drift bar chart */}
            <div style={{ background:"#0d0f1a", border:"1px solid #1a1d2e",
              borderRadius:14, padding:"16px 8px", marginBottom:16 }}>
              <div style={{ fontSize:10, color:"#1e293b", fontWeight:800,
                letterSpacing:2, paddingLeft:12, marginBottom:10 }}>
                POSITION DRIFT — HOW FAR EACH HOLDING IS FROM TARGET
              </div>
              <ResponsiveContainer width="100%" height={250}>
                <BarChart
                  data={driftData.sort((a,b)=>b.drift-a.drift)}
                  margin={{left:0,right:10,top:4,bottom:20}}>
                  <CartesianGrid strokeDasharray="2 4" stroke="#1a1d2e" />
                  <XAxis dataKey="ticker"
                    tick={{fill:"#334155",fontSize:11}} tickLine={false} />
                  <YAxis tick={{fill:"#1e293b",fontSize:9}}
                    tickLine={false} width={40}
                    tickFormatter={v=>`${v>0?"+":""}${v.toFixed(0)}%`} />
                  <Tooltip contentStyle={{background:"#0d0f1a",
                    border:"1px solid #1a1d2e",borderRadius:8,fontSize:11}}
                    formatter={(v,n,p)=>[
                      `${v>0?"Overweight ":"Underweight "}${Math.abs(v).toFixed(1)}%`,
                      `${p.payload.ticker} (target ${p.payload.target.toFixed(1)}%)`
                    ]} />
                  <ReferenceLine y={0} stroke="#334155" />
                  <ReferenceLine y={threshold} stroke="#f59e0b"
                    strokeDasharray="4 3"
                    label={{value:`+${threshold}%`,fill:"#f59e0b",fontSize:9}} />
                  <ReferenceLine y={-threshold} stroke="#06b6d4"
                    strokeDasharray="4 3"
                    label={{value:`-${threshold}%`,fill:"#06b6d4",fontSize:9}} />
                  <Bar dataKey="drift" radius={[4,4,0,0]}>
                    {driftData.sort((a,b)=>b.drift-a.drift).map((h,i)=>(
                      <Cell key={i}
                        fill={h.drift>0?"#f59e0b":"#06b6d4"}
                        opacity={Math.abs(h.drift)>=threshold?1:0.4} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
              <div style={{ display:"flex", gap:16, fontSize:10,
                color:"#334155", paddingLeft:12, marginTop:4 }}>
                <span><span style={{ color:"#f59e0b" }}>■</span> Overweight (trim)</span>
                <span><span style={{ color:"#06b6d4" }}>■</span> Underweight (add)</span>
                <span style={{ color:"#1e293b" }}>
                  Faded = within ±{threshold}% threshold — no action needed
                </span>
              </div>
            </div>

            {/* Per-holding detail table */}
            <div style={{ background:"#0d0f1a", border:"1px solid #1a1d2e",
              borderRadius:14, overflow:"hidden", marginBottom:16 }}>
              <div style={{ display:"grid",
                gridTemplateColumns:"60px 1fr 80px 80px 80px 90px 80px",
                gap:8, padding:"10px 16px", background:"#07090f",
                fontSize:9, color:"#1e293b", fontWeight:800, letterSpacing:1 }}>
                {["TICKER","SECTOR","VALUE","CURRENT","TARGET","DRIFT","ACTION"]
                  .map(l=><div key={l}>{l}</div>)}
              </div>
              {driftData.sort((a,b)=>Math.abs(b.drift)-Math.abs(a.drift)).map((h,i)=>{
                const urgent = Math.abs(h.drift)>=threshold;
                return (
                  <div key={h.ticker} style={{
                    display:"grid",
                    gridTemplateColumns:"60px 1fr 80px 80px 80px 90px 80px",
                    gap:8, padding:"11px 16px", fontSize:12,
                    alignItems:"center",
                    background:i%2===0?"#0d0f1a":"#07090f",
                    borderBottom:"1px solid #1a1d2e",
                    opacity:urgent?1:0.65 }}>
                    <div style={{ fontWeight:800, color:"#f1f5f9" }}>{h.ticker}</div>
                    <div style={{ fontSize:10, color:"#475569" }}>{h.sector}</div>
                    <div style={{ color:"#94a3b8" }}>{fmtK(h.value)}</div>
                    <div style={{ fontWeight:700,
                      color:urgent?"#f1f5f9":"#475569" }}>
                      {h.current.toFixed(1)}%
                    </div>
                    <div style={{ color:"#64748b" }}>{h.target.toFixed(1)}%</div>
                    <div style={{ fontWeight:800,
                      color:h.drift>0?"#f59e0b":"#06b6d4" }}>
                      {pct(h.drift)}
                    </div>
                    <div style={{ fontSize:10, fontWeight:800,
                      color:urgent?(h.drift>0?"#f59e0b":"#22c55e"):"#334155" }}>
                      {!urgent ? "✓ Hold"
                       : h.drift>0 ? "⬇ Trim"
                       : "⬆ Add"}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Threshold guide */}
            <div style={{ background:"#0d0f1a", border:"1px solid #1a1d2e",
              borderRadius:12, padding:"14px 18px" }}>
              <div style={{ fontSize:10, color:"#1e293b", fontWeight:800,
                letterSpacing:2, marginBottom:10 }}>
                WHEN TO REBALANCE — COMMON THRESHOLDS
              </div>
              {[
                ["±1–2%",  "Time-based (quarterly rebalance regardless)",  "Too frequent for most — generates tax events"],
                ["±3–5%",  "Active management style",                       "Good for concentrated portfolios with volatile holdings"],
                ["±5–10%", "Standard — current setting",                    "Industry default for long-term investors. Minimises tax events."],
                ["±10–15%","Passive / buy-and-hold style",                  "Allows natural drift; only rebalances on major divergence"],
              ].map(([range,label,note])=>(
                <div key={range} style={{ display:"flex", gap:14,
                  alignItems:"flex-start", marginBottom:10 }}>
                  <div style={{ width:60, fontSize:11, fontWeight:800,
                    color:"#f59e0b", flexShrink:0 }}>{range}</div>
                  <div>
                    <div style={{ fontSize:12, fontWeight:700,
                      color:"#94a3b8" }}>{label}</div>
                    <div style={{ fontSize:11, color:"#334155",
                      lineHeight:1.6 }}>{note}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ══ AI STRATEGY TAB ══ */}
        {tab==="ai strategy" && (
          <div>
            <div style={{ background:"#0d0f1a", border:"1px solid #1a1d2e",
              borderRadius:14, padding:24, marginBottom:16 }}>
              <div style={{ display:"flex", justifyContent:"space-between",
                alignItems:"flex-start", flexWrap:"wrap",
                gap:12, marginBottom:20 }}>
                <div>
                  <div style={{ fontSize:11, fontWeight:800,
                    color:"#f59e0b", letterSpacing:2 }}>AI REBALANCING STRATEGIST</div>
                  <div style={{ fontSize:13, color:"#1e293b", marginTop:3 }}>
                    Tax-efficient execution · Goldman Sachs–level analysis
                  </div>
                </div>
                <button onClick={getAIStrategy} disabled={aiLoading} style={{
                  background:"linear-gradient(135deg,#92400e,#f59e0b)",
                  color:"#fff", border:"none", borderRadius:10,
                  padding:"12px 24px", fontWeight:800, fontSize:13,
                  cursor:"pointer", opacity:aiLoading?0.7:1 }}>
                  {aiLoading?"Analysing…":"Generate Strategy"}
                </button>
              </div>

              {/* Snapshot */}
              <div style={{ display:"grid",
                gridTemplateColumns:"repeat(auto-fill,minmax(130px,1fr))",
                gap:8, marginBottom:20 }}>
                {[
                  { l:"Template",     v:template.label,    c:template.color },
                  { l:"Threshold",    v:`±${threshold}%`,  c:"#f59e0b" },
                  { l:"Trades",       v:orders.length,     c:orders.length?"#f97316":"#22c55e" },
                  { l:"Max Drift",    v:`${maxDrift.toFixed(1)}%`, c:maxDrift>=threshold?"#f59e0b":"#22c55e" },
                  { l:"To Sell",      v:fmtK(totalSells),  c:"#fb923c" },
                  { l:"To Buy",       v:fmtK(totalBuys),   c:"#22c55e" },
                ].map(s=>(
                  <div key={s.l} style={{ background:"#07090f",
                    borderRadius:8, padding:"8px 12px" }}>
                    <div style={{ fontSize:9, color:"#1e293b", fontWeight:700 }}>{s.l}</div>
                    <div style={{ fontSize:14, fontWeight:800,
                      color:s.c, marginTop:2 }}>{s.v}</div>
                  </div>
                ))}
              </div>

              {aiText ? (
                <div style={{ borderLeft:"3px solid #f59e0b", paddingLeft:20 }}>
                  <div style={{ fontSize:13, color:"#cbd5e1",
                    lineHeight:2, whiteSpace:"pre-wrap" }}>{aiText}</div>
                </div>
              ) : (
                <div style={{ textAlign:"center",
                  padding:"40px 0", color:"#1e293b" }}>
                  <div style={{ fontSize:40, marginBottom:12 }}>⚖️</div>
                  <div style={{ fontSize:13 }}>
                    Click "Generate Strategy" for a tax-efficient rebalancing plan —
                    urgency assessment, execution order, and the one most important
                    thing to do with your specific portfolio today.
                  </div>
                </div>
              )}
            </div>

            {/* Rebalancing rules */}
            <div style={{ background:"#0d0f1a", border:"1px solid #1a1d2e",
              borderRadius:14, padding:20 }}>
              <div style={{ fontSize:10, color:"#1e293b", fontWeight:800,
                letterSpacing:2, marginBottom:14 }}>
                THE 6 RULES OF TAX-EFFICIENT REBALANCING
              </div>
              {[
                ["Sell losses before gains. Every time.", "#f59e0b",
                  "Tax-loss harvesting turns a rebalancing 'cost' into a tax asset. Never sell a winner when a loser achieves the same drift correction."],
                ["Use new cash first.", "#f59e0b",
                  "Before selling anything, check if adding new cash to underweight positions gets you close enough. No sell = no tax event."],
                ["Don't rebalance for less than 5% drift.", "#f59e0b",
                  "Transaction costs + tax drag means minor rebalancing destroys more value than the drift it corrects. Set your threshold to at least 5%."],
                ["Rebalance in tax-advantaged accounts first.", "#f59e0b",
                  "Execute sells inside your pension or ISA first where possible. No CGT. Save your taxable account for buy-only rebalancing."],
                ["Batch rebalances — don't drip them.", "#f59e0b",
                  "Do one clean rebalance rather than 3 partial ones. Each trade has a fixed cost; batching keeps frictional drag low."],
                ["Review drift after every 10% market move — not on a fixed calendar.", "#f59e0b",
                  "Calendar-based rebalancing (monthly, quarterly) is lazy. Market-move-triggered rebalancing acts when drift is actually happening."],
              ].map(([rule,color,detail],i)=>(
                <div key={i} style={{ display:"flex", gap:12,
                  marginBottom:14, alignItems:"flex-start" }}>
                  <div style={{ width:22, height:22, borderRadius:"50%",
                    background:"#1c1204", color, fontWeight:900,
                    fontSize:10, display:"flex", flexShrink:0,
                    alignItems:"center", justifyContent:"center" }}>{i+1}</div>
                  <div>
                    <div style={{ fontSize:12, fontWeight:800,
                      color:"#f1f5f9", marginBottom:3 }}>{rule}</div>
                    <div style={{ fontSize:11, color:"#475569",
                      lineHeight:1.7 }}>{detail}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      <style>{`
        * { box-sizing:border-box }
        ::-webkit-scrollbar { width:4px; height:4px }
        ::-webkit-scrollbar-track { background:#07090f }
        ::-webkit-scrollbar-thumb { background:#1a1d2e; border-radius:2px }
        input::placeholder { color:#1e293b }
        select option { background:#0d0f1a }
        input[type=range] { cursor:pointer }
        @media (max-width: 640px) {
          .responsive-2col { grid-template-columns:1fr !important }
        }
      `}</style>
    </div>
  );
}
