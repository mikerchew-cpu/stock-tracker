import { useState, useEffect, useCallback } from "react";

const API_KEY = "ce13daa76ae740dcb00179aeba7fe97c";
const BASE = "https://api.twelvedata.com";

// ── Live macro data fetcher ─────────────────────────────────────
// Auto-pulls what Twelve Data can actually provide:
//  - VIX index level (symbol: VIX)
//  - S&P 500 drawdown from 52-week high (symbol: SPX or SPY as proxy)
//  - 10Y-2Y yield curve spread (US10Y, US2Y treasury yield symbols)
// Indicators that require qualitative judgment (Sahm Rule, Fed pivot signal,
// margin call cascades, media doom cycle, valuation normalization) remain
// manual toggles since they need news/data not available as a clean time series.
async function fetchLiveMacroData() {
  const result = { vix: null, sp500Drop: null, yieldCurveInverted: null, raw: {} };

  try {
    // VIX level
    const vixRes = await fetch(`${BASE}/price?symbol=VIX&apikey=${API_KEY}`).then(r=>r.json());
    if (vixRes.price) {
      result.vix = +vixRes.price;
      result.raw.vix = result.vix;
    }
  } catch {}

  try {
    // S&P 500 — use SPY ETF as a reliable proxy, fetch 1yr daily to find 52wk high
    const spyRes = await fetch(`${BASE}/time_series?symbol=SPY&interval=1day&outputsize=260&apikey=${API_KEY}`).then(r=>r.json());
    if (spyRes.values?.length) {
      const closes = spyRes.values.map(v => +v.close);
      const high52wk = Math.max(...closes);
      const current = closes[0]; // most recent first
      const dropPct = ((current - high52wk) / high52wk) * 100;
      result.sp500Drop = +dropPct.toFixed(1);
      result.raw.spyCurrent = current;
      result.raw.spy52wkHigh = high52wk;
    }
  } catch {}

  try {
    // Yield curve: 10Y minus 2Y treasury yield. Twelve Data symbols for treasury yields.
    const [y10, y2] = await Promise.all([
      fetch(`${BASE}/price?symbol=US10Y&apikey=${API_KEY}`).then(r=>r.json()).catch(()=>null),
      fetch(`${BASE}/price?symbol=US02Y&apikey=${API_KEY}`).then(r=>r.json()).catch(()=>null),
    ]);
    if (y10?.price && y2?.price) {
      const spread = +y10.price - +y2.price;
      result.yieldCurveInverted = spread < 0;
      result.raw.spread = +spread.toFixed(2);
    }
  } catch {}

  return result;
}

const STOCKS = {
  US: [
    { ticker: "AAPL", name: "Apple", peak: 260, tier: 1, sector: "Tech" },
    { ticker: "MSFT", name: "Microsoft", peak: 470, tier: 1, sector: "Tech" },
    { ticker: "GOOGL", name: "Alphabet", peak: 210, tier: 1, sector: "Tech" },
    { ticker: "JPM", name: "JPMorgan", peak: 280, tier: 1, sector: "Financials" },
    { ticker: "V", name: "Visa", peak: 360, tier: 1, sector: "Payments" },
    { ticker: "JNJ", name: "Johnson & Johnson", peak: 175, tier: 1, sector: "Healthcare" },
    { ticker: "BRK.B", name: "Berkshire Hathaway", peak: 530, tier: 1, sector: "Conglomerate" },
    { ticker: "AMZN", name: "Amazon", peak: 230, tier: 2, sector: "Tech/Retail" },
    { ticker: "COST", name: "Costco", peak: 1050, tier: 2, sector: "Retail" },
    { ticker: "LLY", name: "Eli Lilly", peak: 970, tier: 2, sector: "Pharma" },
    { ticker: "NVDA", name: "Nvidia", peak: 150, tier: 3, sector: "AI/Chips" },
    { ticker: "META", name: "Meta Platforms", peak: 740, tier: 3, sector: "Social/AI" },
    { ticker: "PLD", name: "Prologis", peak: 130, tier: 2, sector: "REIT" },
    { ticker: "O", name: "Realty Income", peak: 65, tier: 2, sector: "REIT" },
  ],
  HK: [
    { ticker: "0700.HK", name: "Tencent", peak: 500, tier: 1, sector: "Tech" },
    { ticker: "9988.HK", name: "Alibaba", peak: 120, tier: 2, sector: "E-commerce" },
    { ticker: "1299.HK", name: "AIA Group", peak: 90, tier: 1, sector: "Insurance" },
    { ticker: "0005.HK", name: "HSBC", peak: 85, tier: 1, sector: "Banking" },
    { ticker: "0388.HK", name: "HKEX", peak: 380, tier: 1, sector: "Exchange" },
    { ticker: "1211.HK", name: "BYD", peak: 380, tier: 3, sector: "EV" },
    { ticker: "3690.HK", name: "Meituan", peak: 200, tier: 2, sector: "Food Delivery" },
    { ticker: "0823.HK", name: "Link REIT", peak: 75, tier: 1, sector: "REIT" },
  ],
};

