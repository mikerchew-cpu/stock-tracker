import { useState, useMemo, useCallback } from "react";
import {
  ScatterChart, Scatter, XAxis, YAxis, CartesianGrid,
  Tooltip, ResponsiveContainer, Cell, RadarChart,
  PolarGrid, PolarAngleAxis, Radar, BarChart, Bar
} from "recharts";

// ── Stock universe with fundamentals ─────────────────────────────
const STOCKS = [
  // US — Tech
  { ticker:"AAPL",  name:"Apple",              exchange:"US", sector:"Technology",          pe:28.4,  pb:45.2, ps:7.8,  ev_ebitda:22.1, roe:147.0, debt_eq:1.77, divYield:0.50, divGrowth5:5.8,  revGrowth:4.1,  epsGrowth:12.3, margin:26.4, fcfYield:3.8,  beta:1.24, mktCap:3200, graham:42, notes:"Ecosystem moat, services pivot" },
  { ticker:"MSFT",  name:"Microsoft",           exchange:"US", sector:"Technology",          pe:31.2,  pb:12.1, ps:11.2, ev_ebitda:23.8, roe:38.5,  debt_eq:0.35, divYield:0.82, divGrowth5:10.2, revGrowth:15.2, epsGrowth:18.1, margin:44.6, fcfYield:2.9,  beta:0.90, mktCap:3100, graham:58, notes:"Cloud + AI leadership" },
  { ticker:"GOOGL", name:"Alphabet",            exchange:"US", sector:"Technology",          pe:21.3,  pb:6.8,  ps:6.1,  ev_ebitda:16.4, roe:32.1,  debt_eq:0.08, divYield:0.40, divGrowth5:0,    revGrowth:14.8, epsGrowth:30.2, margin:29.2, fcfYield:4.8,  beta:1.05, mktCap:2200, graham:72, notes:"Search monopoly + AI upside" },
  { ticker:"META",  name:"Meta Platforms",      exchange:"US", sector:"Technology",          pe:23.8,  pb:7.9,  ps:7.4,  ev_ebitda:18.2, roe:38.2,  debt_eq:0.12, divYield:0.38, divGrowth5:0,    revGrowth:18.5, epsGrowth:45.2, margin:38.8, fcfYield:4.2,  beta:1.42, mktCap:1500, graham:68, notes:"AI monetisation accelerating" },
  { ticker:"NVDA",  name:"NVIDIA",              exchange:"US", sector:"Technology",          pe:38.2,  pb:28.4, ps:18.9, ev_ebitda:31.2, roe:88.4,  debt_eq:0.42, divYield:0.03, divGrowth5:155,  revGrowth:78.4, epsGrowth:120,  margin:55.0, fcfYield:1.8,  beta:1.95, mktCap:3300, graham:38, notes:"AI chip monopoly, expensive" },
  { ticker:"AMZN",  name:"Amazon",              exchange:"US", sector:"Cons. Disc.",         pe:35.4,  pb:8.9,  ps:3.4,  ev_ebitda:24.1, roe:22.4,  debt_eq:0.55, divYield:0,    divGrowth5:0,    revGrowth:12.4, epsGrowth:55.2, margin:9.8,  fcfYield:3.1,  beta:1.32, mktCap:2100, graham:54, notes:"AWS margins funding retail" },
  // US — Financials
  { ticker:"JPM",   name:"JPMorgan Chase",      exchange:"US", sector:"Financials",          pe:12.8,  pb:2.1,  ps:3.2,  ev_ebitda:8.4,  roe:18.4,  debt_eq:1.24, divYield:2.10, divGrowth5:8.4,  revGrowth:8.2,  epsGrowth:12.1, margin:31.2, fcfYield:6.8,  beta:1.12, mktCap:580,  graham:82, notes:"Best-run US bank, fortress balance" },
  { ticker:"V",     name:"Visa",                exchange:"US", sector:"Financials",          pe:28.8,  pb:14.2, ps:14.1, ev_ebitda:21.4, roe:48.2,  debt_eq:0.68, divYield:0.77, divGrowth5:15.2, revGrowth:9.2,  epsGrowth:14.8, margin:52.4, fcfYield:3.2,  beta:0.95, mktCap:540,  graham:71, notes:"Duopoly payments, asset-light" },
  { ticker:"MA",    name:"Mastercard",          exchange:"US", sector:"Financials",          pe:34.2,  pb:61.4, ps:16.8, ev_ebitda:24.8, roe:180.0, debt_eq:2.12, divYield:0.61, divGrowth5:14.8, revGrowth:11.2, epsGrowth:16.4, margin:44.8, fcfYield:2.8,  beta:1.08, mktCap:470,  graham:69, notes:"Same duopoly thesis as Visa" },
  { ticker:"BRK/B", name:"Berkshire Hathaway",  exchange:"US", sector:"Financials",          pe:22.4,  pb:1.6,  ps:2.1,  ev_ebitda:12.8, roe:14.2,  debt_eq:0.28, divYield:0,    divGrowth5:0,    revGrowth:3.2,  epsGrowth:8.4,  margin:12.4, fcfYield:5.2,  beta:0.88, mktCap:870,  graham:78, notes:"$325B+ cash — ready for crash" },
  // US — Healthcare
  { ticker:"JNJ",   name:"Johnson & Johnson",   exchange:"US", sector:"Healthcare",          pe:15.2,  pb:5.4,  ps:4.2,  ev_ebitda:12.8, roe:24.8,  debt_eq:0.44, divYield:3.20, divGrowth5:6.1,  revGrowth:4.8,  epsGrowth:8.2,  margin:22.4, fcfYield:5.8,  beta:0.65, mktCap:380,  graham:85, notes:"61yr dividend king, defensive" },
  { ticker:"LLY",   name:"Eli Lilly",           exchange:"US", sector:"Healthcare",          pe:52.4,  pb:42.1, ps:14.8, ev_ebitda:38.4, roe:68.4,  debt_eq:1.84, divYield:0.72, divGrowth5:15.0, revGrowth:32.4, epsGrowth:88.4, margin:35.4, fcfYield:1.2,  beta:0.42, mktCap:720,  graham:44, notes:"GLP-1 dominance, 10yr runway" },
  { ticker:"UNH",   name:"UnitedHealth",        exchange:"US", sector:"Healthcare",          pe:18.4,  pb:5.8,  ps:0.58, ev_ebitda:14.2, roe:28.4,  debt_eq:0.72, divYield:1.80, divGrowth5:14.2, revGrowth:8.4,  epsGrowth:12.8, margin:6.2,  fcfYield:5.4,  beta:0.58, mktCap:430,  graham:80, notes:"Vertically integrated healthcare" },
  // US — Consumer
  { ticker:"COST",  name:"Costco",              exchange:"US", sector:"Cons. Staples",       pe:52.8,  pb:18.4, ps:1.58, ev_ebitda:38.2, roe:32.4,  debt_eq:0.42, divYield:0.62, divGrowth5:13.4, revGrowth:7.2,  epsGrowth:14.8, margin:3.2,  fcfYield:1.6,  beta:0.72, mktCap:420,  graham:52, notes:"Membership loyalty moat" },
  { ticker:"KO",    name:"Coca-Cola",           exchange:"US", sector:"Cons. Staples",       pe:22.4,  pb:10.8, ps:5.4,  ev_ebitda:18.8, roe:42.4,  debt_eq:1.72, divYield:3.05, divGrowth5:4.8,  revGrowth:2.8,  epsGrowth:6.2,  margin:22.8, fcfYield:4.2,  beta:0.55, mktCap:260,  graham:76, notes:"62yr dividend aristocrat" },
  { ticker:"PG",    name:"Procter & Gamble",    exchange:"US", sector:"Cons. Staples",       pe:24.8,  pb:7.4,  ps:4.8,  ev_ebitda:18.4, roe:28.8,  debt_eq:0.68, divYield:2.45, divGrowth5:5.3,  revGrowth:3.4,  epsGrowth:9.2,  margin:20.4, fcfYield:4.0,  beta:0.52, mktCap:390,  graham:78, notes:"Brand portfolio fortress" },
  { ticker:"HD",    name:"Home Depot",          exchange:"US", sector:"Cons. Disc.",         pe:24.2,  pb:null, ps:2.4,  ev_ebitda:18.8, roe:null,  debt_eq:null,  divYield:2.55, divGrowth5:12.1, revGrowth:3.8,  epsGrowth:8.8,  margin:14.2, fcfYield:4.4,  beta:1.02, mktCap:340,  graham:70, notes:"Housing recovery play" },
  // US — Energy
  { ticker:"CVX",   name:"Chevron",             exchange:"US", sector:"Energy",              pe:12.4,  pb:1.8,  ps:1.42, ev_ebitda:8.8,  roe:12.4,  debt_eq:0.22, divYield:4.35, divGrowth5:6.7,  revGrowth:-4.2, epsGrowth:-8.4, margin:12.4, fcfYield:7.2,  beta:1.15, mktCap:270,  graham:83, notes:"36yr dividend growth, low debt" },
  { ticker:"XOM",   name:"Exxon Mobil",         exchange:"US", sector:"Energy",              pe:13.8,  pb:2.2,  ps:1.12, ev_ebitda:9.2,  roe:15.2,  debt_eq:0.18, divYield:3.60, divGrowth5:4.2,  revGrowth:-2.4, epsGrowth:-4.8, margin:11.2, fcfYield:6.8,  beta:1.22, mktCap:520,  graham:81, notes:"Pioneer integration, cash machine" },
  // US — REITs
  { ticker:"O",     name:"Realty Income",       exchange:"US", sector:"Real Estate",         pe:42.4,  pb:1.4,  ps:8.8,  ev_ebitda:18.4, roe:3.8,   debt_eq:0.88, divYield:5.60, divGrowth5:3.1,  revGrowth:18.4, epsGrowth:2.2,  margin:21.4, fcfYield:4.2,  beta:0.62, mktCap:48,   graham:66, notes:"Monthly dividend, 30yr streak" },
  { ticker:"AMT",   name:"American Tower",      exchange:"US", sector:"Real Estate",         pe:88.4,  pb:null, ps:10.2, ev_ebitda:28.4, roe:null,  debt_eq:null,  divYield:3.20, divGrowth5:12.5, revGrowth:4.8,  epsGrowth:8.4,  margin:24.2, fcfYield:2.8,  beta:0.82, mktCap:95,   graham:58, notes:"5G tower play, global" },
  // US — Industrials
  { ticker:"WM",    name:"Waste Management",    exchange:"US", sector:"Industrials",         pe:28.8,  pb:8.4,  ps:4.2,  ev_ebitda:18.8, roe:28.4,  debt_eq:1.44, divYield:1.55, divGrowth5:8.3,  revGrowth:7.2,  epsGrowth:12.4, margin:14.8, fcfYield:3.2,  beta:0.72, mktCap:88,   graham:74, notes:"Recession-proof monopoly" },
  // HK — Tech
  { ticker:"0700",  name:"Tencent",             exchange:"HK", sector:"Technology",          pe:18.4,  pb:3.2,  ps:4.8,  ev_ebitda:14.2, roe:21.4,  debt_eq:0.28, divYield:0.80, divGrowth5:12.0, revGrowth:9.8,  epsGrowth:32.4, margin:31.2, fcfYield:4.8,  beta:0.92, mktCap:3500, graham:74, notes:"WeChat monopoly, gaming recovery" },
  { ticker:"9988",  name:"Alibaba",             exchange:"HK", sector:"Technology",          pe:10.8,  pb:1.2,  ps:1.42, ev_ebitda:8.4,  roe:10.4,  debt_eq:0.18, divYield:1.90, divGrowth5:0,    revGrowth:8.4,  epsGrowth:14.2, margin:14.8, fcfYield:9.2,  beta:1.24, mktCap:1800, graham:80, notes:"Deep regulatory discount, cloud growth" },
  // HK — Financials
  { ticker:"0005",  name:"HSBC",                exchange:"HK", sector:"Financials",          pe:9.2,   pb:0.92, ps:2.1,  ev_ebitda:6.8,  roe:12.4,  debt_eq:2.84, divYield:6.80, divGrowth5:2.1,  revGrowth:4.8,  epsGrowth:18.4, margin:28.4, fcfYield:8.4,  beta:0.88, mktCap:1600, graham:84, notes:"Highest yield, Asia pivot" },
  { ticker:"1299",  name:"AIA Group",           exchange:"HK", sector:"Financials",          pe:14.8,  pb:1.8,  ps:1.42, ev_ebitda:11.4, roe:14.8,  debt_eq:0.22, divYield:2.80, divGrowth5:8.5,  revGrowth:12.4, epsGrowth:14.8, margin:22.4, fcfYield:5.8,  beta:0.78, mktCap:780,  graham:81, notes:"Asia insurance demographics play" },
  { ticker:"0388",  name:"HKEX",                exchange:"HK", sector:"Financials",          pe:32.4,  pb:10.2, ps:14.8, ev_ebitda:22.4, roe:28.4,  debt_eq:0.08, divYield:2.30, divGrowth5:6.8,  revGrowth:6.2,  epsGrowth:8.4,  margin:48.4, fcfYield:3.2,  beta:0.72, mktCap:340,  graham:68, notes:"Exchange monopoly, Connect flows" },
  { ticker:"2318",  name:"Ping An Insurance",   exchange:"HK", sector:"Financials",          pe:7.8,   pb:0.88, ps:0.62, ev_ebitda:5.8,  roe:12.8,  debt_eq:0.44, divYield:3.50, divGrowth5:5.2,  revGrowth:2.4,  epsGrowth:8.8,  margin:18.4, fcfYield:8.8,  beta:1.12, mktCap:820,  graham:85, notes:"Cheapest large insurer in Asia" },
  // HK — Consumer
  { ticker:"3690",  name:"Meituan",             exchange:"HK", sector:"Cons. Disc.",         pe:28.4,  pb:4.8,  ps:2.8,  ev_ebitda:22.4, roe:18.4,  debt_eq:0.38, divYield:0,    divGrowth5:0,    revGrowth:22.4, epsGrowth:88.4, margin:9.8,  fcfYield:3.8,  beta:1.42, mktCap:1100, graham:60, notes:"Food delivery monopoly, new bets" },
  { ticker:"1211",  name:"BYD",                 exchange:"HK", sector:"Cons. Disc.",         pe:22.4,  pb:3.4,  ps:0.72, ev_ebitda:14.8, roe:18.4,  debt_eq:0.72, divYield:0.55, divGrowth5:28.0, revGrowth:28.4, epsGrowth:42.4, margin:4.8,  fcfYield:2.8,  beta:1.48, mktCap:1100, graham:64, notes:"Global EV leader, vertically integrated" },
  // HK — Real Estate & Utilities
  { ticker:"0823",  name:"Link REIT",           exchange:"HK", sector:"Real Estate",         pe:18.4,  pb:0.78, ps:6.8,  ev_ebitda:14.8, roe:5.8,   debt_eq:0.42, divYield:5.80, divGrowth5:3.5,  revGrowth:6.4,  epsGrowth:4.2,  margin:58.4, fcfYield:6.2,  beta:0.62, mktCap:140,  graham:82, notes:"Asia's largest REIT, defensive" },
  { ticker:"0941",  name:"China Mobile",        exchange:"HK", sector:"Communication",       pe:11.4,  pb:1.12, ps:1.82, ev_ebitda:8.4,  roe:10.8,  debt_eq:0.08, divYield:8.20, divGrowth5:1.5,  revGrowth:4.8,  epsGrowth:6.4,  margin:18.4, fcfYield:9.4,  beta:0.52, mktCap:1900, graham:86, notes:"Highest HK yield, 5G leader" },
  { ticker:"0001",  name:"CK Hutchison",        exchange:"HK", sector:"Conglomerate",        pe:8.4,   pb:0.52, ps:0.42, ev_ebitda:5.8,  roe:6.8,   debt_eq:0.48, divYield:5.20, divGrowth5:2.0,  revGrowth:1.8,  epsGrowth:4.8,  margin:14.8, fcfYield:10.2, beta:0.82, mktCap:220,  graham:88, notes:"Deep value conglomerate, 48% below book" },
];

