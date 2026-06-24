import { useState, useEffect, useCallback } from "react";
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, AreaChart, Area, LineChart, Line,
  Cell, ReferenceLine
} from "recharts";

// ── Static macro event database ───────────────────────────────────
const YEAR = 2026;

const FED_MEETINGS = [
  { date:"2026-01-28", decision:"Hold 4.25-4.50%", actual:true,  surprise:false },
  { date:"2026-03-18", decision:"Hold 4.25-4.50%", actual:true,  surprise:false },
  { date:"2026-05-06", decision:"Cut -0.25%",       actual:true,  surprise:true  },
  { date:"2026-06-17", decision:"Hold 4.00-4.25%", actual:false, surprise:false },
  { date:"2026-07-29", decision:"TBD",              actual:false, surprise:false },
  { date:"2026-09-16", decision:"TBD",              actual:false, surprise:false },
  { date:"2026-10-28", decision:"TBD",              actual:false, surprise:false },
  { date:"2026-12-09", decision:"TBD",              actual:false, surprise:false },
];

const MACRO_EVENTS = [
  // ── Jan ──
  { id:1,  date:"2026-01-08", type:"CPI",      title:"US CPI — Dec 2025",       impact:"HIGH",   actual:"2.9%",   prev:"2.7%", forecast:"2.8%",  beat:false, note:"Inflation ticked up — Fed holds" },
  { id:2,  date:"2026-01-10", type:"JOBS",     title:"US Non-Farm Payrolls",     impact:"HIGH",   actual:"256k",   prev:"212k", forecast:"180k",  beat:true,  note:"Strong jobs — market rallied" },
  { id:3,  date:"2026-01-30", type:"GDP",      title:"US GDP Q4 2025",           impact:"HIGH",   actual:"2.3%",   prev:"2.8%", forecast:"2.4%",  beat:false, note:"Slowdown confirmed" },
  // ── Feb ──
  { id:4,  date:"2026-02-12", type:"CPI",      title:"US CPI — Jan 2026",       impact:"HIGH",   actual:"3.1%",   prev:"2.9%", forecast:"2.9%",  beat:false, note:"Hot print — delayed cut expectations" },
  { id:5,  date:"2026-02-14", type:"RETAIL",   title:"US Retail Sales",          impact:"MEDIUM", actual:"-0.9%",  prev:"0.4%", forecast:"-0.1%", beat:false, note:"Consumer pulling back" },
  { id:6,  date:"2026-02-20", type:"PMI",      title:"US Manufacturing PMI",     impact:"MEDIUM", actual:"51.2",   prev:"49.8", forecast:"50.2",  beat:true,  note:"Back in expansion territory" },
  // ── Mar ──
  { id:7,  date:"2026-03-11", type:"CPI",      title:"US CPI — Feb 2026",       impact:"HIGH",   actual:"2.8%",   prev:"3.1%", forecast:"2.9%",  beat:true,  note:"Cooling — cut hopes rise" },
  { id:8,  date:"2026-03-13", type:"JOBS",     title:"US Non-Farm Payrolls",     impact:"HIGH",   actual:"150k",   prev:"189k", forecast:"170k",  beat:false, note:"Labour market softening" },
  { id:9,  date:"2026-03-26", type:"GDP",      title:"US GDP Q4 Final",          impact:"MEDIUM", actual:"2.3%",   prev:"2.8%", forecast:"2.3%",  beat:true,  note:"In line — no surprise" },
  // ── Apr ──
  { id:10, date:"2026-04-10", type:"CPI",      title:"US CPI — Mar 2026",       impact:"HIGH",   actual:"2.6%",   prev:"2.8%", forecast:"2.7%",  beat:true,  note:"Continued disinflation" },
  { id:11, date:"2026-04-15", type:"TARIFF",   title:"US-China Tariff Decision", impact:"HIGH",   actual:"90d Pause", prev:"145%", forecast:"Pause", beat:true, note:"Market surged on pause" },
  { id:12, date:"2026-04-17", type:"RETAIL",   title:"US Retail Sales — Mar",    impact:"MEDIUM", actual:"1.4%",   prev:"-0.9%", forecast:"0.6%", beat:true,  note:"Consumers front-loading" },
  { id:13, date:"2026-04-30", type:"GDP",      title:"US GDP Q1 2026 Adv.",      impact:"HIGH",   actual:"-0.3%",  prev:"2.3%", forecast:"0.4%",  beat:false, note:"Tariff shock hit growth" },
  // ── May ──
  { id:14, date:"2026-05-12", type:"CPI",      title:"US CPI — Apr 2026",       impact:"HIGH",   actual:"2.3%",   prev:"2.6%", forecast:"2.5%",  beat:true,  note:"Fastest cooling in 2yrs" },
  { id:15, date:"2026-05-08", type:"JOBS",     title:"US Non-Farm Payrolls",     impact:"HIGH",   actual:"177k",   prev:"228k", forecast:"138k",  beat:true,  note:"Solid jobs — soft landing hope" },
  { id:16, date:"2026-05-15", type:"RETAIL",   title:"US Retail Sales — Apr",    impact:"MEDIUM", actual:"-0.1%",  prev:"1.4%", forecast:"0.2%",  beat:false, note:"Front-loading fades" },
  // ── Jun (upcoming) ──
  { id:17, date:"2026-06-11", type:"CPI",      title:"US CPI — May 2026",       impact:"HIGH",   actual:null,     prev:"2.3%", forecast:"2.2%",  beat:null,  note:"Key for June Fed decision" },
  { id:18, date:"2026-06-05", type:"JOBS",     title:"US Non-Farm Payrolls",     impact:"HIGH",   actual:null,     prev:"177k", forecast:"165k",  beat:null,  note:"Labour market watch" },
  { id:19, date:"2026-06-17", type:"FED",      title:"FOMC Decision — June",     impact:"HIGH",   actual:null,     prev:"4.00-4.25%", forecast:"Hold", beat:null, note:"Rate path clarity" },
  { id:20, date:"2026-06-25", type:"GDP",      title:"US GDP Q1 Final",          impact:"MEDIUM", actual:null,     prev:"-0.3%", forecast:"-0.3%", beat:null, note:"Confirms Q1 weakness" },
  // ── Jul-Dec (upcoming) ──
  { id:21, date:"2026-07-10", type:"CPI",      title:"US CPI — Jun 2026",       impact:"HIGH",   actual:null,     prev:"2.2%", forecast:"2.1%",  beat:null,  note:"" },
  { id:22, date:"2026-07-29", type:"FED",      title:"FOMC Decision — July",     impact:"HIGH",   actual:null,     prev:"4.00%", forecast:"Cut?",  beat:null, note:"" },
  { id:23, date:"2026-07-30", type:"GDP",      title:"US GDP Q2 2026 Adv.",      impact:"HIGH",   actual:null,     prev:"-0.3%", forecast:"1.2%",  beat:null, note:"" },
  { id:24, date:"2026-08-13", type:"CPI",      title:"US CPI — Jul 2026",       impact:"HIGH",   actual:null,     prev:"2.1%", forecast:"2.0%",  beat:null,  note:"" },
  { id:25, date:"2026-08-20", type:"JOBS",     title:"US Non-Farm Payrolls",     impact:"HIGH",   actual:null,     prev:"165k", forecast:"160k",  beat:null,  note:"" },
  { id:26, date:"2026-09-10", type:"CPI",      title:"US CPI — Aug 2026",       impact:"HIGH",   actual:null,     prev:"2.0%", forecast:"1.9%",  beat:null,  note:"" },
  { id:27, date:"2026-09-16", type:"FED",      title:"FOMC Decision — Sep",      impact:"HIGH",   actual:null,     prev:"4.00%", forecast:"Cut -0.25%", beat:null, note:"" },
  { id:28, date:"2026-10-09", type:"CPI",      title:"US CPI — Sep 2026",       impact:"HIGH",   actual:null,     prev:"1.9%", forecast:"1.8%",  beat:null,  note:"" },
  { id:29, date:"2026-10-28", type:"FED",      title:"FOMC Decision — Oct",      impact:"HIGH",   actual:null,     prev:"3.75%", forecast:"Hold",  beat:null, note:"" },
  { id:30, date:"2026-10-29", type:"GDP",      title:"US GDP Q3 2026 Adv.",      impact:"HIGH",   actual:null,     prev:"1.2%", forecast:"2.0%",  beat:null,  note:"" },
  { id:31, date:"2026-11-12", type:"CPI",      title:"US CPI — Oct 2026",       impact:"HIGH",   actual:null,     prev:"1.8%", forecast:"1.8%",  beat:null,  note:"" },
  { id:32, date:"2026-12-09", type:"FED",      title:"FOMC Decision — Dec",      impact:"HIGH",   actual:null,     prev:"3.75%", forecast:"Cut?",  beat:null, note:"" },
  { id:33, date:"2026-12-10", type:"CPI",      title:"US CPI — Nov 2026",       impact:"HIGH",   actual:null,     prev:"1.8%", forecast:"1.7%",  beat:null,  note:"" },
  // HK / China events
  { id:34, date:"2026-01-15", type:"CHINA",    title:"China GDP Q4 2025",        impact:"HIGH",   actual:"5.0%",   prev:"4.6%", forecast:"4.9%",  beat:true,  note:"Beat — HK market rallied" },
  { id:35, date:"2026-02-25", type:"PBOC",     title:"PBOC Rate Decision",       impact:"HIGH",   actual:"Hold 3.1%", prev:"3.1%", forecast:"Hold", beat:true, note:"Stable policy" },
  { id:36, date:"2026-04-16", type:"CHINA",    title:"China GDP Q1 2026",        impact:"HIGH",   actual:"4.5%",   prev:"5.0%", forecast:"4.7%",  beat:false, note:"Trade war impact visible" },
  { id:37, date:"2026-06-20", type:"CHINA",    title:"China CPI — May 2026",     impact:"MEDIUM", actual:null,     prev:"-0.1%", forecast:"0.1%", beat:null,  note:"Deflation risk" },
  { id:38, date:"2026-07-15", type:"CHINA",    title:"China GDP Q2 2026",        impact:"HIGH",   actual:null,     prev:"4.5%", forecast:"4.8%",  beat:null,  note:"" },
  { id:39, date:"2026-08-05", type:"PBOC",     title:"PBOC Rate Decision",       impact:"HIGH",   actual:null,     prev:"3.1%", forecast:"Cut?",  beat:null,  note:"" },
];

