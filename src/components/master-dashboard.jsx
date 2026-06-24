import { useState, useEffect, useCallback } from "react";
import {
  AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer,
  BarChart, Bar, Cell, RadarChart, PolarGrid, PolarAngleAxis, Radar
} from "recharts";

// ── Design tokens ─────────────────────────────────────────────────
// Deep space navy base · Electric cyan accent · Amber alert · Emerald income
// Signature: a live "market pulse" line that runs across the entire header

const T = {
  bg:       "#03050f",
  surface:  "#080c1a",
  panel:    "#0c1128",
  border:   "#131b38",
  cyan:     "#06b6d4",
  cyanDim:  "#0e7490",
  emerald:  "#10b981",
  amber:    "#f59e0b",
  rose:     "#f43f5e",
  violet:   "#8b5cf6",
  slate:    "#94a3b8",
  slateD:   "#334155",
  white:    "#f0f4ff",
};

// ── App registry ──────────────────────────────────────────────────
const APPS = [
  { id:"crash",     name:"Crash Alert",       icon:"📉", color:T.rose,    desc:"Macro crash indicators & market timing signals",           status:"CLEAR",   badge:null },
  { id:"swing",     name:"Swing Trader",       icon:"📈", color:T.cyan,    desc:"Technical analysis · Buy/sell signals · 15+ indicators",  status:"2 SIGNALS",badge:"2" },
  { id:"longterm",  name:"LT Monitor",         icon:"🏦", color:T.emerald, desc:"Long-term buy/sell signals · Weekly charts · 5yr view",   status:"3 BUY",   badge:"3" },
  { id:"portfolio", name:"Portfolio",           icon:"💼", color:T.violet,  desc:"P&L tracker · Allocation · Real-time prices",             status:"↑ 12.4%", badge:null },
  { id:"dividend",  name:"Dividends",           icon:"💰", color:T.emerald, desc:"Income tracker · Payment calendar · DRIP simulator",      status:"$2,840/yr",badge:null },
  { id:"calendar",  name:"Eco. Calendar",       icon:"📡", color:T.amber,   desc:"Fed meetings · CPI · GDP · Earnings · Macro events",      status:"3 THIS WK",badge:"3" },
  { id:"screener",  name:"Screener",            icon:"🔍", color:T.cyan,    desc:"Valuation screening · Ben Graham scores · US & HK",       status:"8 VALUE", badge:"8" },
  { id:"risk",      name:"Risk & Corr.",        icon:"🛡️", color:T.violet,  desc:"Correlation matrix · Stress tests · Diversification",     status:"SCORE 62",badge:null },
  { id:"news",      name:"News Sentiment",      icon:"📰", color:T.amber,   desc:"AI news analysis · Thesis alerts · Sentiment scores",     status:"⚠️ 2 ALERTS",badge:"2" },
  { id:"dca",       name:"DCA Planner",         icon:"💎", color:T.emerald, desc:"Dollar cost averaging · Compound simulator · Milestones", status:"ON TRACK", badge:null },
];

// ── Simulated live data ───────────────────────────────────────────
const PORTFOLIO_STOCKS = [
  { ticker:"AAPL",  value:13750, pnl:+2280, pnlPct:+19.9, signal:"HOLD",    sentiment:72 },
  { ticker:"MSFT",  value:12900, pnl:+3450, pnlPct:+36.5, signal:"BUY",     sentiment:81 },
  { ticker:"NVDA",  value:8200,  pnl:+1840, pnlPct:+28.9, signal:"HOLD",    sentiment:58 },
  { ticker:"0700",  value:9600,  pnl:-880,  pnlPct:-8.4,  signal:"BUY",     sentiment:69 },
  { ticker:"JNJ",   value:6800,  pnl:+440,  pnlPct:+6.9,  signal:"BUY",     sentiment:76 },
  { ticker:"1299",  value:6200,  pnl:+880,  pnlPct:+16.5, signal:"HOLD",    sentiment:74 },
  { ticker:"JPM",   value:5500,  pnl:+620,  pnlPct:+12.7, signal:"HOLD",    sentiment:65 },
  { ticker:"CVX",   value:4800,  pnl:-380,  pnlPct:-7.3,  signal:"HOLD",    sentiment:52 },
];

const MACRO_PULSE = [
  { label:"S&P 500",  value:"5,842", change:"+0.82%", up:true  },
  { label:"HSI",      value:"22,410",change:"+1.24%", up:true  },
  { label:"Fed Rate", value:"4.00%", change:"−0.25%", up:false },
  { label:"CPI",      value:"2.3%",  change:"−0.3%",  up:false },
  { label:"USD/HKD",  value:"7.832", change:"+0.01%", up:true  },
  { label:"Gold",     value:"$3,248",change:"+0.44%", up:true  },
  { label:"VIX",      value:"18.4",  change:"−1.2",   up:false },
  { label:"10Y UST",  value:"4.28%", change:"+0.04%", up:true  },
];

