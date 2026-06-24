import { useState, useMemo, useCallback } from "react";
import {
  LineChart, Line, BarChart, Bar, XAxis, YAxis, CartesianGrid,
  Tooltip, ResponsiveContainer, Cell, ReferenceLine, AreaChart,
  Area, RadarChart, PolarGrid, PolarAngleAxis, Radar, ComposedChart,
  Legend
} from "recharts";

// ── Earnings database (FY2020–FY2025 annual data) ─────────────────
// Each entry: revenue ($M), eps, grossMargin%, operatingMargin%,
// netMargin%, roe%, debtToEquity, freeCashFlow ($M), dividendPerShare
// Sources: public filings, illustrative of real trajectories
const EARNINGS_DB = {
  AAPL: {
    name:"Apple Inc.", ticker:"AAPL", sector:"Technology", exchange:"US",
    thesis:"Services-driven platform business with hardware upgrade cycles",
    data:[
      { year:"FY20", revenue:274515, eps:3.28, grossMargin:38.2, opMargin:24.1, netMargin:20.9, roe:73.7, dte:1.73, fcf:73365, dps:0.82 },
      { year:"FY21", revenue:365817, eps:5.61, grossMargin:41.8, opMargin:29.8, netMargin:25.9, roe:147.4,dte:1.98, fcf:92953, dps:0.88 },
      { year:"FY22", revenue:394328, eps:6.11, grossMargin:43.3, opMargin:30.3, netMargin:25.3, roe:196.9,dte:1.86, fcf:111443,dps:0.92 },
      { year:"FY23", revenue:383285, eps:6.13, grossMargin:44.1, opMargin:29.8, netMargin:25.3, roe:171.9,dte:1.80, fcf:99584, dps:0.96 },
      { year:"FY24", revenue:391035, eps:6.42, grossMargin:46.2, opMargin:31.5, netMargin:23.9, roe:160.6,dte:1.69, fcf:108807,dps:1.00 },
      { year:"FY25", revenue:405040, eps:6.84, grossMargin:47.1, opMargin:32.4, netMargin:24.8, roe:158.2,dte:1.52, fcf:115200,dps:1.04 },
    ]
  },
  MSFT: {
    name:"Microsoft Corp.", ticker:"MSFT", sector:"Technology", exchange:"US",
    thesis:"Azure cloud + Copilot AI driving recurring revenue inflection",
    data:[
      { year:"FY20", revenue:143015, eps:5.76, grossMargin:68.3, opMargin:37.0, netMargin:30.9, roe:40.1, dte:0.80, fcf:45234, dps:2.04 },
      { year:"FY21", revenue:168088, eps:8.05, grossMargin:68.9, opMargin:41.6, netMargin:36.4, roe:47.1, dte:0.73, fcf:56118, dps:2.24 },
      { year:"FY22", revenue:198270, eps:9.21, grossMargin:68.4, opMargin:42.1, netMargin:36.7, roe:47.1, dte:0.60, fcf:65149, dps:2.48 },
      { year:"FY23", revenue:211915, eps:9.81, grossMargin:68.9, opMargin:41.8, netMargin:34.1, roe:38.7, dte:0.49, fcf:59475, dps:2.72 },
      { year:"FY24", revenue:245122, eps:11.45,grossMargin:69.4, opMargin:44.6, netMargin:35.6, roe:39.5, dte:0.41, fcf:74071, dps:3.00 },
      { year:"FY25", revenue:278400, eps:13.10,grossMargin:70.2, opMargin:46.2, netMargin:36.8, roe:42.1, dte:0.35, fcf:85300, dps:3.32 },
    ]
  },
  NVDA: {
    name:"NVIDIA Corp.", ticker:"NVDA", sector:"Technology", exchange:"US",
    thesis:"AI chip monopoly — data centre supercycle driving parabolic growth",
    data:[
      { year:"FY21", revenue:16675, eps:1.22, grossMargin:62.3, opMargin:22.9, netMargin:25.6, roe:26.2, dte:0.55, fcf:4694,  dps:0.016 },
      { year:"FY22", revenue:26914, eps:1.32, grossMargin:64.9, opMargin:37.3, netMargin:36.2, roe:47.0, dte:0.50, fcf:8132,  dps:0.016 },
      { year:"FY23", revenue:26974, eps:0.74, grossMargin:56.9, opMargin:16.1, netMargin:16.1, roe:18.1, dte:0.38, fcf:3808,  dps:0.016 },
      { year:"FY24", revenue:60922, eps:1.19, grossMargin:72.7, opMargin:54.1, netMargin:55.0, roe:113.0,dte:0.36, fcf:27021, dps:0.016 },
      { year:"FY25", revenue:130497,eps:2.94, grossMargin:74.6, opMargin:61.8, netMargin:55.7, roe:123.4,dte:0.28, fcf:61800, dps:0.020 },
      { year:"FY26E",revenue:198000,eps:4.10, grossMargin:73.8, opMargin:60.5, netMargin:54.2, roe:110.0,dte:0.22, fcf:95000, dps:0.024 },
    ]
  },
  JNJ: {
    name:"Johnson & Johnson", ticker:"JNJ", sector:"Healthcare", exchange:"US",
    thesis:"MedTech + pharma pipeline depth after Consumer spin-off",
    data:[
      { year:"FY20", revenue:82584, eps:5.51, grossMargin:66.0, opMargin:17.5, netMargin:17.8, roe:23.1, dte:0.65, fcf:19929, dps:4.04 },
      { year:"FY21", revenue:93775, eps:7.81, grossMargin:66.8, opMargin:22.4, netMargin:19.7, roe:27.9, dte:0.57, fcf:19629, dps:4.24 },
      { year:"FY22", revenue:94943, eps:7.02, grossMargin:66.6, opMargin:17.0, netMargin:20.4, roe:25.4, dte:0.52, fcf:17287, dps:4.52 },
      { year:"FY23", revenue:85159, eps:5.10, grossMargin:68.7, opMargin:13.5, netMargin:16.5, roe:19.6, dte:0.47, fcf:17300, dps:4.70 },
      { year:"FY24", revenue:88821, eps:8.78, grossMargin:69.2, opMargin:22.1, netMargin:18.4, roe:21.0, dte:0.44, fcf:18500, dps:4.96 },
      { year:"FY25", revenue:91800, eps:9.70, grossMargin:70.1, opMargin:24.5, netMargin:20.2, roe:23.4, dte:0.38, fcf:20100, dps:5.28 },
    ]
  },
  JPM: {
    name:"JPMorgan Chase", ticker:"JPM", sector:"Financials", exchange:"US",
    thesis:"Best-run US bank — fortress balance sheet + AI efficiency gains",
    data:[
      { year:"FY20", revenue:120088, eps:8.88,  grossMargin:55.0, opMargin:28.4, netMargin:21.9, roe:9.5,  dte:1.25, fcf:22000, dps:3.60 },
      { year:"FY21", revenue:124543, eps:15.36, grossMargin:58.0, opMargin:38.6, netMargin:31.0, roe:19.3, dte:1.18, fcf:36000, dps:3.80 },
      { year:"FY22", revenue:124527, eps:12.09, grossMargin:56.0, opMargin:31.2, netMargin:22.5, roe:14.1, dte:1.22, fcf:28000, dps:4.00 },
      { year:"FY23", revenue:162397, eps:16.23, grossMargin:60.0, opMargin:38.0, netMargin:29.4, roe:17.0, dte:1.15, fcf:40000, dps:4.30 },
      { year:"FY24", revenue:170100, eps:18.22, grossMargin:61.5, opMargin:39.8, netMargin:30.1, roe:17.2, dte:1.10, fcf:43000, dps:4.60 },
      { year:"FY25", revenue:178000, eps:19.80, grossMargin:62.0, opMargin:41.0, netMargin:30.8, roe:17.8, dte:1.05, fcf:46000, dps:5.00 },
    ]
  },
  CVX: {
    name:"Chevron Corp.", ticker:"CVX", sector:"Energy", exchange:"US",
    thesis:"Low-cost Permian producer with buyback machine and energy security tailwind",
    data:[
      { year:"FY20", revenue:94692,  eps:-0.48,grossMargin:21.0, opMargin:-1.8,netMargin:-3.5, roe:-1.3, dte:0.33, fcf:-2066, dps:5.16 },
      { year:"FY21", revenue:155606, eps:8.14, grossMargin:30.5, opMargin:11.4,netMargin:10.5, roe:10.1, dte:0.27, fcf:21000, dps:5.36 },
      { year:"FY22", revenue:235717, eps:18.36,grossMargin:36.5, opMargin:20.8,netMargin:15.3, roe:22.2, dte:0.15, fcf:37596, dps:5.68 },
      { year:"FY23", revenue:200000, eps:14.61,grossMargin:32.0, opMargin:16.0,netMargin:12.0, roe:15.5, dte:0.12, fcf:26388, dps:6.04 },
      { year:"FY24", revenue:192500, eps:11.28,grossMargin:29.5, opMargin:12.5,netMargin:10.2, roe:11.8, dte:0.14, fcf:18800, dps:6.52 },
      { year:"FY25", revenue:198000, eps:13.50,grossMargin:31.0, opMargin:14.2,netMargin:11.8, roe:13.2, dte:0.13, fcf:22000, dps:6.84 },
    ]
  },
  KO: {
    name:"Coca-Cola Co.", ticker:"KO", sector:"Cons. Staples", exchange:"US",
    thesis:"Pricing power + global distribution moat — dividend aristocrat",
    data:[
      { year:"FY20", revenue:33014, eps:1.79, grossMargin:59.3, opMargin:27.0, netMargin:23.3, roe:40.5, dte:2.10, fcf:8680,  dps:1.64 },
      { year:"FY21", revenue:38655, eps:2.25, grossMargin:60.3, opMargin:28.9, netMargin:24.1, roe:44.6, dte:1.95, fcf:9547,  dps:1.68 },
      { year:"FY22", revenue:43004, eps:2.19, grossMargin:58.1, opMargin:25.3, netMargin:23.6, roe:40.5, dte:1.80, fcf:9542,  dps:1.76 },
      { year:"FY23", revenue:45754, eps:2.47, grossMargin:59.0, opMargin:25.4, netMargin:22.2, roe:38.4, dte:1.65, fcf:9779,  dps:1.84 },
      { year:"FY24", revenue:47100, eps:2.62, grossMargin:60.5, opMargin:27.0, netMargin:23.8, roe:40.1, dte:1.55, fcf:10400, dps:1.94 },
      { year:"FY25", revenue:48900, eps:2.82, grossMargin:61.2, opMargin:28.1, netMargin:24.5, roe:41.8, dte:1.45, fcf:11200, dps:2.02 },
    ]
  },
  "0700": {
    name:"Tencent Holdings", ticker:"0700", sector:"Technology", exchange:"HK",
    thesis:"WeChat monopoly + gaming recovery + fintech + mini programs monetisation",
    data:[
      { year:"FY20", revenue:482064, eps:11.69,grossMargin:44.5, opMargin:30.8, netMargin:19.5, roe:19.2, dte:0.32, fcf:99660, dps:1.28 },
      { year:"FY21", revenue:560118, eps:12.22,grossMargin:44.5, opMargin:29.8, netMargin:19.6, roe:18.1, dte:0.35, fcf:76022, dps:1.60 },
      { year:"FY22", revenue:554552, eps:11.25,grossMargin:43.8, opMargin:12.7, netMargin:13.8, roe:12.0, dte:0.38, fcf:52000, dps:1.28 },
      { year:"FY23", revenue:609015, eps:15.04,grossMargin:48.4, opMargin:26.0, netMargin:22.0, roe:20.1, dte:0.32, fcf:107900,dps:3.40 },
      { year:"FY24", revenue:660000, eps:21.60,grossMargin:52.0, opMargin:33.5, netMargin:27.2, roe:25.4, dte:0.28, fcf:145000,dps:4.20 },
      { year:"FY25", revenue:712000, eps:26.50,grossMargin:54.2, opMargin:36.0, netMargin:29.0, roe:28.0, dte:0.22, fcf:170000,dps:5.50 },
    ]
  },
};