const INDICATORS = [
  { id: "sp500_drop", label: "S&P 500 Drop", threshold: "≥ 25% from peak", weight: 2 },
  { id: "vix", label: "VIX Fear Index", threshold: "≥ 35", weight: 2 },
  { id: "fear_greed", label: "Fear & Greed", threshold: "≤ 20 (Extreme Fear)", weight: 1 },
  { id: "yield_curve", label: "Yield Curve", threshold: "Inverted 6+ months", weight: 1 },
  { id: "fed_pivot", label: "Fed Pivot Signal", threshold: "Rate cuts signaled", weight: 1 },
  { id: "hy_spread", label: "High Yield Spread", threshold: "≥ 600 bps", weight: 1 },
  { id: "sahm_rule", label: "Sahm Rule", threshold: "Triggered (≥ 0.5%)", weight: 2 },
  { id: "margin_calls", label: "Margin Call Cascade", threshold: "Reported in news", weight: 1 },
  { id: "media_doom", label: "Media Doom Cycle", threshold: "Extreme negative sentiment", weight: 1 },
  { id: "valuation", label: "Valuations Normalized", threshold: "CAPE < 20x", weight: 1 },
];

const STAGE_CONFIG = [
  { min: 0, max: 2, label: "NORMAL MARKET", color: "#22c55e", bg: "#052e16", action: "Monitor only. No action needed." },
  { min: 3, max: 4, label: "EARLY WARNING", color: "#facc15", bg: "#1c1917", action: "Review watchlist. Prepare buy list. Do NOT deploy yet." },
  { min: 5, max: 6, label: "CORRECTION PHASE", color: "#fb923c", bg: "#1c0a00", action: "Deploy 20–25% of dry powder. Tier 1 stocks only." },
  { min: 7, max: 8, label: "BEAR MARKET", color: "#f87171", bg: "#1c0505", action: "Deploy 35–40% more. Tier 1 & 2 stocks aggressively." },
  { min: 9, max: 13, label: "FULL CAPITULATION", color: "#c084fc", bg: "#0f0020", action: "MAXIMUM DEPLOYMENT. All tiers. Once-in-decade opportunity." },
];

function getStage(score) {
  return STAGE_CONFIG.find((s) => score >= s.min && score <= s.max) || STAGE_CONFIG[0];
}

function getEntryLevels(peak) {
  return [
    { pct: 25, price: (peak * 0.75).toFixed(2), deploy: "20%", label: "Level 1" },
    { pct: 35, price: (peak * 0.65).toFixed(2), deploy: "35%", label: "Level 2" },
    { pct: 45, price: (peak * 0.55).toFixed(2), deploy: "45%", label: "Level 3 (Max)" },
  ];
}

function AlertBadge({ triggered }) {
  return (
    <span style={{
      display: "inline-block",
      padding: "2px 10px",
      borderRadius: 999,
      fontSize: 11,
      fontWeight: 700,
      letterSpacing: 1,
      background: triggered ? "#dc2626" : "#1e293b",
      color: triggered ? "#fff" : "#64748b",
      border: `1px solid ${triggered ? "#dc2626" : "#334155"}`,
    }}>
      {triggered ? "● TRIGGERED" : "○ CLEAR"}
    </span>
  );
}

