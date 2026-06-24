import { useState, useEffect, useCallback, useRef } from "react";
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, AreaChart, Area, LineChart, Line,
  Cell, PieChart, Pie, ReferenceLine
} from "recharts";

const API_KEY = "ce13daa76ae740dcb00179aeba7fe97c";
const BASE = "https://api.twelvedata.com";

// ── Dividend database — used as FALLBACK when live API data is ──
// unavailable or rate-limited (annual dividend, yield, frequency, ex-div months) ──
const DIV_DB = {
  // US Stocks
  AAPL:  { div: 1.00,  yield: 0.50, freq: "Quarterly", months:[2,5,8,11],  growth5yr: 5.8,  payout: 15,  exDiv:"Feb/May/Aug/Nov", sector:"Technology" },
  MSFT:  { div: 3.32,  yield: 0.82, freq: "Quarterly", months:[3,6,9,12],  growth5yr: 10.2, payout: 25,  exDiv:"Mar/Jun/Sep/Dec", sector:"Technology" },
  JNJ:   { div: 4.96,  yield: 3.20, freq: "Quarterly", months:[3,6,9,12],  growth5yr: 6.1,  payout: 43,  exDiv:"Mar/Jun/Sep/Dec", sector:"Healthcare" },
  KO:    { div: 1.94,  yield: 3.05, freq: "Quarterly", months:[4,7,10,1],  growth5yr: 4.8,  payout: 73,  exDiv:"Apr/Jul/Oct/Jan", sector:"Consumer Staples" },
  PEP:   { div: 5.06,  yield: 3.55, freq: "Quarterly", months:[1,4,7,10],  growth5yr: 7.2,  payout: 68,  exDiv:"Jan/Apr/Jul/Oct", sector:"Consumer Staples" },
  PG:    { div: 3.76,  yield: 2.45, freq: "Quarterly", months:[2,5,8,11],  growth5yr: 5.3,  payout: 60,  exDiv:"Feb/May/Aug/Nov", sector:"Consumer Staples" },
  V:     { div: 2.08,  yield: 0.77, freq: "Quarterly", months:[3,6,9,12],  growth5yr: 15.2, payout: 22,  exDiv:"Mar/Jun/Sep/Dec", sector:"Financials" },
  JPM:   { div: 4.60,  yield: 2.10, freq: "Quarterly", months:[1,4,7,10],  growth5yr: 8.4,  payout: 28,  exDiv:"Jan/Apr/Jul/Oct", sector:"Financials" },
  "BRK/B":{ div:0,    yield: 0,    freq: "None",       months:[],          growth5yr: 0,    payout: 0,   exDiv:"N/A",             sector:"Financials" },
  HD:    { div: 8.36,  yield: 2.55, freq: "Quarterly", months:[3,6,9,12],  growth5yr: 12.1, payout: 55,  exDiv:"Mar/Jun/Sep/Dec", sector:"Consumer Disc." },
  COST:  { div: 4.64,  yield: 0.62, freq: "Quarterly", months:[2,5,8,11],  growth5yr: 13.4, payout: 28,  exDiv:"Feb/May/Aug/Nov", sector:"Consumer Staples" },
  O:     { div: 3.07,  yield: 5.60, freq: "Monthly",   months:[1,2,3,4,5,6,7,8,9,10,11,12], growth5yr:3.1, payout:76, exDiv:"Monthly", sector:"Real Estate" },
  AMT:   { div: 6.28,  yield: 3.20, freq: "Quarterly", months:[1,4,7,10],  growth5yr: 12.5, payout: 72,  exDiv:"Jan/Apr/Jul/Oct", sector:"Real Estate" },
  PLD:   { div: 3.84,  yield: 2.85, freq: "Quarterly", months:[3,6,9,12],  growth5yr: 10.8, payout: 67,  exDiv:"Mar/Jun/Sep/Dec", sector:"Real Estate" },
  WM:    { div: 2.80,  yield: 1.55, freq: "Quarterly", months:[3,6,9,12],  growth5yr: 8.3,  payout: 42,  exDiv:"Mar/Jun/Sep/Dec", sector:"Industrials" },
  CVX:   { div: 6.52,  yield: 4.35, freq: "Quarterly", months:[3,6,9,12],  growth5yr: 6.7,  payout: 60,  exDiv:"Mar/Jun/Sep/Dec", sector:"Energy" },
  XOM:   { div: 3.80,  yield: 3.60, freq: "Quarterly", months:[3,6,9,12],  growth5yr: 4.2,  payout: 45,  exDiv:"Mar/Jun/Sep/Dec", sector:"Energy" },
  LLY:   { div: 5.20,  yield: 0.72, freq: "Quarterly", months:[3,6,9,12],  growth5yr: 15.0, payout: 18,  exDiv:"Mar/Jun/Sep/Dec", sector:"Healthcare" },
  NVDA:  { div: 0.04,  yield: 0.03, freq: "Quarterly", months:[3,6,9,12],  growth5yr: 155,  payout: 2,   exDiv:"Mar/Jun/Sep/Dec", sector:"Technology" },
  GOOGL: { div: 0.80,  yield: 0.40, freq: "Quarterly", months:[3,6,9,12],  growth5yr: 0,    payout: 8,   exDiv:"Mar/Jun/Sep/Dec", sector:"Technology" },
  AMZN:  { div: 0,     yield: 0,    freq: "None",       months:[],          growth5yr: 0,    payout: 0,   exDiv:"N/A",             sector:"Consumer Disc." },
  META:  { div: 2.00,  yield: 0.38, freq: "Quarterly", months:[3,6,9,12],  growth5yr: 0,    payout: 10,  exDiv:"Mar/Jun/Sep/Dec", sector:"Technology" },
  UNH:   { div: 8.40,  yield: 1.80, freq: "Quarterly", months:[3,6,9,12],  growth5yr: 14.2, payout: 32,  exDiv:"Mar/Jun/Sep/Dec", sector:"Healthcare" },
  // HK Stocks
  "0005": { div: 4.20,  yield: 6.80, freq: "Semi-Annual", months:[5,11],   growth5yr: 2.1,  payout: 72,  exDiv:"May/Nov",         sector:"Financials" },
  "1299": { div: 1.82,  yield: 2.80, freq: "Annual",     months:[5],       growth5yr: 8.5,  payout: 35,  exDiv:"May",             sector:"Financials" },
  "0700": { div: 3.40,  yield: 0.80, freq: "Annual",     months:[5],       growth5yr: 12.0, payout: 25,  exDiv:"May",             sector:"Technology" },
  "0388": { div: 8.52,  yield: 2.30, freq: "Semi-Annual", months:[5,10],   growth5yr: 6.8,  payout: 55,  exDiv:"May/Oct",         sector:"Financials" },
  "0823": { div: 2.95,  yield: 5.80, freq: "Semi-Annual", months:[4,10],   growth5yr: 3.5,  payout: 85,  exDiv:"Apr/Oct",         sector:"Real Estate" },
  "2318": { div: 2.40,  yield: 3.50, freq: "Semi-Annual", months:[5,11],   growth5yr: 5.2,  payout: 40,  exDiv:"May/Nov",         sector:"Financials" },
  "9988": { div: 1.60,  yield: 1.90, freq: "Annual",     months:[6],       growth5yr: 0,    payout: 15,  exDiv:"Jun",             sector:"Consumer Disc." },
  "1211": { div: 1.80,  yield: 0.55, freq: "Annual",     months:[6],       growth5yr: 28.0, payout: 12,  exDiv:"Jun",             sector:"Consumer Disc." },
  "0941": { div: 4.20,  yield: 8.20, freq: "Semi-Annual", months:[4,10],   growth5yr: 1.5,  payout: 75,  exDiv:"Apr/Oct",         sector:"Communication" },
  "0001": { div: 2.10,  yield: 5.20, freq: "Annual",     months:[6],       growth5yr: 2.0,  payout: 62,  exDiv:"Jun",             sector:"Conglomerate" },
};

const MONTHS = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
const MONTH_COLORS = ["#6366f1","#8b5cf6","#a78bfa","#3b82f6","#60a5fa","#22c55e",
  "#4ade80","#f59e0b","#fb923c","#ef4444","#ec4899","#06b6d4"];

