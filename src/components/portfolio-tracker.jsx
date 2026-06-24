import { useState, useEffect, useCallback, useRef } from "react";
import {
  PieChart, Pie, Cell, Tooltip, ResponsiveContainer,
  AreaChart, Area, XAxis, YAxis, CartesianGrid,
  BarChart, Bar, LineChart, Line, Legend
} from "recharts";

const API_KEY = "ce13daa76ae740dcb00179aeba7fe97c";
const BASE = "https://api.twelvedata.com";

// ── Sector map ────────────────────────────────────────────────────
const SECTOR_MAP = {
  AAPL:"Technology", MSFT:"Technology", NVDA:"Technology", GOOGL:"Technology",
  META:"Technology", AMZN:"Consumer Discretionary", TSLA:"Consumer Discretionary",
  JPM:"Financials", BAC:"Financials", V:"Financials", MA:"Financials",
  JNJ:"Healthcare", LLY:"Healthcare", UNH:"Healthcare", PFE:"Healthcare",
  XOM:"Energy", CVX:"Energy", COST:"Consumer Staples", PG:"Consumer Staples",
  KO:"Consumer Staples", PEP:"Consumer Staples", WM:"Industrials",
  HD:"Consumer Discretionary", "BRK/B":"Financials", PLD:"Real Estate",
  AMT:"Real Estate", O:"Real Estate",
  "0700":"Technology", "9988":"Consumer Discretionary", "1299":"Financials",
  "0005":"Financials", "0388":"Financials", "1211":"Consumer Discretionary",
  "3690":"Consumer Discretionary", "0823":"Real Estate", "2318":"Financials",
  "0941":"Communication", "0001":"Conglomerate", "0016":"Real Estate",
};

const SECTOR_COLORS = {
  Technology:"#6366f1", Financials:"#3b82f6", Healthcare:"#22c55e",
  "Consumer Discretionary":"#f59e0b", "Consumer Staples":"#10b981",
  Energy:"#f97316", Industrials:"#8b5cf6", "Real Estate":"#06b6d4",
  Communication:"#ec4899", Conglomerate:"#94a3b8", Other:"#475569",
};

const DEMO_HOLDINGS = [
  { id:1, ticker:"AAPL",  exchange:"US", shares:50,  avgCost:165.00, buyDate:"2023-01-15", notes:"Core holding" },
  { id:2, ticker:"MSFT",  exchange:"US", shares:30,  avgCost:310.00, buyDate:"2022-11-20", notes:"Cloud growth" },
  { id:3, ticker:"0700",  exchange:"HK", shares:200, avgCost:320.00, buyDate:"2023-06-10", notes:"Tencent — long term" },
  { id:4, ticker:"JNJ",   exchange:"US", shares:40,  avgCost:158.00, buyDate:"2022-08-05", notes:"Defensive" },
  { id:5, ticker:"1299",  exchange:"HK", shares:500, avgCost:68.00,  buyDate:"2023-03-22", notes:"AIA insurance play" },
];

// ── Colour helpers ────────────────────────────────────────────────
const pnlColor  = v => v >= 0 ? "#22c55e" : "#ef4444";
const pnlBg     = v => v >= 0 ? "#052e16" : "#1c0505";
const pnlPrefix = v => v >= 0 ? "+" : "";
const fmt       = (v, dp=2) => v == null ? "—" : Number(v).toLocaleString("en-US",{minimumFractionDigits:dp,maximumFractionDigits:dp});
const fmtPct    = v => v == null ? "—" : `${pnlPrefix(v)}${fmt(v)}%`;
const fmtMoney  = v => v == null ? "—" : `${pnlPrefix(v)}$${fmt(Math.abs(v))}`;

// ── Toast ─────────────────────────────────────────────────────────
function Toast({ msg, onClose }) {
  useEffect(() => { const t = setTimeout(onClose, 3000); return () => clearTimeout(t); }, [onClose]);
  return (
    <div style={{ position:"fixed", bottom:24, right:24, background:"#1e3a5f",
      border:"1px solid #3b82f6", borderRadius:10, padding:"12px 20px",
      color:"#93c5fd", fontSize:13, fontWeight:600, zIndex:999,
      boxShadow:"0 8px 32px #00000088" }}>
      {msg}
    </div>
  );
}

// ── Stat card ─────────────────────────────────────────────────────
function StatCard({ label, value, sub, color="#f8fafc", bg="#0a1628", border="#0f2040" }) {
  return (
    <div style={{ background:bg, border:`1px solid ${border}`, borderRadius:12, padding:"14px 16px" }}>
      <div style={{ fontSize:9, color:"#334155", fontWeight:800, letterSpacing:2, marginBottom:4 }}>{label}</div>
      <div style={{ fontSize:22, fontWeight:900, color, lineHeight:1 }}>{value}</div>
      {sub && <div style={{ fontSize:11, color:"#475569", marginTop:4 }}>{sub}</div>}
    </div>
  );
}

// ── Mini donut label ──────────────────────────────────────────────
const RADIAN = Math.PI / 180;
function PieLabel({ cx, cy, midAngle, innerRadius, outerRadius, name, percent }) {
  if (percent < 0.06) return null;
  const r  = innerRadius + (outerRadius - innerRadius) * 0.5;
  const x  = cx + r * Math.cos(-midAngle * RADIAN);
  const y  = cy + r * Math.sin(-midAngle * RADIAN);
  return (
    <text x={x} y={y} fill="#fff" textAnchor="middle" dominantBaseline="central"
      fontSize={9} fontWeight={700}>{name}</text>
  );
}

// ── Add / Edit holding modal ──────────────────────────────────────
function HoldingModal({ initial, onSave, onClose }) {
  const [form, setForm] = useState(initial || {
    ticker:"", exchange:"US", shares:"", avgCost:"", buyDate:"", notes:""
  });
  const set = (k, v) => setForm(p => ({ ...p, [k]:v }));
  const valid = form.ticker && +form.shares > 0 && +form.avgCost > 0;

  return (
    <div style={{ position:"fixed", inset:0, background:"#000000cc", zIndex:500,
      display:"flex", alignItems:"center", justifyContent:"center", padding:16 }}
      onClick={onClose}>
      <div onClick={e => e.stopPropagation()} style={{
        background:"#0a1628", border:"1px solid #1e3a5f", borderRadius:16,
        padding:24, width:"100%", maxWidth:420 }}>
        <div style={{ fontWeight:900, fontSize:16, color:"#f1f5f9", marginBottom:20 }}>
          {initial ? "Edit Holding" : "Add Holding"}
        </div>

        {[
          { label:"Ticker / Code", key:"ticker", placeholder:"e.g. AAPL or 0700" },
          { label:"Shares / Units", key:"shares", placeholder:"e.g. 100", type:"number" },
          { label:"Average Cost (per share)", key:"avgCost", placeholder:"e.g. 150.00", type:"number" },
          { label:"Buy Date", key:"buyDate", type:"date" },
          { label:"Notes (optional)", key:"notes", placeholder:"e.g. Core holding" },
        ].map(f => (
          <div key={f.key} style={{ marginBottom:12 }}>
            <div style={{ fontSize:11, color:"#475569", fontWeight:700, marginBottom:4 }}>{f.label}</div>
            <input type={f.type||"text"} value={form[f.key]}
              onChange={e => set(f.key, e.target.value)}
              placeholder={f.placeholder || ""}
              style={{ width:"100%", background:"#050b14", border:"1px solid #1e3a5f",
                borderRadius:8, padding:"10px 14px", color:"#e2e8f0",
                fontSize:13, outline:"none" }} />
          </div>
        ))}

        <div style={{ marginBottom:16 }}>
          <div style={{ fontSize:11, color:"#475569", fontWeight:700, marginBottom:4 }}>Market</div>
          <div style={{ display:"flex", gap:8 }}>
            {["US","HK"].map(ex => (
              <button key={ex} onClick={() => set("exchange", ex)} style={{
                flex:1, padding:"10px 0", borderRadius:8, border:"none", cursor:"pointer",
                fontWeight:800, fontSize:13,
                background: form.exchange===ex ? "#1d4ed8" : "#050b14",
                color: form.exchange===ex ? "#fff" : "#475569" }}>
                {ex === "US" ? "🇺🇸 US" : "🇭🇰 HK"}
              </button>
            ))}
          </div>
        </div>

        <div style={{ display:"flex", gap:8 }}>
          <button onClick={onClose} style={{
            flex:1, padding:"12px 0", borderRadius:8, border:"1px solid #1e3a5f",
            background:"transparent", color:"#475569", fontWeight:700, cursor:"pointer" }}>
            Cancel
          </button>
          <button onClick={() => valid && onSave(form)} style={{
            flex:2, padding:"12px 0", borderRadius:8, border:"none",
            background: valid ? "linear-gradient(135deg,#1d4ed8,#6366f1)" : "#1e293b",
            color: valid ? "#fff" : "#475569", fontWeight:800, cursor: valid ? "pointer" : "not-allowed" }}>
            {initial ? "Save Changes" : "Add to Portfolio"}
          </button>
        </div>
      </div>
    </div>
  );
}