const SECTORS = [...new Set(STOCKS.map(s => s.sector))].sort();
const EXCHANGES = ["ALL","US","HK"];

// ── Graham score colour ───────────────────────────────────────────
function grahamColor(score) {
  if (score >= 80) return "#22c55e";
  if (score >= 65) return "#4ade80";
  if (score >= 50) return "#f59e0b";
  if (score >= 35) return "#fb923c";
  return "#ef4444";
}

function grahamLabel(score) {
  if (score >= 80) return "Deep Value";
  if (score >= 65) return "Attractive";
  if (score >= 50) return "Fair Value";
  if (score >= 35) return "Pricey";
  return "Expensive";
}

// ── Metric display config ─────────────────────────────────────────
const METRIC_CONFIG = {
  pe:          { label:"P/E",          fmt:v=>`${v?.toFixed(1)}x`,  better:"lower", threshold:[15,25,40],   desc:"Price-to-Earnings: lower = cheaper" },
  pb:          { label:"P/B",          fmt:v=>`${v?.toFixed(2)}x`,  better:"lower", threshold:[1.5,3,6],    desc:"Price-to-Book: below 1.5 is Graham territory" },
  ps:          { label:"P/S",          fmt:v=>`${v?.toFixed(2)}x`,  better:"lower", threshold:[2,5,10],     desc:"Price-to-Sales: below 2 is undervalued" },
  ev_ebitda:   { label:"EV/EBITDA",    fmt:v=>`${v?.toFixed(1)}x`,  better:"lower", threshold:[10,18,25],   desc:"Enterprise value vs earnings before interest/tax" },
  roe:         { label:"ROE %",        fmt:v=>`${v?.toFixed(1)}%`,  better:"higher",threshold:[15,25,40],   desc:"Return on equity: above 15% is quality" },
  debt_eq:     { label:"Debt/Eq",      fmt:v=>`${v?.toFixed(2)}x`,  better:"lower", threshold:[0.5,1.2,2],  desc:"Debt-to-equity: below 0.5 is conservative" },
  divYield:    { label:"Div Yield",    fmt:v=>`${v?.toFixed(2)}%`,  better:"higher",threshold:[1,2.5,5],    desc:"Annual dividend yield on current price" },
  revGrowth:   { label:"Rev Growth",   fmt:v=>`${v?.toFixed(1)}%`,  better:"higher",threshold:[5,12,25],    desc:"Revenue growth year-over-year" },
  epsGrowth:   { label:"EPS Growth",   fmt:v=>`${v?.toFixed(1)}%`,  better:"higher",threshold:[8,20,40],    desc:"Earnings per share growth" },
  margin:      { label:"Net Margin",   fmt:v=>`${v?.toFixed(1)}%`,  better:"higher",threshold:[10,20,35],   desc:"Net profit margin" },
  fcfYield:    { label:"FCF Yield",    fmt:v=>`${v?.toFixed(1)}%`,  better:"higher",threshold:[2,4,7],      desc:"Free cash flow yield: above 4% is attractive" },
  beta:        { label:"Beta",         fmt:v=>`${v?.toFixed(2)}`,   better:"lower", threshold:[0.8,1.2,1.8],desc:"Market sensitivity: below 1 = defensive" },
};