// ── Earnings quality scorer ───────────────────────────────────────
// Scores each metric on a 0–10 scale, then weights into composite
function scoreEarnings(data) {
  if (data.length < 3) return null;
  const recent  = data.slice(-1)[0];
  const oldest  = data[0];
  const last3   = data.slice(-3);
  const n       = data.length;

  // 1. Revenue growth trend (0-20) — rewarded for consistent acceleration
  const revGrowths = data.slice(1).map((d,i)=>
    ((d.revenue - data[i].revenue)/data[i].revenue)*100);
  const avgRevGrowth = revGrowths.reduce((s,v)=>s+v,0)/revGrowths.length;
  const revScore = Math.min(20, Math.max(0, avgRevGrowth * 0.8));

  // 2. Margin expansion (0-20)
  const marginDelta = recent.opMargin - oldest.opMargin;
  const marginScore = Math.min(20, Math.max(0, 10 + marginDelta));

  // 3. FCF quality (0-20) — FCF vs net income consistency
  const fcfNIRatio = recent.fcf > 0 && recent.revenue > 0
    ? (recent.fcf / (recent.revenue * recent.netMargin / 100)) : 0;
  const fcfScore = Math.min(20, Math.max(0, fcfNIRatio * 12));

  // 4. Return quality (0-20) — ROE sustained over time
  const avgRoe = data.reduce((s,d)=>s+d.roe,0)/n;
  const roeScore = Math.min(20, Math.max(0, avgRoe * 0.4));

  // 5. Balance sheet / debt trend (0-20)
  const dteTrend = oldest.dte - recent.dte; // positive = improving
  const debtScore = Math.min(20, Math.max(0, 10 + dteTrend * 10));

  const total = Math.round(revScore + marginScore + fcfScore + roeScore + debtScore);

  // Red flags
  const flags = [];
  if (avgRevGrowth < 2) flags.push({ severity:"HIGH", msg:"Revenue growth stalling — below 2% per year average" });
  if (recent.opMargin < last3[0].opMargin && recent.opMargin < last3[1].opMargin)
    flags.push({ severity:"MEDIUM", msg:"Operating margin contracting for 2+ years — cost pressure or pricing erosion" });
  if (recent.dte > 2.0)
    flags.push({ severity:"HIGH", msg:`High leverage (D/E ${recent.dte.toFixed(2)}) — refinancing risk in rising rate environment` });
  if (recent.dte > oldest.dte * 1.4)
    flags.push({ severity:"MEDIUM", msg:"Debt-to-equity rising — balance sheet deteriorating" });
  if (fcfNIRatio < 0.5)
    flags.push({ severity:"HIGH", msg:"FCF well below net income — earnings quality suspect, possible accruals manipulation" });
  if (revGrowths[revGrowths.length-1] < revGrowths[revGrowths.length-2] - 10)
    flags.push({ severity:"MEDIUM", msg:"Sharp revenue deceleration in latest year — watch for guidance cut" });
  const epsDelta = (recent.eps - oldest.eps) / Math.abs(oldest.eps||1) * 100;
  const revDelta = (recent.revenue - oldest.revenue) / oldest.revenue * 100;
  if (epsDelta > revDelta * 2 && epsDelta > 30)
    flags.push({ severity:"LOW", msg:"EPS growing much faster than revenue — check for buyback amplification vs genuine profit growth" });

  // Positives
  const positives = [];
  if (avgRevGrowth > 15) positives.push("Revenue CAGR above 15% — high-conviction growth trajectory");
  if (marginDelta > 5)   positives.push("Expanding operating margins — pricing power or operating leverage confirmed");
  if (fcfNIRatio > 1.0)  positives.push("FCF exceeds net income — high earnings quality, conservative accounting");
  if (dteTrend > 0.3)    positives.push("Debt steadily declining — balance sheet strengthening");
  if (avgRoe > 25)       positives.push("ROE consistently above 25% — durable competitive moat");
  if (recent.dps > oldest.dps * 1.3) positives.push("Dividend raised 30%+ over the period — management confidence in cash generation");

  const label = total>=85?"Excellent":total>=70?"Strong":total>=55?"Good":total>=40?"Mixed":total>=25?"Weak":"Poor";
  const labelColor = total>=85?"#22c55e":total>=70?"#4ade80":total>=55?"#f59e0b":total>=40?"#fb923c":"#ef4444";

  return { total, label, labelColor,
    breakdown:{ revScore, marginScore, fcfScore, roeScore, debtScore },
    avgRevGrowth, marginDelta, fcfNIRatio, avgRoe, dteTrend,
    flags, positives };
}

