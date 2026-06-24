import { useState, useMemo, useCallback, useEffect, useRef } from "react";
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, AreaChart, Area, ScatterChart,
  Scatter, Cell, ReferenceLine, RadarChart, PolarGrid,
  PolarAngleAxis, Radar, LineChart, Line, Legend
} from "recharts";

const API_KEY = "ce13daa76ae740dcb00179aeba7fe97c";
const BASE = "https://api.twelvedata.com";

// ── Sector + beta lookup (mirrors Portfolio Tracker's SECTOR_MAP) ──
// Used to derive Risk-app fields (sector, beta, region) from the
// shared Portfolio Tracker holding shape, which only has ticker/
// exchange/shares/avgCost/buyDate — not sector or beta.
const SECTOR_LOOKUP = {
  AAPL:"Technology", MSFT:"Technology", NVDA:"Technology", GOOGL:"Technology",
  META:"Technology", AMZN:"Cons. Disc.", TSLA:"Cons. Disc.",
  JPM:"Financials", BAC:"Financials", V:"Financials", MA:"Financials",
  JNJ:"Healthcare", LLY:"Healthcare", UNH:"Healthcare", PFE:"Healthcare",
  XOM:"Energy", CVX:"Energy", COST:"Cons. Staples", PG:"Cons. Staples",
  KO:"Cons. Staples", PEP:"Cons. Staples", WM:"Industrials",
  HD:"Cons. Disc.", "BRK/B":"Financials", PLD:"Real Estate",
  AMT:"Real Estate", O:"Real Estate",
  "0700":"Technology", "9988":"Cons. Disc.", "1299":"Financials",
  "0005":"Financials", "0388":"Financials", "1211":"Cons. Disc.",
  "3690":"Cons. Disc.", "0823":"Real Estate", "2318":"Financials",
  "0941":"Communication", "0001":"Conglomerate", "0016":"Real Estate",
};
const BETA_LOOKUP = {
  AAPL:1.24, MSFT:0.90, NVDA:1.95, GOOGL:1.05, META:1.30, AMZN:1.15, TSLA:2.10,
  JPM:1.12, BAC:1.30, V:0.95, MA:1.10, JNJ:0.65, LLY:0.55, UNH:0.70, PFE:0.60,
  XOM:1.10, CVX:1.15, COST:0.85, PG:0.45, KO:0.55, PEP:0.50, WM:0.75,
  HD:1.05, "BRK/B":0.85, PLD:1.05, AMT:0.90, O:0.62,
  "0700":0.92, "9988":1.35, "1299":0.78, "0005":0.85, "0388":1.00,
  "1211":1.90, "3690":1.40, "0823":0.70, "2318":0.95, "0941":0.80, "0001":0.75,
};

// ── Derive Risk-app portfolio shape from Portfolio Tracker holdings ──
// Portfolio Tracker is the canonical source (synced via shared storage
// key "portfolio:holdings"). This converts its shape — ticker, exchange,
// shares, avgCost, buyDate — into what Risk & Correlation needs:
// value (using avgCost as a stable estimate; live prices aren't fetched
// here to avoid duplicating Portfolio Tracker's price-fetch logic),
// sector, beta, and region, looked up from the tables above.
function deriveRiskPortfolio(masterHoldings) {
  return masterHoldings.map(h => ({
    ticker: h.exchange === "HK" ? h.ticker.padStart(4,"0") : h.ticker,
    name: h.ticker,
    exchange: h.exchange,
    sector: SECTOR_LOOKUP[h.ticker] || "Other",
    value: +(h.shares * h.avgCost).toFixed(0),
    weight: 0, // recalculated downstream from value
    beta: BETA_LOOKUP[h.ticker] ?? 1.0,
    region: h.exchange,
  }));
}

// ── Portfolio holdings (synced with Portfolio Tracker) ────────────
const DEFAULT_PORTFOLIO = [
  { ticker:"AAPL",  name:"Apple",         exchange:"US", sector:"Technology",    value:13750, weight:18.2, beta:1.24, region:"US" },
  { ticker:"MSFT",  name:"Microsoft",     exchange:"US", sector:"Technology",    value:12900, weight:17.1, beta:0.90, region:"US" },
  { ticker:"NVDA",  name:"NVIDIA",        exchange:"US", sector:"Technology",    value:8200,  weight:10.9, beta:1.95, region:"US" },
  { ticker:"0700",  name:"Tencent",       exchange:"HK", sector:"Technology",    value:9600,  weight:12.7, beta:0.92, region:"HK" },
  { ticker:"JNJ",   name:"J&J",           exchange:"US", sector:"Healthcare",    value:6800,  weight:9.0,  beta:0.65, region:"US" },
  { ticker:"1299",  name:"AIA Group",     exchange:"HK", sector:"Financials",    value:6200,  weight:8.2,  beta:0.78, region:"HK" },
  { ticker:"JPM",   name:"JPMorgan",      exchange:"US", sector:"Financials",    value:5500,  weight:7.3,  beta:1.12, region:"US" },
  { ticker:"CVX",   name:"Chevron",       exchange:"US", sector:"Energy",        value:4800,  weight:6.4,  beta:1.15, region:"US" },
  { ticker:"KO",    name:"Coca-Cola",     exchange:"US", sector:"Cons. Staples", value:3600,  weight:4.8,  beta:0.55, region:"US" },
  { ticker:"O",     name:"Realty Income", exchange:"US", sector:"Real Estate",   value:3950,  weight:5.2,  beta:0.62, region:"US" },
];

// ── Fallback correlation matrix (used if live calc fails / pre-load) ──
// Full NxN matrix — values 0 to 1 (higher = more correlated)
const FALLBACK_CORRELATIONS = {
  AAPL:  { AAPL:1.00, MSFT:0.82, NVDA:0.74, "0700":0.38, JNJ:0.24, "1299":0.28, JPM:0.42, CVX:0.18, KO:0.15, O:0.22 },
  MSFT:  { AAPL:0.82, MSFT:1.00, NVDA:0.68, "0700":0.35, JNJ:0.26, "1299":0.30, JPM:0.44, CVX:0.20, KO:0.18, O:0.24 },
  NVDA:  { AAPL:0.74, MSFT:0.68, NVDA:1.00, "0700":0.42, JNJ:0.18, "1299":0.22, JPM:0.38, CVX:0.14, KO:0.10, O:0.16 },
  "0700":{ AAPL:0.38, MSFT:0.35, NVDA:0.42, "0700":1.00, JNJ:0.20, "1299":0.58, JPM:0.32, CVX:0.18, KO:0.12, O:0.15 },
  JNJ:   { AAPL:0.24, MSFT:0.26, NVDA:0.18, "0700":0.20, JNJ:1.00, "1299":0.28, JPM:0.34, CVX:0.22, KO:0.45, O:0.38 },
  "1299":{ AAPL:0.28, MSFT:0.30, NVDA:0.22, "0700":0.58, JNJ:0.28, "1299":1.00, JPM:0.42, CVX:0.20, KO:0.24, O:0.32 },
  JPM:   { AAPL:0.42, MSFT:0.44, NVDA:0.38, "0700":0.32, JNJ:0.34, "1299":0.42, JPM:1.00, CVX:0.38, KO:0.28, O:0.35 },
  CVX:   { AAPL:0.18, MSFT:0.20, NVDA:0.14, "0700":0.18, JNJ:0.22, "1299":0.20, JPM:0.38, CVX:1.00, KO:0.30, O:0.28 },
  KO:    { AAPL:0.15, MSFT:0.18, NVDA:0.10, "0700":0.12, JNJ:0.45, "1299":0.24, JPM:0.28, CVX:0.30, KO:1.00, O:0.42 },
  O:     { AAPL:0.22, MSFT:0.24, NVDA:0.16, "0700":0.15, JNJ:0.38, "1299":0.32, JPM:0.35, CVX:0.28, KO:0.42, O:1.00 },
};

// ── Pearson correlation coefficient ────────────────────────────────
function pearsonCorrelation(returnsA, returnsB) {
  const n = Math.min(returnsA.length, returnsB.length);
  if (n < 5) return null;
  const a = returnsA.slice(-n), b = returnsB.slice(-n);
  const meanA = a.reduce((s,v)=>s+v,0)/n;
  const meanB = b.reduce((s,v)=>s+v,0)/n;
  let cov = 0, varA = 0, varB = 0;
  for (let i=0;i<n;i++) {
    const da = a[i]-meanA, db = b[i]-meanB;
    cov += da*db; varA += da*da; varB += db*db;
  }
  if (varA === 0 || varB === 0) return null;
  return cov / Math.sqrt(varA * varB);
}

// ── Convert price series to daily returns ──────────────────────────
function toReturns(closes) {
  const out = [];
  for (let i=1;i<closes.length;i++) {
    if (closes[i-1] > 0) out.push((closes[i]-closes[i-1])/closes[i-1]);
  }
  return out;
}