// ── Valuation band cell ───────────────────────────────────────────
function ValCell({ metric, value }) {
  const cfg = METRIC_CONFIG[metric];
  if (!cfg || value == null) return (
    <td style={{ padding:"10px 12px", color:"#334155", fontSize:12 }}>—</td>
  );
  const [t1, t2, t3] = cfg.threshold;
  let color = "#94a3b8";
  if (cfg.better === "lower") {
    color = value <= t1 ? "#22c55e" : value <= t2 ? "#f59e0b" : value <= t3 ? "#fb923c" : "#ef4444";
  } else {
    color = value >= t3 ? "#22c55e" : value >= t2 ? "#4ade80" : value >= t1 ? "#f59e0b" : "#ef4444";
  }
  return (
    <td style={{ padding:"10px 12px", fontWeight:700, fontSize:12, color, whiteSpace:"nowrap" }}>
      {cfg.fmt(value)}
    </td>
  );
}

// ── Radar chart for single stock ──────────────────────────────────
function StockRadar({ stock }) {
  const data = [
    { subject:"Value",    A: Math.max(0, 100 - (stock.pe||50)*1.5) },
    { subject:"Quality",  A: Math.min(100, (stock.roe||0)*1.5) },
    { subject:"Income",   A: Math.min(100, (stock.divYield||0)*15) },
    { subject:"Growth",   A: Math.min(100, (stock.epsGrowth||0)*1.2) },
    { subject:"Safety",   A: Math.max(0, 100 - (stock.beta||1)*40) },
    { subject:"Cash Flow",A: Math.min(100, (stock.fcfYield||0)*12) },
  ];
  return (
    <ResponsiveContainer width="100%" height={220}>
      <RadarChart data={data}>
        <PolarGrid stroke="#1e293b" />
        <PolarAngleAxis dataKey="subject" tick={{ fill:"#475569", fontSize:10 }} />
        <Radar dataKey="A" stroke="#6366f1" fill="#6366f1" fillOpacity={0.3} />
      </RadarChart>
    </ResponsiveContainer>
  );
}