const EARNINGS = [
  // Q1 2026 earnings (reported Apr-May)
  { id:1,  ticker:"AAPL",  date:"2026-05-01", qtr:"Q1 2026", eps:"1.65",   epsEst:"1.62",  rev:"95.4B",  beat:true,  guidance:"positive", mktReact:"+2.1%" },
  { id:2,  ticker:"MSFT",  date:"2026-04-29", qtr:"Q1 2026", eps:"3.22",   epsEst:"3.18",  rev:"70.1B",  beat:true,  guidance:"positive", mktReact:"+3.4%" },
  { id:3,  ticker:"GOOGL", date:"2026-04-29", qtr:"Q1 2026", eps:"2.81",   epsEst:"2.70",  rev:"90.2B",  beat:true,  guidance:"neutral",  mktReact:"+5.0%" },
  { id:4,  ticker:"META",  date:"2026-04-30", qtr:"Q1 2026", eps:"6.43",   epsEst:"6.20",  rev:"42.3B",  beat:true,  guidance:"positive", mktReact:"+4.5%" },
  { id:5,  ticker:"AMZN",  date:"2026-05-02", qtr:"Q1 2026", eps:"1.59",   epsEst:"1.47",  rev:"187.8B", beat:true,  guidance:"positive", mktReact:"+6.2%" },
  { id:6,  ticker:"NVDA",  date:"2026-05-28", qtr:"Q1 2026", eps:"0.96",   epsEst:"0.88",  rev:"44.1B",  beat:true,  guidance:"positive", mktReact:"+9.3%" },
  { id:7,  ticker:"JPM",   date:"2026-04-14", qtr:"Q1 2026", eps:"4.79",   epsEst:"4.55",  rev:"46.0B",  beat:true,  guidance:"neutral",  mktReact:"+1.8%" },
  { id:8,  ticker:"JNJ",   date:"2026-04-15", qtr:"Q1 2026", eps:"2.77",   epsEst:"2.58",  rev:"22.8B",  beat:true,  guidance:"raised",   mktReact:"+2.8%" },
  // Q2 2026 earnings (upcoming Jul-Aug)
  { id:9,  ticker:"AAPL",  date:"2026-07-31", qtr:"Q2 2026", eps:null,     epsEst:"1.72",  rev:null,     beat:null,  guidance:null,       mktReact:null },
  { id:10, ticker:"MSFT",  date:"2026-07-29", qtr:"Q2 2026", eps:null,     epsEst:"3.40",  rev:null,     beat:null,  guidance:null,       mktReact:null },
  { id:11, ticker:"GOOGL", date:"2026-07-29", qtr:"Q2 2026", eps:null,     epsEst:"2.95",  rev:null,     beat:null,  guidance:null,       mktReact:null },
  { id:12, ticker:"META",  date:"2026-07-30", qtr:"Q2 2026", eps:null,     epsEst:"6.80",  rev:null,     beat:null,  guidance:null,       mktReact:null },
  { id:13, ticker:"AMZN",  date:"2026-08-01", qtr:"Q2 2026", eps:null,     epsEst:"1.68",  rev:null,     beat:null,  guidance:null,       mktReact:null },
  { id:14, ticker:"NVDA",  date:"2026-08-27", qtr:"Q2 2026", eps:null,     epsEst:"1.04",  rev:null,     beat:null,  guidance:null,       mktReact:null },
  { id:15, ticker:"JPM",   date:"2026-07-14", qtr:"Q2 2026", eps:null,     epsEst:"4.90",  rev:null,     beat:null,  guidance:null,       mktReact:null },
  { id:16, ticker:"0700",  date:"2026-08-14", qtr:"Q2 2026", eps:null,     epsEst:"5.20",  rev:null,     beat:null,  guidance:null,       mktReact:null },
  { id:17, ticker:"9988",  date:"2026-08-20", qtr:"Q2 2026", eps:null,     epsEst:"1.85",  rev:null,     beat:null,  guidance:null,       mktReact:null },
];