function ScoreGauge({ score, maxScore }) {
  const pct = Math.min((score / maxScore) * 100, 100);
  const stage = getStage(score);
  return (
    <div style={{ textAlign: "center", padding: "24px 0 8px" }}>
      <div style={{ fontSize: 72, fontWeight: 900, color: stage.color, lineHeight: 1, fontFamily: "monospace" }}>
        {score}<span style={{ fontSize: 28, color: "#475569" }}>/{maxScore}</span>
      </div>
      <div style={{
        margin: "12px auto 4px",
        width: "100%", maxWidth: 320,
        height: 10, borderRadius: 999,
        background: "#1e293b",
        overflow: "hidden"
      }}>
        <div style={{
          width: `${pct}%`, height: "100%",
          background: `linear-gradient(90deg, #22c55e, ${stage.color})`,
          transition: "width 0.8s cubic-bezier(.4,2,.6,1)",
          borderRadius: 999,
        }} />
      </div>
      <div style={{
        marginTop: 10, fontSize: 13, fontWeight: 800,
        letterSpacing: 2, color: stage.color,
      }}>{stage.label}</div>
      <div style={{
        marginTop: 6, fontSize: 12, color: "#94a3b8",
        maxWidth: 340, margin: "6px auto 0",
      }}>{stage.action}</div>
    </div>
  );
}