// ── Responsive helper ────────────────────────────────────────────
// Tracks viewport width so we can switch the holdings table to a
// stacked card layout on narrow (phone) screens instead of squeezing
// a 10-column grid that would otherwise overflow horizontally.
function useIsMobile(breakpoint = 640) {
  const [isMobile, setIsMobile] = useState(
    typeof window !== "undefined" ? window.innerWidth < breakpoint : false
  );
  useEffect(() => {
    const onResize = () => setIsMobile(window.innerWidth < breakpoint);
    window.addEventListener("resize", onResize);
    onResize();
    return () => window.removeEventListener("resize", onResize);
  }, [breakpoint]);
  return isMobile;
}

// ═══════════════════════════════════════════════════════════════
// MAIN APP
// ═══════════════════════════════════════════════════════════════
export default function App() {
  const isMobile = useIsMobile();
  const [holdings,     setHoldings]    = useState([]);
  const [storageReady, setStorageReady]= useState(false);
  const [storageStatus,setStorageStatus]=useState("loading"); // loading|saved|error
  const [prices,       setPrices]      = useState({});
  const [priceLoading, setPriceLoading]= useState(false);
  const [modal,        setModal]       = useState(null);
  const [tab,          setTab]         = useState("overview");
  const [toast,        setToast]       = useState("");
  const [aiText,       setAiText]      = useState("");
  const [aiLoading,    setAiLoading]   = useState(false);
  const [histData,     setHistData]    = useState([]);
  const [sortKey,      setSortKey]     = useState("value");
  const [sortDir,      setSortDir]     = useState(-1);
  const nextId    = useRef(100);
  const skipSave  = useRef(true);

  // ── Load from storage on mount ─────────────────────────────────
  useEffect(() => {
    const load = async () => {
      try {
        const result = await window.storage.get("portfolio:holdings");
        if (result?.value) {
          const saved = JSON.parse(result.value);
          if (Array.isArray(saved) && saved.length) {
            setHoldings(saved);
            nextId.current = Math.max(...saved.map(h => h.id ?? 0), 100) + 1;
            setStorageStatus("saved");
          } else {
            setHoldings(DEMO_HOLDINGS);
            setStorageStatus("saved");
          }
        } else {
          // First time — load demo data
          setHoldings(DEMO_HOLDINGS);
          setStorageStatus("saved");
        }
      } catch {
        setHoldings(DEMO_HOLDINGS);
        setStorageStatus("error");
      } finally {
        setStorageReady(true);
        // Allow saves after a brief delay so initial load doesn't overwrite
        setTimeout(() => { skipSave.current = false; }, 500);
      }
    };
    load();
  }, []);

  // ── Persist holdings whenever they change ──────────────────────
  useEffect(() => {
    if (!storageReady || skipSave.current) return;
    const save = async () => {
      try {
        setStorageStatus("saving");
        await window.storage.set("portfolio:holdings", JSON.stringify(holdings));
        setStorageStatus("saved");
      } catch {
        setStorageStatus("error");
      }
    };
    const t = setTimeout(save, 400); // debounce rapid edits
    return () => clearTimeout(t);
  }, [holdings, storageReady]);

  // ── Clear all data ─────────────────────────────────────────────
  const resetToDemo = async () => {
    skipSave.current = false;
    setHoldings(DEMO_HOLDINGS);
    try { await window.storage.set("portfolio:holdings", JSON.stringify(DEMO_HOLDINGS)); } catch {}
    setToast("Reset to demo portfolio");
  };

  // ── Fetch live prices ──────────────────────────────────────────
  const fetchPrices = useCallback(async (holdingsList) => {
    if (!holdingsList.length) return;
    setPriceLoading(true);
    const results = {};
    // Batch tickers
    const tickers = holdingsList.map(h =>
      h.exchange === "HK" ? `${h.ticker.padStart(4,"0")}:HKEX` : h.ticker
    );
    const unique = [...new Set(tickers)];
    // Fetch in parallel (up to 5 at a time to avoid rate limit)
    const chunks = [];
    for (let i = 0; i < unique.length; i += 5)
      chunks.push(unique.slice(i, i+5));

    for (const chunk of chunks) {
      await Promise.all(chunk.map(async sym => {
        try {
          const r = await fetch(`${BASE}/price?symbol=${sym}&apikey=${API_KEY}`);
          const j = await r.json();
          if (j.price) results[sym] = +j.price;
        } catch {}
      }));
    }
    setPrices(results);
    setPriceLoading(false);
  }, []);

  useEffect(() => { fetchPrices(holdings); }, [holdings.length]);

  // ── Historical portfolio value reconstruction ──────────────────
  const [histStatus, setHistStatus] = useState("idle"); // idle|loading|live|partial|error
  const [histAsOf,   setHistAsOf]   = useState(null);

  const fetchHistorical = useCallback(async (holdingsList) => {
    if (!holdingsList.length) { setHistData([]); return; }
    setHistStatus("loading");

    // Determine lookback: from the earliest buy date to today, capped at 500 trading days
    const earliestBuy = holdingsList.reduce((min, h) => {
      const d = new Date(h.buyDate);
      return (!min || d < min) ? d : min;
    }, null);
    const daysAgo = earliestBuy ? Math.min(500, Math.ceil((Date.now()-earliestBuy)/86400000)+5) : 365;

    const seriesByTicker = {};
    let successCount = 0;
    await Promise.all(holdingsList.map(async h => {
      const sym = h.exchange === "HK" ? `${h.ticker.padStart(4,"0")}:HKEX` : h.ticker;
      try {
        const r = await fetch(`${BASE}/time_series?symbol=${sym}&interval=1day&outputsize=${Math.min(daysAgo,500)}&apikey=${API_KEY}`);
        const j = await r.json();
        if (j.values?.length) {
          seriesByTicker[h.id] = j.values
            .map(v => ({ date: v.datetime.slice(0,10), close: +v.close }))
            .reverse(); // oldest first
          successCount++;
        }
      } catch {}
    }));

    if (successCount === 0) {
      setHistStatus("error");
      setHistData([]);
      return;
    }

    // Build a unified date axis from the union of all dates, then forward-fill
    // each holding's price so every date has a value (handles holidays/different listings).
    const allDates = [...new Set(
      Object.values(seriesByTicker).flatMap(s => s.map(p => p.date))
    )].sort();

    const lastKnown = {}; // h.id -> last known close
    const rows = allDates.map(date => {
      let total = 0, invested = 0;
      holdingsList.forEach(h => {
        const series = seriesByTicker[h.id];
        const buyDate = h.buyDate;
        if (date < buyDate) return; // not yet purchased on this date
        const point = series?.find(p => p.date === date);
        if (point) lastKnown[h.id] = point.close;
        const price = lastKnown[h.id];
        if (price != null) {
          total += price * h.shares;
          invested += h.avgCost * h.shares;
        }
      });
      return { date, value: +total.toFixed(0), invested: +invested.toFixed(0) };
    }).filter(r => r.value > 0);

    setHistData(rows);
    setHistStatus(successCount === holdingsList.length ? "live" : "partial");
    setHistAsOf(new Date());
  }, []);

  useEffect(() => {
    if (holdings.length) fetchHistorical(holdings);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [holdings.map(h=>`${h.id}:${h.ticker}:${h.buyDate}`).join(",")]);

  // ── Compute per-holding stats ──────────────────────────────────
  const enriched = holdings.map(h => {
    const sym = h.exchange === "HK"
      ? `${h.ticker.padStart(4,"0")}:HKEX` : h.ticker;
    const price     = prices[sym] ?? null;
    const cost      = h.shares * h.avgCost;
    const value     = price ? h.shares * price : null;
    const pnl       = value != null ? value - cost : null;
    const pnlPct    = pnl  != null ? (pnl / cost) * 100 : null;
    const sector    = SECTOR_MAP[h.ticker] || "Other";
    const annualised = h.buyDate ? (() => {
      const days = (Date.now() - new Date(h.buyDate)) / 86400000;
      const yrs  = days / 365;
      return yrs > 0.1 && pnlPct != null
        ? (Math.pow(1 + pnlPct/100, 1/yrs) - 1) * 100 : null;
    })() : null;
    return { ...h, sym, price, cost, value, pnl, pnlPct, sector, annualised };
  });

  // ── Portfolio totals ───────────────────────────────────────────
  const totalCost  = enriched.reduce((s,h) => s + h.cost, 0);
  const totalValue = enriched.reduce((s,h) => s + (h.value ?? h.cost), 0);
  const totalPnl   = totalValue - totalCost;
  const totalPnlPct = totalCost ? (totalPnl / totalCost) * 100 : 0;
  const priced     = enriched.filter(h => h.value != null);
  const pricedValue = priced.reduce((s,h) => s + h.value, 0);

  // Best / worst
  const byPct = [...enriched].filter(h=>h.pnlPct!=null).sort((a,b)=>b.pnlPct-a.pnlPct);
  const best  = byPct[0];
  const worst = byPct[byPct.length - 1];

  // ── Sector allocation ──────────────────────────────────────────
  const sectorMap = {};
  enriched.forEach(h => {
    const v = h.value ?? h.cost;
    sectorMap[h.sector] = (sectorMap[h.sector] || 0) + v;
  });
  const sectorData = Object.entries(sectorMap)
    .map(([name, value]) => ({ name, value, pct: (value/totalValue*100).toFixed(1) }))
    .sort((a,b) => b.value - a.value);

  // ── Geo allocation ─────────────────────────────────────────────
  const geoMap = {};
  enriched.forEach(h => {
    const v = h.value ?? h.cost;
    const g = h.exchange === "HK" ? "Hong Kong" : "US";
    geoMap[g] = (geoMap[g] || 0) + v;
  });
  const geoData = Object.entries(geoMap).map(([name,value]) => ({
    name, value, pct: (value/totalValue*100).toFixed(1)
  }));

  // ── Sorted holdings table ──────────────────────────────────────
  const sorted = [...enriched].sort((a, b) => {
    const av = a[sortKey] ?? -Infinity;
    const bv = b[sortKey] ?? -Infinity;
    return sortDir * (bv - av);
  });

  const toggleSort = key => {
    if (sortKey === key) setSortDir(d => -d);
    else { setSortKey(key); setSortDir(-1); }
  };

  // ── Add / Edit / Delete ────────────────────────────────────────
  const addHolding = (form) => {
    const h = {
      id: nextId.current++,
      ticker: form.ticker.toUpperCase(),
      exchange: form.exchange,
      shares: +form.shares,
      avgCost: +form.avgCost,
      buyDate: form.buyDate,
      notes: form.notes,
    };
    setHoldings(p => [...p, h]);
    fetchPrices([h]);
    setModal(null);
    setToast(`${h.ticker} added to portfolio`);
  };

  const editHolding = (form) => {
    setHoldings(p => p.map(h =>
      h.id === modal.id
        ? { ...h, ticker:form.ticker.toUpperCase(), exchange:form.exchange,
            shares:+form.shares, avgCost:+form.avgCost,
            buyDate:form.buyDate, notes:form.notes }
        : h
    ));
    setModal(null);
    setToast("Holding updated");
  };

  const deleteHolding = (id) => {
    setHoldings(p => p.filter(h => h.id !== id));
    setToast("Holding removed");
  };

  // ── AI Portfolio Review ────────────────────────────────────────
  const getAIReview = async () => {
    setAiLoading(true); setAiText("");
    const rows = enriched.map(h =>
      `${h.ticker}(${h.exchange}): ${h.shares} shares @ cost $${h.avgCost}, current ${h.price?.toFixed(2)??"N/A"}, P&L ${h.pnlPct!=null?h.pnlPct.toFixed(1)+"%" :"N/A"}, sector ${h.sector}`
    ).join("; ");

    const prompt = `You are a senior portfolio manager. Review this long-term investment portfolio:
${rows}
Total value: $${fmt(totalValue)}, Total P&L: ${fmtPct(totalPnlPct)}, Holdings: ${holdings.length}.
Sector breakdown: ${sectorData.map(s=>`${s.name} ${s.pct}%`).join(", ")}.
Geo: ${geoData.map(g=>`${g.name} ${g.pct}%`).join(", ")}.

Write a professional portfolio review in 6 sentences:
1. Overall portfolio health and verdict
2. Best performing position and why to hold/trim
3. Worst performing position — hold or cut losses?
4. Concentration risk or diversification gap to address
5. One specific action to take in next 30 days
6. Long-term outlook (3-5 years) for this portfolio mix
Be specific with tickers and numbers. No fluff.`;

    try {
      const res = await fetch("https://api.anthropic.com/v1/messages", {
        method:"POST", headers:{"Content-Type":"application/json"},
        body: JSON.stringify({ model:"claude-sonnet-4-6", max_tokens:1000,
          messages:[{ role:"user", content:prompt }] }),
      });
      const data = await res.json();
      setAiText(data.content?.find(c=>c.type==="text")?.text || "Analysis unavailable.");
    } catch { setAiText("AI unavailable. Check connection."); }
    setAiLoading(false);
  };

  // ── Nav tabs ───────────────────────────────────────────────────
  const TABS = ["overview","holdings","allocation","ai review"];

  // Show loading screen while storage initialises
  if (!storageReady) {
    return (
      <div style={{ minHeight:"100vh", background:"#030810",
        display:"flex", alignItems:"center", justifyContent:"center",
        fontFamily:"'Inter',-apple-system,sans-serif" }}>
        <div style={{ textAlign:"center" }}>
          <div style={{ fontSize:36, marginBottom:16 }}>💼</div>
          <div style={{ fontSize:14, color:"#3b82f6", fontWeight:700,
            letterSpacing:2 }}>LOADING PORTFOLIO…</div>
          <div style={{ fontSize:11, color:"#1e3a5f", marginTop:8 }}>
            Restoring your saved holdings
          </div>
        </div>
      </div>
    );
  }

  return (
    <div style={{ minHeight:"100vh", background:"#030810",
      color:"#e2e8f0", fontFamily:"'Inter',-apple-system,sans-serif" }}>

      {/* ── HEADER ── */}
      <div style={{
        background:"linear-gradient(160deg,#030810 0%,#050f1f 50%,#071428 100%)",
        borderBottom:"1px solid #0d1f3c", padding:"18px 20px 0" }}>
        <div style={{ maxWidth:1100, margin:"0 auto" }}>

          {/* Top row */}
          <div style={{ display:"flex", alignItems:"flex-start",
            justifyContent:"space-between", gap:16, flexWrap:"wrap", marginBottom:18 }}>
            <div>
              <div style={{ fontSize:9, letterSpacing:4, color:"#3b82f6",
                fontWeight:800, marginBottom:3 }}>PORTFOLIO INTELLIGENCE</div>
              <div style={{ fontSize:22, fontWeight:900, color:"#f8fafc",
                letterSpacing:-0.5 }}>P&L Dashboard</div>
              <div style={{ fontSize:11, color:"#1e3a5f", marginTop:2 }}>
                {holdings.length} holdings · {priceLoading ? "Refreshing prices…" : "Prices live"}
                {" "}·{" "}
                <span style={{ color:"#334155", cursor:"pointer",
                  textDecoration:"underline" }}
                  onClick={() => fetchPrices(holdings)}>
                  Refresh
                </span>
                {" "}·{" "}
                <span style={{
                  color: storageStatus==="saved"?"#22c55e":storageStatus==="saving"?"#f59e0b":"#ef4444",
                  fontWeight:700 }}>
                  {storageStatus==="saved"?"✓ Auto-saved":storageStatus==="saving"?"↑ Saving…":"⚠ Save error"}
                </span>
                {" "}·{" "}
                <span style={{ color:"#475569", cursor:"pointer", textDecoration:"underline" }}
                  onClick={resetToDemo}>Reset</span>
              </div>
            </div>

            {/* Hero P&L */}
            <div style={{ textAlign:"right" }}>
              <div style={{ fontSize:36, fontWeight:900, letterSpacing:-1,
                color: pnlColor(totalPnl), lineHeight:1 }}>
                {pnlPrefix(totalPnl)}${fmt(Math.abs(totalPnl))}
              </div>
              <div style={{ fontSize:13, color: pnlColor(totalPnlPct), fontWeight:700 }}>
                {fmtPct(totalPnlPct)} total return
              </div>
              <div style={{ fontSize:11, color:"#334155" }}>
                Value ${fmt(totalValue)} · Cost ${fmt(totalCost)}
              </div>
            </div>
          </div>

          {/* Summary stat strip */}
          <div style={{ display:"grid",
            gridTemplateColumns:"repeat(auto-fill,minmax(130px,1fr))",
            gap:8, marginBottom:16 }}>
            <StatCard label="PORTFOLIO VALUE"
              value={`$${fmt(totalValue)}`}
              sub={`Cost basis $${fmt(totalCost)}`}
              color="#f8fafc" />
            <StatCard label="TOTAL P&L"
              value={fmtMoney(totalPnl)}
              sub={fmtPct(totalPnlPct)}
              color={pnlColor(totalPnl)}
              bg={pnlBg(totalPnl)}
              border={totalPnl>=0?"#22c55e22":"#ef444422"} />
            <StatCard label="BEST PERFORMER"
              value={best?.ticker ?? "—"}
              sub={best ? fmtPct(best.pnlPct) : ""}
              color="#22c55e" />
            <StatCard label="NEEDS REVIEW"
              value={worst?.ticker ?? "—"}
              sub={worst ? fmtPct(worst.pnlPct) : ""}
              color={worst && worst.pnlPct < 0 ? "#ef4444" : "#f59e0b"} />
            <StatCard label="HOLDINGS"
              value={holdings.length}
              sub={`${priced.length} priced`}
              color="#60a5fa" />
            <StatCard label="MARKETS"
              value={geoData.length}
              sub={geoData.map(g=>`${g.name} ${g.pct}%`).join(" / ")}
              color="#a78bfa" />
          </div>

          {/* Tabs + Add button */}
          <div style={{ display:"flex", justifyContent:"space-between",
            alignItems:"center", flexWrap:"wrap", gap:8 }}>
            <div style={{ display:"flex", gap:2, overflowX:"auto",
              maxWidth:"100%", WebkitOverflowScrolling:"touch" }}>
              {TABS.map(t => (
                <button key={t} onClick={() => setTab(t)} style={{
                  padding:"10px 16px", borderRadius:"8px 8px 0 0",
                  border:"none", cursor:"pointer", fontWeight:700,
                  fontSize:12, letterSpacing:0.3, textTransform:"capitalize",
                  flexShrink:0, whiteSpace:"nowrap",
                  background: tab===t ? "#071428" : "transparent",
                  color: tab===t ? "#60a5fa" : "#334155",
                  borderBottom: tab===t ? "2px solid #3b82f6" : "2px solid transparent",
                  transition:"all 0.2s" }}>
                  {t}
                </button>
              ))}
            </div>
            <button onClick={() => setModal("add")} style={{
              background:"linear-gradient(135deg,#1d4ed8,#6366f1)",
              color:"#fff", border:"none", borderRadius:8,
              padding:"8px 18px", fontWeight:800, fontSize:12,
              cursor:"pointer", marginBottom:2 }}>
              + Add Holding
            </button>
          </div>
        </div>
      </div>

      {/* ── BODY ── */}
      <div style={{ maxWidth:1100, margin:"0 auto", padding:"20px 16px" }}>

        {/* ══ OVERVIEW TAB ══ */}
        {tab==="overview" && (
          <div>
            {/* Historical portfolio value chart */}
            <div style={{ background:"#071428", border:"1px solid #0d1f3c",
              borderRadius:14, padding:"16px 8px", marginBottom:16 }}>
              <div style={{ display:"flex", justifyContent:"space-between",
                alignItems:"center", flexWrap:"wrap", gap:8, paddingLeft:12, paddingRight:12, marginBottom:12 }}>
                <div style={{ fontSize:10, color:"#334155", fontWeight:800,
                  letterSpacing:2 }}>
                  PORTFOLIO VALUE OVER TIME
                </div>
                <div style={{ fontSize:10, fontWeight:700,
                  color: histStatus==="live"?"#22c55e":histStatus==="loading"?"#f59e0b":histStatus==="partial"?"#f59e0b":"#64748b" }}>
                  {histStatus==="loading" ? "⏳ Loading history…"
                   : histStatus==="live" ? "● LIVE history"
                   : histStatus==="partial" ? "◐ PARTIAL history"
                   : histStatus==="error" ? "⚠ History unavailable"
                   : ""}
                  {histStatus!=="loading" && histStatus!=="idle" && (
                    <span style={{ color:"#475569", cursor:"pointer",
                      textDecoration:"underline", marginLeft:8, fontWeight:500 }}
                      onClick={() => fetchHistorical(holdings)}>Refresh</span>
                  )}
                </div>
              </div>
              {histData.length > 1 ? (
                <ResponsiveContainer width="100%" height={240}>
                  <AreaChart data={histData} margin={{ left:0, right:10, top:4, bottom:0 }}>
                    <CartesianGrid strokeDasharray="2 4" stroke="#0d1f3c" />
                    <XAxis dataKey="date" tick={{ fill:"#334155", fontSize:9 }} tickLine={false}
                      tickFormatter={v=>v?.slice(5)} interval={Math.floor(histData.length/8)} />
                    <YAxis tick={{ fill:"#334155", fontSize:10 }} tickLine={false}
                      width={60} tickFormatter={v=>`$${(v/1000).toFixed(0)}k`} />
                    <Tooltip contentStyle={{ background:"#071428",
                      border:"1px solid #1e3a5f", borderRadius:8, fontSize:12 }}
                      formatter={(v,n) => [`$${fmt(v)}`, n==="value"?"Portfolio Value":"Cost Basis"]} />
                    <Legend wrapperStyle={{ fontSize:11, color:"#475569" }} />
                    <Area type="monotone" dataKey="value" stroke="#3b82f6"
                      fill="#1e3a5f" strokeWidth={2} dot={false} name="Portfolio Value" />
                    <Area type="monotone" dataKey="invested" stroke="#475569"
                      fill="none" strokeWidth={1.5} strokeDasharray="4 3" dot={false} name="Cost Basis" />
                  </AreaChart>
                </ResponsiveContainer>
              ) : (
                <div style={{ textAlign:"center", padding:"50px 0", color:"#1e3a5f", fontSize:12 }}>
                  {histStatus==="loading" ? "Fetching historical prices for your holdings…"
                   : histStatus==="error" ? "Could not load historical data — check ticker symbols or try refresh."
                   : "No historical data yet."}
                </div>
              )}
            </div>

            {/* P&L by holding bar chart */}
            <div style={{ background:"#071428", border:"1px solid #0d1f3c",
              borderRadius:14, padding:"16px 8px", marginBottom:16 }}>
              <div style={{ fontSize:10, color:"#334155", fontWeight:800,
                letterSpacing:2, paddingLeft:12, marginBottom:12 }}>
                UNREALISED P&L BY POSITION
              </div>
              <ResponsiveContainer width="100%" height={220}>
                <BarChart data={enriched.filter(h=>h.pnl!=null).sort((a,b)=>b.pnl-a.pnl)}
                  margin={{ left:0, right:10, top:4, bottom:20 }}>
                  <CartesianGrid strokeDasharray="2 4" stroke="#0d1f3c" />
                  <XAxis dataKey="ticker" tick={{ fill:"#475569", fontSize:11 }} tickLine={false} />
                  <YAxis tick={{ fill:"#334155", fontSize:10 }} tickLine={false}
                    width={60} tickFormatter={v=>`$${(v/1000).toFixed(0)}k`} />
                  <Tooltip contentStyle={{ background:"#071428",
                    border:"1px solid #1e3a5f", borderRadius:8, fontSize:12 }}
                    formatter={(v,n) => [`$${fmt(v)}`, "P&L"]} />
                  <Bar dataKey="pnl" radius={[4,4,0,0]}
                    fill="#22c55e"
                    label={false}>
                    {enriched.filter(h=>h.pnl!=null).sort((a,b)=>b.pnl-a.pnl).map((h,i) => (
                      <Cell key={i} fill={h.pnl >= 0 ? "#22c55e" : "#ef4444"} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>

            {/* Two-col: sector pie + geo */}
            <div className="responsive-2col" style={{ display:"grid", gridTemplateColumns:"1fr 1fr",
              gap:12, marginBottom:16 }}>
              {/* Sector pie */}
              <div style={{ background:"#071428", border:"1px solid #0d1f3c",
                borderRadius:14, padding:16 }}>
                <div style={{ fontSize:10, color:"#334155", fontWeight:800,
                  letterSpacing:2, marginBottom:10 }}>SECTOR ALLOCATION</div>
                <ResponsiveContainer width="100%" height={180}>
                  <PieChart>
                    <Pie data={sectorData} cx="50%" cy="50%"
                      innerRadius={50} outerRadius={80}
                      dataKey="value" labelLine={false}
                      label={PieLabel}>
                      {sectorData.map((s,i) => (
                        <Cell key={i} fill={SECTOR_COLORS[s.name]||"#475569"} />
                      ))}
                    </Pie>
                    <Tooltip contentStyle={{ background:"#071428",
                      border:"1px solid #1e3a5f", borderRadius:8, fontSize:11 }}
                      formatter={(v,n,p) => [`${p.payload.pct}% · $${fmt(v)}`, p.payload.name]} />
                  </PieChart>
                </ResponsiveContainer>
                <div style={{ display:"flex", flexWrap:"wrap", gap:"4px 12px", marginTop:6 }}>
                  {sectorData.map(s => (
                    <div key={s.name} style={{ display:"flex", alignItems:"center", gap:4 }}>
                      <div style={{ width:6, height:6, borderRadius:"50%",
                        background:SECTOR_COLORS[s.name]||"#475569" }} />
                      <span style={{ fontSize:10, color:"#475569" }}>{s.name} {s.pct}%</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Geo + top movers */}
              <div style={{ display:"flex", flexDirection:"column", gap:10 }}>
                <div style={{ background:"#071428", border:"1px solid #0d1f3c",
                  borderRadius:14, padding:16, flex:1 }}>
                  <div style={{ fontSize:10, color:"#334155", fontWeight:800,
                    letterSpacing:2, marginBottom:10 }}>GEOGRAPHIC MIX</div>
                  <ResponsiveContainer width="100%" height={120}>
                    <PieChart>
                      <Pie data={geoData} cx="50%" cy="50%"
                        innerRadius={30} outerRadius={55}
                        dataKey="value" labelLine={false}>
                        {geoData.map((_,i) => (
                          <Cell key={i} fill={["#3b82f6","#ef4444"][i]||"#94a3b8"} />
                        ))}
                      </Pie>
                      <Tooltip contentStyle={{ background:"#071428",
                        border:"1px solid #1e3a5f", borderRadius:8, fontSize:11 }}
                        formatter={(v,n,p) => [`${p.payload.pct}%`, p.payload.name]} />
                    </PieChart>
                  </ResponsiveContainer>
                  <div style={{ display:"flex", gap:16, justifyContent:"center", marginTop:4 }}>
                    {geoData.map((g,i) => (
                      <div key={g.name} style={{ textAlign:"center" }}>
                        <div style={{ fontSize:14, fontWeight:900,
                          color:["#3b82f6","#ef4444"][i]||"#94a3b8" }}>{g.pct}%</div>
                        <div style={{ fontSize:10, color:"#475569" }}>{g.name}</div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Quick movers */}
                <div style={{ background:"#071428", border:"1px solid #0d1f3c",
                  borderRadius:14, padding:14 }}>
                  <div style={{ fontSize:10, color:"#334155", fontWeight:800,
                    letterSpacing:2, marginBottom:8 }}>TOP & BOTTOM</div>
                  {byPct.slice(0,2).concat(byPct.slice(-2)).map((h,i) => (
                    <div key={h.id} style={{ display:"flex", justifyContent:"space-between",
                      alignItems:"center", marginBottom:6 }}>
                      <div style={{ fontSize:12, fontWeight:700, color:"#94a3b8" }}>
                        {h.ticker}
                        <span style={{ fontSize:10, color:"#334155",
                          marginLeft:6 }}>{h.exchange}</span>
                      </div>
                      <div style={{ fontSize:12, fontWeight:800,
                        color:pnlColor(h.pnlPct) }}>{fmtPct(h.pnlPct)}</div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Position size chart */}
            <div style={{ background:"#071428", border:"1px solid #0d1f3c",
              borderRadius:14, padding:"16px 8px" }}>
              <div style={{ fontSize:10, color:"#334155", fontWeight:800,
                letterSpacing:2, paddingLeft:12, marginBottom:10 }}>
                POSITION SIZE (% of portfolio)
              </div>
              <ResponsiveContainer width="100%" height={160}>
                <BarChart layout="vertical"
                  data={enriched.filter(h=>h.value).sort((a,b)=>(b.value??0)-(a.value??0))
                    .map(h=>({ ...h, pct: (h.value/totalValue*100) }))}
                  margin={{ left:10, right:40, top:4, bottom:4 }}>
                  <XAxis type="number" tick={{ fill:"#334155", fontSize:9 }}
                    tickLine={false} tickFormatter={v=>`${v.toFixed(0)}%`} />
                  <YAxis dataKey="ticker" type="category"
                    tick={{ fill:"#64748b", fontSize:11 }} tickLine={false} width={45} />
                  <Tooltip contentStyle={{ background:"#071428",
                    border:"1px solid #1e3a5f", borderRadius:8, fontSize:11 }}
                    formatter={(v) => [`${v.toFixed(1)}%`, "Weight"]} />
                  <Bar dataKey="pct" radius={[0,4,4,0]}>
                    {enriched.filter(h=>h.value).sort((a,b)=>(b.value??0)-(a.value??0)).map((h,i) => (
                      <Cell key={i}
                        fill={h.value/totalValue > 0.25 ? "#f59e0b"
                          : h.value/totalValue > 0.15 ? "#6366f1" : "#3b82f6"} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
              <div style={{ fontSize:10, color:"#1e3a5f", paddingLeft:12, marginTop:4 }}>
                🟡 &gt;25% concentrated &nbsp; 🟣 15–25% heavy &nbsp; 🔵 &lt;15% balanced
              </div>
            </div>
          </div>
        )}

        {/* ══ HOLDINGS TAB ══ */}
        {tab==="holdings" && (
          <div>
            {holdings.length === 0 ? (
              <div style={{ textAlign:"center", padding:"80px 20px", color:"#1e3a5f" }}>
                <div style={{ fontSize:48, marginBottom:12 }}>📂</div>
                <div style={{ fontSize:14 }}>No holdings yet. Click "+ Add Holding" to start.</div>
              </div>
            ) : isMobile ? (
              /* ── MOBILE: stacked cards instead of a 10-column grid ── */
              <div>
                <div style={{ display:"flex", justifyContent:"space-between",
                  alignItems:"center", marginBottom:10, padding:"0 4px" }}>
                  <span style={{ fontSize:10, color:"#334155", fontWeight:700 }}>
                    {sorted.length} holdings · sorted by {sortKey}
                  </span>
                  <select value={sortKey} onChange={e=>toggleSort(e.target.value)}
                    style={{ background:"#071428", border:"1px solid #0d1f3c",
                      borderRadius:6, padding:"4px 8px", color:"#60a5fa",
                      fontSize:10, fontWeight:700, outline:"none" }}>
                    {[["value","Sort: Mkt Value"],["pnl","Sort: P&L"],
                      ["pnlPct","Sort: Return %"],["ticker","Sort: Ticker"]].map(([k,l])=>(
                      <option key={k} value={k}>{l}</option>
                    ))}
                  </select>
                </div>
                {sorted.map(h => (
                  <div key={h.id} style={{ background:"#071428",
                    border:"1px solid #0d1f3c", borderRadius:12,
                    padding:"14px 16px", marginBottom:8 }}>
                    <div style={{ display:"flex", justifyContent:"space-between",
                      alignItems:"flex-start", marginBottom:10 }}>
                      <div>
                        <div style={{ display:"flex", alignItems:"center", gap:6 }}>
                          <span style={{ fontWeight:900, fontSize:15, color:"#f1f5f9" }}>{h.ticker}</span>
                          <span style={{ fontSize:9, color:"#475569",
                            background:"#0d1f3c", padding:"1px 6px", borderRadius:4 }}>{h.exchange}</span>
                        </div>
                        <div style={{ fontSize:11, color:"#475569", marginTop:2 }}>
                          {h.shares} shares @ ${fmt(h.avgCost)}
                        </div>
                      </div>
                      <div style={{ textAlign:"right" }}>
                        <div style={{ fontSize:16, fontWeight:900, color:"#f1f5f9" }}>
                          {h.value ? `$${fmt(h.value)}` : "—"}
                        </div>
                        <div style={{ fontSize:12, fontWeight:800, color:pnlColor(h.pnl) }}>
                          {h.pnl != null ? `${fmtMoney(h.pnl)} (${fmtPct(h.pnlPct)})` : "—"}
                        </div>
                      </div>
                    </div>
                    <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr",
                      gap:8, fontSize:11, marginBottom:10,
                      borderTop:"1px solid #0d1f3c", paddingTop:10 }}>
                      <div>
                        <span style={{ color:"#334155" }}>Price: </span>
                        <span style={{ color: h.price ? "#f1f5f9" : "#334155", fontWeight:700 }}>
                          {h.price ? `$${fmt(h.price)}` : "—"}
                        </span>
                      </div>
                      <div>
                        <span style={{ color:"#334155" }}>Cost basis: </span>
                        <span style={{ color:"#64748b" }}>${fmt(h.cost)}</span>
                      </div>
                    </div>
                    <div style={{ display:"flex", gap:6 }}>
                      <button onClick={() => setModal(h)} style={{
                        flex:1, background:"#1e3a5f", border:"none", borderRadius:6,
                        color:"#60a5fa", fontSize:12, padding:"8px 0",
                        cursor:"pointer", fontWeight:700 }}>Edit</button>
                      <button onClick={() => deleteHolding(h.id)} style={{
                        flex:1, background:"#1c0505", border:"none", borderRadius:6,
                        color:"#ef4444", fontSize:12, padding:"8px 0",
                        cursor:"pointer", fontWeight:700 }}>Delete</button>
                    </div>
                  </div>
                ))}
                {/* Mobile totals card */}
                <div style={{ background:"#0d1f3c", borderRadius:12,
                  padding:"14px 16px", marginTop:4 }}>
                  <div style={{ display:"flex", justifyContent:"space-between" }}>
                    <span style={{ fontWeight:800, color:"#60a5fa", fontSize:13 }}>TOTAL</span>
                    <div style={{ textAlign:"right" }}>
                      <div style={{ fontWeight:900, color:"#f1f5f9", fontSize:15 }}>${fmt(totalValue)}</div>
                      <div style={{ fontWeight:800, color:pnlColor(totalPnl), fontSize:12 }}>
                        {fmtMoney(totalPnl)} ({fmtPct(totalPnlPct)})
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              /* ── DESKTOP: full grid table ── */
              <div>
                {/* Table header */}
                <div style={{ background:"#071428", borderRadius:"12px 12px 0 0",
                  border:"1px solid #0d1f3c", borderBottom:"none" }}>
                  <div style={{ display:"grid",
                    gridTemplateColumns:"80px 60px 70px 80px 80px 80px 80px 80px 60px 50px",
                    gap:4, padding:"10px 14px",
                    fontSize:9, color:"#334155", fontWeight:800, letterSpacing:1 }}>
                    {[
                      ["ticker","TICKER"], ["exchange","MKT"], ["shares","SHARES"],
                      ["avgCost","AVG COST"], ["price","PRICE"], ["cost","COST BASIS"],
                      ["value","MKT VALUE"], ["pnl","P&L"], ["pnlPct","RETURN"],
                      [null,"ACTION"],
                    ].map(([key, label]) => (
                      <div key={label}
                        onClick={() => key && toggleSort(key)}
                        style={{ cursor: key ? "pointer" : "default",
                          color: sortKey===key ? "#60a5fa" : "#334155",
                          userSelect:"none" }}>
                        {label}{sortKey===key ? (sortDir>0?" ↑":" ↓") : ""}
                      </div>
                    ))}
                  </div>
                </div>

                {/* Rows */}
                <div style={{ border:"1px solid #0d1f3c", borderRadius:"0 0 12px 12px",
                  overflow:"hidden" }}>
                  {sorted.map((h, i) => (
                    <div key={h.id} style={{
                      display:"grid",
                      gridTemplateColumns:"80px 60px 70px 80px 80px 80px 80px 80px 60px 50px",
                      gap:4, padding:"12px 14px", alignItems:"center",
                      background: i%2===0 ? "#071428" : "#050f1f",
                      borderBottom:"1px solid #0d1f3c",
                      fontSize:12 }}>
                      <div style={{ fontWeight:800, color:"#e2e8f0" }}>{h.ticker}</div>
                      <div style={{ fontSize:10, color:"#475569" }}>{h.exchange}</div>
                      <div style={{ color:"#94a3b8" }}>{h.shares}</div>
                      <div style={{ color:"#94a3b8" }}>${fmt(h.avgCost)}</div>
                      <div style={{ color: h.price ? "#f1f5f9" : "#334155", fontWeight:700 }}>
                        {h.price ? `$${fmt(h.price)}` : "—"}
                      </div>
                      <div style={{ color:"#64748b" }}>${fmt(h.cost)}</div>
                      <div style={{ color:"#f1f5f9", fontWeight:700 }}>
                        {h.value ? `$${fmt(h.value)}` : "—"}
                      </div>
                      <div style={{ fontWeight:800, color:pnlColor(h.pnl) }}>
                        {h.pnl != null ? fmtMoney(h.pnl) : "—"}
                      </div>
                      <div style={{ fontWeight:800, color:pnlColor(h.pnlPct) }}>
                        {h.pnlPct != null ? fmtPct(h.pnlPct) : "—"}
                      </div>
                      <div style={{ display:"flex", gap:4 }}>
                        <button onClick={() => setModal(h)}
                          style={{ background:"#1e3a5f", border:"none", borderRadius:4,
                            color:"#60a5fa", fontSize:11, padding:"4px 8px",
                            cursor:"pointer", fontWeight:700 }}>Edit</button>
                        <button onClick={() => deleteHolding(h.id)}
                          style={{ background:"#1c0505", border:"none", borderRadius:4,
                            color:"#ef4444", fontSize:11, padding:"4px 8px",
                            cursor:"pointer", fontWeight:700 }}>×</button>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Footer totals */}
                <div style={{ display:"grid",
                  gridTemplateColumns:"80px 60px 70px 80px 80px 80px 80px 80px 60px 50px",
                  gap:4, padding:"12px 14px", marginTop:2,
                  background:"#0d1f3c", borderRadius:10, fontSize:12 }}>
                  <div style={{ fontWeight:800, color:"#60a5fa",
                    gridColumn:"1/6" }}>TOTAL</div>
                  <div style={{ color:"#64748b" }}>${fmt(totalCost)}</div>
                  <div style={{ fontWeight:800, color:"#f1f5f9" }}>${fmt(totalValue)}</div>
                  <div style={{ fontWeight:800, color:pnlColor(totalPnl) }}>{fmtMoney(totalPnl)}</div>
                  <div style={{ fontWeight:800, color:pnlColor(totalPnlPct) }}>{fmtPct(totalPnlPct)}</div>
                  <div />
                </div>

                {/* Annualised return table */}
                <div style={{ marginTop:16, background:"#071428",
                  border:"1px solid #0d1f3c", borderRadius:14, padding:16 }}>
                  <div style={{ fontSize:10, color:"#334155", fontWeight:800,
                    letterSpacing:2, marginBottom:12 }}>ANNUALISED RETURN (CAGR)</div>
                  <div style={{ display:"flex", flexDirection:"column", gap:8 }}>
                    {enriched.filter(h=>h.annualised!=null).sort((a,b)=>b.annualised-a.annualised)
                      .map(h => (
                      <div key={h.id} style={{ display:"flex", alignItems:"center", gap:10 }}>
                        <div style={{ width:55, fontSize:12, fontWeight:700, color:"#94a3b8" }}>{h.ticker}</div>
                        <div style={{ flex:1, height:8, background:"#0d1f3c", borderRadius:4, overflow:"hidden" }}>
                          <div style={{
                            width:`${Math.min(Math.abs(h.annualised), 100)}%`,
                            height:"100%", borderRadius:4,
                            background: h.annualised>=0 ? "#22c55e" : "#ef4444",
                            transition:"width 0.8s ease" }} />
                        </div>
                        <div style={{ width:70, fontSize:12, fontWeight:800,
                          color:pnlColor(h.annualised), textAlign:"right" }}>
                          {fmtPct(h.annualised)}/yr
                        </div>
                        <div style={{ fontSize:10, color:"#334155" }}>
                          since {h.buyDate}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* ══ ALLOCATION TAB ══ */}
        {tab==="allocation" && (
          <div>
            {/* Concentration warning */}
            {enriched.some(h => h.value && h.value/totalValue > 0.25) && (
              <div style={{ background:"#1c1204", border:"1px solid #f59e0b44",
                borderRadius:10, padding:14, marginBottom:16,
                display:"flex", gap:12, alignItems:"center" }}>
                <div style={{ fontSize:20 }}>⚠️</div>
                <div>
                  <div style={{ fontSize:13, fontWeight:700, color:"#fbbf24" }}>
                    Concentration Risk Detected
                  </div>
                  <div style={{ fontSize:12, color:"#78716c" }}>
                    {enriched.filter(h=>h.value&&h.value/totalValue>0.25)
                      .map(h=>`${h.ticker} (${(h.value/totalValue*100).toFixed(0)}%)`).join(", ")} exceed 25% of portfolio.
                    Consider trimming to reduce single-stock risk.
                  </div>
                </div>
              </div>
            )}

            <div className="responsive-2col" style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:14, marginBottom:14 }}>
              {/* Sector breakdown */}
              <div style={{ background:"#071428", border:"1px solid #0d1f3c",
                borderRadius:14, padding:16 }}>
                <div style={{ fontSize:10, color:"#334155", fontWeight:800,
                  letterSpacing:2, marginBottom:12 }}>SECTOR BREAKDOWN</div>
                {sectorData.map(s => (
                  <div key={s.name} style={{ marginBottom:10 }}>
                    <div style={{ display:"flex", justifyContent:"space-between",
                      marginBottom:4 }}>
                      <span style={{ fontSize:12, color:"#94a3b8", fontWeight:600 }}>{s.name}</span>
                      <span style={{ fontSize:12, fontWeight:800,
                        color:SECTOR_COLORS[s.name]||"#94a3b8" }}>{s.pct}%</span>
                    </div>
                    <div style={{ height:6, background:"#0d1f3c", borderRadius:3, overflow:"hidden" }}>
                      <div style={{ width:`${s.pct}%`, height:"100%", borderRadius:3,
                        background:SECTOR_COLORS[s.name]||"#94a3b8" }} />
                    </div>
                  </div>
                ))}
              </div>

              {/* Ideal vs actual */}
              <div style={{ background:"#071428", border:"1px solid #0d1f3c",
                borderRadius:14, padding:16 }}>
                <div style={{ fontSize:10, color:"#334155", fontWeight:800,
                  letterSpacing:2, marginBottom:12 }}>IDEAL VS ACTUAL ALLOCATION</div>
                {[
                  { name:"Technology",    ideal:25 },
                  { name:"Financials",    ideal:20 },
                  { name:"Healthcare",    ideal:15 },
                  { name:"Consumer Staples", ideal:10 },
                  { name:"Industrials",   ideal:10 },
                  { name:"Real Estate",   ideal:10 },
                  { name:"Other",         ideal:10 },
                ].map(row => {
                  const actual = +((sectorMap[row.name]||0)/totalValue*100).toFixed(1);
                  const diff   = actual - row.ideal;
                  return (
                    <div key={row.name} style={{ marginBottom:8 }}>
                      <div style={{ display:"flex", justifyContent:"space-between",
                        fontSize:11, marginBottom:3 }}>
                        <span style={{ color:"#64748b" }}>{row.name}</span>
                        <span style={{ color: Math.abs(diff)>10?"#f59e0b":"#475569" }}>
                          {actual}% <span style={{ color:"#334155" }}>/ {row.ideal}%</span>
                          {" "}<span style={{ color:pnlColor(diff),fontWeight:700 }}>
                            {diff>0?"+":""}{diff.toFixed(1)}%
                          </span>
                        </span>
                      </div>
                      <div style={{ height:5, background:"#0d1f3c", borderRadius:2,
                        position:"relative", overflow:"hidden" }}>
                        <div style={{ position:"absolute", top:0, left:0,
                          width:`${Math.min(row.ideal,100)}%`, height:"100%",
                          background:"#1e3a5f", borderRadius:2 }} />
                        <div style={{ position:"absolute", top:0, left:0,
                          width:`${Math.min(actual,100)}%`, height:"100%",
                          background: Math.abs(diff)>10?"#f59e0b":
                            SECTOR_COLORS[row.name]||"#3b82f6",
                          borderRadius:2, opacity:0.8 }} />
                      </div>
                    </div>
                  );
                })}
                <div style={{ fontSize:10, color:"#1e3a5f", marginTop:8 }}>
                  Target: well-diversified long-term portfolio · Buffett-style allocation
                </div>
              </div>
            </div>

            {/* Stock weight table */}
            <div style={{ background:"#071428", border:"1px solid #0d1f3c",
              borderRadius:14, padding:16 }}>
              <div style={{ fontSize:10, color:"#334155", fontWeight:800,
                letterSpacing:2, marginBottom:12 }}>INDIVIDUAL POSITION WEIGHTS</div>
              {enriched.filter(h=>h.value).sort((a,b)=>b.value-a.value).map(h => {
                const weight = h.value/totalValue*100;
                const over   = weight > 15;
                return (
                  <div key={h.id} style={{ display:"flex", alignItems:"center",
                    gap:10, marginBottom:10 }}>
                    <div style={{ width:50 }}>
                      <div style={{ fontSize:12, fontWeight:800, color:"#e2e8f0" }}>{h.ticker}</div>
                      <div style={{ fontSize:9, color:"#334155" }}>{h.sector}</div>
                    </div>
                    <div style={{ flex:1, height:10, background:"#0d1f3c",
                      borderRadius:5, overflow:"hidden" }}>
                      <div style={{ width:`${Math.min(weight,100)}%`, height:"100%",
                        borderRadius:5, background: weight>25?"#f59e0b":
                          weight>15?"#6366f1":"#3b82f6" }} />
                    </div>
                    <div style={{ width:40, fontSize:12, fontWeight:800,
                      color: weight>25?"#f59e0b":weight>15?"#a78bfa":"#60a5fa",
                      textAlign:"right" }}>{weight.toFixed(1)}%</div>
                    <div style={{ width:80, fontSize:11,
                      color: pnlColor(h.pnlPct), textAlign:"right" }}>
                      {fmtPct(h.pnlPct)}
                    </div>
                    {over && <div style={{ fontSize:9, color:"#f59e0b", fontWeight:700 }}>HEAVY</div>}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* ══ AI REVIEW TAB ══ */}
        {tab==="ai review" && (
          <div>
            <div style={{ background:"#071428", border:"1px solid #0d1f3c",
              borderRadius:14, padding:24, marginBottom:16 }}>
              <div style={{ display:"flex", justifyContent:"space-between",
                alignItems:"flex-start", marginBottom:20, flexWrap:"wrap", gap:12 }}>
                <div>
                  <div style={{ fontSize:11, fontWeight:800, color:"#3b82f6",
                    letterSpacing:2 }}>AI PORTFOLIO MANAGER</div>
                  <div style={{ fontSize:13, color:"#334155", marginTop:3 }}>
                    Full portfolio analysis · Buffett-style long-term lens
                  </div>
                </div>
                <button onClick={getAIReview} disabled={aiLoading} style={{
                  background:"linear-gradient(135deg,#1d4ed8,#6366f1)", color:"#fff",
                  border:"none", borderRadius:10, padding:"12px 24px",
                  fontWeight:800, fontSize:13, cursor:"pointer",
                  opacity:aiLoading?0.7:1 }}>
                  {aiLoading ? "Analysing portfolio…" : "Run AI Portfolio Review"}
                </button>
              </div>

              {/* Portfolio snapshot for AI context */}
              <div style={{ display:"grid", gridTemplateColumns:"repeat(3,1fr)",
                gap:8, marginBottom:20 }}>
                {[
                  { l:"Total Return", v:fmtPct(totalPnlPct), c:pnlColor(totalPnlPct) },
                  { l:"Total P&L",    v:fmtMoney(totalPnl),  c:pnlColor(totalPnl) },
                  { l:"Holdings",     v:holdings.length,     c:"#60a5fa" },
                  { l:"Best",         v:best ? `${best.ticker} ${fmtPct(best.pnlPct)}` : "—", c:"#22c55e" },
                  { l:"Worst",        v:worst ? `${worst.ticker} ${fmtPct(worst.pnlPct)}` : "—", c:pnlColor(worst?.pnlPct) },
                  { l:"Sectors",      v:sectorData.length,   c:"#a78bfa" },
                ].map(s => (
                  <div key={s.l} style={{ background:"#050f1f", borderRadius:8,
                    padding:"10px 14px" }}>
                    <div style={{ fontSize:9, color:"#334155", fontWeight:700 }}>{s.l}</div>
                    <div style={{ fontSize:14, fontWeight:800, color:s.c }}>{s.v}</div>
                  </div>
                ))}
              </div>

              {aiText ? (
                <div style={{ borderLeft:"3px solid #1d4ed8", paddingLeft:20 }}>
                  <div style={{ fontSize:13, color:"#cbd5e1", lineHeight:2, whiteSpace:"pre-wrap" }}>
                    {aiText}
                  </div>
                </div>
              ) : (
                <div style={{ textAlign:"center", padding:"40px 0", color:"#0d1f3c" }}>
                  <div style={{ fontSize:40, marginBottom:12 }}>🧠</div>
                  <div style={{ fontSize:13 }}>
                    Click "Run AI Portfolio Review" to get a full professional assessment of your portfolio —
                    what to buy, hold, trim, and how to improve diversification.
                  </div>
                </div>
              )}
            </div>

            {/* Quick action checklist */}
            <div style={{ background:"#071428", border:"1px solid #0d1f3c",
              borderRadius:14, padding:20 }}>
              <div style={{ fontSize:10, color:"#334155", fontWeight:800,
                letterSpacing:2, marginBottom:14 }}>PORTFOLIO HEALTH CHECKLIST</div>
              {[
                { check: holdings.length >= 8,
                  label:"Minimum 8 holdings for diversification",
                  fix:`Currently ${holdings.length}. Add more stocks.` },
                { check: !enriched.some(h=>h.value&&h.value/totalValue>0.25),
                  label:"No single position >25% of portfolio",
                  fix:enriched.filter(h=>h.value&&h.value/totalValue>0.25).map(h=>h.ticker).join(", ")+" needs trimming" },
                { check: geoData.length >= 2,
                  label:"Exposure to multiple markets",
                  fix:"Add HK stocks for geographic diversification" },
                { check: sectorData.length >= 4,
                  label:"At least 4 sectors represented",
                  fix:`Currently ${sectorData.length} sectors` },
                { check: enriched.some(h=>["Real Estate","Consumer Staples"].includes(h.sector)),
                  label:"Defensive sectors present (Staples / REIT)",
                  fix:"Add JNJ, PG, KO, O for stability" },
                { check: enriched.filter(h=>h.pnlPct!=null&&h.pnlPct>0).length >
                    enriched.filter(h=>h.pnlPct!=null&&h.pnlPct<0).length,
                  label:"More winners than losers",
                  fix:"Review underperformers — cut or hold?" },
              ].map((item, i) => (
                <div key={i} style={{ display:"flex", gap:12, marginBottom:12,
                  alignItems:"flex-start" }}>
                  <div style={{ width:20, height:20, borderRadius:"50%", flexShrink:0,
                    background: item.check ? "#052e16" : "#1c0505",
                    border:`1px solid ${item.check?"#22c55e":"#ef4444"}`,
                    display:"flex", alignItems:"center", justifyContent:"center",
                    fontSize:11, color:item.check?"#22c55e":"#ef4444", fontWeight:800 }}>
                    {item.check ? "✓" : "✗"}
                  </div>
                  <div>
                    <div style={{ fontSize:12, fontWeight:700,
                      color: item.check ? "#4ade80" : "#e2e8f0" }}>{item.label}</div>
                    {!item.check && (
                      <div style={{ fontSize:11, color:"#f87171", marginTop:2 }}>→ {item.fix}</div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* ── MODALS ── */}
      {modal === "add" && (
        <HoldingModal onSave={addHolding} onClose={() => setModal(null)} />
      )}
      {modal && modal !== "add" && (
        <HoldingModal initial={modal} onSave={editHolding} onClose={() => setModal(null)} />
      )}

      {/* ── TOAST ── */}
      {toast && <Toast msg={toast} onClose={() => setToast("")} />}

      <style>{`
        * { box-sizing:border-box }
        ::-webkit-scrollbar { width:4px }
        ::-webkit-scrollbar-track { background:#030810 }
        ::-webkit-scrollbar-thumb { background:#0d1f3c; border-radius:2px }
        input::placeholder { color:#1e3a5f }
        input[type=date]::-webkit-calendar-picker-indicator { filter:invert(0.3) }
        @media (max-width: 640px) {
          .responsive-2col { grid-template-columns: 1fr !important; }
        }
      `}</style>
    </div>
  );
}
