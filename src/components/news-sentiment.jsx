import { useState, useEffect, useCallback, useRef } from "react";
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, BarChart, Bar, Cell, LineChart, Line
} from "recharts";

// ── Live news fetching ────────────────────────────────────────────
// No API key required: pulls each ticker's real RSS news feed from
// Yahoo Finance, routed through a free CORS proxy (AllOrigins) since
// Yahoo's feed doesn't send CORS headers for direct browser fetches.
// Falls back to the simulated NEWS_DB below if the live fetch fails
// (proxy downtime, rate limit, or an unrecognised ticker).
const CORS_PROXY = "https://api.allorigins.win/raw?url=";

function yahooRssUrl(ticker, exchange) {
  const sym = exchange === "HK" ? `${String(ticker).padStart(4,"0")}.HK` : ticker;
  return `https://feeds.finance.yahoo.com/rss/2.0/headline?s=${encodeURIComponent(sym)}&region=US&lang=en-US`;
}

// ── Lightweight sentiment classifier ────────────────────────────
// Real RSS headlines don't come pre-labelled with sentiment, so we
// score them with a simple keyword lexicon. This is a heuristic, not
// a trained model — good enough to colour-code a live feed, with the
// AI analysis button still doing the real interpretive work per article.
const POSITIVE_WORDS = ["beat","beats","surge","soar","rally","upgrade","record","growth","profit",
  "rises","gain","gains","jump","jumps","strong","outperform","buy","bullish","approval","win","wins",
  "expand","expansion","raise","raises","boost","exceeds","tops"];
const NEGATIVE_WORDS = ["miss","misses","fall","falls","plunge","drop","drops","downgrade","loss","losses",
  "decline","declines","weak","underperform","sell","bearish","probe","investigation","lawsuit","recall",
  "cut","cuts","warns","warning","concern","concerns","risk","risks","slump","slide"];

function classifyHeadline(headline) {
  const lower = headline.toLowerCase();
  let posScore = 0, negScore = 0;
  POSITIVE_WORDS.forEach(w => { if (lower.includes(w)) posScore++; });
  NEGATIVE_WORDS.forEach(w => { if (lower.includes(w)) negScore++; });
  if (posScore > negScore) return "POSITIVE";
  if (negScore > posScore) return "NEGATIVE";
  return "NEUTRAL";
}

// ── Parse RSS XML into article objects ──────────────────────────
function parseRssXml(xmlText, ticker, stockName) {
  try {
    const parser = new DOMParser();
    const doc = parser.parseFromString(xmlText, "text/xml");
    const items = Array.from(doc.querySelectorAll("item"));
    return items.slice(0, 10).map((item, i) => {
      const headline = item.querySelector("title")?.textContent || "Untitled";
      const link = item.querySelector("link")?.textContent || "";
      const pubDate = item.querySelector("pubDate")?.textContent;
      const date = pubDate ? new Date(pubDate).toISOString().slice(0,10) : new Date().toISOString().slice(0,10);
      const source = item.querySelector("source")?.textContent
        || item.getElementsByTagName("source")?.[0]?.textContent
        || "Yahoo Finance";
      const sentiment = classifyHeadline(headline);
      return {
        id: `live-${ticker}-${i}`,
        date, headline, source, sentiment,
        impact: i < 2 ? "HIGH" : i < 5 ? "MEDIUM" : "LOW",
        category: "Live News",
        thesis_change: false,
        summary: "Live headline from Yahoo Finance — click AI for full analysis.",
        link, isLive: true,
      };
    });
  } catch {
    return [];
  }
}

async function fetchLiveNewsForTicker(ticker, exchange, stockName) {
  try {
    const url = yahooRssUrl(ticker, exchange);
    const res = await fetch(`${CORS_PROXY}${encodeURIComponent(url)}`);
    if (!res.ok) return null;
    const text = await res.text();
    const articles = parseRssXml(text, ticker, stockName);
    return articles.length ? articles : null;
  } catch {
    return null;
  }
}