// ── Fetch historical closes for a ticker ───────────────────────────
async function fetchCloses(ticker, exchange) {
  const sym = exchange === "HK" ? `${ticker.padStart(4,"0")}:HKEX` : ticker;
  try {
    const url = `${BASE}/time_series?symbol=${sym}&interval=1day&outputsize=90&apikey=${API_KEY}`;
    const r = await fetch(url);
    const j = await r.json();
    if (j.status === "error" || !j.values) return null;
    return j.values.reverse().map(v => +v.close);
  } catch { return null; }
}

// ── Build live correlation matrix from real price history ──────────
async function buildLiveCorrelationMatrix(portfolio, onProgress) {
  const closesMap = {};
  let done = 0;
  await Promise.all(portfolio.map(async h => {
    const closes = await fetchCloses(h.ticker, h.exchange);
    closesMap[h.ticker] = closes ? toReturns(closes) : null;
    done++;
    onProgress?.(done, portfolio.length);
  }));

  const matrix = {};
  let successCount = 0, totalPairs = 0;
  portfolio.forEach(a => {
    matrix[a.ticker] = {};
    portfolio.forEach(b => {
      totalPairs++;
      if (a.ticker === b.ticker) { matrix[a.ticker][b.ticker] = 1; successCount++; return; }
      const ra = closesMap[a.ticker], rb = closesMap[b.ticker];
      if (!ra || !rb) {
        matrix[a.ticker][b.ticker] = FALLBACK_CORRELATIONS[a.ticker]?.[b.ticker] ?? 0.3;
        return;
      }
      const corr = pearsonCorrelation(ra, rb);
      if (corr == null) {
        matrix[a.ticker][b.ticker] = FALLBACK_CORRELATIONS[a.ticker]?.[b.ticker] ?? 0.3;
      } else {
        matrix[a.ticker][b.ticker] = +corr.toFixed(3);
        successCount++;
      }
    });
  });
  return { matrix, liveRatio: successCount/totalPairs };
}

// ── Correlation matrix data (simplified pairwise) ─────────────────
// Full NxN matrix — values 0 to 1 (higher = more correlated)
const CORRELATIONS = FALLBACK_CORRELATIONS;

// ── Scenario definitions ──────────────────────────────────────────
const SCENARIOS = [
  {
    id:"gfc",
    name:"2008 Financial Crisis",
    icon:"🏦",
    drop:-38,
    color:"#ef4444",
    sectorImpact: { Technology:-42, Financials:-55, Healthcare:-22, "Cons. Staples":-18, Energy:-38, "Real Estate":-48, "Cons. Disc.":-45 },
    hkMultiplier:1.15,
    duration:"17 months",
    recovery:"4 years",
    description:"Lehman collapse triggers global credit freeze. Financials and Real Estate hardest hit.",
  },
  {
    id:"covid",
    name:"COVID Crash (2020)",
    icon:"🦠",
    drop:-34,
    color:"#f97316",
    sectorImpact: { Technology:-20, Financials:-38, Healthcare:-12, "Cons. Staples":-15, Energy:-55, "Real Estate":-30, "Cons. Disc.":-35 },
    hkMultiplier:0.90,
    duration:"1 month",
    recovery:"6 months",
    description:"Fastest bear market ever. Energy crushed, Tech recovered fastest.",
  },
  {
    id:"dotcom",
    name:"Dot-Com Bust (2000–02)",
    icon:"💻",
    drop:-49,
    color:"#a855f7",
    sectorImpact: { Technology:-78, Financials:-28, Healthcare:-18, "Cons. Staples":-15, Energy:-10, "Real Estate":-8, "Cons. Disc.":-30 },
    hkMultiplier:1.05,
    duration:"30 months",
    recovery:"7 years",
    description:"Tech valuations collapse. Non-tech sectors relatively unscathed.",
  },
  {
    id:"tariff2025",
    name:"Tariff Shock (2025)",
    icon:"🌐",
    drop:-19,
    color:"#f59e0b",
    sectorImpact: { Technology:-22, Financials:-18, Healthcare:-10, "Cons. Staples":-12, Energy:-15, "Real Estate":-14, "Cons. Disc.":-25 },
    hkMultiplier:1.20,
    duration:"3 months",
    recovery:"5 months",
    description:"US-China trade war escalation. HK/China stocks hit harder than US.",
  },
  {
    id:"mild",
    name:"Mild Recession (Base Case)",
    icon:"📉",
    drop:-22,
    color:"#6366f1",
    sectorImpact: { Technology:-25, Financials:-28, Healthcare:-12, "Cons. Staples":-10, Energy:-20, "Real Estate":-22, "Cons. Disc.":-28 },
    hkMultiplier:1.10,
    duration:"8 months",
    recovery:"18 months",
    description:"Standard cyclical recession. Consumer discretionary and financials most affected.",
  },
];

// ── Colour helpers ────────────────────────────────────────────────
const corrColor = v => {
  if (v >= 0.8) return "#ef4444";
  if (v >= 0.6) return "#f97316";
  if (v >= 0.4) return "#f59e0b";
  if (v >= 0.2) return "#4ade80";
  return "#22c55e";
};
const corrBg = v => {
  if (v >= 0.8) return "#1c0505";
  if (v >= 0.6) return "#1c0900";
  if (v >= 0.4) return "#1c1204";
  if (v >= 0.2) return "#052e16";
  return "#022c16";
};

const riskColor = score => {
  if (score >= 80) return "#22c55e";
  if (score >= 60) return "#4ade80";
  if (score >= 40) return "#f59e0b";
  if (score >= 20) return "#fb923c";
  return "#ef4444";
};

const riskLabel = score => {
  if (score >= 80) return "Well Diversified";
  if (score >= 60) return "Acceptable";
  if (score >= 40) return "Moderate Risk";
  if (score >= 20) return "Concentrated";
  return "High Risk";
};

const fmt = (v, dp=1) => v == null ? "—" : Number(v).toFixed(dp);
const fmtM = v => v >= 1000 ? `$${(v/1000).toFixed(1)}k` : `$${v.toFixed(0)}`;

// ── Diversification score calculator ─────────────────────────────
function calcDiversificationScore(portfolio, corrMatrix) {
  const tickers = portfolio.map(h => h.ticker);
  const n = portfolio.length;
  const matrix = corrMatrix || CORRELATIONS;

  // 1. Number of holdings (max 20pts)
  const holdingsScore = Math.min(20, n * 2);

  // 2. Sector diversification (max 20pts)
  const sectors = [...new Set(portfolio.map(h => h.sector))];
  const sectorScore = Math.min(20, sectors.length * 4);

  // 3. Geographic diversification (max 20pts)
  const regions = [...new Set(portfolio.map(h => h.region))];
  const geoScore = regions.length >= 2 ? 20 : 8;

  // 4. Concentration risk (max 20pts) — penalise positions > 15%
  const maxWeight = Math.max(...portfolio.map(h => h.weight));
  const concScore = Math.max(0, 20 - (maxWeight - 10) * 0.8);

  // 5. Average correlation (max 20pts)
  let corrSum = 0, corrCount = 0;
  tickers.forEach((a, i) => tickers.forEach((b, j) => {
    if (i < j && matrix[a]?.[b] != null) {
      corrSum += matrix[a][b]; corrCount++;
    }
  }));
  const avgCorr = corrCount > 0 ? corrSum / corrCount : 0.5;
  const corrScore = Math.max(0, 20 - avgCorr * 25);

  const total = Math.round(holdingsScore + sectorScore + geoScore + concScore + corrScore);
  return {
    total: Math.min(100, total),
    breakdown: {
      holdings: Math.round(holdingsScore),
      sectors:  Math.round(sectorScore),
      geo:      Math.round(geoScore),
      concentration: Math.round(concScore),
      correlation: Math.round(corrScore),
    },
    avgCorr: +avgCorr.toFixed(3),
    sectors, regions, maxWeight,
  };
}

// ── Portfolio beta calculator ─────────────────────────────────────
function calcPortfolioBeta(portfolio) {
  const total = portfolio.reduce((s,h)=>s+h.value,0);
  return portfolio.reduce((s,h) => s + (h.beta * h.value / total), 0);
}

// ── Stress test calculator ────────────────────────────────────────
function stressTest(portfolio, scenario) {
  const total = portfolio.reduce((s,h)=>s+h.value,0);
  return portfolio.map(h => {
    const sectorDrop = scenario.sectorImpact[h.sector] || scenario.drop;
    const regMult    = h.region === "HK" ? scenario.hkMultiplier : 1.0;
    const betaMult   = 0.7 + (h.beta - 1) * 0.3;
    const drop       = sectorDrop * regMult * betaMult;
    const loss       = h.value * (drop / 100);
    return { ...h, drop: +drop.toFixed(1), loss: +loss.toFixed(0),
      newValue: +(h.value + loss).toFixed(0) };
  });
}