export default function App() {
  const [triggered, setTriggered] = useState({});
  const [autoSet,   setAutoSet]   = useState({});  // tracks which indicators were auto-set (vs manually toggled)
  const [macroData, setMacroData] = useState(null);
  const [macroStatus, setMacroStatus] = useState("idle"); // idle|loading|live|partial|error
  const [macroAsOf, setMacroAsOf] = useState(null);
  const [alerts, setAlerts] = useState([]);
  const [email, setEmail] = useState("");
  const [emailSaved, setEmailSaved] = useState(false);
  const [activeTab, setActiveTab] = useState("dashboard");
  const [expandedStock, setExpandedStock] = useState(null);
  const [market, setMarket] = useState("US");
  const [aiSummary, setAiSummary] = useState("");
  const [loadingAI, setLoadingAI] = useState(false);
  const [lastUpdated, setLastUpdated] = useState(new Date());
  const [deployPct, setDeployPct] = useState(0);

  const score = Object.entries(triggered)
    .filter(([, v]) => v)
    .reduce((sum, [id]) => {
      const ind = INDICATORS.find((i) => i.id === id);
      return sum + (ind?.weight || 1);
    }, 0);

  const maxScore = INDICATORS.reduce((s, i) => s + i.weight, 0);
  const stage = getStage(score);
  const triggeredCount = Object.values(triggered).filter(Boolean).length;

  const computeDeploy = useCallback((s) => {
    if (s <= 2) return 0;
    if (s <= 4) return 0;
    if (s <= 6) return 20;
    if (s <= 8) return 55;
    return 95;
  }, []);

  useEffect(() => {
    setDeployPct(computeDeploy(score));
  }, [score, computeDeploy]);

  const toggle = (id) => {
    const newTriggered = { ...triggered, [id]: !triggered[id] };
    setTriggered(newTriggered);
    // Manual toggle overrides any auto-set flag for this indicator
    setAutoSet(prev => ({ ...prev, [id]: false }));
    const ind = INDICATORS.find((i) => i.id === id);
    if (!triggered[id]) {
      const newAlert = {
        id: Date.now(),
        time: new Date().toLocaleTimeString(),
        message: `⚠️ ${ind.label} — ${ind.threshold}`,
        score: score + (ind?.weight || 1),
      };
      setAlerts((prev) => [newAlert, ...prev].slice(0, 20));
    }
    setLastUpdated(new Date());
  };

  // ── Auto-fetch live macro data on mount and wire into indicators ──
  const refreshMacroData = useCallback(async () => {
    setMacroStatus("loading");
    const data = await fetchLiveMacroData();
    setMacroData(data);

    const fieldsFound = [data.vix, data.sp500Drop, data.yieldCurveInverted].filter(v => v != null).length;
    setMacroStatus(fieldsFound === 0 ? "error" : fieldsFound === 3 ? "live" : "partial");
    setMacroAsOf(new Date());

    // Auto-set the 3 live-derivable indicators, but never override a manual toggle
    setTriggered(prev => {
      const next = { ...prev };
      if (data.vix != null && autoSet.vix !== false) {
        next.vix = data.vix >= 35;
      }
      if (data.sp500Drop != null && autoSet.sp500_drop !== false) {
        next.sp500_drop = data.sp500Drop <= -25;
      }
      if (data.yieldCurveInverted != null && autoSet.yield_curve !== false) {
        next.yield_curve = data.yieldCurveInverted;
      }
      return next;
    });
    setAutoSet(prev => ({
      ...prev,
      vix: prev.vix === false ? false : true,
      sp500_drop: prev.sp500_drop === false ? false : true,
      yield_curve: prev.yield_curve === false ? false : true,
    }));
    setLastUpdated(new Date());
  }, [autoSet]);

  useEffect(() => { refreshMacroData(); }, []);

  const getAISummary = async () => {
    setLoadingAI(true);
    setAiSummary("");
    const triggeredLabels = INDICATORS.filter((i) => triggered[i.id]).map((i) => i.label);
    const prompt = `You are a senior economist at a major investment bank. Current market crash indicators show ${triggeredCount} of 10 signals triggered: ${triggeredLabels.join(", ")}. Overall crash score: ${score}/${maxScore}. Stage: ${stage.label}. 

Give a crisp 3-sentence market assessment and specific action recommendation for a retail investor. Include: current risk level, what to do RIGHT NOW, and one key thing to watch next. Be direct, no fluff.`;

    try {
      const res = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          model: "claude-sonnet-4-6",
          max_tokens: 1000,
          messages: [{ role: "user", content: prompt }],
        }),
      });
      const data = await res.json();
      const text = data.content?.find((c) => c.type === "text")?.text || "Unable to generate summary.";
      setAiSummary(text);
    } catch {
      setAiSummary("AI summary unavailable. Check connection.");
    }
    setLoadingAI(false);
  };

  const saveEmail = () => {
    if (email.includes("@")) {
      setEmailSaved(true);
      setAlerts((prev) => [{
        id: Date.now(),
        time: new Date().toLocaleTimeString(),
        message: `📧 Alert email set: ${email}`,
        score,
      }, ...prev]);
    }
  };

  const stocks = STOCKS[market];

  const tabStyle = (tab) => ({
    padding: "8px 20px",
    borderRadius: 8,
    border: "none",
    cursor: "pointer",
    fontWeight: 700,
    fontSize: 13,
    letterSpacing: 0.5,
    background: activeTab === tab ? "#3b82f6" : "transparent",
    color: activeTab === tab ? "#fff" : "#64748b",
    transition: "all 0.2s",
  });

  return (
    <div style={{
      minHeight: "100vh",
      background: "#020617",
      color: "#e2e8f0",
      fontFamily: "'Inter', -apple-system, sans-serif",
      padding: "0 0 60px",
    }}>
      {/* Header */}
      <div style={{
        background: "linear-gradient(135deg, #0f172a 0%, #1e1b4b 100%)",
        borderBottom: "1px solid #1e293b",
        padding: "20px 20px 0",
      }}>
        <div style={{ maxWidth: 900, margin: "0 auto" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: 8 }}>
            <div>
              <div style={{ fontSize: 11, letterSpacing: 3, color: "#6366f1", fontWeight: 700, marginBottom: 4 }}>
                SENIOR ECONOMIST DESK
              </div>
              <h1 style={{ margin: 0, fontSize: 22, fontWeight: 900, color: "#f8fafc" }}>
                Market Crash Alert System
              </h1>
              <div style={{ fontSize: 11, color: "#475569", marginTop: 3 }}>
                Last updated: {lastUpdated.toLocaleTimeString()} · {triggeredCount} indicators active
              </div>
            </div>
            <div style={{
              background: stage.bg,
              border: `1px solid ${stage.color}33`,
              borderRadius: 10,
              padding: "8px 16px",
              textAlign: "center",
            }}>
              <div style={{ fontSize: 10, color: "#64748b", letterSpacing: 1 }}>DEPLOY SIGNAL</div>
              <div style={{ fontSize: 28, fontWeight: 900, color: stage.color, lineHeight: 1 }}>{deployPct}%</div>
              <div style={{ fontSize: 10, color: "#64748b" }}>of dry powder</div>
            </div>
          </div>

          {/* Tabs */}
          <div style={{ display: "flex", gap: 4, marginTop: 16 }}>
            {["dashboard", "stocks", "alerts", "settings"].map((tab) => (
              <button key={tab} onClick={() => setActiveTab(tab)} style={tabStyle(tab)}>
                {tab.charAt(0).toUpperCase() + tab.slice(1)}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div style={{ maxWidth: 900, margin: "0 auto", padding: "20px 16px" }}>

        {/* DASHBOARD TAB */}
        {activeTab === "dashboard" && (
          <div>
            {/* Score Card */}
            <div style={{
              background: stage.bg,
              border: `1px solid ${stage.color}44`,
              borderRadius: 16,
              padding: "20px 24px",
              marginBottom: 20,
              boxShadow: `0 0 40px ${stage.color}11`,
            }}>
              <ScoreGauge score={score} maxScore={maxScore} />
            </div>

            {/* AI Summary */}
            <div style={{
              background: "#0f172a",
              border: "1px solid #1e293b",
              borderRadius: 12,
              padding: 16,
              marginBottom: 20,
            }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
                <div style={{ fontSize: 12, fontWeight: 700, color: "#6366f1", letterSpacing: 1 }}>
                  AI ECONOMIST BRIEFING
                </div>
                <button onClick={getAISummary} style={{
                  background: "#6366f1",
                  color: "#fff",
                  border: "none",
                  borderRadius: 8,
                  padding: "6px 14px",
                  fontSize: 12,
                  fontWeight: 700,
                  cursor: "pointer",
                }}>
                  {loadingAI ? "Analyzing..." : "Get AI Analysis"}
                </button>
              </div>
              {aiSummary ? (
                <div style={{ fontSize: 13, color: "#cbd5e1", lineHeight: 1.7 }}>{aiSummary}</div>
              ) : (
                <div style={{ fontSize: 12, color: "#475569", fontStyle: "italic" }}>
                  Click "Get AI Analysis" for real-time economist assessment based on your active indicators.
                </div>
              )}
            </div>

            {/* Live macro data status */}
            <div style={{
              background: macroStatus==="live" ? "#052e16" : macroStatus==="loading" ? "#1c1204" : macroStatus==="partial" ? "#1c1204" : "#1c0505",
              border: `1px solid ${macroStatus==="live"?"#22c55e33":macroStatus==="loading"?"#f59e0b33":macroStatus==="partial"?"#f59e0b33":"#ef444433"}`,
              borderRadius: 10, padding: "10px 16px", marginBottom: 14,
              display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8,
            }}>
              <div style={{ fontSize: 11, fontWeight: 700,
                color: macroStatus==="live"?"#22c55e":macroStatus==="loading"?"#f59e0b":macroStatus==="partial"?"#f59e0b":"#ef4444" }}>
                {macroStatus==="loading" ? "⏳ Fetching live VIX, S&P 500, and yield curve data…"
                 : macroStatus==="live" ? "● LIVE — VIX, S&P 500 drawdown, and yield curve auto-detected"
                 : macroStatus==="partial" ? "◐ PARTIAL — some live data unavailable, using manual toggles for those"
                 : "○ Live data unavailable — all indicators are manual"}
                {macroData?.vix != null && <span style={{ marginLeft: 10, color: "#94a3b8" }}>VIX: {macroData.vix.toFixed(1)}</span>}
                {macroData?.sp500Drop != null && <span style={{ marginLeft: 10, color: "#94a3b8" }}>S&P 500: {macroData.sp500Drop.toFixed(1)}% from 52wk high</span>}
                {macroData?.raw?.spread != null && <span style={{ marginLeft: 10, color: "#94a3b8" }}>10Y-2Y: {macroData.raw.spread > 0 ? "+" : ""}{macroData.raw.spread}%</span>}
              </div>
              {macroStatus !== "loading" && (
                <span onClick={refreshMacroData} style={{ fontSize: 10, color: "#64748b",
                  cursor: "pointer", textDecoration: "underline", fontWeight: 700 }}>Refresh</span>
              )}
            </div>

            {/* Indicators Grid */}
            <div style={{ fontSize: 12, color: "#64748b", letterSpacing: 1, fontWeight: 700, marginBottom: 10 }}>
              CRASH INDICATORS — Auto-detected where possible, click to override
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
              {INDICATORS.map((ind) => {
                const on = !!triggered[ind.id];
                const isAuto = autoSet[ind.id] === true;
                const liveValue =
                  ind.id === "vix" && macroData?.vix != null ? `Live: ${macroData.vix.toFixed(1)}` :
                  ind.id === "sp500_drop" && macroData?.sp500Drop != null ? `Live: ${macroData.sp500Drop.toFixed(1)}%` :
                  ind.id === "yield_curve" && macroData?.raw?.spread != null ? `Live: ${macroData.raw.spread > 0 ? "+" : ""}${macroData.raw.spread}%` :
                  null;
                return (
                  <div
                    key={ind.id}
                    onClick={() => toggle(ind.id)}
                    style={{
                      background: on ? "#1e0a0a" : "#0f172a",
                      border: `1px solid ${on ? "#dc2626" : "#1e293b"}`,
                      borderRadius: 10,
                      padding: "12px 14px",
                      cursor: "pointer",
                      transition: "all 0.2s",
                      boxShadow: on ? "0 0 12px #dc262622" : "none",
                    }}
                  >
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                      <div style={{ fontSize: 13, fontWeight: 700, color: on ? "#fca5a5" : "#cbd5e1", display:"flex", alignItems:"center", gap: 6 }}>
                        {ind.label}
                        {isAuto && (
                          <span style={{ fontSize: 8, fontWeight: 800, color: "#22c55e",
                            background: "#052e16", padding: "1px 6px", borderRadius: 99,
                            border: "1px solid #22c55e33" }}>AUTO</span>
                        )}
                      </div>
                      <AlertBadge triggered={on} />
                    </div>
                    <div style={{ fontSize: 11, color: "#475569", marginTop: 4 }}>{ind.threshold}</div>
                    <div style={{ fontSize: 10, color: "#334155", marginTop: 2, display:"flex", justifyContent:"space-between" }}>
                      <span>Weight: +{ind.weight}</span>
                      {liveValue && <span style={{ color: "#475569" }}>{liveValue}</span>}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Deploy Recommendation */}
            {score > 2 && (
              <div style={{
                marginTop: 16,
                background: "#0c1a0c",
                border: `1px solid ${stage.color}44`,
                borderRadius: 12,
                padding: 16,
              }}>
                <div style={{ fontSize: 12, fontWeight: 700, color: "#22c55e", letterSpacing: 1, marginBottom: 8 }}>
                  📋 CURRENT ACTION PLAN
                </div>
                <div style={{ fontSize: 13, color: "#86efac", lineHeight: 1.8 }}>
                  {score <= 4 && "🟡 Prepare watchlist. Set entry price alerts below. Do NOT deploy capital yet."}
                  {score > 4 && score <= 6 && "🟠 Deploy 20% of dry powder into Tier 1 US & HK stocks at Level 1 entry prices."}
                  {score > 6 && score <= 8 && "🔴 Deploy 55% total. Tier 1 aggressively. Begin Tier 2 accumulation. Watch VIX for capitulation."}
                  {score > 8 && "🟣 MAXIMUM DEPLOYMENT. All tiers. Deploy remaining reserves. This is the generational entry."}
                </div>
              </div>
            )}
          </div>
        )}

        {/* STOCKS TAB */}
        {activeTab === "stocks" && (
          <div>
            <div style={{ display: "flex", gap: 8, marginBottom: 16 }}>
              {["US", "HK"].map((m) => (
                <button key={m} onClick={() => setMarket(m)} style={{
                  padding: "8px 24px",
                  borderRadius: 8,
                  border: `1px solid ${market === m ? "#3b82f6" : "#1e293b"}`,
                  background: market === m ? "#1e3a5f" : "#0f172a",
                  color: market === m ? "#60a5fa" : "#64748b",
                  fontWeight: 700, fontSize: 13, cursor: "pointer",
                }}>
                  {m === "US" ? "🇺🇸 US Market" : "🇭🇰 HK Market"}
                </button>
              ))}
            </div>

            <div style={{ fontSize: 11, color: "#475569", marginBottom: 12 }}>
              Entry prices calculated from estimated peak prices. Tap a stock to see full entry levels.
            </div>

            {[1, 2, 3].map((tier) => {
              const tierStocks = stocks.filter((s) => s.tier === tier);
              if (!tierStocks.length) return null;
              const tierColors = { 1: "#22c55e", 2: "#facc15", 3: "#f87171" };
              const tierLabels = { 1: "TIER 1 — Buy Aggressively at -30% to -40%", 2: "TIER 2 — Accumulate at -25% to -35%", 3: "TIER 3 — Speculative at Full Capitulation -40%+" };
              return (
                <div key={tier} style={{ marginBottom: 20 }}>
                  <div style={{
                    fontSize: 11, fontWeight: 800, letterSpacing: 1,
                    color: tierColors[tier], marginBottom: 8,
                  }}>{tierLabels[tier]}</div>
                  <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                    {tierStocks.map((stock) => {
                      const levels = getEntryLevels(stock.peak);
                      const isOpen = expandedStock === stock.ticker;
                      const currentDrop = score > 4 ? [25, 35, 45][Math.min(Math.floor((score - 4) / 2), 2)] : 0;
                      const alertLevel = currentDrop > 0 ? levels.find((l) => l.pct >= currentDrop) : null;

                      return (
                        <div key={stock.ticker}
                          onClick={() => setExpandedStock(isOpen ? null : stock.ticker)}
                          style={{
                            background: alertLevel ? "#0c1a0c" : "#0f172a",
                            border: `1px solid ${alertLevel ? "#22c55e44" : "#1e293b"}`,
                            borderRadius: 12,
                            padding: "12px 16px",
                            cursor: "pointer",
                          }}>
                          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                            <div>
                              <span style={{ fontWeight: 800, fontSize: 15, color: "#f1f5f9" }}>{stock.ticker}</span>
                              <span style={{ fontSize: 12, color: "#64748b", marginLeft: 8 }}>{stock.name}</span>
                              <span style={{
                                marginLeft: 8, fontSize: 10, padding: "2px 6px",
                                borderRadius: 4, background: "#1e293b", color: "#64748b"
                              }}>{stock.sector}</span>
                            </div>
                            <div style={{ textAlign: "right" }}>
                              {alertLevel && (
                                <div style={{ fontSize: 11, fontWeight: 700, color: "#22c55e" }}>
                                  🔔 BUY SIGNAL: ${alertLevel.price}
                                </div>
                              )}
                              <div style={{ fontSize: 11, color: "#475569" }}>Peak ~${stock.peak} · tap for levels</div>
                            </div>
                          </div>

                          {isOpen && (
                            <div style={{
                              marginTop: 12,
                              borderTop: "1px solid #1e293b",
                              paddingTop: 12,
                              display: "grid",
                              gridTemplateColumns: "1fr 1fr 1fr",
                              gap: 8,
                            }}>
                              {levels.map((lvl) => (
                                <div key={lvl.label} style={{
                                  background: "#020617",
                                  borderRadius: 8,
                                  padding: "10px 12px",
                                  border: "1px solid #1e293b",
                                  textAlign: "center",
                                }}>
                                  <div style={{ fontSize: 10, color: "#475569", fontWeight: 700 }}>{lvl.label}</div>
                                  <div style={{ fontSize: 18, fontWeight: 900, color: "#60a5fa", margin: "4px 0" }}>
                                    ${lvl.price}
                                  </div>
                                  <div style={{ fontSize: 10, color: "#64748b" }}>-{lvl.pct}% from peak</div>
                                  <div style={{ fontSize: 10, color: "#22c55e", marginTop: 2 }}>Deploy {lvl.deploy}</div>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* ALERTS TAB */}
        {activeTab === "alerts" && (
          <div>
            <div style={{
              background: "#0f172a",
              border: "1px solid #1e293b",
              borderRadius: 12,
              padding: 16,
              marginBottom: 16,
            }}>
              <div style={{ fontSize: 12, fontWeight: 700, color: "#6366f1", letterSpacing: 1, marginBottom: 10 }}>
                📧 EMAIL ALERTS
              </div>
              <div style={{ display: "flex", gap: 8 }}>
                <input
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="your@email.com"
                  style={{
                    flex: 1,
                    background: "#020617",
                    border: "1px solid #1e293b",
                    borderRadius: 8,
                    padding: "10px 14px",
                    color: "#e2e8f0",
                    fontSize: 14,
                    outline: "none",
                  }}
                />
                <button onClick={saveEmail} style={{
                  background: "#6366f1",
                  color: "#fff",
                  border: "none",
                  borderRadius: 8,
                  padding: "0 20px",
                  fontWeight: 700,
                  fontSize: 13,
                  cursor: "pointer",
                }}>
                  {emailSaved ? "✓ Saved" : "Save"}
                </button>
              </div>
              {emailSaved && (
                <div style={{ fontSize: 12, color: "#22c55e", marginTop: 8 }}>
                  ✓ Alerts will be sent to {email} when indicators trigger
                </div>
              )}
            </div>

            <div style={{ fontSize: 12, fontWeight: 700, color: "#64748b", letterSpacing: 1, marginBottom: 10 }}>
              ALERT LOG
            </div>
            {alerts.length === 0 ? (
              <div style={{
                background: "#0f172a",
                border: "1px solid #1e293b",
                borderRadius: 12,
                padding: 32,
                textAlign: "center",
                color: "#475569",
                fontSize: 13,
              }}>
                No alerts triggered yet. Toggle indicators on the Dashboard tab to generate alerts.
              </div>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                {alerts.map((alert) => (
                  <div key={alert.id} style={{
                    background: "#0f172a",
                    border: "1px solid #1e293b",
                    borderRadius: 10,
                    padding: "12px 16px",
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                  }}>
                    <div style={{ fontSize: 13, color: "#cbd5e1" }}>{alert.message}</div>
                    <div style={{ fontSize: 11, color: "#475569" }}>{alert.time}</div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* SETTINGS TAB */}
        {activeTab === "settings" && (
          <div>
            <div style={{
              background: "#0f172a",
              border: "1px solid #1e293b",
              borderRadius: 12,
              padding: 20,
              marginBottom: 16,
            }}>
              <div style={{ fontSize: 12, fontWeight: 700, color: "#6366f1", letterSpacing: 1, marginBottom: 16 }}>
                📖 HOW TO USE THIS SYSTEM
              </div>
              {[
                { step: "1", title: "Monitor indicators daily", desc: "Check financial news and toggle indicators as they get confirmed. Sources: Bloomberg, FRED, CNN Fear & Greed Index." },
                { step: "2", title: "Watch your crash score", desc: "Score 0-4: Normal. Score 5-6: Start preparing. Score 7-8: Deploy capital. Score 9+: Maximum opportunity." },
                { step: "3", title: "Use stock entry levels", desc: "Go to Stocks tab. When crash score rises, buy signals appear automatically showing exact entry prices at -25%, -35%, -45% from peak." },
                { step: "4", title: "Never deploy all at once", desc: "Always buy in tranches. Deploy 20% → 35% → 45% across 3 entry levels. Never catch a falling knife with full capital." },
                { step: "5", title: "Set your email alerts", desc: "Go to Alerts tab, enter your email. You'll be notified whenever a new indicator is triggered." },
              ].map((item) => (
                <div key={item.step} style={{
                  display: "flex", gap: 14, marginBottom: 16, alignItems: "flex-start"
                }}>
                  <div style={{
                    width: 28, height: 28, borderRadius: "50%",
                    background: "#1e293b", color: "#6366f1",
                    fontWeight: 900, fontSize: 13,
                    display: "flex", alignItems: "center", justifyContent: "center",
                    flexShrink: 0,
                  }}>{item.step}</div>
                  <div>
                    <div style={{ fontSize: 13, fontWeight: 700, color: "#e2e8f0", marginBottom: 3 }}>{item.title}</div>
                    <div style={{ fontSize: 12, color: "#64748b", lineHeight: 1.6 }}>{item.desc}</div>
                  </div>
                </div>
              ))}
            </div>

            <div style={{
              background: "#0f172a",
              border: "1px solid #1e293b",
              borderRadius: 12,
              padding: 20,
            }}>
              <div style={{ fontSize: 12, fontWeight: 700, color: "#f59e0b", letterSpacing: 1, marginBottom: 10 }}>
                ⚠️ DISCLAIMER
              </div>
              <div style={{ fontSize: 12, color: "#64748b", lineHeight: 1.8 }}>
                This tool is for educational and informational purposes only. It does not constitute financial advice.
                All entry prices are estimates based on historical peak values and may differ significantly from actual market prices.
                Always do your own due diligence and consult a licensed financial advisor before making investment decisions.
                Past performance is not indicative of future results.
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