// ── Type config ───────────────────────────────────────────────────
const TYPE_CONFIG = {
  FED:    { color:"#ef4444", bg:"#1c0505", icon:"🏦", label:"Fed Meeting" },
  CPI:    { color:"#f59e0b", bg:"#1c1204", icon:"📊", label:"CPI Inflation" },
  JOBS:   { color:"#22c55e", bg:"#052e16", icon:"👥", label:"Jobs Report" },
  GDP:    { color:"#3b82f6", bg:"#0d1f3c", icon:"📈", label:"GDP Data" },
  RETAIL: { color:"#a78bfa", bg:"#1e0a3c", icon:"🛒", label:"Retail Sales" },
  PMI:    { color:"#06b6d4", bg:"#0a1f24", icon:"🏭", label:"PMI" },
  TARIFF: { color:"#f97316", bg:"#1c0a00", icon:"🌐", label:"Trade/Tariff" },
  CHINA:  { color:"#ef4444", bg:"#1c0505", icon:"🇨🇳", label:"China Data" },
  PBOC:   { color:"#ec4899", bg:"#1c0510", icon:"🏦", label:"PBOC" },
};

const IMPACT_COLOR = { HIGH:"#ef4444", MEDIUM:"#f59e0b", LOW:"#22c55e" };

// ── Helpers ───────────────────────────────────────────────────────
const today = new Date("2026-06-14");
const todayStr = "2026-06-14";

function daysFrom(dateStr) {
  const d = new Date(dateStr);
  return Math.round((d - today) / 86400000);
}

function formatDate(dateStr) {
  return new Date(dateStr).toLocaleDateString("en-US",
    { month:"short", day:"numeric", weekday:"short" });
}

function getMonthName(m) {
  return ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"][m];
}

// ── CPI trend data ────────────────────────────────────────────────
const CPI_TREND = [
  { m:"Jun 25", cpi:2.9 }, { m:"Jul 25", cpi:2.9 }, { m:"Aug 25", cpi:2.5 },
  { m:"Sep 25", cpi:2.4 }, { m:"Oct 25", cpi:2.6 }, { m:"Nov 25", cpi:2.7 },
  { m:"Dec 25", cpi:2.9 }, { m:"Jan 26", cpi:3.1 }, { m:"Feb 26", cpi:2.8 },
  { m:"Mar 26", cpi:2.6 }, { m:"Apr 26", cpi:2.3 }, { m:"May 26", cpi:null },
];

const FED_RATE_HIST = [
  { m:"Jan 25", rate:4.50 }, { m:"Mar 25", rate:4.50 }, { m:"May 25", rate:4.25 },
  { m:"Jun 25", rate:4.25 }, { m:"Jul 25", rate:4.25 }, { m:"Sep 25", rate:4.25 },
  { m:"Oct 25", rate:4.25 }, { m:"Dec 25", rate:4.25 }, { m:"Jan 26", rate:4.25 },
  { m:"Mar 26", rate:4.25 }, { m:"May 26", rate:4.00 }, { m:"Jun 26", rate:4.00 },
];