// ── Sector lookup used only for tickers auto-added from Portfolio ──
// Tracker (so a merged-in holding has a sector to display even though
// Portfolio Tracker's holding shape doesn't include one).
const SECTOR_LOOKUP_NEWS = {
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

// ── Portfolio stocks to monitor ───────────────────────────────────
const DEFAULT_WATCHLIST = [
  { ticker:"AAPL",  name:"Apple",         exchange:"US", sector:"Technology",  thesis:"Ecosystem lock-in, services growth, AI integration" },
  { ticker:"MSFT",  name:"Microsoft",     exchange:"US", sector:"Technology",  thesis:"Azure cloud dominance, Copilot AI monetisation" },
  { ticker:"NVDA",  name:"NVIDIA",        exchange:"US", sector:"Technology",  thesis:"AI chip monopoly, data centre supercycle" },
  { ticker:"0700",  name:"Tencent",       exchange:"HK", sector:"Technology",  thesis:"WeChat monopoly, gaming recovery, fintech growth" },
  { ticker:"JNJ",   name:"J&J",           exchange:"US", sector:"Healthcare",  thesis:"Medtech spin-off, pipeline depth, dividend aristocrat" },
  { ticker:"1299",  name:"AIA Group",     exchange:"HK", sector:"Financials",  thesis:"Asia insurance demographics, wealth management growth" },
  { ticker:"JPM",   name:"JPMorgan",      exchange:"US", sector:"Financials",  thesis:"Best-run US bank, fortress balance sheet, rate environment" },
  { ticker:"CVX",   name:"Chevron",       exchange:"US", sector:"Energy",      thesis:"Low-cost producer, buyback machine, energy security" },
];

// ── Simulated news database (realistic 2026 news) ─────────────────
const NEWS_DB = {
  AAPL: [
    { id:1,  date:"2026-06-14", headline:"Apple Intelligence drives record services revenue in Q2, beating estimates by 8%", source:"Bloomberg", sentiment:"POSITIVE", impact:"HIGH",   category:"Earnings",    thesis_change:false, summary:"Apple's AI features drove Services to $28.3B, a 15% YoY increase. Strong momentum validates the AI ecosystem play." },
    { id:2,  date:"2026-06-12", headline:"EU opens antitrust probe into Apple App Store payment terms in wake of DMA", source:"Reuters",    sentiment:"NEGATIVE", impact:"MEDIUM", category:"Regulatory",  thesis_change:false, summary:"European regulators investigating whether Apple complies with Digital Markets Act. Fine risk but not thesis-altering." },
    { id:3,  date:"2026-06-10", headline:"Apple Vision Pro 2 shipments reportedly delayed to Q1 2027 due to supply constraints", source:"WSJ",        sentiment:"NEGATIVE", impact:"LOW",    category:"Product",     thesis_change:false, summary:"Minor delay in spatial computing product. Not material to core iPhone + Services thesis." },
    { id:4,  date:"2026-06-08", headline:"Warren Buffett's Berkshire increases Apple stake by additional $2.1 billion", source:"SEC Filing",  sentiment:"POSITIVE", impact:"MEDIUM", category:"Investor",    thesis_change:false, summary:"Continued accumulation by Berkshire signals long-term conviction in Apple's business model." },
    { id:5,  date:"2026-06-05", headline:"Apple awarded $1.2B AI chip development contract with US Department of Defense", source:"FT",         sentiment:"POSITIVE", impact:"HIGH",   category:"Business",    thesis_change:false, summary:"Government AI contracts add diversified revenue stream and validate Apple Silicon capabilities." },
  ],
  MSFT: [
    { id:6,  date:"2026-06-13", headline:"Microsoft Azure revenue surges 35% — CEO says AI Copilot now generates $10B annually", source:"Bloomberg", sentiment:"POSITIVE", impact:"HIGH",   category:"Earnings",    thesis_change:false, summary:"Azure acceleration driven by AI workloads. Copilot monetisation exceeding analyst estimates. Strong buy confirmation." },
    { id:7,  date:"2026-06-11", headline:"Microsoft wins $21B US Army AI contract extension for HoloLens and cloud services", source:"Reuters",    sentiment:"POSITIVE", impact:"HIGH",   category:"Business",    thesis_change:false, summary:"Government cloud dominance reinforces Azure moat. Recurring revenue adds to earnings visibility." },
    { id:8,  date:"2026-06-09", headline:"FTC drops antitrust review of Microsoft-Activision integration after 18 months", source:"WSJ",        sentiment:"POSITIVE", impact:"MEDIUM", category:"Regulatory",  thesis_change:false, summary:"Regulatory overhang removed. Gaming + cloud content bundle strategy now clear to execute." },
    { id:9,  date:"2026-06-06", headline:"Microsoft GitHub Copilot reaches 5 million paid subscribers, up 200% year-on-year", source:"CNBC",       sentiment:"POSITIVE", impact:"MEDIUM", category:"Product",     thesis_change:false, summary:"Developer tools monetisation accelerating. Sticky enterprise software with high switching costs." },
  ],
  NVDA: [
    { id:10, date:"2026-06-14", headline:"NVIDIA Blackwell Ultra GPU orders oversubscribed 8x — Jensen Huang says supply constrained through 2027", source:"Bloomberg", sentiment:"POSITIVE", impact:"HIGH",   category:"Product",     thesis_change:false, summary:"Unprecedented demand for next-gen AI chips. Supply constraints mean pricing power remains. Core thesis intact." },
    { id:11, date:"2026-06-12", headline:"AMD announces MI400 chip claiming 40% performance advantage over NVIDIA H200 in benchmarks", source:"Reuters",    sentiment:"NEGATIVE", impact:"MEDIUM", category:"Competition",  thesis_change:false, summary:"AMD competitive threat remains real but ecosystem lock-in (CUDA) makes switching costly for hyperscalers." },
    { id:12, date:"2026-06-10", headline:"US extends export controls on advanced AI chips — NVIDIA loses estimated $5B in China revenue", source:"WSJ",        sentiment:"NEGATIVE", impact:"HIGH",   category:"Regulatory",  thesis_change:true,  summary:"⚠️ THESIS RISK: China revenue loss is material. Watch for sustained impact on guidance in next earnings call." },
    { id:13, date:"2026-06-07", headline:"Microsoft, Google, Amazon commit to $200B combined NVIDIA chip orders through 2028", source:"FT",         sentiment:"POSITIVE", impact:"HIGH",   category:"Business",    thesis_change:false, summary:"Hyperscaler commitment de-risks NVIDIA revenue for next 3 years. Counter to export control concerns." },
    { id:14, date:"2026-06-04", headline:"NVIDIA announces 10-for-1 stock split and increases dividend by 150%", source:"CNBC",       sentiment:"POSITIVE", impact:"MEDIUM", category:"Corporate",   thesis_change:false, summary:"Retail accessibility improves. Dividend growth signals management confidence in cash generation." },
  ],
  "0700": [
    { id:15, date:"2026-06-13", headline:"Tencent Q1 profit jumps 62% — WeChat Mini Programs now generate $18B annual revenue", source:"Bloomberg", sentiment:"POSITIVE", impact:"HIGH",   category:"Earnings",    thesis_change:false, summary:"Monetisation of WeChat ecosystem accelerating. Mini Programs becoming a major profit driver as feared." },
    { id:16, date:"2026-06-11", headline:"China regulator approves Tencent's first major game title in 8 months — 'Honor of Kings' sequel", source:"Reuters",    sentiment:"POSITIVE", impact:"HIGH",   category:"Regulatory",  thesis_change:false, summary:"Game approval signals regulatory thaw. Gaming recovery thesis gaining momentum after 2-year drought." },
    { id:17, date:"2026-06-09", headline:"Tencent announces $6B share buyback programme — largest in company history", source:"SCMP",       sentiment:"POSITIVE", impact:"MEDIUM", category:"Corporate",   thesis_change:false, summary:"Capital return to shareholders signals confidence. Buyback support limits downside at current valuations." },
    { id:18, date:"2026-06-06", headline:"Beijing signals further tech sector crackdowns targeting algorithm recommendation systems", source:"WSJ",        sentiment:"NEGATIVE", impact:"MEDIUM", category:"Regulatory",  thesis_change:false, summary:"Ongoing regulatory risk is the core HK tech discount factor. Monitor closely but not new information." },
    { id:19, date:"2026-06-03", headline:"Tencent's WeChat Pay loses 3% market share to Alipay in tier-3 cities per survey", source:"Caixin",      sentiment:"NEGATIVE", impact:"LOW",    category:"Competition",  thesis_change:false, summary:"Minor fintech share loss in lower-tier markets. Core WeChat stickiness in urban markets unaffected." },
  ],
  JNJ: [
    { id:20, date:"2026-06-12", headline:"J&J Innovative Medicine pipeline shows 94% Phase 3 success rate — analyst upgrades to Strong Buy", source:"Bloomberg", sentiment:"POSITIVE", impact:"HIGH",   category:"Pipeline",    thesis_change:false, summary:"Exceptionally strong pipeline execution validates medtech-focused strategy post-Consumer split." },
    { id:21, date:"2026-06-10", headline:"J&J raises full-year guidance by 4% citing strong oncology drug demand in Asia Pacific", source:"Reuters",    sentiment:"POSITIVE", impact:"MEDIUM", category:"Earnings",    thesis_change:false, summary:"Asia Pacific oncology growth adds geographic diversification. Defensive healthcare thesis intact." },
    { id:22, date:"2026-06-07", headline:"Johnson & Johnson talc settlement finalised — $9.1B payment clears 40-year legal overhang", source:"WSJ",        sentiment:"POSITIVE", impact:"HIGH",   category:"Legal",       thesis_change:false, summary:"Major de-risking event. Removal of talc liability overhang should re-rate stock toward peers." },
    { id:23, date:"2026-06-04", headline:"J&J announces 61st consecutive year of dividend increase — raises quarterly payout 5.2%", source:"CNBC",       sentiment:"POSITIVE", impact:"MEDIUM", category:"Dividend",    thesis_change:false, summary:"Dividend King status maintained. Consistent execution reinforces defensive income thesis." },
  ],
  "1299": [
    { id:24, date:"2026-06-13", headline:"AIA Group reports record new business value of $2.8B — China Mainland recovery ahead of expectations", source:"Bloomberg", sentiment:"POSITIVE", impact:"HIGH",   category:"Earnings",    thesis_change:false, summary:"China recovery driving premium growth. AIA's agency distribution model proving resilient vs peers." },
    { id:25, date:"2026-06-10", headline:"AIA expands into Vietnam and Philippines — targets 100 million new policyholders by 2030", source:"Reuters",    sentiment:"POSITIVE", impact:"MEDIUM", category:"Expansion",   thesis_change:false, summary:"Southeast Asia expansion validates long-term demographics thesis. Young, growing middle class opportunity." },
    { id:26, date:"2026-06-07", headline:"Hong Kong insurance sector faces new regulatory capital requirements from HKIA — AIA well capitalised", source:"SCMP",       sentiment:"NEUTRAL",  impact:"LOW",    category:"Regulatory",  thesis_change:false, summary:"Regulatory change affects undercapitalised players more. AIA's strong solvency ratio is a competitive advantage." },
  ],
  JPM: [
    { id:27, date:"2026-06-13", headline:"JPMorgan Q2 net interest income beats by $800M — CEO Dimon warns of 'treacherous' macro environment", source:"Bloomberg", sentiment:"MIXED",    impact:"HIGH",   category:"Earnings",    thesis_change:false, summary:"Strong NII but cautious tone. Dimon's macro warning suggests defensive positioning. Fortress balance sheet key." },
    { id:28, date:"2026-06-11", headline:"JPMorgan expands AI trading desk — Project LLM generates $2.4B in cost savings in first year", source:"Reuters",    sentiment:"POSITIVE", impact:"MEDIUM", category:"Technology",  thesis_change:false, summary:"AI-driven efficiency gains compound long-term ROE. First-mover advantage in banking AI deployment." },
    { id:29, date:"2026-06-08", headline:"US commercial real estate losses at JPMorgan rise to $4.2B — higher than Q1 guidance", source:"WSJ",        sentiment:"NEGATIVE", impact:"HIGH",   category:"Credit Risk", thesis_change:false, summary:"CRE exposure remains a watch item. Manageable given $400B+ capital buffer but bears monitoring." },
  ],
  CVX: [
    { id:30, date:"2026-06-12", headline:"Chevron Permian Basin output hits record 1.8M barrels/day — 20% ahead of 2025 guidance", source:"Bloomberg", sentiment:"POSITIVE", impact:"HIGH",   category:"Operations",  thesis_change:false, summary:"Production ramp validates Permian strategy. Low-cost barrel growth supports strong free cash flow." },
    { id:31, date:"2026-06-10", headline:"Brent crude falls to $68/barrel on OPEC+ supply increase — below Chevron's $65 breakeven", source:"Reuters",    sentiment:"NEGATIVE", impact:"HIGH",   category:"Commodity",   thesis_change:false, summary:"Oil price pressure but CVX still cash flow positive at $65. Dividend coverage maintained above $50/barrel." },
    { id:32, date:"2026-06-07", headline:"Chevron announces $15B buyback acceleration — CFO says balance sheet 'strongest in company history'", source:"WSJ",        sentiment:"POSITIVE", impact:"MEDIUM", category:"Corporate",   thesis_change:false, summary:"Aggressive capital return signals strong FCF. Balance sheet strength supports thesis through commodity cycles." },
    { id:33, date:"2026-06-04", headline:"IEA forecasts peak oil demand by 2028 — raises structural concerns for long-term fossil fuel assets", source:"FT",         sentiment:"NEGATIVE", impact:"MEDIUM", category:"Structural",  thesis_change:true,  summary:"⚠️ LONG-TERM WATCH: Peak demand timeline accelerating. Consider whether 5-year investment horizon aligns with thesis." },
  ],
};

// ── Sentiment config ──────────────────────────────────────────────
const SENT_CONFIG = {
  POSITIVE: { color:"#22c55e", bg:"#052e16", icon:"▲", label:"Positive" },
  NEGATIVE: { color:"#ef4444", bg:"#1c0505", icon:"▼", label:"Negative" },
  NEUTRAL:  { color:"#94a3b8", bg:"#0f172a", icon:"●", label:"Neutral"  },
  MIXED:    { color:"#f59e0b", bg:"#1c1204", icon:"◆", label:"Mixed"    },
};

const IMPACT_COLOR = { HIGH:"#ef4444", MEDIUM:"#f59e0b", LOW:"#64748b" };

const CATEGORIES = ["All","Live News","Earnings","Regulatory","Product","Business","Competition","Corporate","Legal","Dividend","Pipeline","Expansion","Technology","Credit Risk","Commodity","Structural","Investor","Operations"];

// ── Helpers ───────────────────────────────────────────────────────
function sentimentScore(articles) {
  if (!articles?.length) return 50;
  const map = { POSITIVE:100, NEGATIVE:0, NEUTRAL:50, MIXED:50 };
  const weighted = articles.reduce((s,a) => {
    const w = a.impact === "HIGH" ? 3 : a.impact === "MEDIUM" ? 2 : 1;
    return s + (map[a.sentiment]||50) * w;
  }, 0);
  const totalW = articles.reduce((s,a) => s + (a.impact==="HIGH"?3:a.impact==="MEDIUM"?2:1), 0);
  return Math.round(weighted / totalW);
}

function sentimentColor(score) {
  if (score >= 70) return "#22c55e";
  if (score >= 55) return "#4ade80";
  if (score >= 45) return "#f59e0b";
  if (score >= 30) return "#fb923c";
  return "#ef4444";
}

function sentimentLabel(score) {
  if (score >= 70) return "Very Bullish";
  if (score >= 55) return "Bullish";
  if (score >= 45) return "Neutral";
  if (score >= 30) return "Bearish";
  return "Very Bearish";
}

function relTime(dateStr, isLive) {
  const reference = isLive ? new Date() : new Date("2026-06-14");
  const days = Math.round((reference - new Date(dateStr)) / 86400000);
  if (days <= 0) return "Today";
  if (days === 1) return "Yesterday";
  return `${days}d ago`;
}

// ── Gauge component ───────────────────────────────────────────────
function SentimentGauge({ score, size = 80 }) {
  const color = sentimentColor(score);
  const angle = -135 + (score / 100) * 270;
  const r = size * 0.38;
  const cx = size / 2, cy = size / 2;
  const toRad = d => d * Math.PI / 180;
  const startAngle = -135;
  const endAngle = 135;
  const arcPath = (start, end, r) => {
    const s = { x: cx + r * Math.cos(toRad(start)), y: cy + r * Math.sin(toRad(start)) };
    const e = { x: cx + r * Math.cos(toRad(end)),   y: cy + r * Math.sin(toRad(end)) };
    const large = end - start > 180 ? 1 : 0;
    return `M ${s.x} ${s.y} A ${r} ${r} 0 ${large} 1 ${e.x} ${e.y}`;
  };
  const needleX = cx + r * 0.75 * Math.cos(toRad(angle));
  const needleY = cy + r * 0.75 * Math.sin(toRad(angle));
  return (
    <svg width={size} height={size * 0.75} viewBox={`0 0 ${size} ${size * 0.75}`}>
      <path d={arcPath(startAngle, endAngle, r)} fill="none" stroke="#1e293b" strokeWidth={size*0.07} strokeLinecap="round" />
      <path d={arcPath(startAngle, startAngle + (score/100)*270, r)} fill="none" stroke={color} strokeWidth={size*0.07} strokeLinecap="round" />
      <line x1={cx} y1={cy} x2={needleX} y2={needleY} stroke={color} strokeWidth={2} strokeLinecap="round" />
      <circle cx={cx} cy={cy} r={size*0.04} fill={color} />
      <text x={cx} y={cy * 1.3} textAnchor="middle" fill={color} fontSize={size*0.16} fontWeight="900">{score}</text>
    </svg>
  );
}

// ── News card ─────────────────────────────────────────────────────
function NewsCard({ article, onAI, ticker }) {
  const [expanded, setExpanded] = useState(false);
  const sc = SENT_CONFIG[article.sentiment] || SENT_CONFIG.NEUTRAL;
  return (
    <div style={{
      background: article.thesis_change ? "#1c0a00" : sc.bg,
      border: `1px solid ${article.thesis_change ? "#f97316" : sc.color}33`,
      borderRadius: 12, padding: "14px 16px", marginBottom: 10,
      borderLeft: article.thesis_change ? `3px solid #f97316` : `3px solid ${sc.color}`,
    }}>
      {article.thesis_change && (
        <div style={{ fontSize:10, fontWeight:800, color:"#f97316",
          letterSpacing:1, marginBottom:6 }}>
          ⚠️ THESIS CHANGE SIGNAL — Review Required
        </div>
      )}
      <div style={{ display:"flex", gap:12, alignItems:"flex-start" }}>
        <div style={{ flex:1 }}>
          <div style={{ fontSize:13, fontWeight:700, color:"#f1f5f9",
            lineHeight:1.5, marginBottom:6, cursor:"pointer" }}
            onClick={() => setExpanded(e=>!e)}>
            {article.headline}
          </div>
          <div style={{ display:"flex", gap:10, flexWrap:"wrap", alignItems:"center" }}>
            <span style={{ fontSize:10, color:"#334155" }}>{article.source}</span>
            <span style={{ fontSize:10, color:"#334155" }}>·</span>
            <span style={{ fontSize:10, color:"#475569" }}>{relTime(article.date, article.isLive)}</span>
            <span style={{ fontSize:9, fontWeight:800, padding:"2px 8px",
              borderRadius:4, background:sc.bg, color:sc.color,
              border:`1px solid ${sc.color}33` }}>
              {sc.icon} {sc.label}
            </span>
            <span style={{ fontSize:9, fontWeight:700, color:IMPACT_COLOR[article.impact] }}>
              {article.impact}
            </span>
            <span style={{ fontSize:9, color:"#334155",
              background:"#0f172a", padding:"2px 6px", borderRadius:3 }}>
              {article.category}
            </span>
            {article.isLive && (
              <span style={{ fontSize:9, fontWeight:800, color:"#22c55e",
                background:"#052e16", padding:"2px 8px", borderRadius:99,
                border:"1px solid #22c55e33" }}>● LIVE</span>
            )}
            {article.isLive && article.link && (
              <a href={article.link} target="_blank" rel="noopener noreferrer"
                style={{ fontSize:10, color:"#3b82f6", textDecoration:"underline" }}>
                Read full article →
              </a>
            )}
          </div>
          {expanded && (
            <div style={{ marginTop:10, fontSize:12, color:"#94a3b8",
              lineHeight:1.8, borderTop:"1px solid #1e293b", paddingTop:10 }}>
              {article.summary}
            </div>
          )}
        </div>
        <button onClick={() => onAI(article, ticker)} style={{
          flexShrink:0, background:"#1e1b4b", border:"1px solid #312e81",
          borderRadius:8, padding:"6px 12px", color:"#818cf8",
          fontSize:11, fontWeight:700, cursor:"pointer", whiteSpace:"nowrap" }}>
          AI →
        </button>
      </div>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════
// MAIN APP
// ═══════════════════════════════════════════════════════════════
export default function App() {
  const [watchlist,   setWatchlist]   = useState(DEFAULT_WATCHLIST);
  const [tab,         setTab]         = useState("feed");
  const [selected,    setSelected]    = useState(null);
  const [catFilter,   setCatFilter]   = useState("All");
  const [sentFilter,  setSentFilter]  = useState("All");
  const [aiText,      setAiText]      = useState("");
  const [aiLoading,   setAiLoading]   = useState(false);
  const [aiContext,   setAiContext]    = useState(null);
  const [newTicker,   setNewTicker]   = useState("");
  const [scanning,    setScanning]    = useState(false);
  const [lastScan,    setLastScan]    = useState("Today 09:30");
  const [storageReady,setStorageReady]= useState(false);
  const [syncBanner,  setSyncBanner]  = useState(null); // tickers just auto-added from Portfolio Tracker
  const scanRef  = useRef(null);
  const skipSave = useRef(true);

  // ── Load watchlist from storage ───────────────────────────────
  useEffect(() => {
    const load = async () => {
      try {
        const result = await window.storage.get("news:watchlist");
        if (result?.value) {
          const saved = JSON.parse(result.value);
          if (Array.isArray(saved) && saved.length) setWatchlist(saved);
        }
      } catch {}
      finally {
        setStorageReady(true);
        setTimeout(() => { skipSave.current = false; }, 400);
      }
    };
    load();
  }, []);

  // ── Auto-merge: add any Portfolio Tracker holdings not already ──
  // in the watchlist. Never removes or overwrites existing entries —
  // this only adds tickers you hold but haven't started monitoring yet.
  useEffect(() => {
    if (!storageReady) return;
    const merge = async () => {
      try {
        const master = await window.storage.get("portfolio:holdings");
        if (!master?.value) return;
        const masterHoldings = JSON.parse(master.value);
        if (!Array.isArray(masterHoldings) || !masterHoldings.length) return;

        setWatchlist(current => {
          const existingTickers = new Set(current.map(s => s.ticker));
          const missing = masterHoldings.filter(h => !existingTickers.has(h.ticker));
          if (!missing.length) return current;

          const added = missing.map(h => ({
            ticker: h.ticker, name: h.ticker, exchange: h.exchange,
            sector: SECTOR_LOOKUP_NEWS[h.ticker] || "Other",
            thesis: "Add your investment thesis", fromPortfolio: true,
          }));
          setSyncBanner(added.map(a => a.ticker));
          return [...current, ...added];
        });
      } catch {}
    };
    merge();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storageReady]);

  // ── Persist watchlist ─────────────────────────────────────────
  useEffect(() => {
    if (!storageReady || skipSave.current) return;
    const save = async () => {
      try { await window.storage.set("news:watchlist", JSON.stringify(watchlist)); } catch {}
    };
    const t = setTimeout(save, 400);
    return () => clearTimeout(t);
  }, [watchlist, storageReady]);

  // ── Live news fetching ──────────────────────────────────────────
  const [liveNews,    setLiveNews]    = useState({});   // ticker -> [articles] | null
  const [newsStatus,  setNewsStatus]  = useState("idle"); // idle|loading|live|partial|error
  const [newsProgress,setNewsProgress]= useState({ done:0, total:0 });
  const [newsAsOf,    setNewsAsOf]    = useState(null);

  const watchlistKey = watchlist.map(s=>`${s.exchange}:${s.ticker}`).sort().join(",");

  const fetchAllLiveNews = useCallback(async () => {
    if (!watchlist.length) return;
    setNewsStatus("loading");
    setNewsProgress({ done:0, total: watchlist.length });
    const results = {};
    let done = 0, liveCount = 0;
    await Promise.all(watchlist.map(async s => {
      const articles = await fetchLiveNewsForTicker(s.ticker, s.exchange, s.name);
      results[s.ticker] = articles; // null if failed
      if (articles) liveCount++;
      done++;
      setNewsProgress({ done, total: watchlist.length });
    }));
    setLiveNews(results);
    setNewsStatus(liveCount === 0 ? "error" : liveCount === watchlist.length ? "live" : "partial");
    setNewsAsOf(new Date());
  }, [watchlist]);

  useEffect(() => {
    if (!storageReady) return;
    fetchAllLiveNews();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [watchlistKey, storageReady]);

  // ── All articles — live news when available, simulated DB as fallback ──
  const allArticles = watchlist.flatMap(s => {
    const live = liveNews[s.ticker];
    const source = (live && live.length) ? live : (NEWS_DB[s.ticker] || []);
    return source.map(a => ({ ...a, ticker:s.ticker, stockName:s.name }));
  }).sort((a,b) => new Date(b.date) - new Date(a.date));

  const filteredArticles = allArticles.filter(a => {
    if (catFilter !== "All" && a.category !== catFilter) return false;
    if (sentFilter !== "All" && a.sentiment !== sentFilter) return false;
    return true;
  });

  // ── Per-stock sentiment ───────────────────────────────────────
  const stockSentiments = watchlist.map(s => {
    const live = liveNews[s.ticker];
    const articles = (live && live.length) ? live : (NEWS_DB[s.ticker] || []);
    const score    = sentimentScore(articles);
    const thesisRisk = articles.some(a => a.thesis_change);
    const positives  = articles.filter(a => a.sentiment === "POSITIVE").length;
    const negatives  = articles.filter(a => a.sentiment === "NEGATIVE").length;
    return { ...s, articles, score, thesisRisk, positives, negatives,
      isLive: !!(live && live.length),
      label: sentimentLabel(score), color: sentimentColor(score) };
  }).sort((a,b) => b.score - a.score);

  // ── Portfolio sentiment score ─────────────────────────────────
  const portfolioScore = Math.round(
    stockSentiments.reduce((s,st) => s + st.score, 0) / (stockSentiments.length || 1)
  );

  const thesisAlerts = stockSentiments.filter(s => s.thesisRisk);

  // ── Sentiment trend (simulated 7-day, today is live if available) ──
  const trendData = [
    { day:"Mon", score:58 }, { day:"Tue", score:61 }, { day:"Wed", score:55 },
    { day:"Thu", score:63 }, { day:"Fri", score:67 }, { day:"Sat", score:65 },
    { day:"Today", score: portfolioScore },
  ];

  // ── Real scan: refetches live news for all watchlist tickers ──────
  const runScan = () => {
    fetchAllLiveNews();
    setLastScan(`Today ${new Date().toLocaleTimeString("en-US",{hour:"2-digit",minute:"2-digit"})}`);
  };

  // ── AI article analysis ───────────────────────────────────────
  const analyseArticle = useCallback(async (article, ticker) => {
    setAiContext({ article, ticker });
    setAiText(""); setAiLoading(true); setTab("ai");
    const stock = watchlist.find(s => s.ticker === ticker);
    const prompt = `You are a senior equity research analyst. Analyse this news article for ${ticker} — ${stock?.name}:

Headline: "${article.headline}"
Source: ${article.source} | Date: ${article.date}
Sentiment: ${article.sentiment} | Impact: ${article.impact} | Category: ${article.category}
Summary: ${article.summary}
Thesis change flagged: ${article.thesis_change}

Investment thesis for ${ticker}: ${stock?.thesis}

Write a professional equity research note in 5 sentences:
1. What this news means specifically for ${ticker} as an investment
2. Does this confirm, challenge, or change the investment thesis?
3. How should this affect the stock price near-term (1-3 months)?
4. What to watch next — what follow-up data point matters most?
5. Action recommendation: Hold / Add / Trim based on this news
Be specific. Use numbers where relevant. Think like a Goldman Sachs analyst.`;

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
  }, [watchlist]);

  // ── AI portfolio news briefing ────────────────────────────────
  const getPortfolioBriefing = useCallback(async () => {
    setAiContext(null); setAiText(""); setAiLoading(true); setTab("ai");
    const summaries = stockSentiments.map(s =>
      `${s.ticker}(score:${s.score},${s.label},${s.positives}pos/${s.negatives}neg news,thesis_risk:${s.thesisRisk})`
    ).join("; ");
    const thesisStr = thesisAlerts.map(s =>
      `${s.ticker}: ${(NEWS_DB[s.ticker]||[]).find(a=>a.thesis_change)?.headline}`
    ).join("; ");

    const prompt = `You are a senior portfolio manager running morning briefing. Date: June 14, 2026.

Portfolio news sentiment:
${summaries}

Portfolio overall sentiment score: ${portfolioScore}/100 (${sentimentLabel(portfolioScore)})

${thesisAlerts.length > 0 ? `⚠️ THESIS CHANGE ALERTS: ${thesisStr}` : "No thesis change alerts today."}

Recent high-impact news: NVDA export controls on China (-$5B revenue impact), AAPL services beat (+8%), MSFT Azure +35%, Tencent profit +62%, JNJ talc settlement finalised.

Write a professional morning portfolio briefing in 6 sentences:
1. Overall portfolio news sentiment and market environment
2. Best news of the day — which stock has the strongest positive catalyst?
3. Most important risk — which headline requires immediate attention?
4. Thesis change assessment — does any news fundamentally alter a long-term thesis?
5. Recommended action today based on news flow (specific ticker + action)
6. What to watch in the next 7 days that could move this portfolio
Be direct, specific, use tickers. This is for a sophisticated long-term investor.`;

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
  }, [stockSentiments, portfolioScore, thesisAlerts]);

  const addToWatchlist = () => {
    const t = newTicker.trim().toUpperCase();
    if (t && !watchlist.find(s=>s.ticker===t)) {
      setWatchlist(p=>[...p,{ticker:t,name:t,exchange:"US",sector:"Unknown",thesis:"Add investment thesis"}]);
      setNewTicker("");
    }
  };

  const removeFromWatchlist = ticker => setWatchlist(p=>p.filter(s=>s.ticker!==ticker));

  const TABS = ["feed","sentiment","stocks","ai"];

  return (
    <div style={{ minHeight:"100vh", background:"#05080d",
      color:"#e2e8f0", fontFamily:"'Inter',-apple-system,sans-serif" }}>

      {/* ── HEADER ── */}
      <div style={{
        background:"linear-gradient(160deg,#05080d 0%,#080c18 60%,#0b1022 100%)",
        borderBottom:"1px solid #0f1530", padding:"18px 20px 0" }}>
        <div style={{ maxWidth:1100, margin:"0 auto" }}>

          {/* Title */}
          <div style={{ display:"flex", alignItems:"flex-start",
            justifyContent:"space-between", flexWrap:"wrap", gap:12, marginBottom:18 }}>
            <div>
              <div style={{ fontSize:9, letterSpacing:4, color:"#3b82f6",
                fontWeight:800, marginBottom:3 }}>NEWS INTELLIGENCE</div>
              <div style={{ fontSize:22, fontWeight:900, color:"#f8fafc",
                letterSpacing:-0.5 }}>Sentiment Monitor</div>
              <div style={{ fontSize:11, color:"#0f1d40", marginTop:2 }}>
                {watchlist.length} stocks · {allArticles.length} articles · Last scan: {lastScan}
                {" "}·{" "}
                <span onClick={runScan} style={{ color:"#3b82f6",
                  cursor:"pointer", textDecoration:"underline" }}>
                  {newsStatus==="loading" ? `Scanning ${newsProgress.done}/${newsProgress.total}…` : "Scan now"}
                </span>
                {" "}·{" "}
                <span style={{
                  color: newsStatus==="live"?"#22c55e":newsStatus==="loading"?"#f59e0b":newsStatus==="partial"?"#f59e0b":"#475569",
                  fontWeight:700 }}>
                  {newsStatus==="live" ? "● LIVE news"
                   : newsStatus==="loading" ? "⏳ Fetching…"
                   : newsStatus==="partial" ? "◐ PARTIAL live"
                   : newsStatus==="error" ? "○ Simulated (live unavailable)"
                   : ""}
                </span>
              </div>
            </div>

            {/* Portfolio sentiment gauge */}
            <div style={{ display:"flex", gap:12, alignItems:"center" }}>
              {thesisAlerts.length > 0 && (
                <div style={{ background:"#1c0505", border:"1px solid #ef444433",
                  borderRadius:10, padding:"10px 14px" }}>
                  <div style={{ fontSize:9, color:"#7f1d1d", fontWeight:800,
                    letterSpacing:1 }}>THESIS ALERTS</div>
                  <div style={{ fontSize:22, fontWeight:900, color:"#ef4444",
                    lineHeight:1 }}>{thesisAlerts.length}</div>
                  <div style={{ fontSize:9, color:"#7f1d1d" }}>Review required</div>
                </div>
              )}
              <div style={{ background:"#080c18", border:"1px solid #0f1530",
                borderRadius:12, padding:"12px 16px", textAlign:"center" }}>
                <div style={{ fontSize:9, color:"#0f1d40", fontWeight:800,
                  letterSpacing:1, marginBottom:4 }}>PORTFOLIO SENTIMENT</div>
                <SentimentGauge score={portfolioScore} size={90} />
                <div style={{ fontSize:11, fontWeight:800,
                  color:sentimentColor(portfolioScore) }}>
                  {sentimentLabel(portfolioScore)}
                </div>
              </div>
            </div>
          </div>

          {/* Thesis alerts banner */}
          {syncBanner && syncBanner.length > 0 && (
            <div style={{ background:"#0a1c14", border:"1px solid #22c55e33",
              borderRadius:10, padding:"10px 16px", marginBottom:14,
              display:"flex", gap:12, alignItems:"center", flexWrap:"wrap" }}>
              <span style={{ fontSize:16 }}>🔗</span>
              <div style={{ flex:1 }}>
                <span style={{ fontSize:12, fontWeight:800, color:"#22c55e" }}>
                  ADDED FROM PORTFOLIO TRACKER:{" "}
                </span>
                <span style={{ fontSize:12, color:"#94a3b8" }}>
                  {syncBanner.join(", ")} — now monitoring news for these holdings too
                </span>
              </div>
              <span onClick={()=>setSyncBanner(null)} style={{ color:"#475569",
                cursor:"pointer", fontSize:14 }}>✕</span>
            </div>
          )}

          {thesisAlerts.length > 0 && (
            <div style={{ background:"#1c0a00", border:"1px solid #f9731633",
              borderRadius:10, padding:"10px 16px", marginBottom:14,
              display:"flex", gap:12, alignItems:"center", flexWrap:"wrap" }}>
              <span style={{ fontSize:18 }}>⚠️</span>
              <div style={{ flex:1 }}>
                <span style={{ fontSize:12, fontWeight:800, color:"#f97316" }}>
                  THESIS CHANGE DETECTED:{" "}
                </span>
                <span style={{ fontSize:12, color:"#94a3b8" }}>
                  {thesisAlerts.map(s=>s.ticker).join(", ")} — Review investment case
                </span>
              </div>
              <button onClick={getPortfolioBriefing} style={{
                background:"#f97316", border:"none", borderRadius:6,
                padding:"6px 14px", color:"#fff", fontWeight:800,
                fontSize:11, cursor:"pointer" }}>Get AI Briefing</button>
            </div>
          )}

          {/* Quick stats strip */}
          <div style={{ display:"flex", gap:8, overflowX:"auto",
            paddingBottom:8, marginBottom:12 }}>
            {stockSentiments.slice(0,6).map(s => (
              <div key={s.ticker} onClick={()=>{setSelected(s);setTab("stocks");}}
                style={{ flexShrink:0, background:"#080c18",
                  border:`1px solid ${s.color}33`, borderRadius:8,
                  padding:"8px 12px", cursor:"pointer", minWidth:110 }}>
                <div style={{ fontSize:11, fontWeight:800, color:"#f1f5f9" }}>
                  {s.ticker}
                  {s.thesisRisk && <span style={{ color:"#f97316", marginLeft:4 }}>⚠️</span>}
                </div>
                <div style={{ fontSize:18, fontWeight:900, color:s.color,
                  lineHeight:1.2 }}>{s.score}</div>
                <div style={{ fontSize:9, color:s.color, fontWeight:700 }}>{s.label}</div>
              </div>
            ))}
          </div>

          {/* Tabs */}
          <div style={{ display:"flex", gap:2 }}>
            {TABS.map(t => (
              <button key={t} onClick={()=>setTab(t)} style={{
                padding:"10px 18px", borderRadius:"8px 8px 0 0",
                border:"none", cursor:"pointer", fontWeight:700,
                fontSize:11, letterSpacing:0.3, textTransform:"capitalize",
                background: tab===t ? "#080c18" : "transparent",
                color: tab===t ? "#60a5fa" : "#0f1d40",
                borderBottom: tab===t ? "2px solid #3b82f6" : "2px solid transparent",
                transition:"all 0.2s" }}>
                {t}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* ── BODY ── */}
      <div style={{ maxWidth:1100, margin:"0 auto", padding:"20px 16px" }}>

        {/* ══ FEED TAB ══ */}
        {tab==="feed" && (
          <div>
            {/* Filters */}
            <div style={{ display:"flex", gap:10, marginBottom:16,
              flexWrap:"wrap", alignItems:"center" }}>
              <div style={{ display:"flex", gap:4, flexWrap:"wrap" }}>
                {["All","POSITIVE","NEGATIVE","NEUTRAL","MIXED"].map(f=>(
                  <button key={f} onClick={()=>setSentFilter(f)} style={{
                    padding:"5px 12px", borderRadius:6,
                    border:`1px solid ${sentFilter===f?SENT_CONFIG[f]?.color||"#3b82f6":"#0f1530"}`,
                    background: sentFilter===f?SENT_CONFIG[f]?.bg||"#0d1f3c":"transparent",
                    color: sentFilter===f?SENT_CONFIG[f]?.color||"#60a5fa":"#334155",
                    fontSize:11, fontWeight:700, cursor:"pointer" }}>
                    {f}
                  </button>
                ))}
              </div>
              <select value={catFilter} onChange={e=>setCatFilter(e.target.value)}
                style={{ background:"#080c18", border:"1px solid #0f1530",
                  borderRadius:6, padding:"5px 12px", color:"#475569",
                  fontSize:11, fontWeight:700, outline:"none" }}>
                {CATEGORIES.map(c=><option key={c} value={c}>{c}</option>)}
              </select>
              <div style={{ marginLeft:"auto", fontSize:11, color:"#0f1d40" }}>
                {filteredArticles.length} articles
              </div>
            </div>

            {/* Articles */}
            {filteredArticles.length === 0 ? (
              <div style={{ textAlign:"center", padding:"60px 0", color:"#0f1d40" }}>
                No articles match these filters.
              </div>
            ) : (
              filteredArticles.map(a => (
                <div key={a.id}>
                  <div style={{ fontSize:9, color:"#0f1530", fontWeight:700,
                    letterSpacing:1, marginBottom:4 }}>
                    {a.ticker} — {a.stockName}
                  </div>
                  <NewsCard article={a} ticker={a.ticker} onAI={analyseArticle} />
                </div>
              ))
            )}
          </div>
        )}

        {/* ══ SENTIMENT TAB ══ */}
        {tab==="sentiment" && (
          <div>
            {/* Trend chart */}
            <div style={{ background:"#080c18", border:"1px solid #0f1530",
              borderRadius:14, padding:16, marginBottom:16 }}>
              <div style={{ fontSize:10, color:"#0f1d40", fontWeight:800,
                letterSpacing:2, marginBottom:10 }}>PORTFOLIO SENTIMENT TREND — 7 DAYS</div>
              <ResponsiveContainer width="100%" height={180}>
                <AreaChart data={trendData} margin={{left:0,right:10,top:4,bottom:0}}>
                  <CartesianGrid strokeDasharray="2 4" stroke="#0f1530" />
                  <XAxis dataKey="day" tick={{fill:"#1e3a5f",fontSize:10}} tickLine={false} />
                  <YAxis domain={[0,100]} tick={{fill:"#0f1d40",fontSize:9}}
                    tickLine={false} width={30} />
                  <Tooltip contentStyle={{background:"#080c18",border:"1px solid #0f1530",
                    borderRadius:8,fontSize:11}}
                    formatter={v=>[`${v} — ${sentimentLabel(v)}`,"Sentiment"]} />
                  <ReferenceLine y={50} stroke="#334155" strokeDasharray="4 3"
                    label={{value:"Neutral",fill:"#334155",fontSize:9}} />
                  <Area type="monotone" dataKey="score" stroke="#3b82f6"
                    fill="#3b82f633" strokeWidth={2} dot={{fill:"#3b82f6",r:3}} />
                </AreaChart>
              </ResponsiveContainer>
            </div>

            {/* Sentiment bar chart per stock */}
            <div style={{ background:"#080c18", border:"1px solid #0f1530",
              borderRadius:14, padding:16, marginBottom:16 }}>
              <div style={{ fontSize:10, color:"#0f1d40", fontWeight:800,
                letterSpacing:2, marginBottom:12 }}>SENTIMENT SCORE BY STOCK</div>
              <ResponsiveContainer width="100%" height={220}>
                <BarChart data={stockSentiments.sort((a,b)=>b.score-a.score)}
                  margin={{left:0,right:10,top:4,bottom:20}}>
                  <CartesianGrid strokeDasharray="2 4" stroke="#0f1530" />
                  <XAxis dataKey="ticker" tick={{fill:"#334155",fontSize:11}} tickLine={false} />
                  <YAxis domain={[0,100]} tick={{fill:"#0f1d40",fontSize:9}}
                    tickLine={false} width={30} />
                  <Tooltip contentStyle={{background:"#080c18",border:"1px solid #0f1530",
                    borderRadius:8,fontSize:11}}
                    formatter={(v,n,p)=>[`${v} — ${p.payload.label}`,p.payload.ticker]} />
                  <ReferenceLine y={50} stroke="#334155" strokeDasharray="4 3" />
                  <Bar dataKey="score" radius={[4,4,0,0]}>
                    {stockSentiments.sort((a,b)=>b.score-a.score).map((s,i)=>(
                      <Cell key={i} fill={s.color} opacity={0.85} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>

            {/* Sentiment cards grid */}
            <div style={{ display:"grid",
              gridTemplateColumns:"repeat(auto-fill,minmax(240px,1fr))", gap:10 }}>
              {stockSentiments.map(s=>(
                <div key={s.ticker}
                  onClick={()=>{setSelected(s);setTab("stocks");}}
                  style={{ background:"#080c18", border:`1px solid ${s.color}22`,
                    borderRadius:12, padding:16, cursor:"pointer" }}>
                  <div style={{ display:"flex", justifyContent:"space-between",
                    marginBottom:10 }}>
                    <div>
                      <div style={{ fontWeight:900, fontSize:15, color:"#f1f5f9" }}>
                        {s.ticker}
                        {s.thesisRisk&&<span style={{ color:"#f97316",marginLeft:6 }}>⚠️</span>}
                      </div>
                      <div style={{ fontSize:11, color:"#475569" }}>{s.name}</div>
                    </div>
                    <SentimentGauge score={s.score} size={60} />
                  </div>
                  <div style={{ display:"flex", gap:8, marginBottom:8 }}>
                    <span style={{ fontSize:10, color:"#22c55e",
                      background:"#052e16", padding:"2px 8px", borderRadius:4 }}>
                      ▲ {s.positives} positive
                    </span>
                    <span style={{ fontSize:10, color:"#ef4444",
                      background:"#1c0505", padding:"2px 8px", borderRadius:4 }}>
                      ▼ {s.negatives} negative
                    </span>
                  </div>
                  <div style={{ fontSize:11, fontWeight:700, color:s.color }}>
                    {s.label}
                  </div>
                  {s.thesisRisk && (
                    <div style={{ marginTop:6, fontSize:10, color:"#f97316",
                      background:"#1c0a00", borderRadius:4, padding:"4px 8px" }}>
                      ⚠️ Thesis signal detected — review needed
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ══ STOCKS TAB ══ */}
        {tab==="stocks" && (
          <div>
            {/* Watchlist manager */}
            <div style={{ background:"#080c18", border:"1px solid #0f1530",
              borderRadius:12, padding:16, marginBottom:16 }}>
              <div style={{ fontSize:10, color:"#0f1d40", fontWeight:800,
                letterSpacing:2, marginBottom:10 }}>WATCHLIST</div>
              <div style={{ display:"flex", gap:8, marginBottom:12 }}>
                <input value={newTicker}
                  onChange={e=>setNewTicker(e.target.value.toUpperCase())}
                  onKeyDown={e=>e.key==="Enter"&&addToWatchlist()}
                  placeholder="Add ticker e.g. TSLA, 9988"
                  style={{ flex:1, background:"#05080d", border:"1px solid #0f1530",
                    borderRadius:8, padding:"8px 14px", color:"#e2e8f0",
                    fontSize:13, outline:"none" }} />
                <button onClick={addToWatchlist} style={{
                  background:"#1e3a5f", border:"none", borderRadius:8,
                  padding:"0 18px", color:"#60a5fa",
                  fontWeight:800, cursor:"pointer" }}>Add</button>
              </div>
              <div style={{ display:"flex", gap:6, flexWrap:"wrap" }}>
                {watchlist.map(s=>(
                  <div key={s.ticker} style={{ background:"#0d1f3c",
                    border:"1px solid #1e3a5f", borderRadius:6,
                    padding:"4px 12px", display:"flex",
                    alignItems:"center", gap:8 }}>
                    <span style={{ fontSize:12, fontWeight:700,
                      color:"#60a5fa" }}>{s.ticker}</span>
                    <button onClick={()=>removeFromWatchlist(s.ticker)} style={{
                      background:"none", border:"none", color:"#1e3a5f",
                      cursor:"pointer", fontSize:14, lineHeight:1, padding:0 }}>×</button>
                  </div>
                ))}
              </div>
            </div>

            {/* Stock detail */}
            {selected ? (
              <div>
                <div style={{ background:"#080c18",
                  border:`1px solid ${selected.color}33`,
                  borderRadius:14, padding:20, marginBottom:16 }}>
                  <div style={{ display:"flex", gap:20,
                    alignItems:"flex-start", flexWrap:"wrap", marginBottom:16 }}>
                    <div style={{ flex:1 }}>
                      <div style={{ fontSize:26, fontWeight:900, color:"#f8fafc",
                        marginBottom:4 }}>
                        {selected.ticker}
                        {selected.thesisRisk&&<span style={{ color:"#f97316",
                          fontSize:16, marginLeft:8 }}>⚠️ Thesis Alert</span>}
                      </div>
                      <div style={{ fontSize:13, color:"#64748b",
                        marginBottom:8 }}>{selected.name} · {selected.sector}</div>
                      <div style={{ fontSize:11, color:"#334155",
                        background:"#05080d", borderRadius:8, padding:"8px 12px",
                        lineHeight:1.7 }}>
                        <span style={{ color:"#0f1d40", fontWeight:700 }}>Investment Thesis: </span>
                        {selected.thesis}
                      </div>
                    </div>
                    <div style={{ textAlign:"center" }}>
                      <SentimentGauge score={selected.score} size={100} />
                      <div style={{ fontSize:13, fontWeight:800,
                        color:selected.color }}>{selected.label}</div>
                    </div>
                  </div>

                  <div style={{ display:"flex", gap:10 }}>
                    <div style={{ flex:1, background:"#052e16",
                      borderRadius:8, padding:"8px 14px", textAlign:"center" }}>
                      <div style={{ fontSize:9, color:"#14532d",
                        fontWeight:700 }}>POSITIVE</div>
                      <div style={{ fontSize:22, fontWeight:900,
                        color:"#22c55e" }}>{selected.positives}</div>
                    </div>
                    <div style={{ flex:1, background:"#1c0505",
                      borderRadius:8, padding:"8px 14px", textAlign:"center" }}>
                      <div style={{ fontSize:9, color:"#7f1d1d",
                        fontWeight:700 }}>NEGATIVE</div>
                      <div style={{ fontSize:22, fontWeight:900,
                        color:"#ef4444" }}>{selected.negatives}</div>
                    </div>
                    <div style={{ flex:1, background:"#080c18",
                      borderRadius:8, padding:"8px 14px", textAlign:"center" }}>
                      <div style={{ fontSize:9, color:"#0f1d40",
                        fontWeight:700 }}>TOTAL</div>
                      <div style={{ fontSize:22, fontWeight:900,
                        color:"#94a3b8" }}>{selected.articles.length}</div>
                    </div>
                  </div>
                </div>

                {/* Articles for selected stock */}
                <div style={{ fontSize:10, color:"#0f1d40", fontWeight:800,
                  letterSpacing:2, marginBottom:12 }}>
                  RECENT ARTICLES — {selected.ticker}
                </div>
                {(NEWS_DB[selected.ticker]||[]).map(a=>(
                  <NewsCard key={a.id} article={a} ticker={selected.ticker}
                    onAI={analyseArticle} />
                ))}
              </div>
            ) : (
              <div style={{ textAlign:"center", padding:"60px 20px", color:"#0f1d40" }}>
                <div style={{ fontSize:40, marginBottom:12 }}>📰</div>
                <div style={{ fontSize:13 }}>
                  Click any stock card in the Sentiment tab to view detailed news.
                </div>
              </div>
            )}
          </div>
        )}

        {/* ══ AI TAB ══ */}
        {tab==="ai" && (
          <div>
            <div style={{ background:"#080c18", border:"1px solid #0f1530",
              borderRadius:14, padding:24, marginBottom:14 }}>
              <div style={{ display:"flex", justifyContent:"space-between",
                alignItems:"flex-start", flexWrap:"wrap", gap:12, marginBottom:20 }}>
                <div>
                  <div style={{ fontSize:11, fontWeight:800, color:"#3b82f6",
                    letterSpacing:2 }}>AI NEWS ANALYST</div>
                  <div style={{ fontSize:13, color:"#0f1d40", marginTop:3 }}>
                    {aiContext ? `Analysing: ${aiContext.ticker} — ${aiContext.article.headline.slice(0,60)}…`
                      : "Portfolio morning briefing"}
                  </div>
                </div>
                <button onClick={getPortfolioBriefing} disabled={aiLoading} style={{
                  background:"linear-gradient(135deg,#1d4ed8,#3b82f6)", color:"#fff",
                  border:"none", borderRadius:10, padding:"12px 24px",
                  fontWeight:800, fontSize:13, cursor:"pointer",
                  opacity:aiLoading?0.7:1 }}>
                  {aiLoading ? "Analysing…" : "Morning Briefing"}
                </button>
              </div>

              {/* Article context */}
              {aiContext && (
                <div style={{ background:SENT_CONFIG[aiContext.article.sentiment]?.bg||"#0f172a",
                  border:`1px solid ${SENT_CONFIG[aiContext.article.sentiment]?.color||"#334155"}33`,
                  borderRadius:10, padding:14, marginBottom:16 }}>
                  <div style={{ fontSize:10, color:"#334155",
                    fontWeight:700, marginBottom:4 }}>ANALYSING ARTICLE</div>
                  <div style={{ fontSize:13, fontWeight:700,
                    color:"#f1f5f9", lineHeight:1.5 }}>
                    {aiContext.article.headline}
                  </div>
                  <div style={{ display:"flex", gap:12, marginTop:8, fontSize:11 }}>
                    <span style={{ color:"#475569" }}>{aiContext.article.source}</span>
                    <span style={{ color:SENT_CONFIG[aiContext.article.sentiment]?.color,
                      fontWeight:700 }}>{aiContext.article.sentiment}</span>
                    <span style={{ color:IMPACT_COLOR[aiContext.article.impact] }}>
                      {aiContext.article.impact} IMPACT
                    </span>
                  </div>
                </div>
              )}

              {aiText ? (
                <div style={{ borderLeft:"3px solid #3b82f6", paddingLeft:20 }}>
                  <div style={{ fontSize:13, color:"#cbd5e1",
                    lineHeight:2, whiteSpace:"pre-wrap" }}>{aiText}</div>
                </div>
              ) : (
                <div style={{ textAlign:"center", padding:"40px 0", color:"#0f1d40" }}>
                  <div style={{ fontSize:40, marginBottom:12 }}>📡</div>
                  <div style={{ fontSize:13 }}>
                    {aiLoading ? "Scanning news and generating analysis…"
                      : "Click any article's 'AI →' button for instant analysis, or 'Morning Briefing' for full portfolio news review."}
                  </div>
                </div>
              )}
            </div>

            {/* Quick article buttons */}
            {!aiContext && (
              <div style={{ background:"#080c18", border:"1px solid #0f1530",
                borderRadius:14, padding:16 }}>
                <div style={{ fontSize:10, color:"#0f1d40", fontWeight:800,
                  letterSpacing:2, marginBottom:12 }}>QUICK ANALYSE — HIGH IMPACT ARTICLES</div>
                <div style={{ display:"flex", flexDirection:"column", gap:8 }}>
                  {allArticles.filter(a=>a.impact==="HIGH").slice(0,8).map(a=>{
                    const sc = SENT_CONFIG[a.sentiment]||SENT_CONFIG.NEUTRAL;
                    return (
                      <div key={a.id} onClick={()=>analyseArticle(a,a.ticker)}
                        style={{ background:sc.bg, border:`1px solid ${sc.color}22`,
                          borderRadius:10, padding:"10px 14px", cursor:"pointer",
                          display:"flex", gap:12, alignItems:"center" }}>
                        <span style={{ fontSize:10, fontWeight:800,
                          color:sc.color, minWidth:55 }}>{a.ticker}</span>
                        <span style={{ fontSize:12, color:"#94a3b8",
                          flex:1 }}>{a.headline.slice(0,80)}…</span>
                        <span style={{ fontSize:9, color:sc.color,
                          fontWeight:700 }}>{sc.icon} {sc.label}</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      <style>{`
        * { box-sizing:border-box }
        ::-webkit-scrollbar { width:4px; height:4px }
        ::-webkit-scrollbar-track { background:#05080d }
        ::-webkit-scrollbar-thumb { background:#0f1530; border-radius:2px }
        input::placeholder { color:#0f1d40 }
        select option { background:#080c18 }
      `}</style>
    </div>
  );
}