const CRASH_INDICATORS = [
  { id:"sp500",  label:"S&P 500 Drop",    triggered:false },
  { id:"vix",    label:"VIX > 35",        triggered:false },
  { id:"sahm",   label:"Sahm Rule",       triggered:false },
  { id:"spread", label:"HY Spread > 600", triggered:false },
  { id:"yield",  label:"Yield Curve Inv.",triggered:true  },
  { id:"macd",   label:"Media Doom",      triggered:false },
];

const UPCOMING_EVENTS = [
  { date:"Jun 17", type:"FED",  title:"FOMC Decision",         impact:"HIGH",   days:3 },
  { date:"Jun 19", type:"CPI",  title:"CPI May 2026",          impact:"HIGH",   days:5 },
  { date:"Jun 25", type:"GDP",  title:"US GDP Q1 Final",       impact:"MEDIUM", days:11 },
  { date:"Jul 14", type:"EARN", title:"JPM Q2 Earnings",       impact:"HIGH",   days:30 },
];

const PULSE_DATA = [
  42,45,43,48,52,49,51,55,58,54,57,60,58,62,65,63,67,64,68,71,69,72,70,68,65,67,70,72,71,74
].map((v,i) => ({ i, v }));

const SECTOR_DATA = [
  { name:"Tech",      value:40.9, color:T.cyan    },
  { name:"Financials",value:22.5, color:T.violet  },
  { name:"Healthcare",value:9.0,  color:T.emerald },
  { name:"Energy",    value:6.4,  color:T.amber   },
  { name:"Real Estate",value:5.2, color:T.rose    },
  { name:"Staples",   value:4.8,  color:T.slateD  },
];

const RISK_RADAR = [
  { subject:"Diversif.",  A:62 },
  { subject:"Low Corr.",  A:55 },
  { subject:"Beta",       A:70 },
  { subject:"Geo Spread", A:80 },
  { subject:"Sector",     A:45 },
  { subject:"Conc.",      A:58 },
];

// ── Helpers ───────────────────────────────────────────────────────
const totalValue   = PORTFOLIO_STOCKS.reduce((s,h)=>s+h.value,0);
const totalPnl     = PORTFOLIO_STOCKS.reduce((s,h)=>s+h.pnl,0);
const totalPnlPct  = (totalPnl/( totalValue-totalPnl))*100;
const fmtK         = v => v>=1000?`$${(v/1000).toFixed(1)}k`:`$${v}`;
const pnlColor     = v => v>=0?T.emerald:T.rose;
const pnlPrefix    = v => v>=0?"+":"";

// ── Animated pulse line ───────────────────────────────────────────
function PulseLine() {
  return (
    <div style={{ position:"absolute", bottom:0, left:0, right:0,
      height:48, opacity:0.35, pointerEvents:"none" }}>
      <ResponsiveContainer width="100%" height={48}>
        <AreaChart data={PULSE_DATA} margin={{left:0,right:0,top:0,bottom:0}}>
          <defs>
            <linearGradient id="pulseGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={T.cyan} stopOpacity={0.4}/>
              <stop offset="100%" stopColor={T.cyan} stopOpacity={0}/>
            </linearGradient>
          </defs>
          <Area type="monotone" dataKey="v" stroke={T.cyan} strokeWidth={1.5}
            fill="url(#pulseGrad)" dot={false} />
          <XAxis hide /><YAxis hide />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

// ── App launcher card ─────────────────────────────────────────────
function AppCard({ app, onClick }) {
  const [hovered, setHovered] = useState(false);
  return (
    <div
      onClick={() => onClick(app)}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        background: hovered ? `${app.color}11` : T.surface,
        border: `1px solid ${hovered ? app.color+"55" : T.border}`,
        borderRadius: 14,
        padding: "16px 18px",
        cursor: "pointer",
        transition: "all 0.2s",
        position: "relative",
        overflow: "hidden",
      }}>
      {/* Glow accent */}
      {hovered && (
        <div style={{ position:"absolute", top:-20, right:-20, width:80, height:80,
          borderRadius:"50%", background:app.color, opacity:0.08, pointerEvents:"none" }} />
      )}
      <div style={{ display:"flex", alignItems:"flex-start",
        justifyContent:"space-between", marginBottom:8 }}>
        <div style={{ fontSize:24 }}>{app.icon}</div>
        {app.badge && (
          <div style={{ background:app.color, color:"#fff",
            fontSize:10, fontWeight:900, padding:"2px 7px",
            borderRadius:99, letterSpacing:0.5 }}>{app.badge}</div>
        )}
      </div>
      <div style={{ fontSize:13, fontWeight:800, color:T.white,
        marginBottom:4 }}>{app.name}</div>
      <div style={{ fontSize:10, color:T.slateD, lineHeight:1.5,
        marginBottom:10 }}>{app.desc}</div>
      <div style={{ fontSize:11, fontWeight:700, color:app.color }}>
        {app.status}
      </div>
      {/* Bottom border accent */}
      <div style={{ position:"absolute", bottom:0, left:0, right:0,
        height:2, background:`linear-gradient(90deg,${app.color}00,${app.color},${app.color}00)`,
        opacity: hovered ? 1 : 0, transition:"opacity 0.2s" }} />
    </div>
  );
}