// ── Infer payment frequency from a list of payment dates ──────────
function inferFrequency(dates) {
  if (!dates || dates.length < 2) return { freq: "Unknown", months: [], paymentsPerYear: 0 };
  const sorted = [...dates].map(d => new Date(d)).sort((a,b) => b-a).slice(0, 8);
  const gaps = [];
  for (let i = 0; i < sorted.length - 1; i++) {
    gaps.push((sorted[i] - sorted[i+1]) / 86400000);
  }
  const avgGap = gaps.reduce((s,g) => s+g, 0) / gaps.length;
  let freq, paymentsPerYear;
  if (avgGap <= 40)       { freq = "Monthly";     paymentsPerYear = 12; }
  else if (avgGap <= 100) { freq = "Quarterly";   paymentsPerYear = 4;  }
  else if (avgGap <= 200) { freq = "Semi-Annual"; paymentsPerYear = 2;  }
  else                    { freq = "Annual";       paymentsPerYear = 1; }
  const months = [...new Set(sorted.slice(0, paymentsPerYear).map(d => d.getMonth() + 1))];
  return { freq, months, paymentsPerYear };
}

// ── Fetch live dividend data for one ticker ────────────────────────
async function fetchLiveDividend(ticker, exchange, avgCost) {
  const sym = exchange === "HK" ? `${String(ticker).padStart(4,"0")}:HKEX` : ticker;
  try {
    const [divRes, priceRes] = await Promise.all([
      fetch(`${BASE}/dividends?symbol=${sym}&apikey=${API_KEY}`).then(r=>r.json()),
      fetch(`${BASE}/price?symbol=${sym}&apikey=${API_KEY}`).then(r=>r.json()),
    ]);

    if (divRes.status === "error" || !divRes.dividends?.length) return null;
    const price = +priceRes?.price || null;

    const divs = divRes.dividends
      .map(d => ({ date: d.payment_date || d.ex_date, amount: +d.amount }))
      .filter(d => d.date && !isNaN(d.amount))
      .sort((a,b) => new Date(b.date) - new Date(a.date));

    if (!divs.length) return null;

    const { freq, months, paymentsPerYear } = inferFrequency(divs.map(d => d.date));
    const recentPayments = divs.slice(0, paymentsPerYear || 4);
    const annualDiv = recentPayments.reduce((s,d) => s+d.amount, 0);
    const yieldPct  = price ? (annualDiv / price) * 100 : null;

    // 5yr dividend growth — compare to payment ~5 years ago
    const fiveYrAgo = divs.find(d => {
      const yrsAgo = (new Date() - new Date(d.date)) / (365.25*86400000);
      return yrsAgo >= 4.5 && yrsAgo <= 5.5;
    });
    let growth5yr = null;
    if (fiveYrAgo && annualDiv > 0) {
      const oldAnnual = fiveYrAgo.amount * (paymentsPerYear || 4);
      if (oldAnnual > 0) growth5yr = (Math.pow(annualDiv/oldAnnual, 1/5) - 1) * 100;
    }

    const exDivStr = months.length ? months.map(m => MONTHS[m-1]).join("/") : "—";

    return {
      isLive: true,
      div: +annualDiv.toFixed(2),
      yield: yieldPct != null ? +yieldPct.toFixed(2) : null,
      freq,
      months,
      growth5yr: growth5yr != null ? +growth5yr.toFixed(1) : null,
      payout: null,        // not available from this endpoint — kept from fallback
      exDiv: exDivStr,
      lastPayment: divs[0],
      price,
    };
  } catch {
    return null;
  }
}


const fmt  = (v, dp=2) => v == null ? "—" : Number(v).toLocaleString("en-US",{minimumFractionDigits:dp,maximumFractionDigits:dp});
const fmtK = v => v >= 1000 ? `$${(v/1000).toFixed(1)}k` : `$${fmt(v)}`;

// ── Default holdings ──────────────────────────────────────────────
const DEFAULT_HOLDINGS = [
  { id:1, ticker:"JNJ",   exchange:"US", shares:40,  avgCost:158.00 },
  { id:2, ticker:"O",     exchange:"US", shares:150, avgCost:53.00  },
  { id:3, ticker:"KO",    exchange:"US", shares:80,  avgCost:58.00  },
  { id:4, ticker:"0005",  exchange:"HK", shares:500, avgCost:62.00  },
  { id:5, ticker:"MSFT",  exchange:"US", shares:30,  avgCost:310.00 },
  { id:6, ticker:"0823",  exchange:"HK", shares:300, avgCost:52.00  },
  { id:7, ticker:"CVX",   exchange:"US", shares:35,  avgCost:148.00 },
  { id:8, ticker:"JPM",   exchange:"US", shares:25,  avgCost:190.00 },
];

// ── Star rating ───────────────────────────────────────────────────
function Stars({ val, max=5 }) {
  return (
    <span>
      {Array.from({length:max}).map((_,i) => (
        <span key={i} style={{ color: i < Math.round(val) ? "#f59e0b" : "#1e293b", fontSize:12 }}>★</span>
      ))}
    </span>
  );
}

// ── Dividend quality score ────────────────────────────────────────
function qualityScore(d) {
  if (!d) return 0;
  let score = 0;
  if (d.yield > 2)         score++;
  if (d.yield > 4)         score++;
  if (d.growth5yr > 5)     score++;
  if (d.growth5yr > 10)    score++;
  if (d.payout < 60)       score++;
  return Math.min(score, 5);
}