// ═══════════════════════════════════════════════════════════════
// MAIN APP
// ═══════════════════════════════════════════════════════════════
export default function App() {
  // ── Filters ────────────────────────────────────────────────────
  const [exch,      setExch]      = useState("ALL");
  const [sector,    setSector]    = useState("ALL");
  const [sortMetric,setSortMetric]= useState("graham");
  const [sortDir,   setSortDir]   = useState(-1);
  const [tab,       setTab]       = useState("screener");
  const [selected,  setSelected]  = useState(null);
  const [aiText,    setAiText]    = useState("");
  const [aiLoading, setAiLoading] = useState(false);
  const [view,      setView]      = useState("table"); // table | scatter
  const [scatterX,  setScatterX]  = useState("pe");
  const [scatterY,  setScatterY]  = useState("divYield");

  // ── Range filters ──────────────────────────────────────────────
  const [filters, setFilters] = useState({
    pe:       [0, 100],
    pb:       [0, 20],
    divYield: [0, 15],
    roe:      [0, 200],
    fcfYield: [0, 15],
    graham:   [0, 100],
  });
  const setFilter = (k, idx, v) =>
    setFilters(p => ({ ...p, [k]: idx===0 ? [+v, p[k][1]] : [p[k][0], +v] }));

  // ── Apply filters ──────────────────────────────────────────────
  const filtered = useMemo(() => {
    return STOCKS.filter(s => {
      if (exch !== "ALL" && s.exchange !== exch) return false;
      if (sector !== "ALL" && s.sector !== sector) return false;
      if (s.pe != null && (s.pe < filters.pe[0] || s.pe > filters.pe[1])) return false;
      if (s.pb != null && (s.pb < filters.pb[0] || s.pb > filters.pb[1])) return false;
      if (s.divYield < filters.divYield[0] || s.divYield > filters.divYield[1]) return false;
      if (s.roe != null && (s.roe < filters.roe[0] || s.roe > filters.roe[1])) return false;
      if (s.fcfYield < filters.fcfYield[0] || s.fcfYield > filters.fcfYield[1]) return false;
      if (s.graham < filters.graham[0] || s.graham > filters.graham[1]) return false;
      return true;
    }).sort((a, b) => {
      const av = a[sortMetric] ?? (sortDir > 0 ? Infinity : -Infinity);
      const bv = b[sortMetric] ?? (sortDir > 0 ? Infinity : -Infinity);
      return sortDir * (bv - av);
    });
  }, [exch, sector, filters, sortMetric, sortDir]);

  const toggleSort = k => {
    if (sortMetric === k) setSortDir(d => -d);
    else { setSortMetric(k); setSortDir(-1); }
  };

  // ── Preset screens ─────────────────────────────────────────────
  const applyPreset = (name) => {
    const presets = {
      "Deep Value": { pe:[0,15], pb:[0,2], divYield:[2,15], roe:[10,200], fcfYield:[4,15], graham:[70,100] },
      "Dividend Kings": { pe:[0,100], pb:[0,20], divYield:[3,15], roe:[0,200], fcfYield:[3,15], graham:[0,100] },
      "Growth at Value": { pe:[0,30], pb:[0,20], divYield:[0,15], roe:[20,200], fcfYield:[0,15], graham:[0,100] },
      "Ben Graham": { pe:[0,15], pb:[0,1.5], divYield:[0,15], roe:[15,200], fcfYield:[4,15], graham:[75,100] },
      "Reset": { pe:[0,100], pb:[0,20], divYield:[0,15], roe:[0,200], fcfYield:[0,15], graham:[0,100] },
    };
    setFilters(presets[name] || presets["Reset"]);
    setSortMetric("graham"); setSortDir(-1);
  };

  // ── AI stock analysis ──────────────────────────────────────────
  const analyseStock = useCallback(async (stock) => {
    setSelected(stock); setAiText(""); setAiLoading(true); setTab("detail");
    const prompt = `You are a senior fundamental analyst (CFA-level). Perform a valuation analysis for this stock:

${stock.ticker} — ${stock.name} (${stock.exchange})
Sector: ${stock.sector}
P/E: ${stock.pe}x | P/B: ${stock.pb}x | P/S: ${stock.ps}x | EV/EBITDA: ${stock.ev_ebitda}x
ROE: ${stock.roe}% | Debt/Equity: ${stock.debt_eq}x | Net Margin: ${stock.margin}%
Div Yield: ${stock.divYield}% | FCF Yield: ${stock.fcfYield}% | Beta: ${stock.beta}
Rev Growth: ${stock.revGrowth}% | EPS Growth: ${stock.epsGrowth}%
Market Cap: $${stock.mktCap}B HKD (if HK) / USD (if US)
Ben Graham Score: ${stock.graham}/100 — ${grahamLabel(stock.graham)}
Analyst notes: ${stock.notes}

Write a professional stock valuation briefing in 6 sentences:
1. Overall valuation verdict — cheap, fair, or expensive vs intrinsic value
2. Key valuation strength — what metric makes this attractive (or not)
3. Quality assessment — ROE, margins, FCF tell you what?
4. Key risk — what could make this thesis wrong
5. Long-term investor action: BUY / HOLD / AVOID with specific price condition
6. Compare to 1 close peer — is there a better alternative?
Be direct and specific. No fluff. Think like a long-term value investor.`;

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
  }, []);

  // ── Scatter data ───────────────────────────────────────────────
  const scatterData = filtered.filter(s =>
    s[scatterX] != null && s[scatterY] != null
  );

  const METRICS_LIST = Object.keys(METRIC_CONFIG);
  const TABS = ["screener","detail","compare","guide"];

  return (
    <div style={{ minHeight:"100vh", background:"#060810",
      color:"#e2e8f0", fontFamily:"'Inter',-apple-system,sans-serif" }}>

      {/* ── HEADER ── */}
      <div style={{
        background:"linear-gradient(160deg,#060810 0%,#080b1a 60%,#0c1030 100%)",
        borderBottom:"1px solid #12163a", padding:"18px 20px 0" }}>
        <div style={{ maxWidth:1200, margin:"0 auto" }}>

          {/* Title */}
          <div style={{ display:"flex", alignItems:"flex-start",
            justifyContent:"space-between", flexWrap:"wrap", gap:12, marginBottom:18 }}>
            <div>
              <div style={{ fontSize:9, letterSpacing:4, color:"#818cf8",
                fontWeight:800, marginBottom:3 }}>FUNDAMENTAL INTELLIGENCE</div>
              <div style={{ fontSize:22, fontWeight:900, color:"#f8fafc",
                letterSpacing:-0.5 }}>Valuation Screener</div>
              <div style={{ fontSize:11, color:"#1e2050", marginTop:2 }}>
                {STOCKS.length} stocks · US & HK · {filtered.length} match current filters
              </div>
            </div>
            {/* Summary numbers */}
            <div style={{ display:"flex", gap:10 }}>
              {[
                { l:"DEEP VALUE", v:STOCKS.filter(s=>s.graham>=80).length, c:"#22c55e" },
                { l:"ATTRACTIVE", v:STOCKS.filter(s=>s.graham>=65&&s.graham<80).length, c:"#4ade80" },
                { l:"PRICEY",     v:STOCKS.filter(s=>s.graham<50).length, c:"#ef4444" },
              ].map(s => (
                <div key={s.l} style={{ background:"#080b1a", border:`1px solid ${s.c}22`,
                  borderRadius:10, padding:"10px 16px", textAlign:"center" }}>
                  <div style={{ fontSize:24, fontWeight:900, color:s.c, lineHeight:1 }}>{s.v}</div>
                  <div style={{ fontSize:9, color:"#1e2050", fontWeight:700,
                    letterSpacing:1, marginTop:2 }}>{s.l}</div>
                </div>
              ))}
            </div>
          </div>

          {/* Filter bar */}
          <div style={{ display:"flex", gap:10, flexWrap:"wrap", marginBottom:14,
            alignItems:"center" }}>
            {/* Exchange */}
            <div style={{ display:"flex", background:"#080b1a",
              borderRadius:8, border:"1px solid #12163a", overflow:"hidden" }}>
              {EXCHANGES.map(ex => (
                <button key={ex} onClick={() => setExch(ex)} style={{
                  padding:"8px 16px", border:"none", cursor:"pointer",
                  fontWeight:800, fontSize:12,
                  background: exch===ex ? "#4f46e5" : "transparent",
                  color: exch===ex ? "#fff" : "#334155",
                  transition:"all 0.2s" }}>{ex}</button>
              ))}
            </div>
            {/* Sector */}
            <select value={sector} onChange={e=>setSector(e.target.value)}
              style={{ background:"#080b1a", border:"1px solid #12163a",
                borderRadius:8, padding:"8px 14px", color:"#94a3b8",
                fontSize:12, fontWeight:700, outline:"none", cursor:"pointer" }}>
              <option value="ALL">All Sectors</option>
              {SECTORS.map(s => <option key={s} value={s}>{s}</option>)}
            </select>
            {/* View toggle */}
            <div style={{ display:"flex", background:"#080b1a",
              borderRadius:8, border:"1px solid #12163a", overflow:"hidden",
              marginLeft:"auto" }}>
              {["table","scatter"].map(v => (
                <button key={v} onClick={() => setView(v)} style={{
                  padding:"8px 16px", border:"none", cursor:"pointer",
                  fontWeight:700, fontSize:12, textTransform:"capitalize",
                  background: view===v ? "#1e1b4b" : "transparent",
                  color: view===v ? "#818cf8" : "#334155" }}>
                  {v==="table"?"⊞ Table":"⊹ Scatter"}
                </button>
              ))}
            </div>
          </div>

          {/* Preset buttons */}
          <div style={{ display:"flex", gap:6, flexWrap:"wrap", marginBottom:12 }}>
            <span style={{ fontSize:10, color:"#1e2050", fontWeight:700,
              alignSelf:"center" }}>PRESETS:</span>
            {["Deep Value","Dividend Kings","Growth at Value","Ben Graham","Reset"].map(p => (
              <button key={p} onClick={() => applyPreset(p)} style={{
                background:"#080b1a", border:"1px solid #12163a",
                borderRadius:6, padding:"5px 12px", fontSize:11,
                color:"#475569", fontWeight:700, cursor:"pointer",
                transition:"border-color 0.2s" }}>{p}</button>
            ))}
          </div>

          {/* Range sliders */}
          <div style={{ display:"grid",
            gridTemplateColumns:"repeat(auto-fill,minmax(180px,1fr))",
            gap:10, marginBottom:14 }}>
            {[
              { key:"pe",       label:"P/E Ratio",    min:0, max:100, step:1 },
              { key:"pb",       label:"P/B Ratio",    min:0, max:20,  step:0.5 },
              { key:"divYield", label:"Div Yield %",  min:0, max:15,  step:0.5 },
              { key:"roe",      label:"ROE % min",    min:0, max:200, step:5 },
              { key:"fcfYield", label:"FCF Yield %",  min:0, max:15,  step:0.5 },
              { key:"graham",   label:"Graham Score", min:0, max:100, step:5 },
            ].map(f => (
              <div key={f.key} style={{ background:"#080b1a",
                border:"1px solid #12163a", borderRadius:8, padding:"10px 12px" }}>
                <div style={{ display:"flex", justifyContent:"space-between",
                  marginBottom:4 }}>
                  <span style={{ fontSize:10, color:"#334155", fontWeight:700 }}>{f.label}</span>
                  <span style={{ fontSize:10, color:"#818cf8", fontWeight:700 }}>
                    {filters[f.key][0]}–{filters[f.key][1]}
                  </span>
                </div>
                <input type="range" min={f.min} max={f.max} step={f.step}
                  value={filters[f.key][0]}
                  onChange={e => setFilter(f.key, 0, e.target.value)}
                  style={{ width:"100%", accentColor:"#6366f1", marginBottom:2 }} />
                <input type="range" min={f.min} max={f.max} step={f.step}
                  value={filters[f.key][1]}
                  onChange={e => setFilter(f.key, 1, e.target.value)}
                  style={{ width:"100%", accentColor:"#818cf8" }} />
              </div>
            ))}
          </div>

          {/* Tabs */}
          <div style={{ display:"flex", gap:2 }}>
            {TABS.map(t => (
              <button key={t} onClick={() => setTab(t)} style={{
                padding:"10px 18px", borderRadius:"8px 8px 0 0",
                border:"none", cursor:"pointer", fontWeight:700,
                fontSize:11, letterSpacing:0.3, textTransform:"capitalize",
                background: tab===t ? "#080b1a" : "transparent",
                color: tab===t ? "#818cf8" : "#1e2050",
                borderBottom: tab===t ? "2px solid #6366f1" : "2px solid transparent",
                transition:"all 0.2s" }}>
                {t}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* ── BODY ── */}
      <div style={{ maxWidth:1200, margin:"0 auto", padding:"20px 16px" }}>

        {/* ══ SCREENER TAB ══ */}
        {tab==="screener" && (
          <div>
            {view === "table" && (
              <div>
                <div style={{ fontSize:11, color:"#1e2050", marginBottom:10 }}>
                  {filtered.length} stocks match · Click column to sort · Click row for AI analysis
                </div>
                {/* Table */}
                <div style={{ overflowX:"auto" }}>
                  <table style={{ width:"100%", borderCollapse:"collapse" }}>
                    <thead>
                      <tr style={{ background:"#060810",
                        fontSize:9, color:"#1e2050", fontWeight:800, letterSpacing:1 }}>
                        {[
                          ["ticker","TICKER"], ["exchange","MKT"], ["sector","SECTOR"],
                          ["graham","GRAHAM ★"], ["pe","P/E"], ["pb","P/B"],
                          ["divYield","YIELD"], ["roe","ROE"], ["fcfYield","FCF YLD"],
                          ["epsGrowth","EPS GR"], ["margin","MARGIN"], ["beta","BETA"],
                        ].map(([key,label]) => (
                          <th key={key} onClick={() => toggleSort(key)}
                            style={{ padding:"10px 12px", textAlign:"left",
                              cursor:"pointer", userSelect:"none", whiteSpace:"nowrap",
                              color: sortMetric===key ? "#818cf8" : "#1e2050",
                              borderBottom:"1px solid #12163a" }}>
                            {label}{sortMetric===key?(sortDir>0?" ↑":" ↓"):""}
                          </th>
                        ))}
                        <th style={{ padding:"10px 12px",
                          borderBottom:"1px solid #12163a" }}></th>
                      </tr>
                    </thead>
                    <tbody>
                      {filtered.map((s, i) => (
                        <tr key={s.ticker}
                          style={{ background: i%2===0 ? "#080b1a" : "#060810",
                            borderBottom:"1px solid #0c1030",
                            cursor:"pointer", transition:"background 0.15s" }}
                          onClick={() => analyseStock(s)}>
                          <td style={{ padding:"10px 12px", fontWeight:900,
                            fontSize:13, color:"#f1f5f9" }}>{s.ticker}</td>
                          <td style={{ padding:"10px 12px", fontSize:10,
                            color:"#475569" }}>{s.exchange}</td>
                          <td style={{ padding:"10px 12px", fontSize:11,
                            color:"#475569" }}>{s.sector}</td>
                          <td style={{ padding:"10px 12px" }}>
                            <div style={{ display:"flex", alignItems:"center", gap:6 }}>
                              <span style={{ fontSize:14, fontWeight:900,
                                color:grahamColor(s.graham) }}>{s.graham}</span>
                              <span style={{ fontSize:9, fontWeight:700,
                                color:grahamColor(s.graham) }}>{grahamLabel(s.graham)}</span>
                            </div>
                          </td>
                          <ValCell metric="pe"        value={s.pe} />
                          <ValCell metric="pb"        value={s.pb} />
                          <ValCell metric="divYield"  value={s.divYield} />
                          <ValCell metric="roe"       value={s.roe} />
                          <ValCell metric="fcfYield"  value={s.fcfYield} />
                          <ValCell metric="epsGrowth" value={s.epsGrowth} />
                          <ValCell metric="margin"    value={s.margin} />
                          <ValCell metric="beta"      value={s.beta} />
                          <td style={{ padding:"10px 12px" }}>
                            <button onClick={e=>{e.stopPropagation();analyseStock(s);}}
                              style={{ background:"#1e1b4b", border:"none",
                                borderRadius:6, padding:"5px 12px",
                                color:"#818cf8", fontSize:11, fontWeight:700,
                                cursor:"pointer" }}>AI →</button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Legend */}
                <div style={{ display:"flex", gap:16, marginTop:12,
                  flexWrap:"wrap", fontSize:10, color:"#1e2050" }}>
                  {[["#22c55e","Very Attractive"],["#f59e0b","Neutral"],
                    ["#ef4444","Expensive/Weak"]].map(([c,l]) => (
                    <div key={l} style={{ display:"flex", alignItems:"center", gap:4 }}>
                      <div style={{ width:8, height:8, borderRadius:2,
                        background:c }} />{l}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {view === "scatter" && (
              <div>
                {/* Axis selectors */}
                <div style={{ display:"flex", gap:12, marginBottom:14,
                  alignItems:"center", flexWrap:"wrap" }}>
                  <div>
                    <div style={{ fontSize:10, color:"#1e2050",
                      fontWeight:700, marginBottom:4 }}>X AXIS</div>
                    <select value={scatterX} onChange={e=>setScatterX(e.target.value)}
                      style={{ background:"#080b1a", border:"1px solid #12163a",
                        borderRadius:8, padding:"8px 14px", color:"#94a3b8",
                        fontSize:12, fontWeight:700, outline:"none" }}>
                      {METRICS_LIST.map(m => (
                        <option key={m} value={m}>{METRIC_CONFIG[m].label}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <div style={{ fontSize:10, color:"#1e2050",
                      fontWeight:700, marginBottom:4 }}>Y AXIS</div>
                    <select value={scatterY} onChange={e=>setScatterY(e.target.value)}
                      style={{ background:"#080b1a", border:"1px solid #12163a",
                        borderRadius:8, padding:"8px 14px", color:"#94a3b8",
                        fontSize:12, fontWeight:700, outline:"none" }}>
                      {METRICS_LIST.map(m => (
                        <option key={m} value={m}>{METRIC_CONFIG[m].label}</option>
                      ))}
                    </select>
                  </div>
                  <div style={{ fontSize:11, color:"#334155", marginTop:18 }}>
                    Dot size = Graham Score · Colour = Exchange · Click dot for analysis
                  </div>
                </div>

                <div style={{ background:"#080b1a", border:"1px solid #12163a",
                  borderRadius:14, padding:"16px 8px" }}>
                  <ResponsiveContainer width="100%" height={420}>
                    <ScatterChart margin={{ left:20, right:20, top:10, bottom:20 }}>
                      <CartesianGrid strokeDasharray="2 4" stroke="#12163a" />
                      <XAxis type="number" dataKey={scatterX}
                        name={METRIC_CONFIG[scatterX]?.label}
                        tick={{ fill:"#1e2050", fontSize:10 }} tickLine={false}
                        label={{ value:METRIC_CONFIG[scatterX]?.label,
                          fill:"#334155", fontSize:11, position:"insideBottom", offset:-10 }} />
                      <YAxis type="number" dataKey={scatterY}
                        name={METRIC_CONFIG[scatterY]?.label}
                        tick={{ fill:"#1e2050", fontSize:10 }} tickLine={false}
                        width={50}
                        label={{ value:METRIC_CONFIG[scatterY]?.label,
                          fill:"#334155", fontSize:11, angle:-90, position:"insideLeft" }} />
                      <Tooltip cursor={{ strokeDasharray:"3 3" }}
                        content={({ active, payload }) => {
                          if (!active || !payload?.length) return null;
                          const d = payload[0]?.payload;
                          return (
                            <div style={{ background:"#080b1a",
                              border:"1px solid #1e1b4b", borderRadius:8,
                              padding:"10px 14px", fontSize:12 }}>
                              <div style={{ fontWeight:800, color:"#f1f5f9",
                                marginBottom:4 }}>{d?.ticker} — {d?.name}</div>
                              <div style={{ color:"#818cf8" }}>
                                {METRIC_CONFIG[scatterX]?.label}: {METRIC_CONFIG[scatterX]?.fmt(d?.[scatterX])}
                              </div>
                              <div style={{ color:"#22c55e" }}>
                                {METRIC_CONFIG[scatterY]?.label}: {METRIC_CONFIG[scatterY]?.fmt(d?.[scatterY])}
                              </div>
                              <div style={{ color:grahamColor(d?.graham),
                                marginTop:4, fontWeight:700 }}>
                                Graham: {d?.graham} — {grahamLabel(d?.graham)}
                              </div>
                            </div>
                          );
                        }} />
                      <Scatter data={scatterData} onClick={s=>analyseStock(s)}>
                        {scatterData.map((s, i) => (
                          <Cell key={i}
                            fill={s.exchange==="US" ? "#6366f1" : "#ef4444"}
                            opacity={0.8}
                            r={4 + s.graham/20} />
                        ))}
                      </Scatter>
                    </ScatterChart>
                  </ResponsiveContainer>
                </div>
                <div style={{ display:"flex", gap:16, marginTop:8,
                  fontSize:10, color:"#1e2050" }}>
                  <div style={{ display:"flex", alignItems:"center", gap:4 }}>
                    <div style={{ width:10, height:10, borderRadius:"50%",
                      background:"#6366f1" }} /> US stocks
                  </div>
                  <div style={{ display:"flex", alignItems:"center", gap:4 }}>
                    <div style={{ width:10, height:10, borderRadius:"50%",
                      background:"#ef4444" }} /> HK stocks
                  </div>
                  <div>Larger dot = higher Graham score</div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* ══ DETAIL TAB ══ */}
        {tab==="detail" && (
          <div>
            {!selected ? (
              <div style={{ textAlign:"center", padding:"80px 20px", color:"#1e2050" }}>
                <div style={{ fontSize:48, marginBottom:12 }}>🔍</div>
                <div style={{ fontSize:14 }}>Click any stock in the Screener to view detailed valuation analysis.</div>
              </div>
            ) : (
              <div>
                {/* Hero card */}
                <div style={{ background:"#080b1a",
                  border:`1px solid ${grahamColor(selected.graham)}33`,
                  borderRadius:16, padding:"20px 24px", marginBottom:20,
                  boxShadow:`0 0 60px ${grahamColor(selected.graham)}08` }}>
                  <div style={{ display:"flex", gap:20,
                    alignItems:"flex-start", flexWrap:"wrap" }}>
                    <div style={{ flex:1 }}>
                      <div style={{ fontSize:9, color:"#1e2050",
                        letterSpacing:3, fontWeight:800 }}>
                        {selected.exchange} · {selected.sector}
                      </div>
                      <div style={{ fontSize:32, fontWeight:900, color:"#f8fafc",
                        letterSpacing:-1, lineHeight:1.1, margin:"4px 0" }}>
                        {selected.ticker}
                      </div>
                      <div style={{ fontSize:14, color:"#64748b" }}>{selected.name}</div>
                      <div style={{ fontSize:12, color:"#475569", marginTop:8,
                        fontStyle:"italic" }}>{selected.notes}</div>
                    </div>
                    <div style={{ textAlign:"center" }}>
                      <div style={{ fontSize:56, fontWeight:900, lineHeight:1,
                        color:grahamColor(selected.graham) }}>{selected.graham}</div>
                      <div style={{ fontSize:12, fontWeight:800,
                        color:grahamColor(selected.graham),
                        letterSpacing:1 }}>{grahamLabel(selected.graham)}</div>
                      <div style={{ fontSize:10, color:"#1e2050",
                        marginTop:2 }}>Ben Graham Score /100</div>
                    </div>
                  </div>
                </div>

                <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr",
                  gap:16, marginBottom:16 }}>
                  {/* Radar */}
                  <div style={{ background:"#080b1a", border:"1px solid #12163a",
                    borderRadius:14, padding:16 }}>
                    <div style={{ fontSize:10, color:"#1e2050", fontWeight:800,
                      letterSpacing:2, marginBottom:4 }}>QUALITY RADAR</div>
                    <StockRadar stock={selected} />
                  </div>

                  {/* Metrics grid */}
                  <div style={{ background:"#080b1a", border:"1px solid #12163a",
                    borderRadius:14, padding:16 }}>
                    <div style={{ fontSize:10, color:"#1e2050", fontWeight:800,
                      letterSpacing:2, marginBottom:12 }}>ALL METRICS</div>
                    <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr",
                      gap:8 }}>
                      {Object.entries(METRIC_CONFIG).map(([key, cfg]) => {
                        const val = selected[key];
                        if (val == null) return null;
                        const [t1,t2,t3] = cfg.threshold;
                        let color="#94a3b8";
                        if (cfg.better==="lower") color=val<=t1?"#22c55e":val<=t2?"#f59e0b":val<=t3?"#fb923c":"#ef4444";
                        else color=val>=t3?"#22c55e":val>=t2?"#4ade80":val>=t1?"#f59e0b":"#ef4444";
                        return (
                          <div key={key} style={{ background:"#060810",
                            borderRadius:8, padding:"8px 12px" }}>
                            <div style={{ fontSize:9, color:"#1e2050",
                              fontWeight:700 }}>{cfg.label}</div>
                            <div style={{ fontSize:16, fontWeight:800,
                              color, marginTop:2 }}>{cfg.fmt(val)}</div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* AI Analysis */}
                <div style={{ background:"#080b1a", border:"1px solid #12163a",
                  borderRadius:14, padding:20 }}>
                  <div style={{ display:"flex", justifyContent:"space-between",
                    alignItems:"center", marginBottom:16 }}>
                    <div>
                      <div style={{ fontSize:11, fontWeight:800, color:"#818cf8",
                        letterSpacing:2 }}>AI VALUATION BRIEFING</div>
                      <div style={{ fontSize:11, color:"#1e2050", marginTop:2 }}>
                        CFA-level fundamental analysis · Long-term investor lens
                      </div>
                    </div>
                    <button onClick={() => analyseStock(selected)}
                      disabled={aiLoading} style={{
                        background:"linear-gradient(135deg,#312e81,#6366f1)",
                        color:"#fff", border:"none", borderRadius:10,
                        padding:"10px 22px", fontWeight:800, fontSize:13,
                        cursor:"pointer", opacity:aiLoading?0.7:1 }}>
                      {aiLoading ? "Analysing…" : "Refresh Analysis"}
                    </button>
                  </div>
                  {aiText ? (
                    <div style={{ borderLeft:"3px solid #6366f1", paddingLeft:20 }}>
                      <div style={{ fontSize:13, color:"#cbd5e1",
                        lineHeight:2, whiteSpace:"pre-wrap" }}>{aiText}</div>
                    </div>
                  ) : (
                    <div style={{ textAlign:"center", padding:"32px 0",
                      color:"#1e2050" }}>
                      {aiLoading ? "Generating analysis…" : "Analysis will appear here."}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        {/* ══ COMPARE TAB ══ */}
        {tab==="compare" && (
          <div>
            <div style={{ fontSize:10, color:"#1e2050", fontWeight:800,
              letterSpacing:2, marginBottom:14 }}>
              TOP STOCKS BY GRAHAM SCORE — SIDE BY SIDE
            </div>
            {/* Top 10 Graham scores */}
            <div style={{ background:"#080b1a", border:"1px solid #12163a",
              borderRadius:14, padding:16, marginBottom:16 }}>
              <ResponsiveContainer width="100%" height={280}>
                <BarChart
                  data={[...STOCKS].sort((a,b)=>b.graham-a.graham).slice(0,15)
                    .map(s=>({ ...s, name: s.ticker }))}
                  margin={{ left:0, right:10, top:4, bottom:20 }}>
                  <CartesianGrid strokeDasharray="2 4" stroke="#12163a" />
                  <XAxis dataKey="name" tick={{ fill:"#334155", fontSize:10 }}
                    tickLine={false} />
                  <YAxis domain={[0,100]} tick={{ fill:"#1e2050", fontSize:10 }}
                    tickLine={false} width={30} />
                  <Tooltip contentStyle={{ background:"#080b1a",
                    border:"1px solid #12163a", borderRadius:8, fontSize:11 }}
                    formatter={v => [v, "Graham Score"]} />
                  <ReferenceLine y={80} stroke="#22c55e" strokeDasharray="4 3"
                    label={{ value:"Deep Value", fill:"#22c55e", fontSize:9 }} />
                  <ReferenceLine y={65} stroke="#f59e0b" strokeDasharray="4 3"
                    label={{ value:"Attractive", fill:"#f59e0b", fontSize:9 }} />
                  <Bar dataKey="graham" radius={[4,4,0,0]}>
                    {[...STOCKS].sort((a,b)=>b.graham-a.graham).slice(0,15).map((s,i) => (
                      <Cell key={i} fill={grahamColor(s.graham)} opacity={0.85} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>

            {/* Sector comparison table */}
            <div style={{ fontSize:10, color:"#1e2050", fontWeight:800,
              letterSpacing:2, marginBottom:10 }}>SECTOR AVERAGE VALUATIONS</div>
            <div style={{ background:"#080b1a", border:"1px solid #12163a",
              borderRadius:14, overflow:"hidden" }}>
              <table style={{ width:"100%", borderCollapse:"collapse" }}>
                <thead>
                  <tr style={{ background:"#060810", fontSize:9,
                    color:"#1e2050", fontWeight:800 }}>
                    {["SECTOR","STOCKS","AVG P/E","AVG YIELD","AVG ROE",
                      "AVG GRAHAM"].map(l => (
                      <th key={l} style={{ padding:"10px 14px", textAlign:"left",
                        borderBottom:"1px solid #12163a" }}>{l}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {SECTORS.map((sec, i) => {
                    const ss = STOCKS.filter(s=>s.sector===sec);
                    const avg = k => {
                      const vals = ss.map(s=>s[k]).filter(v=>v!=null);
                      return vals.length ? vals.reduce((a,b)=>a+b,0)/vals.length : null;
                    };
                    return (
                      <tr key={sec} style={{
                        background: i%2===0 ? "#080b1a" : "#060810",
                        borderBottom:"1px solid #0c1030", fontSize:12 }}>
                        <td style={{ padding:"10px 14px", fontWeight:700,
                          color:"#94a3b8" }}>{sec}</td>
                        <td style={{ padding:"10px 14px",
                          color:"#475569" }}>{ss.length}</td>
                        <ValCell metric="pe"       value={avg("pe")} />
                        <ValCell metric="divYield" value={avg("divYield")} />
                        <ValCell metric="roe"      value={avg("roe")} />
                        <td style={{ padding:"10px 14px" }}>
                          <span style={{ fontWeight:800, fontSize:13,
                            color:grahamColor(avg("graham")||0) }}>
                            {avg("graham")?.toFixed(0)}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* ══ GUIDE TAB ══ */}
        {tab==="guide" && (
          <div style={{ display:"flex", flexDirection:"column", gap:14 }}>
            {/* Graham score explained */}
            <div style={{ background:"#080b1a", border:"1px solid #12163a",
              borderRadius:14, padding:20 }}>
              <div style={{ fontSize:10, color:"#1e2050", fontWeight:800,
                letterSpacing:2, marginBottom:14 }}>THE BEN GRAHAM SCORE — HOW IT WORKS</div>
              <div style={{ fontSize:13, color:"#64748b", lineHeight:1.8,
                marginBottom:14 }}>
                Each stock scores 0–100 based on how it compares to Graham's classic
                margin-of-safety principles. Higher is better — 80+ means the stock
                trades at a meaningful discount to intrinsic value.
              </div>
              {[
                { range:"80–100", label:"Deep Value",   color:"#22c55e", desc:"Trades significantly below intrinsic value. Strong buy for long-term investors. Classic Graham territory." },
                { range:"65–79",  label:"Attractive",   color:"#4ade80", desc:"Below fair value with good fundamentals. Good entry point. Start building a position." },
                { range:"50–64",  label:"Fair Value",   color:"#f59e0b", desc:"Fairly priced. Hold if you own it. Wait for 10-15% pullback before adding." },
                { range:"35–49",  label:"Pricey",       color:"#fb923c", desc:"Trading above intrinsic value. Only buy on significant weakness. Quality may justify premium." },
                { range:"0–34",   label:"Expensive",    color:"#ef4444", desc:"Significantly overvalued vs fundamentals. Consider trimming. High risk of mean reversion." },
              ].map(r => (
                <div key={r.range} style={{ display:"flex", gap:14,
                  marginBottom:12, alignItems:"flex-start" }}>
                  <div style={{ minWidth:60, textAlign:"center" }}>
                    <div style={{ fontSize:14, fontWeight:900,
                      color:r.color }}>{r.range}</div>
                    <div style={{ fontSize:9, color:r.color,
                      fontWeight:700 }}>{r.label}</div>
                  </div>
                  <div style={{ fontSize:12, color:"#64748b",
                    lineHeight:1.7 }}>{r.desc}</div>
                </div>
              ))}
            </div>

            {/* Metric guide */}
            <div style={{ background:"#080b1a", border:"1px solid #12163a",
              borderRadius:14, padding:20 }}>
              <div style={{ fontSize:10, color:"#1e2050", fontWeight:800,
                letterSpacing:2, marginBottom:14 }}>METRIC REFERENCE GUIDE</div>
              <div style={{ display:"grid",
                gridTemplateColumns:"repeat(auto-fill,minmax(280px,1fr))", gap:10 }}>
                {Object.entries(METRIC_CONFIG).map(([key, cfg]) => (
                  <div key={key} style={{ background:"#060810",
                    borderRadius:10, padding:"12px 14px" }}>
                    <div style={{ display:"flex", justifyContent:"space-between",
                      marginBottom:4 }}>
                      <span style={{ fontSize:12, fontWeight:800,
                        color:"#f1f5f9" }}>{cfg.label}</span>
                      <span style={{ fontSize:10, color:"#22c55e",
                        fontWeight:700 }}>Lower is {cfg.better==="lower"?"✓":"✗"}</span>
                    </div>
                    <div style={{ fontSize:11, color:"#475569",
                      marginBottom:6 }}>{cfg.desc}</div>
                    <div style={{ display:"flex", gap:6 }}>
                      {[["#22c55e","Good"],["#f59e0b","OK"],["#ef4444","Bad"]].map(([c,l]) => (
                        <span key={l} style={{ fontSize:9, fontWeight:700,
                          color:c, background:c+"22", padding:"2px 6px",
                          borderRadius:3 }}>{l}</span>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Preset strategy guide */}
            <div style={{ background:"#080b1a", border:"1px solid #12163a",
              borderRadius:14, padding:20 }}>
              <div style={{ fontSize:10, color:"#1e2050", fontWeight:800,
                letterSpacing:2, marginBottom:14 }}>PRESET SCREENING STRATEGIES</div>
              {[
                { name:"Deep Value", desc:"P/E < 15, P/B < 2, Yield > 2%, FCF > 4%. Classic value investing — finds stocks trading well below intrinsic value.", icon:"💎" },
                { name:"Dividend Kings", desc:"Yield > 3%, FCF > 3%. Income-focused screener for dividend growth investors seeking passive income.", icon:"👑" },
                { name:"Growth at Value", desc:"P/E < 30, ROE > 20%. Finds high-quality growth companies before they get too expensive. GARP approach.", icon:"🚀" },
                { name:"Ben Graham", desc:"P/E < 15, P/B < 1.5, ROE > 15%, FCF > 4%. Strictest screen — only stocks trading near or below book value.", icon:"📖" },
              ].map(s => (
                <div key={s.name} style={{ display:"flex", gap:12,
                  marginBottom:14, alignItems:"flex-start" }}>
                  <div style={{ fontSize:24 }}>{s.icon}</div>
                  <div>
                    <div style={{ fontSize:13, fontWeight:800,
                      color:"#e2e8f0", marginBottom:3 }}>{s.name}</div>
                    <div style={{ fontSize:12, color:"#64748b",
                      lineHeight:1.7 }}>{s.desc}</div>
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
        ::-webkit-scrollbar-track { background:#060810 }
        ::-webkit-scrollbar-thumb { background:#12163a; border-radius:2px }
        input[type=range] { cursor:pointer }
        select option { background:#080b1a }
        tr:hover { background:#0c1030 !important }
      `}</style>
    </div>
  );
}