// ═══════════════════════════════════════════════════════════════
// MAIN APP
// ═══════════════════════════════════════════════════════════════
export default function App() {
  const [tab,         setTab]         = useState("calendar");
  const [filter,      setFilter]      = useState("ALL");
  const [viewMonth,   setViewMonth]   = useState(5); // June = index 5 (0-based)
  const [watchlist,   setWatchlist]   = useState(["AAPL","MSFT","NVDA","0700","JNJ"]);
  const [selectedEvent, setSelectedEvent] = useState(null);
  const [aiText,      setAiText]      = useState("");
  const [aiLoading,   setAiLoading]   = useState(false);
  const [aiEvent,     setAiEvent]     = useState(null);
  const [newTicker,   setNewTicker]   = useState("");

  // ── Filter events ──────────────────────────────────────────────
  const allEvents = [...MACRO_EVENTS]
    .sort((a,b) => new Date(a.date) - new Date(b.date));

  const filtered = allEvents.filter(e =>
    filter === "ALL" || e.type === filter
  );

  // ── Month view ─────────────────────────────────────────────────
  const monthEvents = allEvents.filter(e => {
    const d = new Date(e.date);
    return d.getFullYear() === YEAR && d.getMonth() === viewMonth;
  });

  const monthEarnings = EARNINGS.filter(e => {
    const d = new Date(e.date);
    return d.getFullYear() === YEAR && d.getMonth() === viewMonth
      && watchlist.includes(e.ticker);
  });

  // ── Upcoming (next 30 days) ────────────────────────────────────
  const upcoming = allEvents.filter(e => {
    const days = daysFrom(e.date);
    return days >= 0 && days <= 30;
  }).sort((a,b) => new Date(a.date) - new Date(b.date));

  const upcomingEarnings = EARNINGS.filter(e => {
    const days = daysFrom(e.date);
    return days >= 0 && days <= 45 && e.eps == null;
  }).sort((a,b) => new Date(a.date) - new Date(b.date));

  // ── Next Fed meeting ───────────────────────────────────────────
  const nextFed = FED_MEETINGS.find(m => daysFrom(m.date) >= 0);

  // ── AI event analysis ──────────────────────────────────────────
  const analyseEvent = async (ev) => {
    setAiEvent(ev); setAiText(""); setAiLoading(true); setTab("ai");
    const tc = TYPE_CONFIG[ev.type] || {};
    const prompt = `You are a senior macro economist and investment strategist. Analyse this economic event:

Event: ${ev.title}
Date: ${ev.date}
Type: ${tc.label || ev.type}
Impact: ${ev.impact}
${ev.actual ? `Actual: ${ev.actual} vs Forecast: ${ev.forecast} vs Previous: ${ev.prev}` : `Forecast: ${ev.forecast} vs Previous: ${ev.prev} (not yet released)`}
${ev.beat != null ? `Beat expectations: ${ev.beat ? "YES — surprised to the upside" : "NO — missed expectations"}` : ""}
${ev.note ? `Market note: ${ev.note}` : ""}

Write a professional macro briefing in 5 sentences:
1. What this data means for the economy right now
2. How it changes Fed (or PBOC) rate expectations
3. Specific impact on US equities and HK/China equities
4. What asset classes benefit (bonds, gold, stocks, cash)
5. One specific portfolio action a long-term investor should take in response
Be direct, use numbers, think like a Goldman Sachs economist.`;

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

  const getMarketOutlook = async () => {
    setAiLoading(true); setAiText(""); setAiEvent(null);
    const upStr = upcoming.map(e=>`${e.date}: ${e.title} (${e.type}, ${e.impact})`).join("; ");
    const fedStr = nextFed ? `Next Fed: ${nextFed.date} — ${nextFed.decision}` : "";

    const prompt = `You are a senior macro strategist. Current date: June 14, 2026.

Recent key data: CPI Apr 2.3% (cooling), Jobs May 177k (solid), GDP Q1 -0.3% (tariff shock), Fed cut 0.25% in May to 4.00-4.25%.

Upcoming events (next 30 days): ${upStr}
${fedStr}

Write a professional 30-day market outlook in 6 sentences:
1. Current macro regime — where are we in the cycle?
2. Most important event coming up and expected outcome
3. Biggest upside risk to markets in next 30 days
4. Biggest downside risk to markets in next 30 days
5. Recommended portfolio positioning for US stocks
6. Recommended positioning for HK/China stocks
Be specific with numbers and catalysts. No fluff.`;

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

  const MONTHS_ARR = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
  const TABS = ["calendar","upcoming","macro data","earnings","ai"];
  const TYPE_FILTERS = ["ALL","FED","CPI","JOBS","GDP","RETAIL","PMI","TARIFF","CHINA","PBOC"];

  // ── Build month grid ───────────────────────────────────────────
  const monthStart = new Date(YEAR, viewMonth, 1);
  const daysInMonth = new Date(YEAR, viewMonth+1, 0).getDate();
  const startDow = monthStart.getDay(); // 0=Sun
  const gridCells = Array(startDow).fill(null).concat(
    Array.from({length:daysInMonth}, (_,i) => i+1)
  );

  return (
    <div style={{ minHeight:"100vh", background:"#07080f",
      color:"#e2e8f0", fontFamily:"'Inter',-apple-system,sans-serif" }}>

      {/* ── HEADER ── */}
      <div style={{
        background:"linear-gradient(160deg,#07080f 0%,#0c0d1e 60%,#10112b 100%)",
        borderBottom:"1px solid #1a1b3a", padding:"18px 20px 0" }}>
        <div style={{ maxWidth:1100, margin:"0 auto" }}>

          {/* Title row */}
          <div style={{ display:"flex", alignItems:"flex-start",
            justifyContent:"space-between", flexWrap:"wrap", gap:12, marginBottom:18 }}>
            <div>
              <div style={{ fontSize:9, letterSpacing:4, color:"#6366f1",
                fontWeight:800, marginBottom:3 }}>MACRO INTELLIGENCE</div>
              <div style={{ fontSize:22, fontWeight:900, color:"#f8fafc",
                letterSpacing:-0.5 }}>Economic Calendar</div>
              <div style={{ fontSize:11, color:"#1e2050", marginTop:2 }}>
                Today: {formatDate(todayStr)} · {upcoming.length} events in next 30 days
              </div>
            </div>

            {/* Fed rate box */}
            <div style={{ display:"flex", gap:10 }}>
              <div style={{ background:"#1c0505", border:"1px solid #ef444433",
                borderRadius:12, padding:"12px 18px", textAlign:"center" }}>
                <div style={{ fontSize:9, color:"#7f1d1d", fontWeight:800,
                  letterSpacing:1 }}>FED FUNDS RATE</div>
                <div style={{ fontSize:26, fontWeight:900, color:"#ef4444",
                  lineHeight:1 }}>4.00%</div>
                <div style={{ fontSize:10, color:"#7f1d1d" }}>4.00–4.25% range</div>
              </div>
              <div style={{ background:"#1c1204", border:"1px solid #f59e0b33",
                borderRadius:12, padding:"12px 18px", textAlign:"center" }}>
                <div style={{ fontSize:9, color:"#78350f", fontWeight:800,
                  letterSpacing:1 }}>LATEST CPI</div>
                <div style={{ fontSize:26, fontWeight:900, color:"#f59e0b",
                  lineHeight:1 }}>2.3%</div>
                <div style={{ fontSize:10, color:"#78350f" }}>Apr 2026 · cooling</div>
              </div>
              {nextFed && (
                <div style={{ background:"#0d1f3c", border:"1px solid #3b82f633",
                  borderRadius:12, padding:"12px 18px", textAlign:"center" }}>
                  <div style={{ fontSize:9, color:"#1e3a5f", fontWeight:800,
                    letterSpacing:1 }}>NEXT FED</div>
                  <div style={{ fontSize:18, fontWeight:900, color:"#3b82f6",
                    lineHeight:1.2 }}>{formatDate(nextFed.date)}</div>
                  <div style={{ fontSize:10, color:"#1e3a5f" }}>
                    {daysFrom(nextFed.date)}d away
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Upcoming strip */}
          <div style={{ display:"flex", gap:8, overflowX:"auto",
            paddingBottom:8, marginBottom:12 }}>
            {upcoming.slice(0,6).map(e => {
              const tc = TYPE_CONFIG[e.type] || {};
              const days = daysFrom(e.date);
              return (
                <div key={e.id} onClick={() => { setSelectedEvent(e); setTab("upcoming"); }}
                  style={{ flexShrink:0, background:tc.bg||"#0f172a",
                    border:`1px solid ${tc.color||"#334155"}33`,
                    borderRadius:10, padding:"10px 14px", cursor:"pointer",
                    minWidth:150 }}>
                  <div style={{ fontSize:9, color:tc.color||"#94a3b8",
                    fontWeight:800, letterSpacing:1, marginBottom:3 }}>
                    {tc.icon} {days===0?"TODAY":days===1?"TOMORROW":`IN ${days}D`}
                  </div>
                  <div style={{ fontSize:12, fontWeight:700, color:"#f1f5f9",
                    lineHeight:1.3 }}>{e.title}</div>
                  <div style={{ fontSize:10, color:"#334155", marginTop:3 }}>
                    Forecast: {e.forecast}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Tabs */}
          <div style={{ display:"flex", gap:2 }}>
            {TABS.map(t => (
              <button key={t} onClick={() => setTab(t)} style={{
                padding:"10px 16px", borderRadius:"8px 8px 0 0",
                border:"none", cursor:"pointer", fontWeight:700,
                fontSize:11, letterSpacing:0.3, textTransform:"capitalize",
                background: tab===t ? "#0c0d1e" : "transparent",
                color: tab===t ? "#6366f1" : "#2d2f5e",
                borderBottom: tab===t ? "2px solid #6366f1" : "2px solid transparent",
                transition:"all 0.2s" }}>
                {t}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* ── BODY ── */}
      <div style={{ maxWidth:1100, margin:"0 auto", padding:"20px 16px" }}>

        {/* ══ CALENDAR TAB ══ */}
        {tab==="calendar" && (
          <div>
            {/* Month navigator */}
            <div style={{ display:"flex", justifyContent:"space-between",
              alignItems:"center", marginBottom:16 }}>
              <button onClick={() => setViewMonth(m => Math.max(0,m-1))}
                style={{ background:"#0c0d1e", border:"1px solid #1a1b3a",
                  borderRadius:8, padding:"8px 16px", color:"#6366f1",
                  fontWeight:700, cursor:"pointer", fontSize:13 }}>← Prev</button>
              <div style={{ fontSize:18, fontWeight:900, color:"#f1f5f9" }}>
                {MONTHS_ARR[viewMonth]} {YEAR}
              </div>
              <button onClick={() => setViewMonth(m => Math.min(11,m+1))}
                style={{ background:"#0c0d1e", border:"1px solid #1a1b3a",
                  borderRadius:8, padding:"8px 16px", color:"#6366f1",
                  fontWeight:700, cursor:"pointer", fontSize:13 }}>Next →</button>
            </div>

            {/* Day-of-week headers */}
            <div style={{ display:"grid", gridTemplateColumns:"repeat(7,1fr)",
              gap:4, marginBottom:4 }}>
              {["Sun","Mon","Tue","Wed","Thu","Fri","Sat"].map(d => (
                <div key={d} style={{ textAlign:"center", fontSize:10,
                  color:"#2d2f5e", fontWeight:700, padding:"6px 0" }}>{d}</div>
              ))}
            </div>

            {/* Calendar grid */}
            <div style={{ display:"grid", gridTemplateColumns:"repeat(7,1fr)", gap:4 }}>
              {gridCells.map((day, i) => {
                if (!day) return <div key={i} />;
                const dateStr = `${YEAR}-${String(viewMonth+1).padStart(2,"0")}-${String(day).padStart(2,"0")}`;
                const dayEvents = monthEvents.filter(e => e.date === dateStr);
                const dayEarnings = monthEarnings.filter(e => e.date === dateStr);
                const isToday = dateStr === todayStr;
                const isPast  = new Date(dateStr) < today;

                return (
                  <div key={i} style={{
                    background: isToday ? "#1e1b4b" : "#0c0d1e",
                    border: `1px solid ${isToday?"#6366f1":"#1a1b3a"}`,
                    borderRadius:8, padding:"6px 8px", minHeight:80,
                    opacity: isPast && !isToday ? 0.6 : 1 }}>
                    <div style={{ fontSize:11, fontWeight:isToday?900:600,
                      color: isToday?"#a78bfa":"#475569",
                      marginBottom:4 }}>
                      {day}{isToday && <span style={{ fontSize:9,
                        color:"#6366f1", marginLeft:4 }}>TODAY</span>}
                    </div>
                    {dayEvents.map(e => {
                      const tc = TYPE_CONFIG[e.type]||{};
                      return (
                        <div key={e.id}
                          onClick={() => analyseEvent(e)}
                          style={{ background:tc.bg||"#0f172a",
                            border:`1px solid ${tc.color||"#334155"}44`,
                            borderRadius:4, padding:"2px 5px",
                            marginBottom:2, cursor:"pointer",
                            fontSize:9, fontWeight:700,
                            color:tc.color||"#94a3b8",
                            lineHeight:1.4 }}>
                          {tc.icon} {e.type}
                          {e.actual && <span style={{ color:e.beat?"#22c55e":"#ef4444",
                            marginLeft:3 }}>{e.beat?"▲":"▼"}</span>}
                        </div>
                      );
                    })}
                    {dayEarnings.map(e => (
                      <div key={e.id} style={{ background:"#1e1b4b",
                        border:"1px solid #6366f133", borderRadius:4,
                        padding:"2px 5px", marginBottom:2,
                        fontSize:9, fontWeight:700, color:"#a78bfa" }}>
                        💼 {e.ticker}
                        {e.eps && <span style={{ color:e.beat?"#22c55e":"#ef4444",
                          marginLeft:2 }}>{e.beat?"▲":"▼"}</span>}
                      </div>
                    ))}
                  </div>
                );
              })}
            </div>

            {/* Month event list */}
            {monthEvents.length > 0 && (
              <div style={{ marginTop:16 }}>
                <div style={{ fontSize:10, color:"#2d2f5e", fontWeight:800,
                  letterSpacing:2, marginBottom:10 }}>
                  {MONTHS_ARR[viewMonth]} EVENTS — {monthEvents.length} total
                </div>
                <div style={{ display:"flex", flexDirection:"column", gap:8 }}>
                  {monthEvents.map(e => {
                    const tc = TYPE_CONFIG[e.type]||{};
                    return (
                      <div key={e.id}
                        onClick={() => analyseEvent(e)}
                        style={{ background:tc.bg||"#0c0d1e",
                          border:`1px solid ${tc.color||"#1a1b3a"}33`,
                          borderRadius:10, padding:"12px 16px",
                          cursor:"pointer", display:"flex",
                          alignItems:"center", gap:14 }}>
                        <div style={{ fontSize:20 }}>{tc.icon}</div>
                        <div style={{ flex:1 }}>
                          <div style={{ fontSize:13, fontWeight:700,
                            color:"#e2e8f0" }}>{e.title}</div>
                          <div style={{ fontSize:11, color:"#334155", marginTop:2 }}>
                            {formatDate(e.date)} · {e.freq}
                            {e.forecast && ` · Forecast: ${e.forecast}`}
                          </div>
                        </div>
                        <div style={{ textAlign:"right" }}>
                          {e.actual ? (
                            <div>
                              <div style={{ fontSize:14, fontWeight:800,
                                color:e.beat?"#22c55e":"#ef4444" }}>
                                {e.actual} {e.beat?"▲":"▼"}
                              </div>
                              <div style={{ fontSize:10, color:"#334155" }}>
                                vs {e.forecast} forecast
                              </div>
                            </div>
                          ) : (
                            <div style={{ fontSize:11, color:"#6366f1",
                              fontWeight:700 }}>UPCOMING</div>
                          )}
                        </div>
                        <div style={{ fontSize:9, fontWeight:800, padding:"3px 8px",
                          borderRadius:4, background:tc.bg,
                          color: IMPACT_COLOR[e.impact]||"#94a3b8",
                          border:`1px solid ${IMPACT_COLOR[e.impact]||"#334155"}33` }}>
                          {e.impact}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}

        {/* ══ UPCOMING TAB ══ */}
        {tab==="upcoming" && (
          <div>
            <div style={{ display:"flex", gap:8, flexWrap:"wrap", marginBottom:16 }}>
              {TYPE_FILTERS.map(f => (
                <button key={f} onClick={() => setFilter(f)} style={{
                  padding:"6px 14px", borderRadius:8,
                  border:`1px solid ${filter===f?"#6366f1":"#1a1b3a"}`,
                  background: filter===f ? "#1e1b4b" : "transparent",
                  color: filter===f ? "#a78bfa" : "#334155",
                  fontSize:11, fontWeight:700, cursor:"pointer" }}>
                  {f}
                </button>
              ))}
            </div>

            <div style={{ fontSize:10, color:"#2d2f5e", fontWeight:800,
              letterSpacing:2, marginBottom:12 }}>
              NEXT 30 DAYS — {upcoming.filter(e=>filter==="ALL"||e.type===filter).length} EVENTS
            </div>

            <div style={{ display:"flex", flexDirection:"column", gap:10 }}>
              {upcoming.filter(e=>filter==="ALL"||e.type===filter).map(e => {
                const tc  = TYPE_CONFIG[e.type]||{};
                const days = daysFrom(e.date);
                return (
                  <div key={e.id} onClick={() => analyseEvent(e)}
                    style={{ background:tc.bg||"#0c0d1e",
                      border:`1px solid ${tc.color||"#1a1b3a"}33`,
                      borderRadius:12, padding:"16px 20px", cursor:"pointer",
                      display:"flex", gap:16, alignItems:"center" }}>
                    <div style={{ textAlign:"center", minWidth:50 }}>
                      <div style={{ fontSize:22, fontWeight:900,
                        color:tc.color||"#6366f1", lineHeight:1 }}>
                        {days === 0 ? "NOW" : days}
                      </div>
                      <div style={{ fontSize:9, color:"#2d2f5e",
                        fontWeight:700 }}>{days===0?"TODAY":"DAYS"}</div>
                    </div>
                    <div style={{ fontSize:24 }}>{tc.icon}</div>
                    <div style={{ flex:1 }}>
                      <div style={{ fontSize:14, fontWeight:800,
                        color:"#f1f5f9" }}>{e.title}</div>
                      <div style={{ fontSize:11, color:"#475569", marginTop:3 }}>
                        {formatDate(e.date)} · Prev: {e.prev} · Forecast: {e.forecast}
                      </div>
                      {e.note && (
                        <div style={{ fontSize:11, color:"#6366f1", marginTop:4,
                          fontStyle:"italic" }}>{e.note}</div>
                      )}
                    </div>
                    <div style={{ display:"flex", flexDirection:"column",
                      alignItems:"flex-end", gap:6 }}>
                      <span style={{ fontSize:10, fontWeight:800, padding:"3px 10px",
                        borderRadius:4,
                        background:IMPACT_COLOR[e.impact]+"22",
                        color:IMPACT_COLOR[e.impact]||"#94a3b8" }}>
                        {e.impact} IMPACT
                      </span>
                      <span style={{ fontSize:10, color:"#6366f1",
                        fontWeight:700 }}>Tap for AI Analysis →</span>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Upcoming earnings for watchlist */}
            {upcomingEarnings.length > 0 && (
              <div style={{ marginTop:20 }}>
                <div style={{ fontSize:10, color:"#2d2f5e", fontWeight:800,
                  letterSpacing:2, marginBottom:12 }}>
                  UPCOMING EARNINGS — WATCHLIST
                </div>
                <div style={{ display:"grid",
                  gridTemplateColumns:"repeat(auto-fill,minmax(200px,1fr))", gap:8 }}>
                  {upcomingEarnings.map(e => (
                    <div key={e.id} style={{ background:"#1e1b4b",
                      border:"1px solid #6366f133", borderRadius:10, padding:14 }}>
                      <div style={{ display:"flex", justifyContent:"space-between",
                        marginBottom:6 }}>
                        <span style={{ fontWeight:900, fontSize:15,
                          color:"#f1f5f9" }}>{e.ticker}</span>
                        <span style={{ fontSize:10, color:"#6366f1",
                          fontWeight:700 }}>{e.qtr}</span>
                      </div>
                      <div style={{ fontSize:12, color:"#94a3b8", marginBottom:4 }}>
                        📅 {formatDate(e.date)}
                      </div>
                      <div style={{ fontSize:11, color:"#475569" }}>
                        EPS est: <span style={{ color:"#a78bfa",
                          fontWeight:700 }}>${e.epsEst}</span>
                      </div>
                      <div style={{ fontSize:10, color:"#2d2f5e", marginTop:4 }}>
                        {daysFrom(e.date)}d away
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* ══ MACRO DATA TAB ══ */}
        {tab==="macro data" && (
          <div>
            <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr",
              gap:12, marginBottom:16 }}>
              {/* CPI trend */}
              <div style={{ background:"#0c0d1e", border:"1px solid #1a1b3a",
                borderRadius:14, padding:16 }}>
                <div style={{ fontSize:10, color:"#2d2f5e", fontWeight:800,
                  letterSpacing:2, marginBottom:10 }}>CPI INFLATION TREND</div>
                <ResponsiveContainer width="100%" height={200}>
                  <AreaChart data={CPI_TREND} margin={{left:0,right:10,top:4,bottom:0}}>
                    <CartesianGrid strokeDasharray="2 4" stroke="#1a1b3a" />
                    <XAxis dataKey="m" tick={{fill:"#2d2f5e",fontSize:9}} tickLine={false} />
                    <YAxis domain={[1.5,3.5]} tick={{fill:"#2d2f5e",fontSize:9}}
                      tickLine={false} width={35} tickFormatter={v=>`${v}%`} />
                    <Tooltip contentStyle={{background:"#0c0d1e",
                      border:"1px solid #1a1b3a",borderRadius:8,fontSize:11}}
                      formatter={v=>[v?`${v}%`:"Pending","CPI"]} />
                    <ReferenceLine y={2} stroke="#22c55e" strokeDasharray="4 3"
                      label={{value:"Fed Target",fill:"#22c55e",fontSize:9}} />
                    <Area type="monotone" dataKey="cpi" stroke="#f59e0b"
                      fill="#f59e0b22" strokeWidth={2} dot={{ fill:"#f59e0b", r:3 }} connectNulls={false} />
                  </AreaChart>
                </ResponsiveContainer>
              </div>

              {/* Fed rate history */}
              <div style={{ background:"#0c0d1e", border:"1px solid #1a1b3a",
                borderRadius:14, padding:16 }}>
                <div style={{ fontSize:10, color:"#2d2f5e", fontWeight:800,
                  letterSpacing:2, marginBottom:10 }}>FED FUNDS RATE HISTORY</div>
                <ResponsiveContainer width="100%" height={200}>
                  <AreaChart data={FED_RATE_HIST} margin={{left:0,right:10,top:4,bottom:0}}>
                    <CartesianGrid strokeDasharray="2 4" stroke="#1a1b3a" />
                    <XAxis dataKey="m" tick={{fill:"#2d2f5e",fontSize:9}} tickLine={false} />
                    <YAxis domain={[3,5]} tick={{fill:"#2d2f5e",fontSize:9}}
                      tickLine={false} width={35} tickFormatter={v=>`${v}%`} />
                    <Tooltip contentStyle={{background:"#0c0d1e",
                      border:"1px solid #1a1b3a",borderRadius:8,fontSize:11}}
                      formatter={v=>[`${v}%`,"Fed Rate"]} />
                    <Area type="stepAfter" dataKey="rate" stroke="#ef4444"
                      fill="#ef444422" strokeWidth={2} dot={{ fill:"#ef4444", r:3 }} />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Fed meetings timeline */}
            <div style={{ background:"#0c0d1e", border:"1px solid #1a1b3a",
              borderRadius:14, padding:16, marginBottom:16 }}>
              <div style={{ fontSize:10, color:"#2d2f5e", fontWeight:800,
                letterSpacing:2, marginBottom:14 }}>2026 FED MEETING SCHEDULE</div>
              <div style={{ display:"flex", gap:8, overflowX:"auto",
                paddingBottom:8 }}>
                {FED_MEETINGS.map((m, i) => {
                  const days = daysFrom(m.date);
                  const isPast = days < 0;
                  const isCurrent = days >= 0 && days <= 3;
                  return (
                    <div key={i} style={{ flexShrink:0, minWidth:130,
                      background: isCurrent ? "#1c0505" : isPast ? "#0a0a10" : "#0c0d1e",
                      border:`1px solid ${isCurrent?"#ef4444":isPast?"#1a1b3a":"#2d2f5e"}33`,
                      borderRadius:10, padding:"12px 14px",
                      opacity: isPast ? 0.6 : 1 }}>
                      <div style={{ fontSize:9, color:isCurrent?"#ef4444":"#2d2f5e",
                        fontWeight:800, letterSpacing:1, marginBottom:4 }}>
                        {isPast ? "PAST" : isCurrent ? "UPCOMING" : `IN ${days}D`}
                      </div>
                      <div style={{ fontSize:12, fontWeight:700,
                        color:"#94a3b8" }}>{formatDate(m.date)}</div>
                      <div style={{ fontSize:11, marginTop:6,
                        color: m.surprise ? "#22c55e" :
                          m.actual ? "#94a3b8" : "#6366f1",
                        fontWeight:700 }}>
                        {m.decision}
                        {m.surprise && <span style={{ color:"#22c55e",
                          fontSize:9, marginLeft:4 }}>SURPRISE</span>}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* All macro events table */}
            <div style={{ background:"#0c0d1e", border:"1px solid #1a1b3a",
              borderRadius:14, overflow:"hidden" }}>
              <div style={{ padding:"12px 16px", background:"#07080f",
                display:"grid",
                gridTemplateColumns:"100px 60px 1fr 80px 80px 80px 60px",
                gap:8, fontSize:9, color:"#2d2f5e", fontWeight:800, letterSpacing:1 }}>
                {["DATE","TYPE","EVENT","ACTUAL","FORECAST","PREV","BEAT"].map(l=>(
                  <div key={l}>{l}</div>
                ))}
              </div>
              {allEvents.slice().reverse().slice(0,25).map((e,i) => {
                const tc = TYPE_CONFIG[e.type]||{};
                return (
                  <div key={e.id}
                    onClick={() => analyseEvent(e)}
                    style={{ display:"grid",
                      gridTemplateColumns:"100px 60px 1fr 80px 80px 80px 60px",
                      gap:8, padding:"10px 16px", alignItems:"center",
                      background: i%2===0 ? "#0c0d1e" : "#07080f",
                      borderBottom:"1px solid #1a1b3a",
                      cursor:"pointer", fontSize:11 }}>
                    <div style={{ color:"#475569" }}>
                      {formatDate(e.date)}
                    </div>
                    <div style={{ fontSize:9, fontWeight:800,
                      color:tc.color||"#94a3b8" }}>
                      {tc.icon} {e.type}
                    </div>
                    <div style={{ color:"#94a3b8", fontWeight:600 }}>{e.title}</div>
                    <div style={{ fontWeight:800,
                      color:e.actual?(e.beat?"#22c55e":"#ef4444"):"#6366f1" }}>
                      {e.actual||"Pending"}
                    </div>
                    <div style={{ color:"#475569" }}>{e.forecast}</div>
                    <div style={{ color:"#334155" }}>{e.prev}</div>
                    <div>
                      {e.beat===true && <span style={{ color:"#22c55e",
                        fontWeight:800, fontSize:12 }}>▲ Beat</span>}
                      {e.beat===false && <span style={{ color:"#ef4444",
                        fontWeight:800, fontSize:12 }}>▼ Miss</span>}
                      {e.beat===null && <span style={{ color:"#2d2f5e" }}>—</span>}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* ══ EARNINGS TAB ══ */}
        {tab==="earnings" && (
          <div>
            {/* Watchlist manager */}
            <div style={{ background:"#0c0d1e", border:"1px solid #1a1b3a",
              borderRadius:12, padding:16, marginBottom:16 }}>
              <div style={{ fontSize:10, color:"#2d2f5e", fontWeight:800,
                letterSpacing:2, marginBottom:10 }}>MY EARNINGS WATCHLIST</div>
              <div style={{ display:"flex", gap:8, flexWrap:"wrap",
                marginBottom:10 }}>
                {watchlist.map(t => (
                  <div key={t} style={{ background:"#1e1b4b",
                    border:"1px solid #6366f133", borderRadius:6,
                    padding:"4px 12px", display:"flex", alignItems:"center", gap:8 }}>
                    <span style={{ fontSize:12, fontWeight:700,
                      color:"#a78bfa" }}>{t}</span>
                    <button onClick={() => setWatchlist(p=>p.filter(x=>x!==t))}
                      style={{ background:"none", border:"none",
                        color:"#4c1d95", cursor:"pointer", fontSize:14,
                        lineHeight:1, padding:0 }}>×</button>
                  </div>
                ))}
              </div>
              <div style={{ display:"flex", gap:8 }}>
                <input value={newTicker}
                  onChange={e=>setNewTicker(e.target.value.toUpperCase())}
                  onKeyDown={e=>{ if(e.key==="Enter"&&newTicker){
                    setWatchlist(p=>[...new Set([...p,newTicker])]);
                    setNewTicker(""); }}}
                  placeholder="Add ticker e.g. NVDA"
                  style={{ flex:1, background:"#07080f", border:"1px solid #1a1b3a",
                    borderRadius:8, padding:"8px 14px", color:"#e2e8f0",
                    fontSize:13, outline:"none" }} />
                <button onClick={() => { if(newTicker){
                    setWatchlist(p=>[...new Set([...p,newTicker])]);
                    setNewTicker(""); }}}
                  style={{ background:"#1e1b4b", border:"none",
                    borderRadius:8, padding:"0 18px", color:"#6366f1",
                    fontWeight:800, cursor:"pointer" }}>Add</button>
              </div>
            </div>

            {/* Recent earnings results */}
            <div style={{ fontSize:10, color:"#2d2f5e", fontWeight:800,
              letterSpacing:2, marginBottom:10 }}>Q1 2026 RESULTS — BEAT TRACKER</div>
            <div style={{ display:"grid",
              gridTemplateColumns:"repeat(auto-fill,minmax(240px,1fr))",
              gap:10, marginBottom:20 }}>
              {EARNINGS.filter(e=>e.eps!==null).map(e => (
                <div key={e.id} style={{
                  background: e.beat ? "#052e16" : "#1c0505",
                  border:`1px solid ${e.beat?"#22c55e":"#ef4444"}33`,
                  borderRadius:12, padding:16 }}>
                  <div style={{ display:"flex", justifyContent:"space-between",
                    marginBottom:8 }}>
                    <span style={{ fontWeight:900, fontSize:16,
                      color:"#f1f5f9" }}>{e.ticker}</span>
                    <span style={{ fontSize:11, fontWeight:800,
                      color:e.beat?"#22c55e":"#ef4444" }}>
                      {e.beat?"▲ BEAT":"▼ MISS"}
                    </span>
                  </div>
                  <div style={{ fontSize:11, color:"#475569",
                    marginBottom:6 }}>{e.qtr} · {formatDate(e.date)}</div>
                  <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr",
                    gap:6, fontSize:12 }}>
                    <div>
                      <div style={{ fontSize:9, color:"#1a4d2e",
                        fontWeight:700 }}>ACTUAL EPS</div>
                      <div style={{ fontWeight:800,
                        color:e.beat?"#22c55e":"#ef4444" }}>${e.eps}</div>
                    </div>
                    <div>
                      <div style={{ fontSize:9, color:"#2d2f5e",
                        fontWeight:700 }}>EST EPS</div>
                      <div style={{ color:"#475569" }}>${e.epsEst}</div>
                    </div>
                    <div>
                      <div style={{ fontSize:9, color:"#2d2f5e",
                        fontWeight:700 }}>REVENUE</div>
                      <div style={{ color:"#94a3b8" }}>{e.rev}</div>
                    </div>
                    <div>
                      <div style={{ fontSize:9, color:"#2d2f5e",
                        fontWeight:700 }}>MKT REACTION</div>
                      <div style={{ fontWeight:800,
                        color:e.beat?"#22c55e":"#ef4444" }}>{e.mktReact}</div>
                    </div>
                  </div>
                  <div style={{ marginTop:8, fontSize:10,
                    color:e.guidance==="positive"?"#22c55e":
                      e.guidance==="raised"?"#4ade80":"#94a3b8" }}>
                    Guidance: {e.guidance}
                  </div>
                </div>
              ))}
            </div>

            {/* Upcoming Q2 earnings */}
            <div style={{ fontSize:10, color:"#2d2f5e", fontWeight:800,
              letterSpacing:2, marginBottom:10 }}>Q2 2026 UPCOMING EARNINGS</div>
            <div style={{ background:"#0c0d1e", border:"1px solid #1a1b3a",
              borderRadius:12, overflow:"hidden" }}>
              {EARNINGS.filter(e=>e.eps===null).map((e,i) => {
                const days = daysFrom(e.date);
                return (
                  <div key={e.id} style={{ display:"flex", alignItems:"center",
                    gap:16, padding:"12px 16px",
                    background: i%2===0?"#0c0d1e":"#07080f",
                    borderBottom:"1px solid #1a1b3a" }}>
                    <div style={{ width:50, textAlign:"center" }}>
                      <div style={{ fontSize:16, fontWeight:900,
                        color:"#6366f1" }}>{days > 0 ? days : "—"}</div>
                      <div style={{ fontSize:8, color:"#2d2f5e",
                        fontWeight:700 }}>DAYS</div>
                    </div>
                    <div style={{ width:60, fontWeight:900, fontSize:14,
                      color:"#f1f5f9" }}>{e.ticker}</div>
                    <div style={{ flex:1 }}>
                      <div style={{ fontSize:12, color:"#94a3b8" }}>{e.qtr}</div>
                      <div style={{ fontSize:11, color:"#334155" }}>
                        {formatDate(e.date)}
                      </div>
                    </div>
                    <div style={{ textAlign:"right" }}>
                      <div style={{ fontSize:11, color:"#475569" }}>EPS Est.</div>
                      <div style={{ fontSize:14, fontWeight:800,
                        color:"#a78bfa" }}>${e.epsEst}</div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* ══ AI TAB ══ */}
        {tab==="ai" && (
          <div>
            <div style={{ background:"#0c0d1e", border:"1px solid #1a1b3a",
              borderRadius:14, padding:24, marginBottom:14 }}>
              <div style={{ display:"flex", justifyContent:"space-between",
                alignItems:"flex-start", flexWrap:"wrap", gap:12, marginBottom:20 }}>
                <div>
                  <div style={{ fontSize:11, fontWeight:800, color:"#6366f1",
                    letterSpacing:2 }}>AI MACRO ANALYST</div>
                  <div style={{ fontSize:13, color:"#1e2050", marginTop:3 }}>
                    {aiEvent ? `Analysing: ${aiEvent.title}` : "30-day market outlook"}
                  </div>
                </div>
                <button onClick={getMarketOutlook} disabled={aiLoading} style={{
                  background:"linear-gradient(135deg,#312e81,#6366f1)", color:"#fff",
                  border:"none", borderRadius:10, padding:"12px 24px",
                  fontWeight:800, fontSize:13, cursor:"pointer",
                  opacity:aiLoading?0.7:1 }}>
                  {aiLoading ? "Analysing…" : "Get 30-Day Outlook"}
                </button>
              </div>

              {/* Event context */}
              {aiEvent && (
                <div style={{ background:TYPE_CONFIG[aiEvent.type]?.bg||"#0f172a",
                  border:`1px solid ${TYPE_CONFIG[aiEvent.type]?.color||"#334155"}33`,
                  borderRadius:10, padding:14, marginBottom:16 }}>
                  <div style={{ fontSize:10, color:"#2d2f5e", fontWeight:700,
                    marginBottom:6 }}>ANALYSING EVENT</div>
                  <div style={{ fontSize:14, fontWeight:800, color:"#f1f5f9" }}>
                    {TYPE_CONFIG[aiEvent.type]?.icon} {aiEvent.title}
                  </div>
                  <div style={{ display:"flex", gap:16, marginTop:8, fontSize:12 }}>
                    <span><span style={{ color:"#334155" }}>Actual:</span>{" "}
                      <span style={{ color:aiEvent.beat?"#22c55e":"#ef4444",
                        fontWeight:700 }}>{aiEvent.actual||"Pending"}</span></span>
                    <span><span style={{ color:"#334155" }}>Forecast:</span>{" "}
                      <span style={{ color:"#94a3b8" }}>{aiEvent.forecast}</span></span>
                    <span><span style={{ color:"#334155" }}>Impact:</span>{" "}
                      <span style={{ color:IMPACT_COLOR[aiEvent.impact] }}>
                        {aiEvent.impact}</span></span>
                  </div>
                </div>
              )}

              {aiText ? (
                <div style={{ borderLeft:"3px solid #6366f1", paddingLeft:20 }}>
                  <div style={{ fontSize:13, color:"#cbd5e1", lineHeight:2,
                    whiteSpace:"pre-wrap" }}>{aiText}</div>
                </div>
              ) : (
                <div style={{ textAlign:"center", padding:"40px 0",
                  color:"#1e2050" }}>
                  <div style={{ fontSize:40, marginBottom:12 }}>📡</div>
                  <div style={{ fontSize:13 }}>
                    {aiLoading ? "Generating macro analysis…" :
                      "Tap any event in Calendar or Upcoming tab to get AI analysis, or click 'Get 30-Day Outlook' for a full market briefing."}
                  </div>
                </div>
              )}
            </div>

            {/* Quick event buttons */}
            <div style={{ background:"#0c0d1e", border:"1px solid #1a1b3a",
              borderRadius:14, padding:16 }}>
              <div style={{ fontSize:10, color:"#2d2f5e", fontWeight:800,
                letterSpacing:2, marginBottom:12 }}>QUICK ANALYSE — KEY EVENTS</div>
              <div style={{ display:"flex", flexWrap:"wrap", gap:8 }}>
                {allEvents.filter(e=>e.impact==="HIGH").slice(0,12).map(e => {
                  const tc = TYPE_CONFIG[e.type]||{};
                  return (
                    <button key={e.id} onClick={() => analyseEvent(e)} style={{
                      background:tc.bg||"#0f172a",
                      border:`1px solid ${tc.color||"#334155"}33`,
                      borderRadius:8, padding:"8px 14px",
                      cursor:"pointer", fontSize:11, fontWeight:700,
                      color:tc.color||"#94a3b8" }}>
                      {tc.icon} {e.title.split("—")[0].trim()}
                      {e.actual &&
                        <span style={{ marginLeft:4,
                          color:e.beat?"#22c55e":"#ef4444" }}>
                          {e.beat?"▲":"▼"}
                        </span>}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </div>

      <style>{`
        * { box-sizing:border-box }
        ::-webkit-scrollbar { width:4px; height:4px }
        ::-webkit-scrollbar-track { background:#07080f }
        ::-webkit-scrollbar-thumb { background:#1a1b3a; border-radius:2px }
        input::placeholder { color:#1e2050 }
      `}</style>
    </div>
  );
}