const fmt   = (v,dp=1) => (+v).toLocaleString("en-US",{minimumFractionDigits:dp,maximumFractionDigits:dp});
const fmtB  = v => Math.abs(v)>=1000000?`$${(v/1000000).toFixed(1)}B`:Math.abs(v)>=1000?`$${(v/1000).toFixed(1)}M`:`$${v}`;
const pct   = v => `${v>=0?"+":""}${(+v).toFixed(1)}%`;
const TICKERS = Object.keys(EARNINGS_DB);

export default function App() {
  const [ticker,    setTicker]    = useState("AAPL");
  const [tab,       setTab]       = useState("quality");
  const [aiText,    setAiText]    = useState("");
  const [aiLoading, setAiLoading] = useState(false);
  const [compare,   setCompare]   = useState("MSFT");
  const [compareOn, setCompareOn] = useState(false);

  const stock   = EARNINGS_DB[ticker];
  const cmpStock= EARNINGS_DB[compare];
  const scores  = useMemo(()=>scoreEarnings(stock.data),[ticker]);
  const cmpScores=useMemo(()=>scoreEarnings(cmpStock.data),[compare]);
  const data    = stock.data;
  const recent  = data[data.length-1];
  const oldest  = data[0];

  // Revenue YoY growth array
  const revGrowths = data.slice(1).map((d,i)=>({
    year:d.year,
    growth:+((( d.revenue-data[i].revenue)/data[i].revenue)*100).toFixed(1)
  }));

  // Radar data for quality breakdown
  const radarData = scores ? [
    { metric:"Revenue Growth", score:scores.breakdown.revScore*5, full:100 },
    { metric:"Margin Quality", score:scores.breakdown.marginScore*5, full:100 },
    { metric:"FCF Quality",    score:scores.breakdown.fcfScore*5, full:100 },
    { metric:"Return Quality", score:scores.breakdown.roeScore*5, full:100 },
    { metric:"Balance Sheet",  score:scores.breakdown.debtScore*5, full:100 },
  ] : [];

  const getAIAnalysis = useCallback(async () => {
    setAiLoading(true); setAiText("");
    const dataStr = data.map(d=>
      `${d.year}: Rev ${fmtB(d.revenue)} | OpMargin ${d.opMargin}% | EPS $${d.eps} | FCF ${fmtB(d.fcf)} | D/E ${d.dte} | ROE ${d.roe}%`
    ).join("\n");
    const flagsStr = scores?.flags.map(f=>`[${f.severity}] ${f.msg}`).join("; ") || "None";
    const posStr   = scores?.positives.join("; ") || "None";
    const prompt = `You are a forensic accountant and senior equity research analyst (CFA Level III). Analyse the earnings quality of ${stock.name} (${ticker}):

Financial history:
${dataStr}

Earnings Quality Score: ${scores?.total}/100 — ${scores?.label}
Breakdown: Revenue Growth ${scores?.breakdown.revScore.toFixed(0)}/20 | Margins ${scores?.breakdown.marginScore.toFixed(0)}/20 | FCF Quality ${scores?.breakdown.fcfScore.toFixed(0)}/20 | Returns ${scores?.breakdown.roeScore.toFixed(0)}/20 | Balance Sheet ${scores?.breakdown.debtScore.toFixed(0)}/20

Revenue CAGR: ${scores?.avgRevGrowth.toFixed(1)}%
Operating margin change: ${pct(scores?.marginDelta||0)}
FCF/Net Income ratio: ${scores?.fcfNIRatio.toFixed(2)}x
Average ROE: ${scores?.avgRoe.toFixed(1)}%

Red flags: ${flagsStr}
Strengths: ${posStr}

Write a professional earnings quality brief in 6 sentences:
1. Overall earnings quality verdict — what grade does this business deserve and why?
2. Revenue quality — is growth real, accelerating, and driven by the right sources?
3. Margin story — are margins expanding structurally, or is this cost-cutting that will reverse?
4. FCF and accounting quality — does cash confirm what GAAP earnings are showing?
5. Most important red flag or risk in this financial data
6. Investment implication — buy, hold, or avoid on quality grounds alone?
Be forensic. Use specific numbers. Think Aswath Damodaran meets short-seller research.`;

    try {
      const res = await fetch("https://api.anthropic.com/v1/messages",{
        method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({model:"claude-sonnet-4-6",max_tokens:1000,
          messages:[{role:"user",content:prompt}]})});
      const d2 = await res.json();
      setAiText(d2.content?.find(c=>c.type==="text")?.text||"Unavailable.");
    } catch { setAiText("AI unavailable."); }
    setAiLoading(false);
  },[ticker,stock,data,scores]);

  const TABS = ["quality","revenue","margins","fcf & debt","compare","ai analysis"];
  const flagColor = s => s==="HIGH"?"#ef4444":s==="MEDIUM"?"#f59e0b":"#64748b";
  const flagBg    = s => s==="HIGH"?"#1c0505":s==="MEDIUM"?"#1c1204":"#0f172a";

  return (
    <div style={{ minHeight:"100vh",background:"#060a0f",
      color:"#e2e8f0",fontFamily:"'Inter',-apple-system,sans-serif" }}>

      {/* ── HEADER ── */}
      <div style={{ background:"linear-gradient(160deg,#060a0f 0%,#0a1018 60%,#0d1420 100%)",
        borderBottom:"1px solid #0f1a28",padding:"18px 20px 0" }}>
        <div style={{ maxWidth:1100,margin:"0 auto" }}>

          <div style={{ display:"flex",alignItems:"flex-start",
            justifyContent:"space-between",flexWrap:"wrap",gap:12,marginBottom:18 }}>
            <div>
              <div style={{ fontSize:9,letterSpacing:4,color:"#38bdf8",
                fontWeight:800,marginBottom:3 }}>FORENSIC ANALYSIS</div>
              <div style={{ fontSize:22,fontWeight:900,
                color:"#f8fafc",letterSpacing:-0.5 }}>Earnings Quality Analyser</div>
              <div style={{ fontSize:11,color:"#0f1a28",marginTop:2 }}>
                {TICKERS.length} stocks · 5–6 year financials · Red flag detection
              </div>
            </div>

            {/* Quality score hero */}
            {scores && (
              <div style={{ textAlign:"right" }}>
                <div style={{ fontSize:10,color:"#1e3a5f",letterSpacing:1 }}>
                  EARNINGS QUALITY SCORE
                </div>
                <div style={{ fontSize:44,fontWeight:900,
                  color:scores.labelColor,lineHeight:1,letterSpacing:-2 }}>
                  {scores.total}
                </div>
                <div style={{ fontSize:13,fontWeight:800,
                  color:scores.labelColor }}>{scores.label}</div>
                {scores.flags.length > 0 && (
                  <div style={{ fontSize:10,color:"#ef4444",fontWeight:700 }}>
                    ⚠️ {scores.flags.length} red flag{scores.flags.length!==1?"s":""}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Stock selector */}
          <div style={{ display:"flex",gap:8,flexWrap:"wrap",marginBottom:14,
            alignItems:"center" }}>
            <div>
              <div style={{ fontSize:9,color:"#1e3a5f",fontWeight:700,
                letterSpacing:1,marginBottom:6 }}>SELECT STOCK</div>
              <div style={{ display:"flex",gap:5,flexWrap:"wrap" }}>
                {TICKERS.map(t=>(
                  <button key={t} onClick={()=>{setTicker(t);setAiText("");}}
                    style={{ padding:"6px 12px",borderRadius:7,border:"none",
                      cursor:"pointer",fontWeight:700,fontSize:11,
                      background:ticker===t?"#0c3044":"#0a1018",
                      color:ticker===t?"#38bdf8":"#334155",
                      border:`1px solid ${ticker===t?"#38bdf844":"#0f1a28"}` }}>
                    {t}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Stock info bar */}
          <div style={{ display:"flex",gap:16,flexWrap:"wrap",marginBottom:14,
            padding:"10px 14px",background:"#0a1018",borderRadius:10,
            border:"1px solid #0f1a28" }}>
            <div>
              <div style={{ fontSize:13,fontWeight:800,color:"#f1f5f9" }}>{stock.name}</div>
              <div style={{ fontSize:11,color:"#475569",marginTop:2,fontStyle:"italic" }}>
                {stock.thesis}
              </div>
            </div>
            <div style={{ marginLeft:"auto",display:"flex",gap:16,flexWrap:"wrap",
              fontSize:11,alignItems:"center" }}>
              {[
                { l:"Revenue CAGR", v:scores?pct(scores.avgRevGrowth):"—",
                  c:scores?.avgRevGrowth>10?"#22c55e":"#f59e0b" },
                { l:"Avg ROE",  v:scores?`${scores.avgRoe.toFixed(1)}%`:"—",
                  c:scores?.avgRoe>20?"#22c55e":"#f59e0b" },
                { l:"FCF/NI",  v:scores?`${scores.fcfNIRatio.toFixed(2)}x`:"—",
                  c:scores?.fcfNIRatio>0.8?"#22c55e":"#ef4444" },
                { l:"D/E now", v:recent.dte.toFixed(2),
                  c:recent.dte<1?"#22c55e":recent.dte<2?"#f59e0b":"#ef4444" },
              ].map(s=>(
                <div key={s.l}>
                  <div style={{ fontSize:8,color:"#334155",fontWeight:700 }}>{s.l}</div>
                  <div style={{ fontSize:13,fontWeight:800,color:s.c }}>{s.v}</div>
                </div>
              ))}
            </div>
          </div>

          {/* Tabs */}
          <div style={{ display:"flex",gap:2,overflowX:"auto" }}>
            {TABS.map(t=>(
              <button key={t} onClick={()=>setTab(t)} style={{
                padding:"10px 14px",borderRadius:"8px 8px 0 0",
                border:"none",cursor:"pointer",fontWeight:700,
                fontSize:11,textTransform:"capitalize",flexShrink:0,
                whiteSpace:"nowrap",
                background:tab===t?"#0a1018":"transparent",
                color:tab===t?"#38bdf8":"#1e3a5f",
                borderBottom:tab===t?"2px solid #38bdf8":"2px solid transparent",
                transition:"all 0.2s" }}>{t}</button>
            ))}
          </div>
        </div>
      </div>

      {/* ── BODY ── */}
      <div style={{ maxWidth:1100,margin:"0 auto",padding:"20px 16px" }}>

        {/* ══ QUALITY SCORE TAB ══ */}
        {tab==="quality" && scores && (
          <div>
            {/* Red flags */}
            {scores.flags.length > 0 && (
              <div style={{ marginBottom:16 }}>
                <div style={{ fontSize:10,color:"#1e3a5f",fontWeight:800,
                  letterSpacing:2,marginBottom:10 }}>⚠️ RED FLAGS</div>
                {scores.flags.map((f,i)=>(
                  <div key={i} style={{ background:flagBg(f.severity),
                    border:`1px solid ${flagColor(f.severity)}33`,
                    borderLeft:`3px solid ${flagColor(f.severity)}`,
                    borderRadius:8,padding:"10px 14px",marginBottom:8,
                    display:"flex",gap:10,alignItems:"flex-start" }}>
                    <span style={{ fontSize:9,fontWeight:900,
                      color:flagColor(f.severity),
                      background:`${flagColor(f.severity)}22`,
                      padding:"2px 8px",borderRadius:99,
                      flexShrink:0,letterSpacing:1 }}>{f.severity}</span>
                    <span style={{ fontSize:12,color:"#94a3b8",
                      lineHeight:1.6 }}>{f.msg}</span>
                  </div>
                ))}
              </div>
            )}

            {/* Positives */}
            {scores.positives.length > 0 && (
              <div style={{ marginBottom:16 }}>
                <div style={{ fontSize:10,color:"#1e3a5f",fontWeight:800,
                  letterSpacing:2,marginBottom:10 }}>✓ STRENGTHS</div>
                {scores.positives.map((p,i)=>(
                  <div key={i} style={{ background:"#052e16",
                    border:"1px solid #22c55e33",
                    borderLeft:"3px solid #22c55e",
                    borderRadius:8,padding:"10px 14px",marginBottom:8,
                    fontSize:12,color:"#4ade80",lineHeight:1.6 }}>
                    ✓ {p}
                  </div>
                ))}
              </div>
            )}

            {/* Score breakdown + radar */}
            <div style={{ display:"grid",
              gridTemplateColumns:"1fr 1fr",gap:14,marginBottom:14 }}>
              {/* Breakdown bars */}
              <div style={{ background:"#0a1018",border:"1px solid #0f1a28",
                borderRadius:14,padding:20 }}>
                <div style={{ fontSize:10,color:"#1e3a5f",fontWeight:800,
                  letterSpacing:2,marginBottom:16 }}>
                  QUALITY SCORE BREAKDOWN
                </div>
                <div style={{ textAlign:"center",marginBottom:16 }}>
                  <div style={{ fontSize:56,fontWeight:900,
                    color:scores.labelColor,lineHeight:1 }}>{scores.total}</div>
                  <div style={{ fontSize:14,fontWeight:800,
                    color:scores.labelColor }}>{scores.label}</div>
                </div>
                {[
                  { l:"Revenue Growth",  v:scores.breakdown.revScore,    note:pct(scores.avgRevGrowth)+" CAGR" },
                  { l:"Margin Quality",  v:scores.breakdown.marginScore,  note:pct(scores.marginDelta)+" margin change" },
                  { l:"FCF Quality",     v:scores.breakdown.fcfScore,     note:`${scores.fcfNIRatio.toFixed(2)}x FCF/NI` },
                  { l:"Return Quality",  v:scores.breakdown.roeScore,     note:`${scores.avgRoe.toFixed(1)}% avg ROE` },
                  { l:"Balance Sheet",   v:scores.breakdown.debtScore,    note:`D/E ${recent.dte.toFixed(2)}` },
                ].map(row=>(
                  <div key={row.l} style={{ marginBottom:10 }}>
                    <div style={{ display:"flex",justifyContent:"space-between",
                      fontSize:11,marginBottom:4 }}>
                      <span style={{ color:"#475569" }}>{row.l}</span>
                      <span style={{ color:"#38bdf8",fontWeight:700 }}>
                        {row.v.toFixed(0)}/20
                        <span style={{ color:"#334155",marginLeft:6,fontSize:10 }}>{row.note}</span>
                      </span>
                    </div>
                    <div style={{ height:6,background:"#0f1a28",
                      borderRadius:3,overflow:"hidden" }}>
                      <div style={{ width:`${(row.v/20)*100}%`,height:"100%",
                        borderRadius:3,
                        background:row.v/20>0.7?"#22c55e":row.v/20>0.4?"#f59e0b":"#ef4444" }} />
                    </div>
                  </div>
                ))}
              </div>

              {/* Radar */}
              <div style={{ background:"#0a1018",border:"1px solid #0f1a28",
                borderRadius:14,padding:16 }}>
                <div style={{ fontSize:10,color:"#1e3a5f",fontWeight:800,
                  letterSpacing:2,marginBottom:8 }}>QUALITY PROFILE</div>
                <ResponsiveContainer width="100%" height={280}>
                  <RadarChart data={radarData}>
                    <PolarGrid stroke="#0f1a28" />
                    <PolarAngleAxis dataKey="metric"
                      tick={{fill:"#334155",fontSize:9}} />
                    <Radar dataKey="score" stroke="#38bdf8"
                      fill="#38bdf8" fillOpacity={0.3} strokeWidth={2} />
                  </RadarChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Historical snapshot table */}
            <div style={{ background:"#0a1018",border:"1px solid #0f1a28",
              borderRadius:14,overflow:"hidden" }}>
              <div style={{ display:"grid",
                gridTemplateColumns:"60px 1fr 80px 80px 80px 80px 60px",
                gap:8,padding:"10px 16px",background:"#060a0f",
                fontSize:9,color:"#1e3a5f",fontWeight:800,letterSpacing:1 }}>
                {["YEAR","REVENUE","EPS","OP MGN","NET MGN","ROE","D/E"].map(l=>(
                  <div key={l}>{l}</div>
                ))}
              </div>
              {data.map((d,i)=>(
                <div key={d.year} style={{ display:"grid",
                  gridTemplateColumns:"60px 1fr 80px 80px 80px 80px 60px",
                  gap:8,padding:"11px 16px",fontSize:12,alignItems:"center",
                  background:i%2===0?"#0a1018":"#060a0f",
                  borderBottom:"1px solid #0f1a28" }}>
                  <div style={{ fontWeight:800,
                    color:d.year.includes("E")?"#f59e0b":"#38bdf8" }}>{d.year}</div>
                  <div style={{ color:"#94a3b8" }}>{fmtB(d.revenue)}</div>
                  <div style={{ fontWeight:700,
                    color:d.eps<0?"#ef4444":"#f1f5f9" }}>${d.eps.toFixed(2)}</div>
                  <div style={{ color:d.opMargin>20?"#22c55e":"#f59e0b" }}>{d.opMargin}%</div>
                  <div style={{ color:d.netMargin>15?"#22c55e":"#94a3b8" }}>{d.netMargin}%</div>
                  <div style={{ color:d.roe>20?"#22c55e":"#94a3b8" }}>{d.roe}%</div>
                  <div style={{ color:d.dte<1?"#22c55e":d.dte<2?"#f59e0b":"#ef4444",
                    fontWeight:700 }}>{d.dte.toFixed(2)}</div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ══ REVENUE TAB ══ */}
        {tab==="revenue" && (
          <div>
            <div style={{ background:"#0a1018",border:"1px solid #0f1a28",
              borderRadius:14,padding:"16px 8px",marginBottom:14 }}>
              <div style={{ fontSize:10,color:"#1e3a5f",fontWeight:800,
                letterSpacing:2,paddingLeft:12,marginBottom:10 }}>
                REVENUE TRAJECTORY — {stock.name}
              </div>
              <ResponsiveContainer width="100%" height={240}>
                <ComposedChart data={data} margin={{left:0,right:10,top:4,bottom:0}}>
                  <CartesianGrid strokeDasharray="2 4" stroke="#0f1a28" />
                  <XAxis dataKey="year" tick={{fill:"#1e3a5f",fontSize:10}} tickLine={false} />
                  <YAxis tick={{fill:"#1e3a5f",fontSize:9}} tickLine={false}
                    width={65} tickFormatter={v=>fmtB(v)} />
                  <Tooltip contentStyle={{background:"#0a1018",
                    border:"1px solid #0f1a28",borderRadius:8,fontSize:11}}
                    formatter={(v,n)=>[fmtB(v),n]} />
                  <Area type="monotone" dataKey="revenue" stroke="#38bdf8"
                    fill="#38bdf822" strokeWidth={2} dot={{fill:"#38bdf8",r:3}}
                    name="Revenue" />
                  <Line type="monotone" dataKey="fcf" stroke="#22c55e"
                    strokeWidth={1.5} dot={{fill:"#22c55e",r:2}}
                    strokeDasharray="4 2" name="Free Cash Flow" />
                </ComposedChart>
              </ResponsiveContainer>
            </div>

            <div style={{ background:"#0a1018",border:"1px solid #0f1a28",
              borderRadius:14,padding:"16px 8px",marginBottom:14 }}>
              <div style={{ fontSize:10,color:"#1e3a5f",fontWeight:800,
                letterSpacing:2,paddingLeft:12,marginBottom:10 }}>
                YEAR-ON-YEAR REVENUE GROWTH %
              </div>
              <ResponsiveContainer width="100%" height={180}>
                <BarChart data={revGrowths} margin={{left:0,right:10,top:4,bottom:0}}>
                  <CartesianGrid strokeDasharray="2 4" stroke="#0f1a28" />
                  <XAxis dataKey="year" tick={{fill:"#1e3a5f",fontSize:10}} tickLine={false} />
                  <YAxis tick={{fill:"#1e3a5f",fontSize:9}} tickLine={false}
                    width={40} tickFormatter={v=>`${v}%`} />
                  <Tooltip contentStyle={{background:"#0a1018",
                    border:"1px solid #0f1a28",borderRadius:8,fontSize:11}}
                    formatter={v=>[`${v.toFixed(1)}%`,"YoY Growth"]} />
                  <ReferenceLine y={0} stroke="#334155" />
                  <Bar dataKey="growth" radius={[4,4,0,0]}>
                    {revGrowths.map((d,i)=>(
                      <Cell key={i}
                        fill={d.growth>20?"#22c55e":d.growth>5?"#38bdf8":d.growth>0?"#f59e0b":"#ef4444"} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>

            <div style={{ background:"#0a1018",border:"1px solid #0f1a28",
              borderRadius:14,padding:"16px 8px" }}>
              <div style={{ fontSize:10,color:"#1e3a5f",fontWeight:800,
                letterSpacing:2,paddingLeft:12,marginBottom:10 }}>
                EPS PROGRESSION
              </div>
              <ResponsiveContainer width="100%" height={200}>
                <ComposedChart data={data} margin={{left:0,right:10,top:4,bottom:0}}>
                  <CartesianGrid strokeDasharray="2 4" stroke="#0f1a28" />
                  <XAxis dataKey="year" tick={{fill:"#1e3a5f",fontSize:10}} tickLine={false} />
                  <YAxis tick={{fill:"#1e3a5f",fontSize:9}} tickLine={false} width={55}
                    tickFormatter={v=>`$${v.toFixed(1)}`} />
                  <Tooltip contentStyle={{background:"#0a1018",
                    border:"1px solid #0f1a28",borderRadius:8,fontSize:11}}
                    formatter={(v)=>[`$${v.toFixed(2)}`,"EPS"]} />
                  <Area type="monotone" dataKey="eps" stroke="#a78bfa"
                    fill="#a78bfa22" strokeWidth={2}
                    dot={{fill:"#a78bfa",r:3}} name="EPS" />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          </div>
        )}

        {/* ══ MARGINS TAB ══ */}
        {tab==="margins" && (
          <div>
            <div style={{ background:"#0a1018",border:"1px solid #0f1a28",
              borderRadius:14,padding:"16px 8px",marginBottom:14 }}>
              <div style={{ fontSize:10,color:"#1e3a5f",fontWeight:800,
                letterSpacing:2,paddingLeft:12,marginBottom:10 }}>
                MARGIN TREND — Gross · Operating · Net
              </div>
              <ResponsiveContainer width="100%" height={280}>
                <LineChart data={data} margin={{left:0,right:10,top:4,bottom:0}}>
                  <CartesianGrid strokeDasharray="2 4" stroke="#0f1a28" />
                  <XAxis dataKey="year" tick={{fill:"#1e3a5f",fontSize:10}} tickLine={false} />
                  <YAxis tick={{fill:"#1e3a5f",fontSize:9}} tickLine={false}
                    width={35} tickFormatter={v=>`${v}%`} />
                  <Tooltip contentStyle={{background:"#0a1018",
                    border:"1px solid #0f1a28",borderRadius:8,fontSize:11}}
                    formatter={v=>[`${v.toFixed(1)}%`]} />
                  <Legend wrapperStyle={{fontSize:11,color:"#475569"}} />
                  <Line dataKey="grossMargin" stroke="#22c55e" strokeWidth={2}
                    dot={{fill:"#22c55e",r:3}} name="Gross Margin %" />
                  <Line dataKey="opMargin" stroke="#38bdf8" strokeWidth={2}
                    dot={{fill:"#38bdf8",r:3}} name="Operating Margin %" />
                  <Line dataKey="netMargin" stroke="#a78bfa" strokeWidth={2}
                    dot={{fill:"#a78bfa",r:3}} name="Net Margin %" />
                </LineChart>
              </ResponsiveContainer>
            </div>

            <div style={{ background:"#0a1018",border:"1px solid #0f1a28",
              borderRadius:14,padding:"16px 8px" }}>
              <div style={{ fontSize:10,color:"#1e3a5f",fontWeight:800,
                letterSpacing:2,paddingLeft:12,marginBottom:10 }}>
                RETURN ON EQUITY (ROE) TREND
              </div>
              <ResponsiveContainer width="100%" height={200}>
                <AreaChart data={data} margin={{left:0,right:10,top:4,bottom:0}}>
                  <CartesianGrid strokeDasharray="2 4" stroke="#0f1a28" />
                  <XAxis dataKey="year" tick={{fill:"#1e3a5f",fontSize:10}} tickLine={false} />
                  <YAxis tick={{fill:"#1e3a5f",fontSize:9}} tickLine={false}
                    width={45} tickFormatter={v=>`${v}%`} />
                  <Tooltip contentStyle={{background:"#0a1018",
                    border:"1px solid #0f1a28",borderRadius:8,fontSize:11}}
                    formatter={v=>[`${v.toFixed(1)}%`,"ROE"]} />
                  <ReferenceLine y={15} stroke="#334155" strokeDasharray="4 2"
                    label={{value:"15% min",fill:"#334155",fontSize:9}} />
                  <Area type="monotone" dataKey="roe" stroke="#f59e0b"
                    fill="#f59e0b22" strokeWidth={2}
                    dot={{fill:"#f59e0b",r:3}} name="ROE %" />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>
        )}

        {/* ══ FCF & DEBT TAB ══ */}
        {tab==="fcf & debt" && (
          <div>
            <div style={{ background:"#0a1018",border:"1px solid #0f1a28",
              borderRadius:14,padding:"16px 8px",marginBottom:14 }}>
              <div style={{ fontSize:10,color:"#1e3a5f",fontWeight:800,
                letterSpacing:2,paddingLeft:12,marginBottom:10 }}>
                FREE CASH FLOW GENERATION
              </div>
              <ResponsiveContainer width="100%" height={240}>
                <BarChart data={data} margin={{left:0,right:10,top:4,bottom:0}}>
                  <CartesianGrid strokeDasharray="2 4" stroke="#0f1a28" />
                  <XAxis dataKey="year" tick={{fill:"#1e3a5f",fontSize:10}} tickLine={false} />
                  <YAxis tick={{fill:"#1e3a5f",fontSize:9}} tickLine={false}
                    width={65} tickFormatter={v=>fmtB(v)} />
                  <Tooltip contentStyle={{background:"#0a1018",
                    border:"1px solid #0f1a28",borderRadius:8,fontSize:11}}
                    formatter={v=>[fmtB(v),"FCF"]} />
                  <Bar dataKey="fcf" radius={[4,4,0,0]}>
                    {data.map((d,i)=>(
                      <Cell key={i} fill={d.fcf>0?"#22c55e":"#ef4444"} opacity={0.85} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
              <div style={{ padding:"6px 12px 0",fontSize:11,color:"#334155" }}>
                FCF/Net Income ratio (most recent): {scores?.fcfNIRatio.toFixed(2)}x
                {scores && scores.fcfNIRatio > 1 && (
                  <span style={{ color:"#22c55e",marginLeft:8,fontWeight:700 }}>
                    ✓ High quality — FCF exceeds reported earnings
                  </span>
                )}
                {scores && scores.fcfNIRatio < 0.6 && (
                  <span style={{ color:"#ef4444",marginLeft:8,fontWeight:700 }}>
                    ⚠️ Low quality — cash doesn't confirm earnings
                  </span>
                )}
              </div>
            </div>

            <div style={{ background:"#0a1018",border:"1px solid #0f1a28",
              borderRadius:14,padding:"16px 8px",marginBottom:14 }}>
              <div style={{ fontSize:10,color:"#1e3a5f",fontWeight:800,
                letterSpacing:2,paddingLeft:12,marginBottom:10 }}>
                DEBT-TO-EQUITY RATIO TREND
              </div>
              <ResponsiveContainer width="100%" height={200}>
                <LineChart data={data} margin={{left:0,right:10,top:4,bottom:0}}>
                  <CartesianGrid strokeDasharray="2 4" stroke="#0f1a28" />
                  <XAxis dataKey="year" tick={{fill:"#1e3a5f",fontSize:10}} tickLine={false} />
                  <YAxis tick={{fill:"#1e3a5f",fontSize:9}} tickLine={false} width={40} />
                  <Tooltip contentStyle={{background:"#0a1018",
                    border:"1px solid #0f1a28",borderRadius:8,fontSize:11}}
                    formatter={v=>[v.toFixed(2),"Debt/Equity"]} />
                  <ReferenceLine y={1} stroke="#f59e0b" strokeDasharray="4 2"
                    label={{value:"1.0x caution",fill:"#f59e0b",fontSize:9}} />
                  <ReferenceLine y={2} stroke="#ef4444" strokeDasharray="4 2"
                    label={{value:"2.0x danger",fill:"#ef4444",fontSize:9}} />
                  <Line dataKey="dte" stroke="#f97316" strokeWidth={2}
                    dot={(p)=>{
                      const {cx,cy,payload}=p;
                      const c=payload.dte>2?"#ef4444":payload.dte>1?"#f59e0b":"#22c55e";
                      return <circle key={`${cx}${cy}`} cx={cx} cy={cy} r={4} fill={c} />;
                    }} name="D/E" />
                </LineChart>
              </ResponsiveContainer>
            </div>

            <div style={{ background:"#0a1018",border:"1px solid #0f1a28",
              borderRadius:14,padding:"16px 8px" }}>
              <div style={{ fontSize:10,color:"#1e3a5f",fontWeight:800,
                letterSpacing:2,paddingLeft:12,marginBottom:10 }}>
                DIVIDEND PER SHARE GROWTH
              </div>
              <ResponsiveContainer width="100%" height={160}>
                <BarChart data={data.filter(d=>d.dps>0)}
                  margin={{left:0,right:10,top:4,bottom:0}}>
                  <CartesianGrid strokeDasharray="2 4" stroke="#0f1a28" />
                  <XAxis dataKey="year" tick={{fill:"#1e3a5f",fontSize:10}} tickLine={false} />
                  <YAxis tick={{fill:"#1e3a5f",fontSize:9}} tickLine={false}
                    width={45} tickFormatter={v=>`$${v}`} />
                  <Tooltip contentStyle={{background:"#0a1018",
                    border:"1px solid #0f1a28",borderRadius:8,fontSize:11}}
                    formatter={v=>[`$${v}`,"DPS"]} />
                  <Bar dataKey="dps" fill="#22c55e" opacity={0.85} radius={[3,3,0,0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        )}

        {/* ══ COMPARE TAB ══ */}
        {tab==="compare" && (
          <div>
            <div style={{ display:"flex",gap:10,marginBottom:16,
              alignItems:"center",flexWrap:"wrap" }}>
              <div style={{ fontSize:11,color:"#475569" }}>Compare:</div>
              <div style={{ display:"flex",gap:5,flexWrap:"wrap" }}>
                {TICKERS.filter(t=>t!==ticker).map(t=>(
                  <button key={t} onClick={()=>setCompare(t)} style={{
                    padding:"6px 12px",borderRadius:7,border:"none",
                    cursor:"pointer",fontWeight:700,fontSize:11,
                    background:compare===t?"#0c3044":"#0a1018",
                    color:compare===t?"#38bdf8":"#334155",
                    border:`1px solid ${compare===t?"#38bdf844":"#0f1a28"}` }}>
                    {t}
                  </button>
                ))}
              </div>
            </div>

            {/* Score comparison */}
            <div style={{ display:"grid",gridTemplateColumns:"1fr 1fr",
              gap:10,marginBottom:16 }}>
              {[
                { label:ticker,  s:scores,    color:"#38bdf8" },
                { label:compare, s:cmpScores, color:"#a78bfa" },
              ].map(({label,s,color})=>(
                <div key={label} style={{ background:"#0a1018",
                  border:`1px solid ${color}22`,borderRadius:12,padding:16 }}>
                  <div style={{ fontSize:13,fontWeight:800,
                    color,marginBottom:12 }}>{label} — {EARNINGS_DB[label]?.name}</div>
                  <div style={{ fontSize:44,fontWeight:900,
                    color:s?.labelColor,lineHeight:1 }}>{s?.total}</div>
                  <div style={{ fontSize:13,fontWeight:800,
                    color:s?.labelColor,marginBottom:12 }}>{s?.label}</div>
                  {[
                    { l:"Rev CAGR",   v:`${s?.avgRevGrowth.toFixed(1)}%` },
                    { l:"Avg ROE",    v:`${s?.avgRoe.toFixed(1)}%` },
                    { l:"FCF/NI",     v:`${s?.fcfNIRatio.toFixed(2)}x` },
                    { l:"Margin Δ",   v:pct(s?.marginDelta||0) },
                    { l:"D/E now",    v:EARNINGS_DB[label]?.data.slice(-1)[0].dte.toFixed(2) },
                    { l:"Red Flags",  v:s?.flags.length||0 },
                  ].map(r=>(
                    <div key={r.l} style={{ display:"flex",
                      justifyContent:"space-between",
                      marginBottom:6,fontSize:12 }}>
                      <span style={{ color:"#475569" }}>{r.l}</span>
                      <span style={{ fontWeight:800,color }}>{r.v}</span>
                    </div>
                  ))}
                </div>
              ))}
            </div>

            {/* Margin comparison chart */}
            <div style={{ background:"#0a1018",border:"1px solid #0f1a28",
              borderRadius:14,padding:"16px 8px" }}>
              <div style={{ fontSize:10,color:"#1e3a5f",fontWeight:800,
                letterSpacing:2,paddingLeft:12,marginBottom:10 }}>
                OPERATING MARGIN COMPARISON
              </div>
              <ResponsiveContainer width="100%" height={220}>
                <LineChart margin={{left:0,right:10,top:4,bottom:0}}>
                  <CartesianGrid strokeDasharray="2 4" stroke="#0f1a28" />
                  <XAxis dataKey="year" type="category" allowDuplicatedCategory={false}
                    tick={{fill:"#1e3a5f",fontSize:10}} tickLine={false} />
                  <YAxis tick={{fill:"#1e3a5f",fontSize:9}} tickLine={false}
                    width={40} tickFormatter={v=>`${v}%`} />
                  <Tooltip contentStyle={{background:"#0a1018",
                    border:"1px solid #0f1a28",borderRadius:8,fontSize:11}}
                    formatter={(v,n)=>[`${v.toFixed(1)}%`,n]} />
                  <Legend wrapperStyle={{fontSize:11,color:"#475569"}} />
                  <Line data={stock.data} dataKey="opMargin" stroke="#38bdf8"
                    strokeWidth={2} dot={{fill:"#38bdf8",r:3}} name={ticker} />
                  <Line data={cmpStock.data} dataKey="opMargin" stroke="#a78bfa"
                    strokeWidth={2} dot={{fill:"#a78bfa",r:3}} name={compare} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>
        )}

        {/* ══ AI ANALYSIS TAB ══ */}
        {tab==="ai analysis" && (
          <div>
            <div style={{ background:"#0a1018",border:"1px solid #0f1a28",
              borderRadius:14,padding:24,marginBottom:14 }}>
              <div style={{ display:"flex",justifyContent:"space-between",
                alignItems:"flex-start",flexWrap:"wrap",
                gap:12,marginBottom:20 }}>
                <div>
                  <div style={{ fontSize:11,fontWeight:800,
                    color:"#38bdf8",letterSpacing:2 }}>FORENSIC EARNINGS ANALYST</div>
                  <div style={{ fontSize:13,color:"#1e3a5f",marginTop:3 }}>
                    {stock.name} · Quality Score {scores?.total}/100
                  </div>
                </div>
                <button onClick={getAIAnalysis} disabled={aiLoading} style={{
                  background:"linear-gradient(135deg,#0c3044,#38bdf8)",
                  color:"#fff",border:"none",borderRadius:10,
                  padding:"12px 24px",fontWeight:800,fontSize:13,
                  cursor:"pointer",opacity:aiLoading?0.7:1 }}>
                  {aiLoading?"Analysing…":"Run Forensic Analysis"}
                </button>
              </div>

              {aiText ? (
                <div style={{ borderLeft:"3px solid #38bdf8",paddingLeft:20 }}>
                  <div style={{ fontSize:13,color:"#cbd5e1",
                    lineHeight:2,whiteSpace:"pre-wrap" }}>{aiText}</div>
                </div>
              ) : (
                <div style={{ textAlign:"center",padding:"40px 0",color:"#1e3a5f" }}>
                  <div style={{ fontSize:40,marginBottom:12 }}>🔬</div>
                  <div style={{ fontSize:13 }}>
                    Click "Run Forensic Analysis" for a deep earnings quality brief —
                    revenue authenticity, margin sustainability, FCF vs GAAP divergence,
                    and an investment verdict based on quality alone.
                  </div>
                </div>
              )}
            </div>

            {/* Quality framework */}
            <div style={{ background:"#0a1018",border:"1px solid #0f1a28",
              borderRadius:14,padding:20 }}>
              <div style={{ fontSize:10,color:"#1e3a5f",fontWeight:800,
                letterSpacing:2,marginBottom:14 }}>
                HOW TO READ EARNINGS QUALITY
              </div>
              {[
                ["FCF/Net Income > 1.0x","Best signal of quality. If FCF exceeds GAAP earnings, accounting is conservative. Below 0.6x = aggressive accruals, watch for restatements.","#22c55e"],
                ["Operating margin trend","Expanding margins = pricing power or scale. Contracting margins = cost pressure or pricing erosion. Both should be tracked for 3+ years, not 1.","#38bdf8"],
                ["Revenue CAGR vs EPS CAGR","EPS growing much faster than revenue = buybacks amplifying weak growth. Genuine earnings quality requires both to grow together.","#a78bfa"],
                ["Debt-to-equity trajectory","Direction matters more than level. D/E declining = strengthening balance sheet. D/E rising fast = deteriorating quality.","#f59e0b"],
                ["ROE sustainability","High ROE (>20%) is only quality if it's driven by returns, not leverage. Check whether ROE is supported by high net margins or high debt.","#fb923c"],
                ["Year-on-year consistency","Quality businesses show smooth, consistent growth. Lumpy, unpredictable earnings (even if averaged to look good) signal operational risk.","#64748b"],
              ].map(([title,body,color],i)=>(
                <div key={i} style={{ display:"flex",gap:12,
                  marginBottom:14,alignItems:"flex-start" }}>
                  <div style={{ width:22,height:22,borderRadius:"50%",
                    background:"#060a0f",color,fontWeight:900,
                    fontSize:10,display:"flex",flexShrink:0,
                    alignItems:"center",justifyContent:"center" }}>{i+1}</div>
                  <div>
                    <div style={{ fontSize:12,fontWeight:800,
                      color:"#f1f5f9",marginBottom:3 }}>{title}</div>
                    <div style={{ fontSize:11,color:"#475569",lineHeight:1.7 }}>{body}</div>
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
        ::-webkit-scrollbar-track { background:#060a0f }
        ::-webkit-scrollbar-thumb { background:#0f1a28; border-radius:2px }
        select option { background:#0a1018 }
        @media (max-width:640px) {
          .responsive-2col { grid-template-columns:1fr !important }
        }
      `}</style>
    </div>
  );
}