// ── Add stock modal ───────────────────────────────────────────────
function AddModal({ onSave, onClose }) {
  const [form, setForm] = useState({ ticker:"", exchange:"US", sector:"Technology", value:"", beta:"1.0" });
  const SECTORS_LIST = ["Technology","Financials","Healthcare","Cons. Staples","Energy","Real Estate","Cons. Disc.","Industrials","Communication"];
  const valid = form.ticker && +form.value > 0;
  return (
    <div style={{ position:"fixed",inset:0,background:"#000000cc",zIndex:500,
      display:"flex",alignItems:"center",justifyContent:"center",padding:16 }}
      onClick={onClose}>
      <div onClick={e=>e.stopPropagation()} style={{
        background:"#0c0e1a",border:"1px solid #1e2050",borderRadius:16,
        padding:24,width:"100%",maxWidth:380 }}>
        <div style={{ fontWeight:900,fontSize:16,color:"#f1f5f9",marginBottom:20 }}>Add Position</div>
        {[
          { l:"Ticker",    k:"ticker",   ph:"e.g. AAPL or 0823", type:"text" },
          { l:"Value ($)", k:"value",    ph:"e.g. 5000",          type:"number" },
          { l:"Beta",      k:"beta",     ph:"e.g. 1.20",          type:"number" },
        ].map(f=>(
          <div key={f.k} style={{ marginBottom:12 }}>
            <div style={{ fontSize:11,color:"#334155",fontWeight:700,marginBottom:4 }}>{f.l}</div>
            <input type={f.type} value={form[f.k]}
              onChange={e=>setForm(p=>({...p,[f.k]:e.target.value.toUpperCase()}))}
              placeholder={f.ph}
              style={{ width:"100%",background:"#060810",border:"1px solid #1e2050",
                borderRadius:8,padding:"10px 14px",color:"#e2e8f0",fontSize:13,outline:"none" }}/>
          </div>
        ))}
        <div style={{ marginBottom:12 }}>
          <div style={{ fontSize:11,color:"#334155",fontWeight:700,marginBottom:4 }}>Sector</div>
          <select value={form.sector} onChange={e=>setForm(p=>({...p,sector:e.target.value}))}
            style={{ width:"100%",background:"#060810",border:"1px solid #1e2050",
              borderRadius:8,padding:"10px 14px",color:"#94a3b8",fontSize:13,outline:"none" }}>
            {SECTORS_LIST.map(s=><option key={s} value={s}>{s}</option>)}
          </select>
        </div>
        <div style={{ marginBottom:16 }}>
          <div style={{ fontSize:11,color:"#334155",fontWeight:700,marginBottom:4 }}>Exchange</div>
          <div style={{ display:"flex",gap:8 }}>
            {["US","HK"].map(ex=>(
              <button key={ex} onClick={()=>setForm(p=>({...p,exchange:ex,region:ex}))} style={{
                flex:1,padding:"10px 0",borderRadius:8,border:"none",cursor:"pointer",
                fontWeight:800,fontSize:13,
                background:form.exchange===ex?"#312e81":"#060810",
                color:form.exchange===ex?"#fff":"#475569" }}>{ex==="US"?"🇺🇸 US":"🇭🇰 HK"}</button>
            ))}
          </div>
        </div>
        <div style={{ display:"flex",gap:8 }}>
          <button onClick={onClose} style={{ flex:1,padding:"12px 0",borderRadius:8,
            border:"1px solid #1e2050",background:"transparent",
            color:"#475569",fontWeight:700,cursor:"pointer" }}>Cancel</button>
          <button onClick={()=>valid&&onSave({...form,value:+form.value,beta:+form.beta,
            name:form.ticker,region:form.exchange,weight:0})}
            style={{ flex:2,padding:"12px 0",borderRadius:8,border:"none",
              background:valid?"linear-gradient(135deg,#312e81,#6366f1)":"#1e293b",
              color:valid?"#fff":"#475569",fontWeight:800,cursor:valid?"pointer":"not-allowed" }}>
            Add Position
          </button>
        </div>
      </div>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════
// MAIN APP
// ═══════════════════════════════════════════════════════════════
export default function App() {
  const [portfolio,    setPortfolio]    = useState([]);
  const [storageReady, setStorageReady] = useState(false);
  const [tab,          setTab]          = useState("overview");
  const [scenario,     setScenario]     = useState(SCENARIOS[4]);
  const [showAdd,      setShowAdd]      = useState(false);
  const [aiText,       setAiText]       = useState("");
  const [aiLoading,    setAiLoading]    = useState(false);
  const [hoverCell,    setHoverCell]    = useState(null);
  const [liveCorr,     setLiveCorr]     = useState(null);   // null = use fallback
  const [corrStatus,   setCorrStatus]   = useState("idle"); // idle|loading|live|error
  const [corrProgress, setCorrProgress] = useState({ done:0, total:0 });
  const [corrAsOf,     setCorrAsOf]     = useState(null);
  const [syncSource,   setSyncSource]   = useState("demo"); // "synced" | "manual" | "demo"
  const skipSave = useRef(true);

  // ── Load portfolio: prefer Portfolio Tracker's master holdings, ──
  // fall back to a manual override saved locally, then to demo data.
  useEffect(() => {
    const load = async () => {
      try {
        const manualOverride = await window.storage.get("risk:manual_override").catch(() => null);
        const isManual = manualOverride?.value === "true";

        if (!isManual) {
          const master = await window.storage.get("portfolio:holdings");
          if (master?.value) {
            const masterHoldings = JSON.parse(master.value);
            if (Array.isArray(masterHoldings) && masterHoldings.length) {
              setPortfolio(deriveRiskPortfolio(masterHoldings));
              setSyncSource("synced");
              setStorageReady(true);
              setTimeout(()=>{ skipSave.current=false; },400);
              return;
            }
          }
        }

        // Manual override mode, or no master data — use local risk:portfolio
        const r = await window.storage.get("risk:portfolio");
        if (r?.value) {
          const saved = JSON.parse(r.value);
          setPortfolio(Array.isArray(saved) && saved.length ? saved : DEFAULT_PORTFOLIO);
          setSyncSource(isManual ? "manual" : "demo");
        } else {
          setPortfolio(DEFAULT_PORTFOLIO);
          setSyncSource("demo");
        }
      } catch { setPortfolio(DEFAULT_PORTFOLIO); setSyncSource("demo"); }
      finally {
        setStorageReady(true);
        setTimeout(()=>{ skipSave.current=false; },400);
      }
    };
    load();
  }, []);

  useEffect(() => {
    if (!storageReady || skipSave.current) return;
    const t = setTimeout(async () => {
      try { await window.storage.set("risk:portfolio", JSON.stringify(portfolio)); } catch {}
    }, 400);
    return () => clearTimeout(t);
  }, [portfolio, storageReady]);

  // ── Manual override toggle ──────────────────────────────────────
  // When a user manually adds/removes a position in THIS app, we stop
  // auto-syncing from Portfolio Tracker so their edits aren't overwritten.
  const enableManualOverride = useCallback(async () => {
    try { await window.storage.set("risk:manual_override", "true"); } catch {}
    setSyncSource("manual");
  }, []);

  const reSyncFromPortfolioTracker = useCallback(async () => {
    try {
      await window.storage.set("risk:manual_override", "false");
      const master = await window.storage.get("portfolio:holdings");
      if (master?.value) {
        const masterHoldings = JSON.parse(master.value);
        if (Array.isArray(masterHoldings) && masterHoldings.length) {
          skipSave.current = true;
          setPortfolio(deriveRiskPortfolio(masterHoldings));
          setSyncSource("synced");
          setTimeout(()=>{ skipSave.current=false; },400);
        }
      }
    } catch {}
  }, []);

  // ── Fetch live correlations whenever portfolio composition changes ──
  const tickerKey = portfolio.map(h=>h.ticker).sort().join(",");

  // ── Periodically check for updates from Portfolio Tracker ──────
  // Since multiple artifacts don't share live state, re-read the
  // shared storage key every so often while in synced mode so changes
  // made in Portfolio Tracker (e.g. in another tab) eventually show up here.
  useEffect(() => {
    if (syncSource !== "synced" || !storageReady) return;
    const interval = setInterval(async () => {
      try {
        const master = await window.storage.get("portfolio:holdings");
        if (master?.value) {
          const masterHoldings = JSON.parse(master.value);
          const newKey = masterHoldings.map(h=>`${h.id}:${h.shares}:${h.avgCost}`).sort().join(",");
          const currentKey = portfolio.map(h=>h.ticker).join(","); // loose check
          if (Array.isArray(masterHoldings) && masterHoldings.length) {
            const derived = deriveRiskPortfolio(masterHoldings);
            const derivedKey = derived.map(h=>h.ticker).sort().join(",");
            if (derivedKey !== tickerKey) {
              skipSave.current = true;
              setPortfolio(derived);
              setTimeout(()=>{ skipSave.current=false; },400);
            }
          }
        }
      } catch {}
    }, 8000);
    return () => clearInterval(interval);
  }, [syncSource, storageReady, tickerKey, portfolio]);

  useEffect(() => {
    if (!portfolio.length) return;
    let cancelled = false;
    setCorrStatus("loading");
    setCorrProgress({ done:0, total:portfolio.length });
    buildLiveCorrelationMatrix(portfolio, (done,total) => {
      if (!cancelled) setCorrProgress({ done, total });
    }).then(({ matrix, liveRatio }) => {
      if (cancelled) return;
      setLiveCorr(matrix);
      setCorrStatus(liveRatio > 0.5 ? "live" : "partial");
      setCorrAsOf(new Date());
    }).catch(() => {
      if (!cancelled) setCorrStatus("error");
    });
    return () => { cancelled = true; };
  }, [tickerKey]);

  const activeCorrMatrix = liveCorr || CORRELATIONS;

  // ── Computed values ───────────────────────────────────────────
  const totalValue   = portfolio.reduce((s,h)=>s+h.value,0);
  const withWeights  = portfolio.map(h=>({...h,weight:totalValue?+(h.value/totalValue*100).toFixed(1):0}));
  const divScore     = useMemo(()=>calcDiversificationScore(withWeights,activeCorrMatrix),[withWeights,activeCorrMatrix]);
  const portBeta     = useMemo(()=>calcPortfolioBeta(withWeights),[withWeights]);
  const stressResult = useMemo(()=>stressTest(withWeights,scenario),[withWeights,scenario]);
  const stressLoss   = stressResult.reduce((s,h)=>s+h.loss,0);
  const stressPct    = totalValue>0?stressLoss/totalValue*100:0;

  // Tickers for correlation matrix
  const tickers = portfolio.map(h=>h.ticker);

  // Sector breakdown
  const sectorMap = {};
  withWeights.forEach(h=>{
    sectorMap[h.sector]=(sectorMap[h.sector]||0)+h.weight;
  });


  // Risk radar data
  const radarData = [
    { subject:"Diversification",  A:divScore.total },
    { subject:"Low Correlation",  A:Math.max(0,100-divScore.avgCorr*120) },
    { subject:"Beta Safety",      A:Math.max(0,100-(portBeta-0.5)*60) },
    { subject:"Geo Spread",       A:divScore.breakdown.geo*5 },
    { subject:"Sector Spread",    A:divScore.breakdown.sectors*5 },
    { subject:"Concentration",    A:divScore.breakdown.concentration*5 },
  ];

  // Historical simulation (simple)
  const historicalSim = SCENARIOS.map(s=>{
    const result = stressTest(withWeights,s);
    const loss = result.reduce((a,b)=>a+b.loss,0);
    return { name:s.name, loss:+loss.toFixed(0), pct:+(loss/totalValue*100).toFixed(1),
      color:s.color, icon:s.icon };
  });

  // ── AI Risk Review ────────────────────────────────────────────
  const getAIReview = useCallback(async()=>{
    setAiLoading(true); setAiText("");
    const holdings = withWeights.map(h=>`${h.ticker}(${h.weight}%,β${h.beta},${h.sector})`).join(", ");
    const sectorStr = Object.entries(sectorMap).map(([k,v])=>`${k}:${v.toFixed(0)}%`).join(", ");
    const prompt=`You are a senior portfolio risk manager (CFA/FRM level). Analyse this portfolio:

Holdings: ${holdings}
Total value: $${(totalValue/1000).toFixed(1)}k
Portfolio beta: ${portBeta.toFixed(2)}
Diversification score: ${divScore.total}/100 — ${riskLabel(divScore.total)}
Average pairwise correlation: ${divScore.avgCorr}
Sector exposure: ${sectorStr}
Geographic: US ${withWeights.filter(h=>h.region==="US").reduce((s,h)=>s+h.weight,0).toFixed(0)}% / HK ${withWeights.filter(h=>h.region==="HK").reduce((s,h)=>s+h.weight,0).toFixed(0)}%
Largest position: ${withWeights.sort((a,b)=>b.weight-a.weight)[0]?.ticker} at ${divScore.maxWeight.toFixed(1)}%
Stress test (mild recession): -$${Math.abs(stressLoss).toFixed(0)} (${stressPct.toFixed(1)}%)

Write a professional risk assessment in 6 sentences:
1. Overall portfolio risk verdict — well managed or concerning?
2. Biggest concentration risk — which position or sector dominates?
3. Correlation risk — which holdings move together in a crisis?
4. Beta assessment — how does this portfolio behave vs the market?
5. Specific action: one position to add and one to trim to improve risk profile
6. Stress test insight — which scenario is most dangerous for THIS specific portfolio?
Be direct and specific with tickers and percentages. No fluff.`;
    try {
      const res=await fetch("https://api.anthropic.com/v1/messages",{
        method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({model:"claude-sonnet-4-6",max_tokens:1000,
          messages:[{role:"user",content:prompt}]})});
      const data=await res.json();
      setAiText(data.content?.find(c=>c.type==="text")?.text||"Unavailable.");
    } catch{ setAiText("AI unavailable."); }
    setAiLoading(false);
  },[withWeights,divScore,portBeta,stressLoss,stressPct,totalValue,sectorMap]);

  const addHolding = form => {
    const newH = {...form,id:Date.now(),weight:0};
    setPortfolio(p=>[...p,newH]);
    setShowAdd(false);
    enableManualOverride();
  };
  const removeHolding = ticker => {
    setPortfolio(p=>p.filter(h=>h.ticker!==ticker));
    enableManualOverride();
  };

  const TABS = ["overview","correlation","stress test","holdings","ai risk"];

  if (!storageReady) {
    return (
      <div style={{ minHeight:"100vh", background:"#06060f",
        display:"flex", alignItems:"center", justifyContent:"center",
        fontFamily:"'Inter',-apple-system,sans-serif" }}>
        <div style={{ textAlign:"center" }}>
          <div style={{ fontSize:36, marginBottom:16 }}>🛡️</div>
          <div style={{ fontSize:14, color:"#7c3aed", fontWeight:700, letterSpacing:2 }}>
            LOADING RISK PROFILE…
          </div>
          <div style={{ fontSize:11, color:"#1e1a4e", marginTop:8 }}>
            Restoring your saved portfolio
          </div>
        </div>
      </div>
    );
  }

  return (
    <div style={{ minHeight:"100vh",background:"#06060f",
      color:"#e2e8f0",fontFamily:"'Inter',-apple-system,sans-serif" }}>

      {/* ── HEADER ── */}
      <div style={{ background:"linear-gradient(160deg,#06060f 0%,#0a0a1e 60%,#0e0e28 100%)",
        borderBottom:"1px solid #14143a",padding:"18px 20px 0" }}>
        <div style={{ maxWidth:1100,margin:"0 auto" }}>

          {/* Title row */}
          <div style={{ display:"flex",alignItems:"flex-start",
            justifyContent:"space-between",flexWrap:"wrap",gap:12,marginBottom:18 }}>
            <div>
              <div style={{ fontSize:9,letterSpacing:4,color:"#7c3aed",
                fontWeight:800,marginBottom:3 }}>RISK INTELLIGENCE</div>
              <div style={{ fontSize:22,fontWeight:900,color:"#f8fafc",
                letterSpacing:-0.5 }}>Risk & Correlation Matrix</div>
              <div style={{ fontSize:11,color:"#1e1a4e",marginTop:2 }}>
                {portfolio.length} positions · Portfolio beta {portBeta.toFixed(2)}
                {" "}·{" "}
                <span style={{
                  color: syncSource==="synced"?"#22c55e":syncSource==="manual"?"#f59e0b":"#475569",
                  fontWeight:700 }} title="Whether this app's holdings are synced from Portfolio Tracker">
                  {syncSource==="synced" ? "🔗 Synced from Portfolio Tracker"
                   : syncSource==="manual" ? "✏️ Manual (not synced)"
                   : "○ Demo data"}
                </span>
                {syncSource==="manual" && (
                  <>
                    {" "}·{" "}
                    <span style={{ color:"#475569", cursor:"pointer", textDecoration:"underline" }}
                      onClick={reSyncFromPortfolioTracker}>Re-sync</span>
                  </>
                )}
                {" "}·{" "}
                <span style={{
                  color: corrStatus==="live"?"#22c55e":corrStatus==="loading"?"#f59e0b":"#94a3b8",
                  fontWeight:700 }}>
                  {corrStatus==="loading" ? `Calculating correlations ${corrProgress.done}/${corrProgress.total}…`
                   : corrStatus==="live" ? "Live correlations (90d)"
                   : corrStatus==="partial" ? "Partial live data"
                   : "Estimated correlations"}
                </span>
                {corrStatus!=="loading" && (
                  <>
                    {" "}·{" "}
                    <span style={{ color:"#475569", cursor:"pointer", textDecoration:"underline" }}
                      onClick={() => { setLiveCorr(null); setCorrStatus("idle");
                        setTimeout(()=>buildLiveCorrelationMatrix(portfolio,(d,t)=>setCorrProgress({done:d,total:t}))
                          .then(({matrix,liveRatio})=>{ setLiveCorr(matrix); setCorrStatus(liveRatio>0.5?"live":"partial"); setCorrAsOf(new Date()); }),50); }}>
                      Refresh
                    </span>
                  </>
                )}
              </div>
            </div>

            {/* Key risk metrics */}
            <div style={{ display:"flex",gap:10,flexWrap:"wrap" }}>
              {[
                { l:"DIV SCORE",  v:divScore.total,           unit:"/100",  c:riskColor(divScore.total),   sub:riskLabel(divScore.total) },
                { l:"PORT BETA",  v:portBeta.toFixed(2),      unit:"β",     c:portBeta>1.3?"#ef4444":portBeta>1?"#f59e0b":"#22c55e", sub:portBeta>1.3?"Aggressive":portBeta>1?"Moderate":"Defensive" },
                { l:"AVG CORR",   v:fmt(divScore.avgCorr,2),  unit:"",      c:divScore.avgCorr>0.5?"#ef4444":divScore.avgCorr>0.35?"#f59e0b":"#22c55e", sub:divScore.avgCorr>0.5?"High":"Low" },
                { l:"MAX WEIGHT", v:fmt(divScore.maxWeight,1),unit:"%",     c:divScore.maxWeight>25?"#ef4444":divScore.maxWeight>15?"#f59e0b":"#22c55e", sub:divScore.maxWeight>25?"Concentrated":"Balanced" },
              ].map(s=>(
                <div key={s.l} style={{ background:"#0a0a1e",border:`1px solid ${s.c}22`,
                  borderRadius:10,padding:"10px 16px",textAlign:"center",minWidth:100 }}>
                  <div style={{ fontSize:9,color:"#1e1a4e",fontWeight:800,
                    letterSpacing:1 }}>{s.l}</div>
                  <div style={{ fontSize:22,fontWeight:900,color:s.c,lineHeight:1,margin:"3px 0" }}>
                    {s.v}<span style={{ fontSize:13 }}>{s.unit}</span>
                  </div>
                  <div style={{ fontSize:9,color:s.c,fontWeight:700 }}>{s.sub}</div>
                </div>
              ))}
            </div>
          </div>

          {/* Tabs + Add */}
          <div style={{ display:"flex",justifyContent:"space-between",
            alignItems:"center",flexWrap:"wrap",gap:8 }}>
            <div style={{ display:"flex",gap:2,overflowX:"auto",
              maxWidth:"100%",WebkitOverflowScrolling:"touch" }}>
              {TABS.map(t=>(
                <button key={t} onClick={()=>setTab(t)} style={{
                  padding:"10px 14px",borderRadius:"8px 8px 0 0",border:"none",
                  cursor:"pointer",fontWeight:700,fontSize:11,flexShrink:0,
                  letterSpacing:0.3,textTransform:"capitalize",whiteSpace:"nowrap",
                  background:tab===t?"#0a0a1e":"transparent",
                  color:tab===t?"#a78bfa":"#1e1a4e",
                  borderBottom:tab===t?"2px solid #7c3aed":"2px solid transparent",
                  transition:"all 0.2s" }}>{t}</button>
              ))}
            </div>
            <button onClick={()=>setShowAdd(true)} style={{
              background:"linear-gradient(135deg,#4c1d95,#7c3aed)",
              color:"#fff",border:"none",borderRadius:8,
              padding:"8px 18px",fontWeight:800,fontSize:12,
              cursor:"pointer",marginBottom:2 }}>+ Add Position</button>
          </div>
        </div>
      </div>

      {/* ── BODY ── */}
      <div style={{ maxWidth:1100,margin:"0 auto",padding:"20px 16px" }}>

        {/* ══ OVERVIEW ══ */}
        {tab==="overview" && (
          <div>
            <div className="responsive-2col" style={{ display:"grid",gridTemplateColumns:"1fr 1fr",gap:14,marginBottom:14 }}>

              {/* Risk Radar */}
              <div style={{ background:"#0a0a1e",border:"1px solid #14143a",
                borderRadius:14,padding:16 }}>
                <div style={{ fontSize:10,color:"#1e1a4e",fontWeight:800,
                  letterSpacing:2,marginBottom:8 }}>RISK PROFILE RADAR</div>
                <ResponsiveContainer width="100%" height={240}>
                  <RadarChart data={radarData}>
                    <PolarGrid stroke="#1e1a4e" />
                    <PolarAngleAxis dataKey="subject"
                      tick={{ fill:"#334155",fontSize:10 }} />
                    <Radar dataKey="A" stroke="#7c3aed" fill="#7c3aed" fillOpacity={0.3}
                      strokeWidth={2} />
                  </RadarChart>
                </ResponsiveContainer>
              </div>

              {/* Diversification breakdown */}
              <div style={{ background:"#0a0a1e",border:"1px solid #14143a",
                borderRadius:14,padding:16 }}>
                <div style={{ fontSize:10,color:"#1e1a4e",fontWeight:800,
                  letterSpacing:2,marginBottom:14 }}>DIVERSIFICATION SCORE BREAKDOWN</div>
                <div style={{ textAlign:"center",marginBottom:16 }}>
                  <div style={{ fontSize:52,fontWeight:900,
                    color:riskColor(divScore.total),lineHeight:1 }}>{divScore.total}</div>
                  <div style={{ fontSize:13,fontWeight:800,
                    color:riskColor(divScore.total),letterSpacing:1 }}>
                    {riskLabel(divScore.total)}
                  </div>
                </div>
                {[
                  { l:"Number of Holdings",  v:divScore.breakdown.holdings,  max:20, note:`${portfolio.length} positions` },
                  { l:"Sector Spread",        v:divScore.breakdown.sectors,   max:20, note:`${divScore.sectors.length} sectors` },
                  { l:"Geographic Spread",   v:divScore.breakdown.geo,       max:20, note:`${divScore.regions.length} regions` },
                  { l:"Concentration",        v:divScore.breakdown.concentration, max:20, note:`Max ${divScore.maxWeight.toFixed(1)}%` },
                  { l:"Low Correlation",      v:divScore.breakdown.correlation, max:20, note:`Avg ${divScore.avgCorr}` },
                ].map(row=>(
                  <div key={row.l} style={{ marginBottom:10 }}>
                    <div style={{ display:"flex",justifyContent:"space-between",
                      fontSize:11,marginBottom:4 }}>
                      <span style={{ color:"#64748b" }}>{row.l}</span>
                      <span style={{ color:"#a78bfa",fontWeight:700 }}>
                        {row.v}/{row.max}
                        <span style={{ color:"#334155",marginLeft:6 }}>{row.note}</span>
                      </span>
                    </div>
                    <div style={{ height:6,background:"#14143a",borderRadius:3,overflow:"hidden" }}>
                      <div style={{ width:`${(row.v/row.max)*100}%`,height:"100%",
                        borderRadius:3,
                        background:row.v/row.max>0.7?"#22c55e":row.v/row.max>0.4?"#f59e0b":"#ef4444" }} />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Scenario comparison bar */}
            <div style={{ background:"#0a0a1e",border:"1px solid #14143a",
              borderRadius:14,padding:16,marginBottom:14 }}>
              <div style={{ fontSize:10,color:"#1e1a4e",fontWeight:800,
                letterSpacing:2,marginBottom:12 }}>STRESS TEST — ALL SCENARIOS</div>
              <ResponsiveContainer width="100%" height={200}>
                <BarChart data={historicalSim} margin={{left:0,right:10,top:4,bottom:0}}>
                  <CartesianGrid strokeDasharray="2 4" stroke="#14143a" />
                  <XAxis dataKey="icon" tick={{fill:"#334155",fontSize:14}} tickLine={false} />
                  <YAxis tick={{fill:"#1e1a4e",fontSize:10}} tickLine={false}
                    width={70} tickFormatter={v=>`-$${Math.abs(v/1000).toFixed(0)}k`} />
                  <Tooltip contentStyle={{background:"#0a0a1e",border:"1px solid #14143a",
                    borderRadius:8,fontSize:12}}
                    formatter={(v,n,p)=>[`-$${Math.abs(v).toFixed(0)} (${Math.abs(p.payload.pct)}%)`,p.payload.name]} />
                  <Bar dataKey="loss" radius={[4,4,0,0]}>
                    {historicalSim.map((s,i)=>(
                      <Cell key={i} fill={s.color} opacity={0.85} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>

            {/* Sector weight chart */}
            <div style={{ background:"#0a0a1e",border:"1px solid #14143a",
              borderRadius:14,padding:16 }}>
              <div style={{ fontSize:10,color:"#1e1a4e",fontWeight:800,
                letterSpacing:2,marginBottom:12 }}>SECTOR CONCENTRATION</div>
              <ResponsiveContainer width="100%" height={160}>
                <BarChart layout="vertical"
                  data={Object.entries(sectorMap).sort((a,b)=>b[1]-a[1])
                    .map(([name,weight])=>({name,weight:+weight.toFixed(1)}))}
                  margin={{left:100,right:40,top:4,bottom:4}}>
                  <XAxis type="number" tick={{fill:"#1e1a4e",fontSize:9}} tickLine={false}
                    tickFormatter={v=>`${v}%`} domain={[0,60]} />
                  <YAxis dataKey="name" type="category"
                    tick={{fill:"#64748b",fontSize:11}} tickLine={false} width={90} />
                  <Tooltip contentStyle={{background:"#0a0a1e",border:"1px solid #14143a",
                    borderRadius:8,fontSize:11}}
                    formatter={v=>[`${v}%`,"Weight"]} />
                  <ReferenceLine x={25} stroke="#f59e0b" strokeDasharray="4 3"
                    label={{value:"25% limit",fill:"#f59e0b",fontSize:9}} />
                  <Bar dataKey="weight" radius={[0,4,4,0]}>
                    {Object.entries(sectorMap).sort((a,b)=>b[1]-a[1]).map(([_,w],i)=>(
                      <Cell key={i} fill={w>30?"#ef4444":w>20?"#f59e0b":"#6366f1"} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        )}

        {/* ══ CORRELATION MATRIX ══ */}
        {tab==="correlation" && (
          <div>
            <div style={{ display:"flex", justifyContent:"space-between",
              alignItems:"flex-start", flexWrap:"wrap", gap:10, marginBottom:14 }}>
              <div style={{ fontSize:11,color:"#334155",lineHeight:1.8, flex:1 }}>
                This matrix shows how closely each pair of stocks moves together.
                <span style={{ color:"#ef4444",fontWeight:700 }}> Red = highly correlated (dangerous)</span> ·
                <span style={{ color:"#22c55e",fontWeight:700 }}> Green = low correlation (diversifying)</span>
              </div>
              <div style={{
                background: corrStatus==="live"?"#052e16":corrStatus==="loading"?"#1c1204":corrStatus==="partial"?"#1c1204":"#1c0505",
                border:`1px solid ${corrStatus==="live"?"#22c55e33":corrStatus==="loading"?"#f59e0b33":"#ef444433"}`,
                borderRadius:8, padding:"6px 12px", whiteSpace:"nowrap", flexShrink:0 }}>
                <span style={{ fontSize:10, fontWeight:800,
                  color:corrStatus==="live"?"#22c55e":corrStatus==="loading"?"#f59e0b":corrStatus==="partial"?"#f59e0b":"#ef4444" }}>
                  {corrStatus==="loading" ? `⏳ Calculating ${corrProgress.done}/${corrProgress.total}…`
                   : corrStatus==="live" ? "● LIVE — 90 day price history"
                   : corrStatus==="partial" ? "◐ PARTIAL — some live, some estimated"
                   : "○ ESTIMATED — using fallback data"}
                </span>
                {corrAsOf && corrStatus!=="loading" && (
                  <div style={{ fontSize:9, color:"#475569", marginTop:2 }}>
                    As of {corrAsOf.toLocaleTimeString()}
                  </div>
                )}
              </div>
            </div>

            {/* Correlation heatmap */}
            <div style={{ background:"#0a0a1e",border:"1px solid #14143a",
              borderRadius:14,padding:16,marginBottom:16,overflowX:"auto",
              WebkitOverflowScrolling:"touch" }}>
              <div style={{ display:"flex", justifyContent:"space-between",
                alignItems:"center", marginBottom:14, flexWrap:"wrap", gap:6 }}>
                <div style={{ fontSize:10,color:"#1e1a4e",fontWeight:800,
                  letterSpacing:2 }}>PAIRWISE CORRELATION HEATMAP</div>
                <div className="mobile-only-hint" style={{ fontSize:9, color:"#475569" }}>
                  ← Swipe to see all stocks →
                </div>
              </div>
              <table style={{ borderCollapse:"collapse",fontSize:11 }}>
                <thead>
                  <tr>
                    <th style={{ padding:"6px 10px",color:"#1e1a4e",fontSize:10,
                      position:"sticky", left:0, background:"#0a0a1e", zIndex:2 }}></th>
                    {tickers.map(t=>(
                      <th key={t} style={{ padding:"6px 8px",color:"#64748b",
                        fontWeight:800,fontSize:11,textAlign:"center" }}>{t}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {tickers.map((rowT,ri)=>(
                    <tr key={rowT}>
                      <td style={{ padding:"6px 10px",fontWeight:800,
                        color:"#94a3b8",fontSize:11,whiteSpace:"nowrap",
                        position:"sticky", left:0, background:"#0a0a1e", zIndex:1 }}>{rowT}</td>
                      {tickers.map((colT,ci)=>{
                        const val = activeCorrMatrix[rowT]?.[colT] ?? activeCorrMatrix[colT]?.[rowT] ?? 0;
                        const isDiag = ri===ci;
                        const isHover = hoverCell &&
                          (hoverCell[0]===ri||hoverCell[1]===ri) &&
                          (hoverCell[0]===ci||hoverCell[1]===ci);
                        return (
                          <td key={colT}
                            onMouseEnter={()=>setHoverCell([ri,ci])}
                            onMouseLeave={()=>setHoverCell(null)}
                            style={{
                              padding:"8px 10px",textAlign:"center",
                              fontWeight:isDiag?900:700,
                              fontSize:isDiag?13:12,
                              background: isDiag?"#1e1a4e":corrBg(val),
                              color: isDiag?"#a78bfa":corrColor(val),
                              border:`1px solid ${isHover?"#7c3aed":"#14143a"}`,
                              borderRadius:4,cursor:"default",
                              opacity:isHover?1:isDiag?1:0.9,
                              transition:"all 0.15s" }}>
                            {isDiag?"—":val.toFixed(2)}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Correlation legend */}
            <div style={{ display:"flex",gap:10,flexWrap:"wrap",marginBottom:16 }}>
              {[
                ["#22c55e","< 0.2","Excellent diversifier"],
                ["#4ade80","0.2–0.4","Good diversifier"],
                ["#f59e0b","0.4–0.6","Moderate"],
                ["#f97316","0.6–0.8","High correlation"],
                ["#ef4444","> 0.8","Dangerous overlap"],
              ].map(([c,r,l])=>(
                <div key={r} style={{ display:"flex",alignItems:"center",gap:6,
                  background:corrBg(+r.replace(/[<>]/g,"")||0.1),
                  border:`1px solid ${c}33`,borderRadius:6,padding:"4px 10px" }}>
                  <div style={{ width:8,height:8,borderRadius:2,background:c }} />
                  <span style={{ fontSize:10,color:c,fontWeight:700 }}>{r}</span>
                  <span style={{ fontSize:10,color:"#334155" }}>{l}</span>
                </div>
              ))}
            </div>

            {/* Top correlated pairs */}
            <div style={{ background:"#0a0a1e",border:"1px solid #14143a",
              borderRadius:14,padding:16 }}>
              <div style={{ fontSize:10,color:"#1e1a4e",fontWeight:800,
                letterSpacing:2,marginBottom:12 }}>HIGHEST RISK PAIRS (most correlated)</div>
              {(() => {
                const pairs = [];
                tickers.forEach((a,i)=>tickers.forEach((b,j)=>{
                  if(i<j) pairs.push({ a,b,corr:activeCorrMatrix[a]?.[b]??activeCorrMatrix[b]?.[a]??0 });
                }));
                return pairs.sort((x,y)=>y.corr-x.corr).slice(0,6).map(p=>(
                  <div key={`${p.a}-${p.b}`} style={{ display:"flex",alignItems:"center",
                    gap:12,marginBottom:10 }}>
                    <div style={{ display:"flex",gap:6,minWidth:140 }}>
                      <span style={{ fontWeight:800,color:"#f1f5f9",fontSize:12 }}>{p.a}</span>
                      <span style={{ color:"#334155" }}>↔</span>
                      <span style={{ fontWeight:800,color:"#f1f5f9",fontSize:12 }}>{p.b}</span>
                    </div>
                    <div style={{ flex:1,height:8,background:"#14143a",
                      borderRadius:4,overflow:"hidden" }}>
                      <div style={{ width:`${p.corr*100}%`,height:"100%",
                        borderRadius:4,background:corrColor(p.corr) }} />
                    </div>
                    <div style={{ width:40,fontSize:12,fontWeight:800,
                      color:corrColor(p.corr),textAlign:"right" }}>{p.corr.toFixed(2)}</div>
                    <div style={{ fontSize:10,width:80,
                      color:p.corr>0.7?"#ef4444":p.corr>0.5?"#f59e0b":"#22c55e" }}>
                      {p.corr>0.7?"⚠️ Overlap":p.corr>0.5?"Watch":"✓ Safe"}
                    </div>
                  </div>
                ));
              })()}
            </div>
          </div>
        )}

        {/* ══ STRESS TEST ══ */}
        {tab==="stress test" && (
          <div>
            {/* Scenario selector */}
            <div style={{ display:"grid",
              gridTemplateColumns:"repeat(auto-fill,minmax(180px,1fr))",
              gap:8,marginBottom:16 }}>
              {SCENARIOS.map(s=>(
                <div key={s.id} onClick={()=>setScenario(s)}
                  style={{ background:scenario.id===s.id?s.color+"22":"#0a0a1e",
                    border:`1px solid ${scenario.id===s.id?s.color:"#14143a"}`,
                    borderRadius:10,padding:"12px 14px",cursor:"pointer",
                    transition:"all 0.2s" }}>
                  <div style={{ fontSize:20,marginBottom:4 }}>{s.icon}</div>
                  <div style={{ fontSize:12,fontWeight:800,
                    color:scenario.id===s.id?s.color:"#94a3b8" }}>{s.name}</div>
                  <div style={{ fontSize:10,color:"#334155",marginTop:2 }}>
                    Market drop: {s.drop}%
                  </div>
                </div>
              ))}
            </div>

            {/* Scenario detail */}
            <div style={{ background:scenario.color+"11",
              border:`1px solid ${scenario.color}33`,
              borderRadius:14,padding:20,marginBottom:16 }}>
              <div style={{ display:"flex",gap:20,
                alignItems:"flex-start",flexWrap:"wrap" }}>
                <div style={{ flex:1 }}>
                  <div style={{ fontSize:11,color:scenario.color,
                    fontWeight:800,letterSpacing:2,marginBottom:4 }}>
                    {scenario.icon} {scenario.name.toUpperCase()}
                  </div>
                  <div style={{ fontSize:13,color:"#94a3b8",
                    lineHeight:1.7 }}>{scenario.description}</div>
                  <div style={{ display:"flex",gap:20,marginTop:10,fontSize:11 }}>
                    <span><span style={{ color:"#334155" }}>Market drop:</span>{" "}
                      <span style={{ color:scenario.color,fontWeight:800 }}>{scenario.drop}%</span></span>
                    <span><span style={{ color:"#334155" }}>Duration:</span>{" "}
                      <span style={{ color:"#94a3b8" }}>{scenario.duration}</span></span>
                    <span><span style={{ color:"#334155" }}>Recovery:</span>{" "}
                      <span style={{ color:"#22c55e" }}>{scenario.recovery}</span></span>
                  </div>
                </div>
                <div style={{ textAlign:"right" }}>
                  <div style={{ fontSize:9,color:"#1e1a4e",fontWeight:700 }}>YOUR PORTFOLIO LOSS</div>
                  <div style={{ fontSize:40,fontWeight:900,color:scenario.color,
                    lineHeight:1 }}>-${Math.abs(stressLoss).toFixed(0)}</div>
                  <div style={{ fontSize:16,fontWeight:800,
                    color:scenario.color }}>{stressPct.toFixed(1)}% of portfolio</div>
                  <div style={{ fontSize:11,color:"#334155",marginTop:4 }}>
                    Remaining: ${(totalValue+stressLoss).toFixed(0)}
                  </div>
                </div>
              </div>
            </div>

            {/* Per-stock stress table */}
            <div style={{ background:"#0a0a1e",border:"1px solid #14143a",
              borderRadius:14,overflow:"hidden",marginBottom:14 }}>
              <div style={{ padding:"10px 16px",background:"#06060f",
                display:"grid",
                gridTemplateColumns:"80px 1fr 80px 80px 80px 80px",
                gap:8,fontSize:9,color:"#1e1a4e",fontWeight:800,letterSpacing:1 }}>
                {["TICKER","SECTOR","WEIGHT","BETA","SCENARIO DROP","LOSS ($)"].map(l=>(
                  <div key={l}>{l}</div>
                ))}
              </div>
              {stressResult.sort((a,b)=>a.drop-b.drop).map((h,i)=>(
                <div key={h.ticker} style={{
                  display:"grid",
                  gridTemplateColumns:"80px 1fr 80px 80px 80px 80px",
                  gap:8,padding:"11px 16px",alignItems:"center",
                  background:i%2===0?"#0a0a1e":"#06060f",
                  borderBottom:"1px solid #14143a",fontSize:12 }}>
                  <div style={{ fontWeight:800,color:"#f1f5f9" }}>{h.ticker}</div>
                  <div style={{ color:"#475569",fontSize:11 }}>{h.sector}</div>
                  <div style={{ color:"#64748b" }}>{h.weight}%</div>
                  <div style={{ color:h.beta>1.3?"#ef4444":h.beta>1?"#f59e0b":"#22c55e",
                    fontWeight:700 }}>{h.beta.toFixed(2)}β</div>
                  <div style={{ fontWeight:800,
                    color:h.drop<-35?"#ef4444":h.drop<-20?"#f97316":"#f59e0b" }}>
                    {h.drop.toFixed(1)}%
                  </div>
                  <div style={{ fontWeight:800,color:"#ef4444" }}>
                    -${Math.abs(h.loss).toFixed(0)}
                  </div>
                </div>
              ))}
              {/* Totals */}
              <div style={{ display:"grid",
                gridTemplateColumns:"80px 1fr 80px 80px 80px 80px",
                gap:8,padding:"12px 16px",
                background:"#14143a",fontSize:12 }}>
                <div style={{ fontWeight:800,color:"#a78bfa",
                  gridColumn:"1/5" }}>TOTAL</div>
                <div></div>
                <div style={{ fontWeight:900,color:scenario.color,fontSize:13 }}>
                  -${Math.abs(stressLoss).toFixed(0)}
                </div>
              </div>
            </div>

            {/* Recovery projection */}
            <div style={{ background:"#0a0a1e",border:"1px solid #14143a",
              borderRadius:14,padding:16 }}>
              <div style={{ fontSize:10,color:"#1e1a4e",fontWeight:800,
                letterSpacing:2,marginBottom:12 }}>RECOVERY PROJECTION (8% annual return)</div>
              <ResponsiveContainer width="100%" height={180}>
                <AreaChart
                  data={Array.from({length:8},(_,i)=>({
                    year:`Y${i}`,
                    value:+(((totalValue+stressLoss)*Math.pow(1.08,i))).toFixed(0),
                    original:totalValue,
                  }))}
                  margin={{left:0,right:10,top:4,bottom:0}}>
                  <CartesianGrid strokeDasharray="2 4" stroke="#14143a" />
                  <XAxis dataKey="year" tick={{fill:"#1e1a4e",fontSize:10}} tickLine={false} />
                  <YAxis tick={{fill:"#1e1a4e",fontSize:9}} tickLine={false} width={65}
                    tickFormatter={v=>`$${(v/1000).toFixed(0)}k`} />
                  <Tooltip contentStyle={{background:"#0a0a1e",border:"1px solid #14143a",
                    borderRadius:8,fontSize:11}}
                    formatter={v=>[`$${v.toFixed(0)}`,"Portfolio Value"]} />
                  <ReferenceLine y={totalValue} stroke="#22c55e" strokeDasharray="5 3"
                    label={{value:"Original",fill:"#22c55e",fontSize:9}} />
                  <Area type="monotone" dataKey="value" stroke={scenario.color}
                    fill={scenario.color+"22"} strokeWidth={2} dot={false}
                    name="Recovery Path" />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>
        )}

        {/* ══ HOLDINGS ══ */}
        {tab==="holdings" && (
          <div>
            <div style={{ background:"#0a0a1e",border:"1px solid #14143a",
              borderRadius:14,overflow:"hidden",marginBottom:14 }}>
              <div style={{ padding:"10px 16px",background:"#06060f",
                display:"grid",
                gridTemplateColumns:"80px 1fr 80px 80px 70px 70px 80px",
                gap:8,fontSize:9,color:"#1e1a4e",fontWeight:800,letterSpacing:1 }}>
                {["TICKER","SECTOR","VALUE","WEIGHT","BETA","REGION",""].map(l=>(
                  <div key={l+Math.random()}>{l}</div>
                ))}
              </div>
              {withWeights.sort((a,b)=>b.weight-a.weight).map((h,i)=>(
                <div key={h.ticker} style={{
                  display:"grid",
                  gridTemplateColumns:"80px 1fr 80px 80px 70px 70px 80px",
                  gap:8,padding:"11px 16px",alignItems:"center",
                  background:i%2===0?"#0a0a1e":"#06060f",
                  borderBottom:"1px solid #14143a",fontSize:12 }}>
                  <div style={{ fontWeight:800,color:"#f1f5f9" }}>{h.ticker}</div>
                  <div style={{ color:"#475569",fontSize:11 }}>{h.sector}</div>
                  <div style={{ color:"#94a3b8" }}>${h.value.toFixed(0)}</div>
                  <div>
                    <span style={{ fontWeight:800,
                      color:h.weight>25?"#ef4444":h.weight>15?"#f59e0b":"#22c55e" }}>
                      {h.weight}%
                    </span>
                    {h.weight>25&&<span style={{ fontSize:9,color:"#ef4444",marginLeft:4 }}>⚠️</span>}
                  </div>
                  <div style={{ fontWeight:700,
                    color:h.beta>1.3?"#ef4444":h.beta>1?"#f59e0b":"#22c55e" }}>
                    {h.beta.toFixed(2)}β
                  </div>
                  <div style={{ fontSize:11,
                    color:h.region==="HK"?"#ef4444":"#3b82f6" }}>{h.region}</div>
                  <button onClick={()=>removeHolding(h.ticker)} style={{
                    background:"#1c0505",border:"none",borderRadius:4,
                    color:"#ef4444",fontSize:11,padding:"4px 8px",
                    cursor:"pointer",fontWeight:700 }}>Remove</button>
                </div>
              ))}
            </div>

            {/* Beta breakdown */}
            <div style={{ background:"#0a0a1e",border:"1px solid #14143a",
              borderRadius:14,padding:16,marginBottom:14 }}>
              <div style={{ fontSize:10,color:"#1e1a4e",fontWeight:800,
                letterSpacing:2,marginBottom:12 }}>BETA ANALYSIS — MARKET SENSITIVITY</div>
              <div style={{ display:"flex",flexDirection:"column",gap:8 }}>
                {withWeights.sort((a,b)=>b.beta-a.beta).map(h=>(
                  <div key={h.ticker} style={{ display:"flex",alignItems:"center",gap:10 }}>
                    <div style={{ width:50,fontSize:12,fontWeight:700,color:"#94a3b8" }}>
                      {h.ticker}
                    </div>
                    <div style={{ flex:1,height:8,background:"#14143a",
                      borderRadius:4,overflow:"hidden",position:"relative" }}>
                      <div style={{ position:"absolute",left:"50%",top:0,
                        width:1,height:"100%",background:"#334155",zIndex:1 }} />
                      <div style={{ width:`${Math.min(h.beta/2*100,100)}%`,
                        height:"100%",borderRadius:4,
                        background:h.beta>1.3?"#ef4444":h.beta>1?"#f59e0b":"#22c55e" }} />
                    </div>
                    <div style={{ width:50,fontSize:12,fontWeight:800,
                      color:h.beta>1.3?"#ef4444":h.beta>1?"#f59e0b":"#22c55e",
                      textAlign:"right" }}>{h.beta.toFixed(2)}β</div>
                  </div>
                ))}
              </div>
              <div style={{ marginTop:12,padding:"10px 14px",background:"#06060f",
                borderRadius:8,display:"flex",justifyContent:"space-between" }}>
                <span style={{ fontSize:12,color:"#64748b" }}>Portfolio Beta</span>
                <span style={{ fontSize:14,fontWeight:900,
                  color:portBeta>1.3?"#ef4444":portBeta>1?"#f59e0b":"#22c55e" }}>
                  {portBeta.toFixed(3)}β
                </span>
              </div>
              <div style={{ fontSize:11,color:"#334155",marginTop:8 }}>
                β &lt; 0.8 = Defensive · β 0.8–1.2 = Market-like · β &gt; 1.3 = Aggressive
              </div>
            </div>
          </div>
        )}

        {/* ══ AI RISK ══ */}
        {tab==="ai risk" && (
          <div>
            <div style={{ background:"#0a0a1e",border:"1px solid #14143a",
              borderRadius:14,padding:24,marginBottom:14 }}>
              <div style={{ display:"flex",justifyContent:"space-between",
                alignItems:"flex-start",flexWrap:"wrap",gap:12,marginBottom:20 }}>
                <div>
                  <div style={{ fontSize:11,fontWeight:800,color:"#7c3aed",
                    letterSpacing:2 }}>AI RISK MANAGER</div>
                  <div style={{ fontSize:13,color:"#1e1a4e",marginTop:3 }}>
                    CFA/FRM-level portfolio risk assessment
                  </div>
                </div>
                <button onClick={getAIReview} disabled={aiLoading} style={{
                  background:"linear-gradient(135deg,#4c1d95,#7c3aed)",color:"#fff",
                  border:"none",borderRadius:10,padding:"12px 24px",
                  fontWeight:800,fontSize:13,cursor:"pointer",
                  opacity:aiLoading?0.7:1 }}>
                  {aiLoading?"Analysing…":"Run Risk Assessment"}
                </button>
              </div>

              {/* Risk snapshot */}
              <div style={{ display:"grid",gridTemplateColumns:"repeat(3,1fr)",
                gap:8,marginBottom:20 }}>
                {[
                  { l:"Div Score",    v:`${divScore.total}/100`,         c:riskColor(divScore.total) },
                  { l:"Portfolio β",  v:`${portBeta.toFixed(2)}β`,       c:portBeta>1.3?"#ef4444":"#22c55e" },
                  { l:"Avg Corr",     v:divScore.avgCorr,                c:divScore.avgCorr>0.5?"#ef4444":"#22c55e" },
                  { l:"Sectors",      v:divScore.sectors.length,         c:"#a78bfa" },
                  { l:"Mild Recession",v:`-${Math.abs(stressPct).toFixed(1)}%`, c:"#f59e0b" },
                  { l:"Max Weight",   v:`${divScore.maxWeight.toFixed(1)}%`, c:divScore.maxWeight>25?"#ef4444":"#22c55e" },
                ].map(s=>(
                  <div key={s.l} style={{ background:"#06060f",borderRadius:8,padding:"10px 14px" }}>
                    <div style={{ fontSize:9,color:"#1e1a4e",fontWeight:700 }}>{s.l}</div>
                    <div style={{ fontSize:16,fontWeight:800,color:s.c,marginTop:2 }}>{s.v}</div>
                  </div>
                ))}
              </div>

              {aiText ? (
                <div style={{ borderLeft:"3px solid #7c3aed",paddingLeft:20 }}>
                  <div style={{ fontSize:13,color:"#cbd5e1",
                    lineHeight:2,whiteSpace:"pre-wrap" }}>{aiText}</div>
                </div>
              ) : (
                <div style={{ textAlign:"center",padding:"40px 0",color:"#1e1a4e" }}>
                  <div style={{ fontSize:40,marginBottom:12 }}>🛡️</div>
                  <div style={{ fontSize:13 }}>
                    Click "Run Risk Assessment" for a professional FRM-level portfolio risk review —
                    concentration issues, correlation risks, and specific actions to improve your risk profile.
                  </div>
                </div>
              )}
            </div>

            {/* Risk rules */}
            <div style={{ background:"#0a0a1e",border:"1px solid #14143a",
              borderRadius:14,padding:20 }}>
              <div style={{ fontSize:10,color:"#1e1a4e",fontWeight:800,
                letterSpacing:2,marginBottom:14 }}>THE 7 RULES OF PORTFOLIO RISK MANAGEMENT</div>
              {[
                ["Never let one stock exceed 15% of portfolio — 25% is the danger zone.", "#7c3aed"],
                ["Correlation > 0.7 between two positions = you effectively own one stock.", "#a78bfa"],
                ["Portfolio beta > 1.3 = you're taking on more risk than the market gives you for free.", "#6366f1"],
                ["Minimum 3 uncorrelated asset classes: equities, bonds/REITs, commodities/gold.", "#818cf8"],
                ["Rebalance when any sector exceeds 35% — tech concentration is the most common mistake.", "#f59e0b"],
                ["US + HK split adds genuine diversification — different cycles, currencies, regulators.", "#22c55e"],
                ["Stress test quarterly. A 30% crash on a concentrated tech portfolio feels very different than on a diversified one.", "#94a3b8"],
              ].map(([rule,color],i)=>(
                <div key={i} style={{ display:"flex",gap:12,marginBottom:12,alignItems:"flex-start" }}>
                  <div style={{ width:22,height:22,borderRadius:"50%",background:"#14143a",
                    color,fontWeight:900,fontSize:10,display:"flex",flexShrink:0,
                    alignItems:"center",justifyContent:"center" }}>{i+1}</div>
                  <div style={{ fontSize:12,color:"#64748b",lineHeight:1.7 }}>{rule}</div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {showAdd && <AddModal onSave={addHolding} onClose={()=>setShowAdd(false)} />}

      <style>{`
        * { box-sizing:border-box }
        ::-webkit-scrollbar { width:4px; height:4px }
        ::-webkit-scrollbar-track { background:#06060f }
        ::-webkit-scrollbar-thumb { background:#14143a; border-radius:2px }
        input::placeholder { color:#1e1a4e }
        select option { background:#0a0a1e }
        .mobile-only-hint { display:none }
        @media (max-width: 640px) {
          .mobile-only-hint { display:block }
          .responsive-2col { grid-template-columns: 1fr !important; }
        }
      `}</style>
    </div>
  );
}