// ── Market ticker strip ───────────────────────────────────────────
function TickerStrip() {
  return (
    <div style={{ display:"flex", gap:6, overflowX:"auto",
      paddingBottom:4, flexWrap:"nowrap" }}>
      {MACRO_PULSE.map(t => (
        <div key={t.label} style={{ flexShrink:0,
          background:T.surface, border:`1px solid ${T.border}`,
          borderRadius:8, padding:"6px 12px", whiteSpace:"nowrap" }}>
          <div style={{ fontSize:9, color:T.slateD,
            fontWeight:700, letterSpacing:1 }}>{t.label}</div>
          <div style={{ fontSize:14, fontWeight:900,
            color:T.white, lineHeight:1.2 }}>{t.value}</div>
          <div style={{ fontSize:10, fontWeight:700,
            color: t.up ? T.emerald : T.rose }}>{t.change}</div>
        </div>
      ))}
    </div>
  );
}

// ── App detail panel ──────────────────────────────────────────────
function AppDetailPanel({ app, onClose }) {
  const [aiText,  setAiText]  = useState("");
  const [loading, setLoading] = useState(false);

  const getAIBriefing = useCallback(async () => {
    setLoading(true); setAiText("");
    const context = {
      crash:     `Market crash indicators: 1/6 triggered (Yield Curve inverted). VIX at 18.4 — safe. No Sahm Rule trigger. Crash score: 2/13. Status: NORMAL MARKET.`,
      swing:     `Swing trading signals active: MSFT (STRONG BUY, 88% confidence), JNJ (BUY, 72%). RSI < 40 on both. MACD bullish crossover. Portfolio weighted toward defensive accumulation.`,
      longterm:  `Long-term signals: MSFT, JNJ, 0700 all showing BUY on weekly charts. 0700 down 8.4% from cost — price below MA200 = attractive entry. CVX near fair value.`,
      portfolio: `Portfolio: $75,750 total value, +$8,250 (${pnlPct(totalPnlPct)}) unrealised gain. Top performer: MSFT +36.5%. Laggards: 0700 -8.4%, CVX -7.3%. Tech = 40.9% concentration.`,
      dividend:  `Annual dividend income: $2,840/yr ($237/mo). Yield on cost: 4.2%. Top payer: 0005 HK at 6.8%. Dividend growth rate avg 7.2%/yr. DRIP active on all positions.`,
      calendar:  `3 high-impact events this week: FOMC Jun 17 (rate decision), CPI May Jun 19, GDP Q1 Final Jun 25. Consensus: Fed hold at 4.00%. CPI expected 2.2% — disinflation trend.`,
      screener:  `8 stocks with Graham Score > 75: CK Hutchison (88), China Mobile (86), Ping An (85), Chevron (83), HSBC (84), J&J (85), JPMorgan (82), AIA (81). Deep value in HK financials.`,
      risk:      `Diversification score: 62/100 (Acceptable). Biggest risk: Tech sector at 40.9% — above 35% guideline. Avg correlation: 0.42 (moderate). Portfolio beta: 1.06.`,
      news:      `2 thesis alerts: NVDA (US export controls — $5B China revenue at risk), CVX (IEA peak oil 2028 forecast). AAPL, MSFT, JNJ all positive sentiment. Portfolio sentiment: 68/100 Bullish.`,
      dca:       `DCA plan: $500/mo into MSFT + $300/mo into JNJ + $200/mo into 0700. At 9% base case, 15yr projection: $284,000 from $18,000 invested. Best buy months: Feb, Aug, Sep.`,
    };
    const prompt = `You are a senior portfolio manager running a daily investment briefing. Today is June 14, 2026.

${context[app.id] || "General portfolio status review."}

Write a crisp 4-sentence briefing for the ${app.name} module:
1. Current status and most important signal right now
2. One immediate action to take or monitor
3. What changes this picture (key trigger to watch)
4. 30-day forward outlook for this module
Be direct, use specific numbers. No fluff. Think Bloomberg terminal analyst.`;

    try {
      const res = await fetch("https://api.anthropic.com/v1/messages", {
        method:"POST", headers:{"Content-Type":"application/json"},
        body: JSON.stringify({ model:"claude-sonnet-4-6", max_tokens:600,
          messages:[{ role:"user", content:prompt }] }),
      });
      const data = await res.json();
      setAiText(data.content?.find(c=>c.type==="text")?.text || "Unavailable.");
    } catch { setAiText("AI unavailable."); }
    setLoading(false);
  }, [app]);

  useEffect(() => { getAIBriefing(); }, [app.id]);

  return (
    <div style={{ position:"fixed", inset:0, background:"#00000099",
      zIndex:500, display:"flex", alignItems:"center",
      justifyContent:"flex-end" }}
      onClick={onClose}>
      <div onClick={e=>e.stopPropagation()} style={{
        background:T.surface, borderLeft:`1px solid ${T.border}`,
        width:"100%", maxWidth:460, height:"100vh",
        overflowY:"auto", padding:28,
        borderLeft:`3px solid ${app.color}` }}>

        <div style={{ display:"flex", justifyContent:"space-between",
          alignItems:"flex-start", marginBottom:20 }}>
          <div>
            <div style={{ fontSize:28 }}>{app.icon}</div>
            <div style={{ fontSize:18, fontWeight:900, color:T.white,
              marginTop:6 }}>{app.name}</div>
            <div style={{ fontSize:11, color:T.slateD,
              marginTop:2 }}>{app.desc}</div>
          </div>
          <button onClick={onClose} style={{ background:"transparent",
            border:"none", color:T.slateD, fontSize:22,
            cursor:"pointer", lineHeight:1 }}>✕</button>
        </div>

        <div style={{ background:T.panel, border:`1px solid ${app.color}33`,
          borderRadius:10, padding:14, marginBottom:20 }}>
          <div style={{ fontSize:9, color:app.color,
            fontWeight:800, letterSpacing:2, marginBottom:6 }}>CURRENT STATUS</div>
          <div style={{ fontSize:18, fontWeight:800,
            color:app.color }}>{app.status}</div>
        </div>

        <div style={{ fontSize:10, color:T.slateD, fontWeight:800,
          letterSpacing:2, marginBottom:10 }}>AI MODULE BRIEFING</div>
        {loading ? (
          <div style={{ color:T.slateD, fontSize:13,
            padding:"20px 0" }}>Generating briefing…</div>
        ) : (
          <div style={{ fontSize:13, color:"#cbd5e1",
            lineHeight:2, whiteSpace:"pre-wrap",
            borderLeft:`2px solid ${app.color}`,
            paddingLeft:14 }}>{aiText}</div>
        )}

        <div style={{ marginTop:24 }}>
          <button onClick={getAIBriefing} disabled={loading} style={{
            background:`linear-gradient(135deg,${app.color}44,${app.color}22)`,
            border:`1px solid ${app.color}55`, borderRadius:8,
            padding:"10px 20px", color:app.color, fontWeight:800,
            fontSize:12, cursor:"pointer", width:"100%", marginBottom:10 }}>
            Refresh Briefing
          </button>
          <div style={{ fontSize:11, color:T.slateD, textAlign:"center" }}>
            Open full app → use the individual tools above
          </div>
        </div>
      </div>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════
// MAIN DASHBOARD
// ═══════════════════════════════════════════════════════════════
export default function App() {
  const [activeApp, setActiveApp]   = useState(null);
  const [aiText,    setAiText]      = useState("");
  const [aiLoading, setAiLoading]   = useState(false);
  const [time,      setTime]        = useState(new Date());

  // Live clock
  useEffect(() => {
    const t = setInterval(() => setTime(new Date()), 1000);
    return () => clearInterval(t);
  }, []);

  // Morning briefing
  const getMorningBriefing = async () => {
    setAiLoading(true); setAiText("");
    const prompt = `You are a senior portfolio manager. Daily briefing for June 14, 2026, 9:30 AM Hong Kong / New York.

PORTFOLIO: $75,750 total · +$8,250 (+12.2%) unrealised · 10 holdings
TOP PERFORMERS: MSFT +36.5%, 1299 +16.5%, AAPL +19.9%
UNDERPERFORMERS: 0700 -8.4%, CVX -7.3%
SECTOR: Tech 40.9% (overweight), Financials 22.5%, Healthcare 9%
RISK: Diversification 62/100, Portfolio Beta 1.06, Avg Correlation 0.42

MACRO: S&P 500 5,842 (+0.82%), HSI 22,410 (+1.24%), Fed Rate 4.00%, CPI 2.3%, VIX 18.4
UPCOMING EVENTS: FOMC Jun 17, CPI Jun 19, GDP Jun 25
CRASH SCORE: 2/13 — Normal market (yield curve inverted only)

SIGNALS: MSFT BUY (swing 88% confidence), JNJ BUY (LT), 0700 BUY (LT — below MA200)
NEWS ALERTS: NVDA China export controls (-$5B revenue), CVX peak oil IEA warning
SENTIMENT: Portfolio 68/100 Bullish, 2 thesis change alerts
GRAHAM VALUES: 8 stocks at deep value (CK Hutchison 88, China Mobile 86, HSBC 84)
DIVIDENDS: $2,840/yr income, best buy months Feb/Aug/Sep for core holdings

Write a professional 60-second morning briefing in 5 sentences:
1. Overall market and portfolio status — one-line verdict
2. Most important signal to act on today (specific ticker + action)  
3. Key risk to monitor this week (specific event + impact on portfolio)
4. One opportunity from the valuation screener worth investigating
5. Today's priority: what to do in the next 4 hours
Be extremely direct. Use tickers. No softening language. Goldman Sachs morning call style.`;

    try {
      const res = await fetch("https://api.anthropic.com/v1/messages", {
        method:"POST", headers:{"Content-Type":"application/json"},
        body: JSON.stringify({ model:"claude-sonnet-4-6", max_tokens:700,
          messages:[{ role:"user", content:prompt }] }),
      });
      const data = await res.json();
      setAiText(data.content?.find(c=>c.type==="text")?.text || "Unavailable.");
    } catch { setAiText("AI unavailable."); }
    setAiLoading(false);
  };

  const pnlPctFmt = v => `${v>=0?"+":""}${v.toFixed(1)}%`;

  return (
    <div style={{ minHeight:"100vh", background:T.bg,
      color:T.white, fontFamily:"'Inter',-apple-system,sans-serif" }}>

      {/* ── HEADER ── */}
      <div style={{ position:"relative", overflow:"hidden",
        background:`linear-gradient(160deg,#03050f 0%,#060c1e 60%,#091424 100%)`,
        borderBottom:`1px solid ${T.border}`, padding:"20px 24px 56px" }}>

        {/* Pulse line signature element */}
        <PulseLine />

        <div style={{ maxWidth:1300, margin:"0 auto", position:"relative", zIndex:1 }}>
          {/* Top bar */}
          <div style={{ display:"flex", justifyContent:"space-between",
            alignItems:"flex-start", flexWrap:"wrap", gap:12 }}>
            <div>
              <div style={{ display:"flex", alignItems:"center", gap:10, marginBottom:4 }}>
                <div style={{ width:8, height:8, borderRadius:"50%",
                  background:T.emerald,
                  boxShadow:`0 0 8px ${T.emerald}`,
                  animation:"pulse 2s infinite" }} />
                <span style={{ fontSize:9, letterSpacing:4, color:T.cyanDim,
                  fontWeight:800 }}>LIVE · INVESTMENT COMMAND CENTRE</span>
              </div>
              <h1 style={{ margin:0, fontSize:28, fontWeight:900,
                letterSpacing:-0.8, color:T.white,
                textShadow:`0 0 40px ${T.cyan}33` }}>
                Portfolio Intelligence
              </h1>
              <div style={{ fontSize:11, color:T.slateD, marginTop:4 }}>
                {time.toLocaleDateString("en-US",{weekday:"long",month:"long",day:"numeric",year:"numeric"})}
                {" · "}
                <span style={{ fontFamily:"monospace", color:T.cyan }}>
                  {time.toLocaleTimeString("en-US",{hour:"2-digit",minute:"2-digit",second:"2-digit"})}
                </span>
                {" HKT"}
              </div>
            </div>

            {/* Portfolio P&L hero */}
            <div style={{ textAlign:"right" }}>
              <div style={{ fontSize:9, color:T.slateD,
                letterSpacing:2, fontWeight:700 }}>PORTFOLIO VALUE</div>
              <div style={{ fontSize:34, fontWeight:900, color:T.white,
                letterSpacing:-1, lineHeight:1 }}>
                ${(totalValue/1000).toFixed(1)}k
              </div>
              <div style={{ fontSize:15, fontWeight:800,
                color:pnlColor(totalPnl) }}>
                {pnlPrefix(totalPnl)}${Math.abs(totalPnl).toFixed(0)}
                {" "}({pnlPctFmt(totalPnlPct)})
              </div>
            </div>
          </div>

          {/* Ticker strip */}
          <div style={{ marginTop:20 }}>
            <TickerStrip />
          </div>
        </div>
      </div>

      {/* ── BODY ── */}
      <div style={{ maxWidth:1300, margin:"0 auto", padding:"24px 20px" }}>

        {/* ── MORNING BRIEFING ── */}
        <div style={{
          background:`linear-gradient(135deg,${T.surface},${T.panel})`,
          border:`1px solid ${T.cyan}33`,
          borderRadius:16, padding:"20px 24px", marginBottom:24,
          position:"relative", overflow:"hidden" }}>
          <div style={{ position:"absolute", top:0, right:0, width:200, height:200,
            borderRadius:"50%", background:T.cyan, opacity:0.03,
            transform:"translate(40%,-40%)", pointerEvents:"none" }} />
          <div style={{ display:"flex", justifyContent:"space-between",
            alignItems:"flex-start", gap:16, flexWrap:"wrap" }}>
            <div style={{ flex:1 }}>
              <div style={{ fontSize:9, letterSpacing:3, color:T.cyan,
                fontWeight:800, marginBottom:8 }}>
                ⚡ AI MORNING BRIEFING · JUNE 14, 2026
              </div>
              {aiText ? (
                <div style={{ fontSize:13, color:"#cbd5e1",
                  lineHeight:2, whiteSpace:"pre-wrap" }}>{aiText}</div>
              ) : (
                <div style={{ fontSize:13, color:T.slateD,
                  fontStyle:"italic" }}>
                  {aiLoading ? "Generating your morning briefing…"
                    : "Click \"Get Briefing\" for your AI-powered daily investment summary across all 10 modules."}
                </div>
              )}
            </div>
            <button onClick={getMorningBriefing} disabled={aiLoading} style={{
              flexShrink:0,
              background:`linear-gradient(135deg,${T.cyanDim},${T.cyan})`,
              color:"#fff", border:"none", borderRadius:10,
              padding:"12px 22px", fontWeight:900, fontSize:12,
              cursor:"pointer", opacity:aiLoading?0.7:1,
              letterSpacing:0.5, whiteSpace:"nowrap" }}>
              {aiLoading ? "Generating…" : "⚡ Get Briefing"}
            </button>
          </div>
        </div>

        {/* ── 3-COLUMN LAYOUT ── */}
        <div className="responsive-3col" style={{ display:"grid", gridTemplateColumns:"1fr 1fr 1fr",
          gap:16, marginBottom:24 }}>

          {/* ── COL 1: Portfolio & Holdings ── */}
          <div style={{ display:"flex", flexDirection:"column", gap:12 }}>
            {/* Portfolio summary */}
            <div style={{ background:T.surface, border:`1px solid ${T.border}`,
              borderRadius:14, padding:16 }}>
              <div style={{ fontSize:9, color:T.slateD, fontWeight:800,
                letterSpacing:2, marginBottom:12 }}>HOLDINGS OVERVIEW</div>
              {PORTFOLIO_STOCKS.map(h => (
                <div key={h.ticker} style={{ display:"flex",
                  alignItems:"center", gap:10, marginBottom:8 }}>
                  <div style={{ width:44, fontSize:11,
                    fontWeight:800, color:T.white }}>{h.ticker}</div>
                  <div style={{ flex:1, height:4, background:T.border,
                    borderRadius:2, overflow:"hidden" }}>
                    <div style={{
                      width:`${(h.value/totalValue)*100}%`,
                      height:"100%", borderRadius:2,
                      background:h.pnl>=0?T.emerald:T.rose,
                      opacity:0.7 }} />
                  </div>
                  <div style={{ width:55, fontSize:11, fontWeight:800,
                    color:pnlColor(h.pnl), textAlign:"right" }}>
                    {pnlPrefix(h.pnl)}{h.pnlPct.toFixed(1)}%
                  </div>
                  <div style={{ width:36, fontSize:9, fontWeight:700,
                    color:h.signal==="BUY"?T.emerald:T.slateD,
                    textAlign:"right" }}>{h.signal}</div>
                </div>
              ))}
              <div style={{ borderTop:`1px solid ${T.border}`,
                marginTop:10, paddingTop:10,
                display:"flex", justifyContent:"space-between" }}>
                <span style={{ fontSize:11, color:T.slateD }}>Total</span>
                <span style={{ fontSize:13, fontWeight:900,
                  color:pnlColor(totalPnl) }}>
                  {pnlPrefix(totalPnl)}${Math.abs(totalPnl).toFixed(0)}
                  {" "}({pnlPctFmt(totalPnlPct)})
                </span>
              </div>
            </div>

            {/* Sector allocation */}
            <div style={{ background:T.surface, border:`1px solid ${T.border}`,
              borderRadius:14, padding:16 }}>
              <div style={{ fontSize:9, color:T.slateD, fontWeight:800,
                letterSpacing:2, marginBottom:12 }}>SECTOR WEIGHTS</div>
              {SECTOR_DATA.map(s=>(
                <div key={s.name} style={{ marginBottom:8 }}>
                  <div style={{ display:"flex",
                    justifyContent:"space-between", marginBottom:3 }}>
                    <span style={{ fontSize:11, color:T.slateD }}>{s.name}</span>
                    <span style={{ fontSize:11, fontWeight:700,
                      color:s.value>35?T.amber:T.slate }}>{s.value}%</span>
                  </div>
                  <div style={{ height:4, background:T.border,
                    borderRadius:2, overflow:"hidden" }}>
                    <div style={{ width:`${s.value}%`, height:"100%",
                      borderRadius:2, background:s.color, opacity:0.8 }} />
                  </div>
                </div>
              ))}
              {SECTOR_DATA[0].value > 35 && (
                <div style={{ marginTop:8, fontSize:10, color:T.amber,
                  background:`${T.amber}11`, borderRadius:6,
                  padding:"4px 8px" }}>
                  ⚠️ Tech overweight — consider rebalancing
                </div>
              )}
            </div>
          </div>

          {/* ── COL 2: Signals & Events ── */}
          <div style={{ display:"flex", flexDirection:"column", gap:12 }}>
            {/* Crash score */}
            <div style={{ background:T.surface, border:`1px solid ${T.border}`,
              borderRadius:14, padding:16 }}>
              <div style={{ display:"flex", justifyContent:"space-between",
                alignItems:"center", marginBottom:12 }}>
                <div style={{ fontSize:9, color:T.slateD,
                  fontWeight:800, letterSpacing:2 }}>CRASH ALERT SYSTEM</div>
                <div style={{ fontSize:10, fontWeight:800, color:T.emerald,
                  background:`${T.emerald}11`, padding:"2px 10px",
                  borderRadius:99 }}>SCORE 2/13</div>
              </div>
              {CRASH_INDICATORS.map(ind=>(
                <div key={ind.id} style={{ display:"flex",
                  alignItems:"center", gap:8, marginBottom:7 }}>
                  <div style={{ width:8, height:8, borderRadius:"50%",
                    flexShrink:0,
                    background:ind.triggered?T.rose:T.border,
                    boxShadow:ind.triggered?`0 0 6px ${T.rose}`:""  }} />
                  <span style={{ fontSize:11,
                    color:ind.triggered?T.rose:T.slateD }}>{ind.label}</span>
                  <span style={{ marginLeft:"auto", fontSize:9,
                    fontWeight:700,
                    color:ind.triggered?T.rose:T.slateD }}>
                    {ind.triggered?"TRIGGERED":"Clear"}
                  </span>
                </div>
              ))}
              <div style={{ marginTop:8, fontSize:10, color:T.emerald,
                fontWeight:700 }}>
                ✓ Market safe — deploy when score reaches 5+
              </div>
            </div>

            {/* Upcoming events */}
            <div style={{ background:T.surface, border:`1px solid ${T.border}`,
              borderRadius:14, padding:16 }}>
              <div style={{ fontSize:9, color:T.slateD, fontWeight:800,
                letterSpacing:2, marginBottom:12 }}>UPCOMING EVENTS</div>
              {UPCOMING_EVENTS.map(e=>{
                const typeColor = e.type==="FED"?T.rose:e.type==="CPI"?T.amber:
                  e.type==="EARN"?T.violet:T.cyan;
                return (
                  <div key={e.date} style={{ display:"flex", gap:10,
                    alignItems:"flex-start", marginBottom:10 }}>
                    <div style={{ minWidth:32, textAlign:"center" }}>
                      <div style={{ fontSize:14, fontWeight:900,
                        color:typeColor, lineHeight:1 }}>{e.days}</div>
                      <div style={{ fontSize:8, color:T.slateD,
                        fontWeight:700 }}>DAYS</div>
                    </div>
                    <div>
                      <div style={{ fontSize:12, fontWeight:700,
                        color:T.white }}>{e.title}</div>
                      <div style={{ fontSize:10, color:T.slateD }}>
                        {e.date} · {e.type}
                        <span style={{ marginLeft:6, fontSize:9,
                          fontWeight:700, color:e.impact==="HIGH"?T.rose:T.amber }}>
                          {e.impact}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* News alerts */}
            <div style={{ background:T.surface,
              border:`1px solid ${T.amber}33`,
              borderRadius:14, padding:16 }}>
              <div style={{ fontSize:9, color:T.slateD, fontWeight:800,
                letterSpacing:2, marginBottom:10 }}>NEWS THESIS ALERTS</div>
              {[
                { ticker:"NVDA", alert:"Export controls — $5B China revenue at risk", level:"WATCH" },
                { ticker:"CVX",  alert:"IEA peak oil 2028 — long-term thesis risk",   level:"REVIEW" },
              ].map(a=>(
                <div key={a.ticker} style={{ background:`${T.amber}11`,
                  border:`1px solid ${T.amber}22`,
                  borderRadius:8, padding:"10px 12px", marginBottom:8 }}>
                  <div style={{ display:"flex", justifyContent:"space-between",
                    marginBottom:3 }}>
                    <span style={{ fontSize:12, fontWeight:800,
                      color:T.white }}>{a.ticker}</span>
                    <span style={{ fontSize:9, fontWeight:800,
                      color:T.amber }}>{a.level}</span>
                  </div>
                  <div style={{ fontSize:11, color:T.slateD,
                    lineHeight:1.5 }}>{a.alert}</div>
                </div>
              ))}
            </div>
          </div>

          {/* ── COL 3: Risk & Valuations ── */}
          <div style={{ display:"flex", flexDirection:"column", gap:12 }}>
            {/* Risk radar */}
            <div style={{ background:T.surface, border:`1px solid ${T.border}`,
              borderRadius:14, padding:16 }}>
              <div style={{ display:"flex", justifyContent:"space-between",
                alignItems:"center", marginBottom:4 }}>
                <div style={{ fontSize:9, color:T.slateD,
                  fontWeight:800, letterSpacing:2 }}>RISK PROFILE</div>
                <div style={{ fontSize:13, fontWeight:900,
                  color:T.amber }}>62<span style={{ fontSize:10,
                  color:T.slateD }}>/100</span></div>
              </div>
              <ResponsiveContainer width="100%" height={180}>
                <RadarChart data={RISK_RADAR}>
                  <PolarGrid stroke={T.border} />
                  <PolarAngleAxis dataKey="subject"
                    tick={{ fill:T.slateD, fontSize:9 }} />
                  <Radar dataKey="A" stroke={T.violet} fill={T.violet}
                    fillOpacity={0.25} strokeWidth={1.5} />
                </RadarChart>
              </ResponsiveContainer>
              <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr",
                gap:6, marginTop:4 }}>
                {[
                  { l:"Portfolio Beta",  v:"1.06β",  c:T.amber },
                  { l:"Avg Correlation", v:"0.42",   c:T.amber },
                  { l:"Max Weight",      v:"18.2%",  c:T.amber },
                  { l:"Stress -30%",     v:"-$18.2k",c:T.rose  },
                ].map(s=>(
                  <div key={s.l} style={{ background:T.panel,
                    borderRadius:6, padding:"6px 8px" }}>
                    <div style={{ fontSize:8, color:T.slateD,
                      fontWeight:700 }}>{s.l}</div>
                    <div style={{ fontSize:12, fontWeight:800,
                      color:s.c }}>{s.v}</div>
                  </div>
                ))}
              </div>
            </div>

            {/* Deep value picks */}
            <div style={{ background:T.surface, border:`1px solid ${T.border}`,
              borderRadius:14, padding:16 }}>
              <div style={{ fontSize:9, color:T.slateD, fontWeight:800,
                letterSpacing:2, marginBottom:12 }}>DEEP VALUE PICKS — GRAHAM SCORE</div>
              {[
                { ticker:"0001.HK",  name:"CK Hutchison",   score:88, yield:5.2, pb:0.52 },
                { ticker:"0941.HK",  name:"China Mobile",   score:86, yield:8.2, pb:1.12 },
                { ticker:"JNJ",      name:"J&J",            score:85, yield:3.2, pb:5.4  },
                { ticker:"CVX",      name:"Chevron",        score:83, yield:4.4, pb:1.8  },
              ].map(s=>(
                <div key={s.ticker} style={{ display:"flex",
                  alignItems:"center", gap:10, marginBottom:8 }}>
                  <div style={{ width:55 }}>
                    <div style={{ fontSize:11, fontWeight:800,
                      color:T.white }}>{s.ticker}</div>
                    <div style={{ fontSize:9, color:T.slateD }}>{s.name}</div>
                  </div>
                  <div style={{ flex:1, height:6, background:T.border,
                    borderRadius:3, overflow:"hidden" }}>
                    <div style={{ width:`${s.score}%`, height:"100%",
                      background:`linear-gradient(90deg,${T.emerald},${T.cyan})`,
                      borderRadius:3 }} />
                  </div>
                  <div style={{ fontSize:11, fontWeight:800,
                    color:T.emerald, width:24 }}>{s.score}</div>
                </div>
              ))}
              <div style={{ marginTop:6, fontSize:10, color:T.slateD }}>
                Score &gt; 80 = Deep Value · Consider accumulating
              </div>
            </div>

            {/* DCA snapshot */}
            <div style={{ background:T.surface, border:`1px solid ${T.border}`,
              borderRadius:14, padding:16 }}>
              <div style={{ fontSize:9, color:T.slateD, fontWeight:800,
                letterSpacing:2, marginBottom:12 }}>DCA SNAPSHOT</div>
              {[
                { ticker:"MSFT", monthly:300, yr15:fmtK(287000), signal:"↑" },
                { ticker:"JNJ",  monthly:200, yr15:fmtK(142000), signal:"↑" },
                { ticker:"0700", monthly:200, yr15:fmtK(138000), signal:"▼ on dip" },
              ].map(d=>(
                <div key={d.ticker} style={{ display:"flex",
                  justifyContent:"space-between", alignItems:"center",
                  marginBottom:8 }}>
                  <div>
                    <span style={{ fontSize:12, fontWeight:800,
                      color:T.white }}>{d.ticker}</span>
                    <span style={{ fontSize:10, color:T.slateD,
                      marginLeft:6 }}>${d.monthly}/mo</span>
                  </div>
                  <div style={{ textAlign:"right" }}>
                    <div style={{ fontSize:11, fontWeight:700,
                      color:T.emerald }}>{d.yr15} in 15yr</div>
                    <div style={{ fontSize:9, color:T.slateD }}>{d.signal}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* ── APP LAUNCHER GRID ── */}
        <div style={{ marginBottom:8 }}>
          <div style={{ fontSize:9, color:T.slateD, fontWeight:800,
            letterSpacing:3, marginBottom:14 }}>
            YOUR 10 INVESTMENT APPS — Click for AI briefing
          </div>
          <div style={{ display:"grid",
            gridTemplateColumns:"repeat(auto-fill,minmax(200px,1fr))", gap:10 }}>
            {APPS.map(app=>(
              <AppCard key={app.id} app={app} onClick={setActiveApp} />
            ))}
          </div>
        </div>

        {/* ── FOOTER ── */}
        <div style={{ borderTop:`1px solid ${T.border}`,
          marginTop:24, paddingTop:16,
          display:"flex", justifyContent:"space-between",
          flexWrap:"wrap", gap:8 }}>
          <div style={{ fontSize:10, color:T.slateD }}>
            Portfolio Intelligence Suite · 10 modules · US & HK Markets · AI-powered
          </div>
          <div style={{ fontSize:10, color:T.slateD }}>
            Data: Twelve Data API · AI: Claude Sonnet · Last updated: {time.toLocaleTimeString()}
          </div>
        </div>
      </div>

      {/* ── APP DETAIL PANEL ── */}
      {activeApp && (
        <AppDetailPanel app={activeApp} onClose={()=>setActiveApp(null)} />
      )}

      <style>{`
        * { box-sizing:border-box }
        ::-webkit-scrollbar { width:4px; height:4px }
        ::-webkit-scrollbar-track { background:${T.bg} }
        ::-webkit-scrollbar-thumb { background:${T.border}; border-radius:2px }
        @keyframes pulse {
          0%,100% { opacity:1; box-shadow:0 0 8px ${T.emerald} }
          50%      { opacity:0.6; box-shadow:0 0 2px ${T.emerald} }
        }
        select option { background:${T.surface} }
        @media (max-width: 900px) {
          .responsive-3col { grid-template-columns: 1fr 1fr !important; }
        }
        @media (max-width: 640px) {
          .responsive-3col { grid-template-columns: 1fr !important; }
        }
      `}</style>
    </div>
  );
}