// ── Add holding modal ─────────────────────────────────────────────
function AddModal({ onSave, onClose }) {
  const [ticker,   setTicker]   = useState("");
  const [exchange, setExchange] = useState("US");
  const [shares,   setShares]   = useState("");
  const [avgCost,  setAvgCost]  = useState("");
  const div = DIV_DB[ticker.toUpperCase()] || DIV_DB[ticker.padStart(4,"0")];
  const valid = ticker && +shares > 0 && +avgCost > 0;

  return (
    <div style={{ position:"fixed", inset:0, background:"#000000cc", zIndex:500,
      display:"flex", alignItems:"center", justifyContent:"center", padding:16 }}
      onClick={onClose}>
      <div onClick={e=>e.stopPropagation()} style={{
        background:"#071428", border:"1px solid #1e3a5f", borderRadius:16,
        padding:24, width:"100%", maxWidth:400 }}>
        <div style={{ fontWeight:900, fontSize:16, color:"#f1f5f9", marginBottom:20 }}>
          Add Dividend Stock
        </div>

        <div style={{ marginBottom:12 }}>
          <div style={{ fontSize:11, color:"#475569", fontWeight:700, marginBottom:4 }}>Market</div>
          <div style={{ display:"flex", gap:8 }}>
            {["US","HK"].map(ex => (
              <button key={ex} onClick={()=>setExchange(ex)} style={{
                flex:1, padding:"10px 0", borderRadius:8, border:"none",
                cursor:"pointer", fontWeight:800, fontSize:13,
                background: exchange===ex ? "#1d4ed8" : "#050b14",
                color: exchange===ex ? "#fff" : "#475569" }}>
                {ex==="US"?"🇺🇸 US":"🇭🇰 HK"}
              </button>
            ))}
          </div>
        </div>

        {[
          { label:"Ticker", val:ticker, set:setTicker, placeholder: exchange==="HK"?"e.g. 0005, 0823":"e.g. JNJ, O, KO" },
          { label:"Shares", val:shares, set:setShares, placeholder:"e.g. 100", type:"number" },
          { label:"Avg Cost (per share)", val:avgCost, set:setAvgCost, placeholder:"e.g. 55.00", type:"number" },
        ].map(f => (
          <div key={f.label} style={{ marginBottom:12 }}>
            <div style={{ fontSize:11, color:"#475569", fontWeight:700, marginBottom:4 }}>{f.label}</div>
            <input type={f.type||"text"} value={f.val}
              onChange={e=>f.set(e.target.value.toUpperCase())}
              placeholder={f.placeholder}
              style={{ width:"100%", background:"#050b14", border:"1px solid #1e3a5f",
                borderRadius:8, padding:"10px 14px", color:"#e2e8f0", fontSize:13, outline:"none" }} />
          </div>
        ))}

        {/* Preview dividend info */}
        {div && ticker && (
          <div style={{ background:"#052e16", border:"1px solid #22c55e33",
            borderRadius:8, padding:12, marginBottom:16 }}>
            <div style={{ fontSize:11, color:"#22c55e", fontWeight:700, marginBottom:6 }}>
              Dividend Preview
            </div>
            <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:6, fontSize:11 }}>
              <div><span style={{ color:"#334155" }}>Annual div:</span> <span style={{ color:"#4ade80", fontWeight:700 }}>${div.div}/share</span></div>
              <div><span style={{ color:"#334155" }}>Yield:</span> <span style={{ color:"#4ade80", fontWeight:700 }}>{div.yield}%</span></div>
              <div><span style={{ color:"#334155" }}>Frequency:</span> <span style={{ color:"#94a3b8" }}>{div.freq}</span></div>
              <div><span style={{ color:"#334155" }}>5yr growth:</span> <span style={{ color:"#94a3b8" }}>{div.growth5yr}%/yr</span></div>
              {+shares > 0 && (
                <div style={{ gridColumn:"1/3" }}>
                  <span style={{ color:"#334155" }}>Est. annual income:</span>{" "}
                  <span style={{ color:"#22c55e", fontWeight:800 }}>${fmt(div.div * +shares)}</span>
                </div>
              )}
            </div>
          </div>
        )}

        {ticker && !div && (
          <div style={{ background:"#1c1204", border:"1px solid #f59e0b33",
            borderRadius:8, padding:10, marginBottom:16, fontSize:11, color:"#fbbf24" }}>
            ⚠️ No dividend data found for {ticker}. Will be added with $0 dividend.
          </div>
        )}

        <div style={{ display:"flex", gap:8 }}>
          <button onClick={onClose} style={{
            flex:1, padding:"12px 0", borderRadius:8, border:"1px solid #1e3a5f",
            background:"transparent", color:"#475569", fontWeight:700, cursor:"pointer" }}>
            Cancel
          </button>
          <button onClick={() => valid && onSave({ ticker:ticker.toUpperCase(), exchange, shares:+shares, avgCost:+avgCost })}
            style={{ flex:2, padding:"12px 0", borderRadius:8, border:"none",
              background: valid ? "linear-gradient(135deg,#1d4ed8,#22c55e)" : "#1e293b",
              color: valid ? "#fff" : "#475569", fontWeight:800,
              cursor: valid ? "pointer" : "not-allowed" }}>
            Add to Tracker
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
  const [holdings,     setHoldings]   = useState([]);
  const [storageReady, setStorageReady]= useState(false);
  const [storageStatus,setStorageStatus]=useState("loading");
  const [tab,          setTab]        = useState("dashboard");
  const [showAdd,      setShowAdd]    = useState(false);
  const [dripYears,    setDripYears]  = useState(10);
  const [dripMonthly,  setDripMonthly]= useState(500);
  const [aiText,       setAiText]     = useState("");
  const [aiLoading,    setAiLoading]  = useState(false);
  const [selectedMonth,setSelectedMonth] = useState(null);
  const nextId   = useRef(200);
  const skipSave = useRef(true);
  const [syncSource, setSyncSource] = useState("demo"); // "synced" | "manual" | "demo"

  // ── Load: prefer Portfolio Tracker's master holdings, fall back ──
  // to a manual override saved locally, then to demo data. Dividend
  // Tracker's holding shape (ticker/exchange/shares/avgCost) is a
  // subset of Portfolio Tracker's, so no field transformation needed.
  useEffect(() => {
    const load = async () => {
      try {
        const manualOverride = await window.storage.get("dividends:manual_override").catch(() => null);
        const isManual = manualOverride?.value === "true";

        if (!isManual) {
          const master = await window.storage.get("portfolio:holdings");
          if (master?.value) {
            const masterHoldings = JSON.parse(master.value);
            if (Array.isArray(masterHoldings) && masterHoldings.length) {
              const synced = masterHoldings.map(h => ({
                id: h.id, ticker: h.ticker, exchange: h.exchange,
                shares: h.shares, avgCost: h.avgCost,
              }));
              setHoldings(synced);
              nextId.current = Math.max(...synced.map(h => h.id ?? 0), 200) + 1;
              setSyncSource("synced");
              setStorageStatus("saved");
              setStorageReady(true);
              setTimeout(() => { skipSave.current = false; }, 500);
              return;
            }
          }
        }

        const result = await window.storage.get("dividends:holdings");
        if (result?.value) {
          const saved = JSON.parse(result.value);
          if (Array.isArray(saved) && saved.length) {
            setHoldings(saved);
            nextId.current = Math.max(...saved.map(h => h.id ?? 0), 200) + 1;
          } else {
            setHoldings(DEFAULT_HOLDINGS);
          }
        } else {
          setHoldings(DEFAULT_HOLDINGS);
        }
        setSyncSource(isManual ? "manual" : "demo");
        setStorageStatus("saved");
      } catch {
        setHoldings(DEFAULT_HOLDINGS);
        setSyncSource("demo");
        setStorageStatus("error");
      } finally {
        setStorageReady(true);
        setTimeout(() => { skipSave.current = false; }, 500);
      }
    };
    load();
  }, []);

  // ── Persist whenever holdings change ───────────────────────────
  useEffect(() => {
    if (!storageReady || skipSave.current) return;
    const save = async () => {
      try {
        setStorageStatus("saving");
        await window.storage.set("dividends:holdings", JSON.stringify(holdings));
        setStorageStatus("saved");
      } catch { setStorageStatus("error"); }
    };
    const t = setTimeout(save, 400);
    return () => clearTimeout(t);
  }, [holdings, storageReady]);

  // ── Manual override toggle ──────────────────────────────────────
  const enableManualOverride = useCallback(async () => {
    try { await window.storage.set("dividends:manual_override", "true"); } catch {}
    setSyncSource("manual");
  }, []);

  const reSyncFromPortfolioTracker = useCallback(async () => {
    try {
      await window.storage.set("dividends:manual_override", "false");
      const master = await window.storage.get("portfolio:holdings");
      if (master?.value) {
        const masterHoldings = JSON.parse(master.value);
        if (Array.isArray(masterHoldings) && masterHoldings.length) {
          const synced = masterHoldings.map(h => ({
            id: h.id, ticker: h.ticker, exchange: h.exchange,
            shares: h.shares, avgCost: h.avgCost,
          }));
          skipSave.current = true;
          setHoldings(synced);
          setSyncSource("synced");
          setTimeout(() => { skipSave.current = false; }, 400);
        }
      }
    } catch {}
  }, []);

  // ── Live dividend data fetching ─────────────────────────────────
  const [liveDivData,   setLiveDivData]   = useState({});  // key -> live result
  const [divFetchStatus,setDivFetchStatus]= useState("idle"); // idle|loading|live|partial|error
  const [divProgress,   setDivProgress]   = useState({ done:0, total:0 });
  const [divAsOf,        setDivAsOf]      = useState(null);

  const holdingsKey = holdings.map(h => `${h.exchange}:${h.ticker}`).sort().join(",");

  const runDivFetch = useCallback(async () => {
    if (!holdings.length) return;
    setDivFetchStatus("loading");
    setDivProgress({ done:0, total:holdings.length });
    const results = {};
    let done = 0, liveCount = 0;
    await Promise.all(holdings.map(async h => {
      const key = h.exchange === "HK" ? h.ticker.padStart(4,"0") : h.ticker;
      const live = await fetchLiveDividend(h.ticker, h.exchange, h.avgCost);
      if (live) { results[key] = live; liveCount++; }
      done++;
      setDivProgress({ done, total: holdings.length });
    }));
    setLiveDivData(results);
    setDivFetchStatus(liveCount === 0 ? "error" : liveCount === holdings.length ? "live" : "partial");
    setDivAsOf(new Date());
  }, [holdings]);

  useEffect(() => {
    if (!storageReady || !holdings.length) return;
    runDivFetch();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [holdingsKey, storageReady]);

  // ── Enrich holdings with dividend data (live, falling back to DIV_DB) ──
  const enriched = holdings.map(h => {
    const key = h.exchange === "HK" ? h.ticker.padStart(4,"0") : h.ticker;
    const fallback = DIV_DB[key] || { div:0, yield:0, freq:"Unknown", months:[], growth5yr:0, payout:0, exDiv:"N/A", sector:"Other" };
    const live = liveDivData[key];
    // Merge: prefer live numeric fields, keep fallback for fields the API doesn't provide (sector, payout)
    const d = live ? {
      div:       live.div,
      yield:     live.yield ?? fallback.yield,
      freq:      live.freq,
      months:    live.months?.length ? live.months : fallback.months,
      growth5yr: live.growth5yr ?? fallback.growth5yr,
      payout:    fallback.payout,           // not available live
      exDiv:     live.exDiv !== "—" ? live.exDiv : fallback.exDiv,
      sector:    fallback.sector,
      isLive:    true,
    } : { ...fallback, isLive:false };
    const annualIncome = d.div * h.shares;
    const yieldOnCost  = h.avgCost > 0 ? (d.div / h.avgCost) * 100 : 0;
    const quality      = qualityScore(d);
    return { ...h, key, d, annualIncome, yieldOnCost, quality };
  });

  // ── Portfolio totals ────────────────────────────────────────────
  const totalAnnual   = enriched.reduce((s,h) => s + h.annualIncome, 0);
  const totalMonthly  = totalAnnual / 12;
  const totalQuarterly = totalAnnual / 4;
  const portfolioCost = enriched.reduce((s,h) => s + h.shares * h.avgCost, 0);
  const portfolioYield = portfolioCost > 0 ? (totalAnnual / portfolioCost) * 100 : 0;
  const avgGrowth = enriched.filter(h=>h.d.growth5yr>0).reduce((s,h,_,a)=>s+h.d.growth5yr/a.length,0);

  // ── Monthly income calendar ─────────────────────────────────────
  const monthlyIncome = Array(12).fill(0).map((_, mi) => {
    const month = mi + 1;
    const payers = enriched.filter(h => h.d.months.includes(month));
    const income  = payers.reduce((s, h) => {
      const perPayment = h.d.div / (h.d.months.length || 1);
      return s + perPayment * h.shares;
    }, 0);
    return { month: MONTHS[mi], income, payers, index: mi };
  });

  const maxMonthIncome = Math.max(...monthlyIncome.map(m => m.income), 1);

  // ── 10-year income projection ───────────────────────────────────
  const projectionData = Array.from({ length: dripYears + 1 }, (_, yr) => {
    const growthFactor = Math.pow(1 + avgGrowth / 100, yr);
    const divIncome    = totalAnnual * growthFactor;
    const dripValue    = dripMonthly * 12 * yr + portfolioCost;
    return {
      year: `Yr ${yr}`,
      income:    +divIncome.toFixed(0),
      monthly:   +(divIncome / 12).toFixed(0),
      cumulative: +(totalAnnual * ((Math.pow(1 + avgGrowth/100, yr+1) - 1) / (avgGrowth/100 || 1))).toFixed(0),
    };
  });

  // ── DRIP simulator ──────────────────────────────────────────────
  const dripData = (() => {
    let portfolio = portfolioCost;
    let shares    = portfolioCost / 50; // proxy avg price $50
    const rows = [];
    for (let yr = 0; yr <= dripYears; yr++) {
      const divIncome  = totalAnnual * Math.pow(1 + avgGrowth/100, yr);
      const newShares  = divIncome / 50;
      shares    += newShares + (dripMonthly * 12 / 50);
      portfolio += divIncome + dripMonthly * 12;
      rows.push({
        year:     `Yr ${yr}`,
        value:    +portfolio.toFixed(0),
        income:   +divIncome.toFixed(0),
        withDrip: +(portfolio * (portfolioYield/100)).toFixed(0),
      });
    }
    return rows;
  })();

  // ── Month detail ────────────────────────────────────────────────
  const monthDetail = selectedMonth != null ? monthlyIncome[selectedMonth] : null;

  // ── Add / remove ────────────────────────────────────────────────
  const addHolding = (form) => {
    setHoldings(p => [...p, { id: Date.now(), ...form }]);
    setShowAdd(false);
    enableManualOverride();
  };
  const removeHolding = id => {
    setHoldings(p => p.filter(h => h.id !== id));
    enableManualOverride();
  };

  // ── AI income plan ──────────────────────────────────────────────
  const getAIPlan = async () => {
    setAiLoading(true); setAiText("");
    const rows = enriched.map(h =>
      `${h.ticker}: ${h.shares} shares, yield ${h.d.yield}%, annual income $${fmt(h.annualIncome)}, 5yr growth ${h.d.growth5yr}%/yr, payout ratio ${h.d.payout}%`
    ).join("; ");

    const prompt = `You are a senior dividend income analyst. Portfolio:
${rows}
Total annual dividend income: $${fmt(totalAnnual)}
Monthly income: $${fmt(totalMonthly)}
Portfolio yield on cost: ${portfolioYield.toFixed(2)}%
Avg dividend growth rate: ${avgGrowth.toFixed(1)}%/yr
Projected income in 10 years at current growth: $${fmt(projectionData[10]?.income)}

Write a professional dividend income plan in 6 sentences:
1. Current income assessment — is this a strong dividend portfolio?
2. Best dividend payer and why (yield + growth combo)
3. Weakest link — any dividend at risk or payout ratio concern?
4. One stock to ADD to improve monthly income diversification
5. One stock to TRIM or REPLACE with higher-yielding alternative
6. Projected monthly income in 5 years and what lifestyle milestone this could fund
Be specific with numbers. Think like a passive income architect.`;

    try {
      const res = await fetch("https://api.anthropic.com/v1/messages", {
        method:"POST", headers:{"Content-Type":"application/json"},
        body: JSON.stringify({ model:"claude-sonnet-4-6", max_tokens:1000,
          messages:[{ role:"user", content:prompt }] }),
      });
      const data = await res.json();
      setAiText(data.content?.find(c=>c.type==="text")?.text || "Unavailable.");
    } catch { setAiText("AI unavailable."); }
    setAiLoading(false);
  };

  const TABS = ["dashboard","calendar","holdings","drip","ai plan"];

  if (!storageReady) {
    return (
      <div style={{ minHeight:"100vh", background:"#030a10",
        display:"flex", alignItems:"center", justifyContent:"center",
        fontFamily:"'Inter',-apple-system,sans-serif" }}>
        <div style={{ textAlign:"center" }}>
          <div style={{ fontSize:36, marginBottom:16 }}>💰</div>
          <div style={{ fontSize:14, color:"#22c55e", fontWeight:700, letterSpacing:2 }}>
            LOADING DIVIDEND PORTFOLIO…
          </div>
          <div style={{ fontSize:11, color:"#14532d", marginTop:8 }}>
            Restoring your saved holdings
          </div>
        </div>
      </div>
    );
  }

  return (
    <div style={{ minHeight:"100vh", background:"#030a10",
      color:"#e2e8f0", fontFamily:"'Inter',-apple-system,sans-serif" }}>

      {/* ── HEADER ── */}
      <div style={{
        background:"linear-gradient(160deg,#030a10 0%,#041810 50%,#052210 100%)",
        borderBottom:"1px solid #0a2a10", padding:"18px 20px 0" }}>
        <div style={{ maxWidth:1100, margin:"0 auto" }}>

          {/* Top */}
          <div style={{ display:"flex", justifyContent:"space-between",
            alignItems:"flex-start", flexWrap:"wrap", gap:12, marginBottom:18 }}>
            <div>
              <div style={{ fontSize:9, letterSpacing:4, color:"#22c55e",
                fontWeight:800, marginBottom:3 }}>PASSIVE INCOME ENGINE</div>
              <div style={{ fontSize:22, fontWeight:900, color:"#f8fafc",
                letterSpacing:-0.5 }}>Dividend Tracker</div>
              <div style={{ fontSize:11, color:"#14532d", marginTop:2 }}>
                {holdings.length} dividend stocks · {enriched.filter(h=>h.d.div>0).length} paying
                {" "}·{" "}
                <span style={{
                  color: syncSource==="synced"?"#22c55e":syncSource==="manual"?"#f59e0b":"#475569",
                  fontWeight:700 }} title="Whether this app's holdings are synced from Portfolio Tracker">
                  {syncSource==="synced" ? "🔗 Synced"
                   : syncSource==="manual" ? "✏️ Manual"
                   : "○ Demo"}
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
                  color: storageStatus==="saved"?"#22c55e":storageStatus==="saving"?"#f59e0b":"#ef4444",
                  fontWeight:700 }}>
                  {storageStatus==="saved"?"✓ Auto-saved":storageStatus==="saving"?"↑ Saving…":"⚠ Save error"}
                </span>
                {" "}·{" "}
                <span style={{
                  color: divFetchStatus==="live"?"#22c55e":divFetchStatus==="loading"?"#f59e0b":divFetchStatus==="partial"?"#f59e0b":"#94a3b8",
                  fontWeight:700 }}>
                  {divFetchStatus==="loading" ? `⏳ Fetching ${divProgress.done}/${divProgress.total}…`
                   : divFetchStatus==="live" ? "● LIVE dividend data"
                   : divFetchStatus==="partial" ? "◐ PARTIAL live data"
                   : divFetchStatus==="error" ? "○ ESTIMATED (fallback)"
                   : "○ ESTIMATED"}
                </span>
                {divFetchStatus!=="loading" && (
                  <>
                    {" "}·{" "}
                    <span style={{ color:"#475569", cursor:"pointer", textDecoration:"underline" }}
                      onClick={runDivFetch}>Refresh</span>
                  </>
                )}
              </div>
            </div>
            {/* Hero income display */}
            <div style={{ textAlign:"right" }}>
              <div style={{ fontSize:11, color:"#14532d", letterSpacing:1 }}>ANNUAL INCOME</div>
              <div style={{ fontSize:40, fontWeight:900, color:"#22c55e",
                letterSpacing:-1, lineHeight:1 }}>${fmt(totalAnnual)}</div>
              <div style={{ fontSize:14, color:"#4ade80", fontWeight:700 }}>
                ${fmt(totalMonthly)}/mo · ${fmt(totalQuarterly)}/qtr
              </div>
            </div>
          </div>

          {/* Stat strip */}
          <div style={{ display:"grid",
            gridTemplateColumns:"repeat(auto-fill,minmax(140px,1fr))",
            gap:8, marginBottom:16 }}>
            {[
              { l:"YIELD ON COST",    v:`${portfolioYield.toFixed(2)}%`, c:"#22c55e",
                sub:"vs portfolio cost" },
              { l:"MONTHLY INCOME",   v:`$${fmt(totalMonthly)}`, c:"#4ade80",
                sub:"average per month" },
              { l:"AVG DIV GROWTH",   v:`${avgGrowth.toFixed(1)}%/yr`, c:"#60a5fa",
                sub:"5yr historical" },
              { l:"INCOME IN 5 YRS",  v:`$${fmt(projectionData[5]?.income)}`, c:"#a78bfa",
                sub:"at current growth" },
              { l:"INCOME IN 10 YRS", v:`$${fmt(projectionData[10]?.income)}`, c:"#f59e0b",
                sub:"DRIP compounding" },
              { l:"PAYERS",           v:enriched.filter(h=>h.d.div>0).length, c:"#22c55e",
                sub:`of ${holdings.length} holdings` },
            ].map(s => (
              <div key={s.l} style={{ background:"#041810", border:"1px solid #0a2a10",
                borderRadius:10, padding:"12px 14px" }}>
                <div style={{ fontSize:9, color:"#14532d", fontWeight:800,
                  letterSpacing:1, marginBottom:3 }}>{s.l}</div>
                <div style={{ fontSize:20, fontWeight:900, color:s.c, lineHeight:1 }}>{s.v}</div>
                <div style={{ fontSize:10, color:"#1a4d2e", marginTop:3 }}>{s.sub}</div>
              </div>
            ))}
          </div>

          {/* Tabs + Add */}
          <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center" }}>
            <div style={{ display:"flex", gap:2 }}>
              {TABS.map(t => (
                <button key={t} onClick={() => setTab(t)} style={{
                  padding:"10px 16px", borderRadius:"8px 8px 0 0",
                  border:"none", cursor:"pointer", fontWeight:700,
                  fontSize:11, letterSpacing:0.3, textTransform:"capitalize",
                  background: tab===t ? "#041810" : "transparent",
                  color: tab===t ? "#22c55e" : "#1a4d2e",
                  borderBottom: tab===t ? "2px solid #22c55e" : "2px solid transparent",
                  transition:"all 0.2s" }}>
                  {t}
                </button>
              ))}
            </div>
            <button onClick={() => setShowAdd(true)} style={{
              background:"linear-gradient(135deg,#166534,#22c55e)",
              color:"#fff", border:"none", borderRadius:8,
              padding:"8px 18px", fontWeight:800, fontSize:12,
              cursor:"pointer", marginBottom:2 }}>
              + Add Stock
            </button>
          </div>
        </div>
      </div>

      {/* ── BODY ── */}
      <div style={{ maxWidth:1100, margin:"0 auto", padding:"20px 16px" }}>

        {/* ══ DASHBOARD ══ */}
        {tab==="dashboard" && (
          <div>
            {/* Annual income bar */}
            <div style={{ background:"#041810", border:"1px solid #0a2a10",
              borderRadius:14, padding:"16px 8px", marginBottom:14 }}>
              <div style={{ fontSize:10, color:"#1a4d2e", fontWeight:800,
                letterSpacing:2, paddingLeft:12, marginBottom:10 }}>
                MONTHLY INCOME DISTRIBUTION
              </div>
              <ResponsiveContainer width="100%" height={200}>
                <BarChart data={monthlyIncome} margin={{ left:0, right:10, top:4, bottom:0 }}>
                  <CartesianGrid strokeDasharray="2 4" stroke="#0a2a10" />
                  <XAxis dataKey="month" tick={{ fill:"#1a4d2e", fontSize:11 }} tickLine={false} />
                  <YAxis tick={{ fill:"#14532d", fontSize:10 }} tickLine={false}
                    width={60} tickFormatter={v=>`$${(v).toFixed(0)}`} />
                  <Tooltip contentStyle={{ background:"#041810",
                    border:"1px solid #166534", borderRadius:8, fontSize:12 }}
                    formatter={v => [`$${fmt(v)}`, "Income"]} />
                  <Bar dataKey="income" radius={[4,4,0,0]}>
                    {monthlyIncome.map((m,i) => (
                      <Cell key={i}
                        fill={m.income === maxMonthIncome ? "#22c55e" : "#166534"}
                        opacity={selectedMonth===i?1:0.8} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>

            <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:12, marginBottom:14 }}>
              {/* Income by stock */}
              <div style={{ background:"#041810", border:"1px solid #0a2a10",
                borderRadius:14, padding:16 }}>
                <div style={{ fontSize:10, color:"#1a4d2e", fontWeight:800,
                  letterSpacing:2, marginBottom:12 }}>INCOME BY STOCK</div>
                {enriched.filter(h=>h.annualIncome>0)
                  .sort((a,b)=>b.annualIncome-a.annualIncome).map(h => (
                  <div key={h.id} style={{ marginBottom:10 }}>
                    <div style={{ display:"flex", justifyContent:"space-between",
                      marginBottom:3 }}>
                      <span style={{ fontSize:12, fontWeight:700, color:"#94a3b8" }}>
                        {h.ticker}
                        <span style={{ fontSize:10, color:"#1a4d2e",
                          marginLeft:6 }}>{h.d.freq}</span>
                      </span>
                      <span style={{ fontSize:12, fontWeight:800, color:"#22c55e" }}>
                        ${fmt(h.annualIncome)}/yr
                      </span>
                    </div>
                    <div style={{ height:6, background:"#0a2a10", borderRadius:3, overflow:"hidden" }}>
                      <div style={{ width:`${(h.annualIncome/totalAnnual*100)}%`,
                        height:"100%", borderRadius:3, background:"#22c55e", opacity:0.8 }} />
                    </div>
                  </div>
                ))}
              </div>

              {/* 10-year projection */}
              <div style={{ background:"#041810", border:"1px solid #0a2a10",
                borderRadius:14, padding:16 }}>
                <div style={{ fontSize:10, color:"#1a4d2e", fontWeight:800,
                  letterSpacing:2, marginBottom:10 }}>INCOME PROJECTION</div>
                <ResponsiveContainer width="100%" height={200}>
                  <AreaChart data={projectionData} margin={{left:0,right:10,top:4,bottom:0}}>
                    <CartesianGrid strokeDasharray="2 4" stroke="#0a2a10" />
                    <XAxis dataKey="year" tick={{fill:"#1a4d2e",fontSize:9}} tickLine={false} />
                    <YAxis tick={{fill:"#14532d",fontSize:9}} tickLine={false}
                      width={55} tickFormatter={v=>fmtK(v)} />
                    <Tooltip contentStyle={{background:"#041810",
                      border:"1px solid #166534",borderRadius:8,fontSize:11}}
                      formatter={v=>[`$${fmt(v)}`,"Annual Income"]} />
                    <Area type="monotone" dataKey="income" stroke="#22c55e"
                      fill="#22c55e22" strokeWidth={2} dot={false} />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Milestone tracker */}
            <div style={{ background:"#041810", border:"1px solid #0a2a10",
              borderRadius:14, padding:16 }}>
              <div style={{ fontSize:10, color:"#1a4d2e", fontWeight:800,
                letterSpacing:2, marginBottom:14 }}>INCOME MILESTONES</div>
              <div style={{ display:"grid",
                gridTemplateColumns:"repeat(auto-fill,minmax(180px,1fr))", gap:10 }}>
                {[
                  { label:"Coffee ☕", target:150,  desc:"Monthly coffee budget" },
                  { label:"Groceries 🛒", target:600, desc:"Monthly grocery bill" },
                  { label:"Utilities 💡", target:300, desc:"Monthly utilities" },
                  { label:"Car payment 🚗", target:800, desc:"Monthly car payment" },
                  { label:"Rent 🏠", target:2000, desc:"Partial rent/mortgage" },
                  { label:"Financial freedom 🎯", target:5000, desc:"Monthly living expenses" },
                ].map(m => {
                  const pct = Math.min((totalMonthly / m.target) * 100, 100);
                  const achieved = totalMonthly >= m.target;
                  return (
                    <div key={m.label} style={{
                      background: achieved ? "#052e16" : "#030a10",
                      border:`1px solid ${achieved?"#22c55e33":"#0a2a10"}`,
                      borderRadius:10, padding:12 }}>
                      <div style={{ fontSize:12, fontWeight:700,
                        color: achieved ? "#22c55e" : "#475569" }}>{m.label}</div>
                      <div style={{ fontSize:10, color:"#1a4d2e", marginBottom:6 }}>{m.desc}</div>
                      <div style={{ height:6, background:"#0a2a10", borderRadius:3,
                        overflow:"hidden", marginBottom:4 }}>
                        <div style={{ width:`${pct}%`, height:"100%", borderRadius:3,
                          background: achieved ? "#22c55e" : "#166534" }} />
                      </div>
                      <div style={{ fontSize:11, color: achieved?"#4ade80":"#334155" }}>
                        {achieved ? "✓ Achieved!" : `$${fmt(totalMonthly)}/$${fmt(m.target)}/mo`}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* ══ CALENDAR ══ */}
        {tab==="calendar" && (
          <div>
            <div style={{ fontSize:11, color:"#1a4d2e", marginBottom:14 }}>
              Click any month to see which stocks pay dividends that month.
            </div>
            <div style={{ display:"grid", gridTemplateColumns:"repeat(4,1fr)",
              gap:10, marginBottom:20 }}>
              {monthlyIncome.map((m, i) => (
                <div key={i} onClick={() => setSelectedMonth(selectedMonth===i?null:i)}
                  style={{
                    background: selectedMonth===i ? "#052e16" : "#041810",
                    border:`1px solid ${selectedMonth===i?"#22c55e":m.income>0?"#0f3d1a":"#0a2a10"}`,
                    borderRadius:12, padding:14, cursor:"pointer",
                    transition:"all 0.2s",
                    boxShadow: selectedMonth===i ? "0 0 20px #22c55e22" : "none" }}>
                  <div style={{ display:"flex", justifyContent:"space-between",
                    alignItems:"center", marginBottom:8 }}>
                    <div style={{ fontSize:13, fontWeight:800,
                      color: m.income>0 ? "#f1f5f9" : "#1e293b" }}>{m.month}</div>
                    {m.income > 0 && (
                      <div style={{ width:8, height:8, borderRadius:"50%",
                        background:"#22c55e" }} />
                    )}
                  </div>
                  <div style={{ fontSize:18, fontWeight:900,
                    color: m.income > 0 ? "#22c55e" : "#1e293b", lineHeight:1 }}>
                    {m.income > 0 ? `$${fmt(m.income)}` : "—"}
                  </div>
                  <div style={{ fontSize:10, color:"#1a4d2e", marginTop:4 }}>
                    {m.payers.length > 0
                      ? `${m.payers.length} payer${m.payers.length!==1?"s":""}`
                      : "No payments"}
                  </div>
                  {/* Mini bar */}
                  <div style={{ marginTop:8, height:4, background:"#0a2a10",
                    borderRadius:2, overflow:"hidden" }}>
                    <div style={{ width:`${(m.income/maxMonthIncome)*100}%`,
                      height:"100%", background:MONTH_COLORS[i], borderRadius:2 }} />
                  </div>
                </div>
              ))}
            </div>

            {/* Month detail panel */}
            {monthDetail && (
              <div style={{ background:"#041810", border:"1px solid #22c55e33",
                borderRadius:14, padding:20 }}>
                <div style={{ fontSize:14, fontWeight:800, color:"#22c55e",
                  marginBottom:14 }}>{MONTHS[selectedMonth]} — ${fmt(monthDetail.income)} total</div>
                {monthDetail.payers.length === 0 ? (
                  <div style={{ color:"#1a4d2e", fontSize:13 }}>No dividends this month.</div>
                ) : (
                  <div style={{ display:"flex", flexDirection:"column", gap:10 }}>
                    {monthDetail.payers.map(h => {
                      const perPayment = h.d.div / (h.d.months.length || 1);
                      const income = perPayment * h.shares;
                      return (
                        <div key={h.id} style={{ display:"flex", alignItems:"center",
                          gap:14, background:"#052e16", borderRadius:10, padding:"12px 16px" }}>
                          <div style={{ flex:1 }}>
                            <div style={{ fontWeight:800, fontSize:14, color:"#e2e8f0" }}>
                              {h.ticker}
                              <span style={{ fontSize:10, color:"#1a4d2e",
                                marginLeft:8 }}>{h.exchange}</span>
                            </div>
                            <div style={{ fontSize:11, color:"#1a4d2e", marginTop:2 }}>
                              {h.shares} shares × ${fmt(perPayment)} = payment
                            </div>
                          </div>
                          <div style={{ textAlign:"right" }}>
                            <div style={{ fontSize:18, fontWeight:900, color:"#22c55e" }}>
                              ${fmt(income)}
                            </div>
                            <div style={{ fontSize:10, color:"#166534" }}>
                              Ex-div: {h.d.exDiv}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* Annual summary */}
            <div style={{ marginTop:16, background:"#041810", border:"1px solid #0a2a10",
              borderRadius:14, padding:16 }}>
              <div style={{ fontSize:10, color:"#1a4d2e", fontWeight:800,
                letterSpacing:2, marginBottom:12 }}>ANNUAL PAYMENT SCHEDULE</div>
              <div style={{ display:"grid",
                gridTemplateColumns:"repeat(auto-fill,minmax(220px,1fr))", gap:8 }}>
                {enriched.filter(h=>h.d.div>0).map(h => (
                  <div key={h.id} style={{ background:"#030a10", borderRadius:10,
                    padding:"10px 14px", border:"1px solid #0a2a10" }}>
                    <div style={{ display:"flex", justifyContent:"space-between",
                      marginBottom:4 }}>
                      <span style={{ fontWeight:800, fontSize:13, color:"#e2e8f0" }}>{h.ticker}</span>
                      <span style={{ fontSize:11, fontWeight:800, color:"#22c55e" }}>
                        ${fmt(h.annualIncome)}/yr
                      </span>
                    </div>
                    <div style={{ fontSize:10, color:"#1a4d2e" }}>
                      {h.d.freq} · Ex-div: {h.d.exDiv}
                    </div>
                    <div style={{ fontSize:10, color:"#334155", marginTop:2 }}>
                      ${fmt(h.d.div)}/share · Yield {h.d.yield}%
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* ══ HOLDINGS ══ */}
        {tab==="holdings" && (
          <div>
            {/* Table */}
            <div style={{ background:"#041810", border:"1px solid #0a2a10",
              borderRadius:14, overflow:"hidden", marginBottom:16 }}>
              {/* Header */}
              <div style={{ display:"grid",
                gridTemplateColumns:"70px 55px 60px 70px 70px 70px 70px 70px 50px 50px",
                gap:4, padding:"10px 14px", background:"#030a10",
                fontSize:9, color:"#1a4d2e", fontWeight:800, letterSpacing:1 }}>
                {["TICKER","MKT","SHARES","AVG COST","DIV/SH","ANNUAL $","YIELD","YOC","QUALITY",""].map(l=>(
                  <div key={l}>{l}</div>
                ))}
              </div>
              {enriched.map((h,i) => (
                <div key={h.id} style={{
                  display:"grid",
                  gridTemplateColumns:"70px 55px 60px 70px 70px 70px 70px 70px 50px 50px",
                  gap:4, padding:"12px 14px", alignItems:"center",
                  background: i%2===0 ? "#041810" : "#030f0a",
                  borderBottom:"1px solid #0a2a10", fontSize:12 }}>
                  <div style={{ fontWeight:800, color:"#e2e8f0", display:"flex",
                    alignItems:"center", gap:4 }}>
                    {h.ticker}
                    {h.d.isLive && (
                      <span title="Live dividend data" style={{ width:6, height:6,
                        borderRadius:"50%", background:"#22c55e", display:"inline-block" }} />
                    )}
                  </div>
                  <div style={{ fontSize:10, color:"#475569" }}>{h.exchange}</div>
                  <div style={{ color:"#94a3b8" }}>{h.shares}</div>
                  <div style={{ color:"#64748b" }}>${fmt(h.avgCost)}</div>
                  <div style={{ color:"#22c55e", fontWeight:700 }}>
                    {h.d.div > 0 ? `$${fmt(h.d.div)}` : "—"}
                  </div>
                  <div style={{ fontWeight:800, color:"#22c55e" }}>
                    {h.annualIncome > 0 ? `$${fmt(h.annualIncome)}` : "—"}
                  </div>
                  <div style={{ color: h.d.yield > 3 ? "#22c55e" : h.d.yield > 1 ? "#f59e0b" : "#64748b",
                    fontWeight:700 }}>
                    {h.d.yield > 0 ? `${h.d.yield}%` : "—"}
                  </div>
                  <div style={{ color: h.yieldOnCost > h.d.yield ? "#22c55e" : "#64748b",
                    fontWeight:700 }}>
                    {h.yieldOnCost > 0 ? `${h.yieldOnCost.toFixed(2)}%` : "—"}
                  </div>
                  <div><Stars val={h.quality} /></div>
                  <button onClick={() => removeHolding(h.id)} style={{
                    background:"#1c0505", border:"none", borderRadius:4,
                    color:"#ef4444", fontSize:11, padding:"4px 8px",
                    cursor:"pointer", fontWeight:700 }}>×</button>
                </div>
              ))}
            </div>

            {/* Dividend quality analysis */}
            <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:12 }}>
              <div style={{ background:"#041810", border:"1px solid #0a2a10",
                borderRadius:14, padding:16 }}>
                <div style={{ fontSize:10, color:"#1a4d2e", fontWeight:800,
                  letterSpacing:2, marginBottom:12 }}>YIELD VS GROWTH MATRIX</div>
                {enriched.filter(h=>h.d.div>0).map(h => (
                  <div key={h.id} style={{ marginBottom:10 }}>
                    <div style={{ display:"flex", justifyContent:"space-between",
                      fontSize:11, marginBottom:3 }}>
                      <span style={{ color:"#94a3b8", fontWeight:700 }}>{h.ticker}</span>
                      <span>
                        <span style={{ color:"#22c55e" }}>{h.d.yield}% yield</span>
                        <span style={{ color:"#334155" }}> · </span>
                        <span style={{ color:"#60a5fa" }}>{h.d.growth5yr}% growth</span>
                      </span>
                    </div>
                    <div style={{ height:6, background:"#0a2a10", borderRadius:3,
                      display:"flex", gap:1, overflow:"hidden" }}>
                      <div style={{ width:`${Math.min(h.d.yield/10*100,50)}%`,
                        height:"100%", background:"#22c55e", borderRadius:"3px 0 0 3px" }} />
                      <div style={{ width:`${Math.min(h.d.growth5yr/30*100,50)}%`,
                        height:"100%", background:"#3b82f6" }} />
                    </div>
                  </div>
                ))}
                <div style={{ fontSize:9, color:"#1a4d2e", marginTop:8 }}>
                  🟢 Current yield &nbsp; 🔵 5yr dividend growth
                </div>
              </div>

              <div style={{ background:"#041810", border:"1px solid #0a2a10",
                borderRadius:14, padding:16 }}>
                <div style={{ fontSize:10, color:"#1a4d2e", fontWeight:800,
                  letterSpacing:2, marginBottom:12 }}>PAYOUT RATIO SAFETY</div>
                {enriched.filter(h=>h.d.div>0).map(h => {
                  const safe = h.d.payout < 60;
                  const ok   = h.d.payout < 80;
                  return (
                    <div key={h.id} style={{ marginBottom:10 }}>
                      <div style={{ display:"flex", justifyContent:"space-between",
                        fontSize:11, marginBottom:3 }}>
                        <span style={{ color:"#94a3b8", fontWeight:700 }}>{h.ticker}</span>
                        <span style={{ color: safe?"#22c55e":ok?"#f59e0b":"#ef4444",
                          fontWeight:700 }}>
                          {h.d.payout}%
                          {" "}{safe?"✓ Safe":ok?"⚠ Watch":"❌ High"}
                        </span>
                      </div>
                      <div style={{ height:6, background:"#0a2a10", borderRadius:3,
                        overflow:"hidden" }}>
                        <div style={{
                          width:`${Math.min(h.d.payout,100)}%`, height:"100%", borderRadius:3,
                          background: safe?"#22c55e":ok?"#f59e0b":"#ef4444" }} />
                      </div>
                    </div>
                  );
                })}
                <div style={{ fontSize:9, color:"#1a4d2e", marginTop:8 }}>
                  Safe &lt;60% · Watch 60-80% · High risk &gt;80%
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ══ DRIP SIMULATOR ══ */}
        {tab==="drip" && (
          <div>
            <div style={{ background:"#041810", border:"1px solid #0a2a10",
              borderRadius:14, padding:20, marginBottom:16 }}>
              <div style={{ fontSize:10, color:"#1a4d2e", fontWeight:800,
                letterSpacing:2, marginBottom:16 }}>
                DRIP + MONTHLY CONTRIBUTION SIMULATOR
              </div>

              <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:16,
                marginBottom:20 }}>
                <div>
                  <div style={{ fontSize:11, color:"#475569", fontWeight:700, marginBottom:6 }}>
                    Projection Years: {dripYears}
                  </div>
                  <input type="range" min={1} max={30} value={dripYears}
                    onChange={e => setDripYears(+e.target.value)}
                    style={{ width:"100%", accentColor:"#22c55e" }} />
                  <div style={{ display:"flex", justifyContent:"space-between",
                    fontSize:9, color:"#1a4d2e", marginTop:2 }}>
                    <span>1 yr</span><span>15 yrs</span><span>30 yrs</span>
                  </div>
                </div>
                <div>
                  <div style={{ fontSize:11, color:"#475569", fontWeight:700, marginBottom:6 }}>
                    Monthly Contribution: ${dripMonthly}
                  </div>
                  <input type="range" min={0} max={5000} step={100} value={dripMonthly}
                    onChange={e => setDripMonthly(+e.target.value)}
                    style={{ width:"100%", accentColor:"#22c55e" }} />
                  <div style={{ display:"flex", justifyContent:"space-between",
                    fontSize:9, color:"#1a4d2e", marginTop:2 }}>
                    <span>$0</span><span>$2,500</span><span>$5,000</span>
                  </div>
                </div>
              </div>

              {/* Result cards */}
              <div style={{ display:"grid",
                gridTemplateColumns:"repeat(auto-fill,minmax(160px,1fr))", gap:10,
                marginBottom:20 }}>
                {[
                  { l:"Portfolio Value",    v:`$${fmt(dripData[dripYears]?.value)}`,  c:"#60a5fa" },
                  { l:"Annual Income",      v:`$${fmt(dripData[dripYears]?.income)}`, c:"#22c55e" },
                  { l:"Monthly Income",     v:`$${fmt((dripData[dripYears]?.income||0)/12)}`, c:"#4ade80" },
                  { l:"Total Contributed",  v:`$${fmt(dripMonthly*12*dripYears+portfolioCost)}`, c:"#a78bfa" },
                ].map(s => (
                  <div key={s.l} style={{ background:"#030a10", borderRadius:10,
                    padding:"12px 16px", border:"1px solid #0a2a10" }}>
                    <div style={{ fontSize:9, color:"#1a4d2e", fontWeight:700 }}>{s.l}</div>
                    <div style={{ fontSize:18, fontWeight:900, color:s.c, marginTop:3 }}>{s.v}</div>
                    <div style={{ fontSize:9, color:"#14532d" }}>in {dripYears} years</div>
                  </div>
                ))}
              </div>

              {/* DRIP chart */}
              <ResponsiveContainer width="100%" height={260}>
                <AreaChart data={dripData} margin={{left:0,right:10,top:4,bottom:0}}>
                  <CartesianGrid strokeDasharray="2 4" stroke="#0a2a10" />
                  <XAxis dataKey="year" tick={{fill:"#1a4d2e",fontSize:9}} tickLine={false} />
                  <YAxis tick={{fill:"#14532d",fontSize:9}} tickLine={false}
                    width={65} tickFormatter={v=>fmtK(v)} />
                  <Tooltip contentStyle={{background:"#041810",
                    border:"1px solid #166534",borderRadius:8,fontSize:11}}
                    formatter={(v,n)=>[`$${fmt(v)}`,n]} />
                  <Area type="monotone" dataKey="value"  stroke="#3b82f6"
                    fill="#3b82f633" strokeWidth={2} dot={false} name="Portfolio Value" />
                  <Area type="monotone" dataKey="income" stroke="#22c55e"
                    fill="#22c55e22" strokeWidth={2} dot={false} name="Annual Income" />
                </AreaChart>
              </ResponsiveContainer>
            </div>

            {/* DRIP rules */}
            <div style={{ background:"#041810", border:"1px solid #0a2a10",
              borderRadius:14, padding:20 }}>
              <div style={{ fontSize:10, color:"#1a4d2e", fontWeight:800,
                letterSpacing:2, marginBottom:14 }}>THE POWER OF DRIP — KEY RULES</div>
              {[
                ["Reinvest every dividend automatically — don't spend it during accumulation phase.", "#22c55e"],
                ["Add monthly contributions consistently — even $200/mo compounds dramatically.", "#4ade80"],
                ["Focus on dividend GROWTH not just yield — a 10% grower doubles income every 7 years.", "#60a5fa"],
                ["Never chase extremely high yields (>8% in US) — likely unsustainable payout ratios.", "#f59e0b"],
                ["Reinvest into your lowest-weight position — natural rebalancing via DRIP.", "#a78bfa"],
                ["Tax-sheltered accounts (401k, IRA, MPF) make DRIP even more powerful — use them.", "#94a3b8"],
              ].map(([rule, color], i) => (
                <div key={i} style={{ display:"flex", gap:12, marginBottom:12 }}>
                  <div style={{ width:20, height:20, borderRadius:"50%", background:"#052e16",
                    color, fontWeight:900, fontSize:10, display:"flex", flexShrink:0,
                    alignItems:"center", justifyContent:"center" }}>{i+1}</div>
                  <div style={{ fontSize:12, color:"#64748b", lineHeight:1.7 }}>{rule}</div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ══ AI PLAN ══ */}
        {tab==="ai plan" && (
          <div>
            <div style={{ background:"#041810", border:"1px solid #0a2a10",
              borderRadius:14, padding:24, marginBottom:14 }}>
              <div style={{ display:"flex", justifyContent:"space-between",
                alignItems:"flex-start", flexWrap:"wrap", gap:12, marginBottom:20 }}>
                <div>
                  <div style={{ fontSize:11, fontWeight:800, color:"#22c55e",
                    letterSpacing:2 }}>AI INCOME ARCHITECT</div>
                  <div style={{ fontSize:13, color:"#1a4d2e", marginTop:3 }}>
                    Passive income optimisation · dividend growth focus
                  </div>
                </div>
                <button onClick={getAIPlan} disabled={aiLoading} style={{
                  background:"linear-gradient(135deg,#166534,#22c55e)", color:"#fff",
                  border:"none", borderRadius:10, padding:"12px 24px",
                  fontWeight:800, fontSize:13, cursor:"pointer",
                  opacity:aiLoading?0.7:1 }}>
                  {aiLoading ? "Building plan…" : "Generate Income Plan"}
                </button>
              </div>

              {/* Snapshot */}
              <div style={{ display:"grid", gridTemplateColumns:"repeat(3,1fr)",
                gap:8, marginBottom:20 }}>
                {[
                  { l:"Annual Income",  v:`$${fmt(totalAnnual)}`,         c:"#22c55e" },
                  { l:"Monthly",        v:`$${fmt(totalMonthly)}`,         c:"#4ade80" },
                  { l:"Yield on Cost",  v:`${portfolioYield.toFixed(2)}%`, c:"#60a5fa" },
                  { l:"Avg Growth",     v:`${avgGrowth.toFixed(1)}%/yr`,   c:"#a78bfa" },
                  { l:"10yr Projected", v:`$${fmt(projectionData[10]?.income)}`, c:"#f59e0b" },
                  { l:"Payers",         v:enriched.filter(h=>h.d.div>0).length, c:"#94a3b8" },
                ].map(s => (
                  <div key={s.l} style={{ background:"#030a10", borderRadius:8, padding:"10px 14px" }}>
                    <div style={{ fontSize:9, color:"#1a4d2e", fontWeight:700 }}>{s.l}</div>
                    <div style={{ fontSize:16, fontWeight:800, color:s.c }}>{s.v}</div>
                  </div>
                ))}
              </div>

              {aiText ? (
                <div style={{ borderLeft:"3px solid #22c55e", paddingLeft:20 }}>
                  <div style={{ fontSize:13, color:"#cbd5e1", lineHeight:2,
                    whiteSpace:"pre-wrap" }}>{aiText}</div>
                </div>
              ) : (
                <div style={{ textAlign:"center", padding:"40px 0", color:"#0a2a10" }}>
                  <div style={{ fontSize:40, marginBottom:12 }}>💰</div>
                  <div style={{ fontSize:13 }}>
                    Click "Generate Income Plan" for a personalised passive income roadmap —
                    what to add, trim, and how to reach your monthly income target.
                  </div>
                </div>
              )}
            </div>

            {/* Dividend aristocrats to consider */}
            <div style={{ background:"#041810", border:"1px solid #0a2a10",
              borderRadius:14, padding:20 }}>
              <div style={{ fontSize:10, color:"#1a4d2e", fontWeight:800,
                letterSpacing:2, marginBottom:14 }}>
                DIVIDEND ARISTOCRATS — Consider Adding
              </div>
              <div style={{ display:"grid",
                gridTemplateColumns:"repeat(auto-fill,minmax(200px,1fr))", gap:10 }}>
                {[
                  { t:"KO",  n:"Coca-Cola",      y:3.05, g:4.8,  yrs:62, note:"62yr growth streak" },
                  { t:"PG",  n:"Procter & Gamble",y:2.45,g:5.3, yrs:67, note:"67yr growth streak" },
                  { t:"JNJ", n:"Johnson & Johnson",y:3.20,g:6.1, yrs:61, note:"Healthcare fortress" },
                  { t:"O",   n:"Realty Income",   y:5.60, g:3.1, yrs:30, note:"Monthly payer" },
                  { t:"CVX", n:"Chevron",          y:4.35, g:6.7, yrs:36, note:"Energy backbone" },
                  { t:"0941",n:"China Mobile (HK)",y:8.20,g:1.5, yrs:10, note:"Highest HK yield" },
                ].filter(s => !holdings.find(h => h.ticker===s.t)).map(s => (
                  <div key={s.t} style={{ background:"#030a10", border:"1px solid #0a2a10",
                    borderRadius:10, padding:14 }}>
                    <div style={{ display:"flex", justifyContent:"space-between",
                      marginBottom:4 }}>
                      <span style={{ fontWeight:800, fontSize:13, color:"#e2e8f0" }}>{s.t}</span>
                      <span style={{ fontSize:11, fontWeight:800, color:"#22c55e" }}>{s.y}%</span>
                    </div>
                    <div style={{ fontSize:11, color:"#475569", marginBottom:4 }}>{s.n}</div>
                    <div style={{ fontSize:10, color:"#1a4d2e" }}>
                      Growth: {s.g}%/yr · {s.note}
                    </div>
                    <div style={{ display:"flex", gap:3, marginTop:6 }}>
                      {Array.from({length:5}).map((_,i) => (
                        <div key={i} style={{ flex:1, height:3, borderRadius:1,
                          background: i < Math.round(qualityScore(DIV_DB[s.t]||{}))
                            ? "#22c55e" : "#0a2a10" }} />
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>

      {showAdd && <AddModal onSave={addHolding} onClose={() => setShowAdd(false)} />}

      <style>{`
        * { box-sizing:border-box }
        ::-webkit-scrollbar { width:4px }
        ::-webkit-scrollbar-track { background:#030a10 }
        ::-webkit-scrollbar-thumb { background:#0a2a10; border-radius:2px }
        input::placeholder { color:#0a2a10 }
        input[type=range] { cursor:pointer }
      `}</style>
    </div>
  );
}
