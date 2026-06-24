import { useState, useEffect, useCallback, useRef } from "react";
import {
  ComposedChart, Line, Bar, XAxis, YAxis, CartesianGrid,
  Tooltip, ResponsiveContainer, ReferenceLine, Area
} from "recharts";

const API_KEY = "ce13daa76ae740dcb00179aeba7fe97c";
const BASE = "https://api.twelvedata.com";

// ── Popular stocks ──────────────────────────────────────────────
const QUICK_PICKS = {
  US: ["AAPL","MSFT","NVDA","GOOGL","AMZN","META","JPM","V","TSLA","COST","LLY","BRK/B"],
  HK: ["0700","9988","1299","0005","0388","1211","3690","0823","0941","2318"],
};

// ── TA Math helpers ─────────────────────────────────────────────
const sma = (arr, n) =>
  arr.map((_, i) => i < n - 1 ? null : arr.slice(i - n + 1, i + 1).reduce((s, v) => s + v, 0) / n);

const ema = (arr, n) => {
  const k = 2 / (n + 1), out = [];
  arr.forEach((v, i) => {
    if (i === 0) out.push(v);
    else out.push(v * k + out[i - 1] * (1 - k));
  });
  return out.map((v, i) => i < n - 1 ? null : v);
};

const rsi = (closes, period = 14) => {
  const out = Array(closes.length).fill(null);
  for (let i = period; i < closes.length; i++) {
    let gains = 0, losses = 0;
    for (let j = i - period + 1; j <= i; j++) {
      const d = closes[j] - closes[j - 1];
      if (d > 0) gains += d; else losses -= d;
    }
    const rs = losses === 0 ? 100 : gains / losses;
    out[i] = 100 - 100 / (1 + rs);
  }
  return out;
};

const macd = (closes) => {
  const e12 = ema(closes, 12), e26 = ema(closes, 26);
  const macdLine = closes.map((_, i) =>
    e12[i] != null && e26[i] != null ? e12[i] - e26[i] : null
  );
  const validMacd = macdLine.map(v => v ?? 0);
  const signalLine = ema(validMacd, 9);
  const hist = macdLine.map((v, i) =>
    v != null && signalLine[i] != null ? v - signalLine[i] : null
  );
  return { macdLine, signalLine, hist };
};

const bollinger = (closes, period = 20, mult = 2) => {
  const mid = sma(closes, period);
  return closes.map((_, i) => {
    if (mid[i] == null) return { upper: null, mid: null, lower: null };
    const slice = closes.slice(i - period + 1, i + 1);
    const mean = mid[i];
    const std = Math.sqrt(slice.reduce((s, v) => s + (v - mean) ** 2, 0) / period);
    return { upper: mid[i] + mult * std, mid: mid[i], lower: mid[i] - mult * std };
  });
};

const stochastic = (highs, lows, closes, k = 14, d = 3) => {
  const kArr = closes.map((c, i) => {
    if (i < k - 1) return null;
    const h = Math.max(...highs.slice(i - k + 1, i + 1));
    const l = Math.min(...lows.slice(i - k + 1, i + 1));
    return h === l ? 50 : ((c - l) / (h - l)) * 100;
  });
  const dArr = sma(kArr.map(v => v ?? 0), d);
  return { k: kArr, d: dArr };
};

const atr = (highs, lows, closes, period = 14) => {
  const tr = closes.map((c, i) => {
    if (i === 0) return highs[0] - lows[0];
    return Math.max(highs[i] - lows[i], Math.abs(highs[i] - closes[i - 1]), Math.abs(lows[i] - closes[i - 1]));
  });
  return sma(tr, period);
};

const obv = (closes, volumes) => {
  const out = [0];
  for (let i = 1; i < closes.length; i++) {
    const prev = out[i - 1];
    out.push(closes[i] > closes[i - 1] ? prev + volumes[i] : closes[i] < closes[i - 1] ? prev - volumes[i] : prev);
  }
  return out;
};

// ── Signal engine ───────────────────────────────────────────────
function computeSignals(data) {
  if (!data || data.length < 30) return null;
  const closes = data.map(d => d.close);
  const highs  = data.map(d => d.high);
  const lows   = data.map(d => d.low);
  const vols   = data.map(d => d.volume);
  const n = closes.length;
  const last = closes[n - 1];

  const ma20arr = sma(closes, 20), ma50arr = sma(closes, 50), ma200arr = sma(closes, 200);
  const ema9arr  = ema(closes, 9),  ema21arr = ema(closes, 21);
  const rsiArr   = rsi(closes);
  const { macdLine, signalLine, hist } = macd(closes);
  const bollArr  = bollinger(closes);
  const stochObj = stochastic(highs, lows, closes);
  const atrArr   = atr(highs, lows, closes);
  const obvArr   = obv(closes, vols);

  const ma20  = ma20arr[n-1], ma50 = ma50arr[n-1], ma200 = ma200arr[n-1];
  const rsiV  = rsiArr[n-1];
  const macdV = macdLine[n-1], sigV = signalLine[n-1], histV = hist[n-1];
  const boll  = bollArr[n-1];
  const stK   = stochObj.k[n-1], stD = stochObj.d[n-1];
  const atrV  = atrArr[n-1];
  const obvTrend = obvArr[n-1] > obvArr[n-5];

  // Golden/Death cross
  const goldenCross = ma20 != null && ma50 != null && ma20 > ma50 && ma20arr[n-2] <= ma50arr[n-2];
  const deathCross  = ma20 != null && ma50 != null && ma20 < ma50 && ma20arr[n-2] >= ma50arr[n-2];

  // Score each indicator
  const votes = [];
  const addVote = (label, signal, strength, reason) => votes.push({ label, signal, strength, reason });

  // RSI
  if (rsiV != null) {
    if (rsiV < 30)      addVote("RSI", "BUY",  3, `RSI ${rsiV.toFixed(1)} — oversold`);
    else if (rsiV < 40) addVote("RSI", "BUY",  1, `RSI ${rsiV.toFixed(1)} — approaching oversold`);
    else if (rsiV > 70) addVote("RSI", "SELL", 3, `RSI ${rsiV.toFixed(1)} — overbought`);
    else if (rsiV > 60) addVote("RSI", "SELL", 1, `RSI ${rsiV.toFixed(1)} — approaching overbought`);
    else                addVote("RSI", "NEUTRAL", 0, `RSI ${rsiV.toFixed(1)} — neutral zone`);
  }

  // MACD
  if (macdV != null && sigV != null) {
    if (macdV > sigV && hist[n-2] < 0) addVote("MACD", "BUY",  3, "MACD bullish crossover");
    else if (macdV > sigV)             addVote("MACD", "BUY",  1, "MACD above signal line");
    else if (macdV < sigV && hist[n-2] > 0) addVote("MACD", "SELL", 3, "MACD bearish crossover");
    else                               addVote("MACD", "SELL", 1, "MACD below signal line");
  }

  // MA Trend
  if (ma20 && ma50) {
    if (goldenCross)   addVote("MA Cross", "BUY",  3, "Golden Cross — MA20 crossed above MA50");
    else if (deathCross) addVote("MA Cross", "SELL", 3, "Death Cross — MA20 crossed below MA50");
    else if (ma20 > ma50) addVote("MA Trend", "BUY", 1, "Price above MA20 & MA50 — uptrend");
    else               addVote("MA Trend", "SELL", 1, "Price below MA20 & MA50 — downtrend");
  }

  // Price vs MA200
  if (ma200) {
    if (last > ma200)  addVote("MA200", "BUY",  1, `Price ${((last/ma200-1)*100).toFixed(1)}% above MA200`);
    else               addVote("MA200", "SELL", 1, `Price ${((last/ma200-1)*100).toFixed(1)}% below MA200`);
  }

  // Bollinger
  if (boll.lower && boll.upper) {
    if (last < boll.lower)     addVote("Bollinger", "BUY",  2, "Price below lower band — oversold");
    else if (last > boll.upper) addVote("Bollinger", "SELL", 2, "Price above upper band — overbought");
    else if (last < boll.mid)  addVote("Bollinger", "BUY",  1, "Price below midband");
    else                       addVote("Bollinger", "SELL", 1, "Price above midband");
  }

  // Stochastic
  if (stK != null) {
    if (stK < 20 && stD < 20)       addVote("Stochastic", "BUY",  2, `Stoch %K ${stK.toFixed(1)} — oversold`);
    else if (stK > 80 && stD > 80)  addVote("Stochastic", "SELL", 2, `Stoch %K ${stK.toFixed(1)} — overbought`);
    else if (stK > stD)             addVote("Stochastic", "BUY",  1, "Stoch %K above %D");
    else                            addVote("Stochastic", "SELL", 1, "Stoch %K below %D");
  }

  // OBV
  addVote("OBV", obvTrend ? "BUY" : "SELL", 1,
    obvTrend ? "OBV rising — buying pressure" : "OBV falling — selling pressure");

  // Tally
  let buyScore = 0, sellScore = 0;
  votes.forEach(v => {
    if (v.signal === "BUY")  buyScore  += v.strength;
    if (v.signal === "SELL") sellScore += v.strength;
  });
  const totalMax = votes.reduce((s, v) => s + v.strength, 0) || 1;
  const netScore = buyScore - sellScore;
  let overallSignal, confidence;
  if      (netScore >= 8)  { overallSignal = "STRONG BUY";  confidence = Math.min(95, 70 + netScore * 2); }
  else if (netScore >= 4)  { overallSignal = "BUY";         confidence = 55 + netScore * 2; }
  else if (netScore >= 1)  { overallSignal = "WEAK BUY";    confidence = 50 + netScore; }
  else if (netScore <= -8) { overallSignal = "STRONG SELL"; confidence = Math.min(95, 70 + Math.abs(netScore) * 2); }
  else if (netScore <= -4) { overallSignal = "SELL";        confidence = 55 + Math.abs(netScore) * 2; }
  else if (netScore <= -1) { overallSignal = "WEAK SELL";   confidence = 50 + Math.abs(netScore); }
  else                     { overallSignal = "HOLD";        confidence = 50; }

  // Entry/exit targets
  const sl  = atrV ? +(last - 2 * atrV).toFixed(4) : null;
  const tp1 = atrV ? +(last + 2 * atrV).toFixed(4) : null;
  const tp2 = atrV ? +(last + 4 * atrV).toFixed(4) : null;
  const rr  = sl && tp1 ? +((tp1 - last) / (last - sl)).toFixed(2) : null;

  // Build chart data
  const chartData = data.slice(-120).map((d, i, arr) => {
    const idx = data.length - arr.length + i;
    return {
      date: d.datetime?.slice(0, 10) || d.date,
      open: d.open, high: d.high, low: d.low, close: d.close,
      range: [d.low, d.high],  // used by candlestick Bar shape
      volume: d.volume,
      ma20:  ma20arr[idx], ma50: ma50arr[idx], ma200: ma200arr[idx],
      ema9:  ema9arr[idx], ema21: ema21arr[idx],
      rsi:   rsiArr[idx],
      macd:  macdLine[idx], signal: signalLine[idx], hist: hist[idx],
      bbUpper: bollArr[idx]?.upper, bbMid: bollArr[idx]?.mid, bbLower: bollArr[idx]?.lower,
      stochK: stochObj.k[idx], stochD: stochObj.d[idx],
      obv: obvArr[idx],
    };
  });

  return {
    overallSignal, confidence, votes, netScore, buyScore, sellScore,
    last, ma20, ma50, ma200, rsiV, macdV, sigV, histV,
    boll, stK, stD, atrV, sl, tp1, tp2, rr,
    goldenCross, deathCross, chartData,
  };
}

// ── Colour helpers ──────────────────────────────────────────────
const SIG_COLOR = { "STRONG BUY":"#22c55e","BUY":"#4ade80","WEAK BUY":"#86efac",
  "HOLD":"#94a3b8","WEAK SELL":"#fca5a5","SELL":"#f87171","STRONG SELL":"#ef4444" };
const SIG_BG    = { "STRONG BUY":"#052e16","BUY":"#052e16","WEAK BUY":"#0a1f0a",
  "HOLD":"#0f172a","WEAK SELL":"#1c0505","SELL":"#1c0505","STRONG SELL":"#2d0505" };

// ── Custom candlestick shape (used as a Bar `shape` prop) ────────
// Recharts gives us the bar's pixel x/width and the y-scale function
// isn't directly exposed, so we draw using the high/low/open/close
// values mapped through the same y-axis the Bar itself was plotted on.
// We approximate by using the bar's own y/height (mapped to the
// `range` field = [low, high]) and deriving open/close pixel offsets
// proportionally within that range.
const CandleShape = (props) => {
  const { x, y, width, height, payload } = props;
  if (!payload || payload.open == null || payload.close == null) return null;
  const { open, close, high, low } = payload;
  if (high === low) return null;

  const bullish = close >= open;
  const color = bullish ? "#22c55e" : "#ef4444";

  // y/height correspond to the [low, high] range bar. Map open/close
  // proportionally into that pixel range.
  const pxPerUnit = height / (high - low);
  const yFor = (val) => y + (high - val) * pxPerUnit;

  const wickX   = x + width / 2;
  const bodyTop = yFor(Math.max(open, close));
  const bodyBot = yFor(Math.min(open, close));
  const bodyH   = Math.max(1, bodyBot - bodyTop);
  const bodyW   = Math.max(2, width * 0.6);
  const bodyX   = x + (width - bodyW) / 2;

  return (
    <g>
      {/* Wick: full high-low line */}
      <line x1={wickX} x2={wickX} y1={y} y2={y + height}
        stroke={color} strokeWidth={1} />
      {/* Body: open-close box */}
      <rect x={bodyX} y={bodyTop} width={bodyW} height={bodyH}
        fill={color} opacity={0.9} rx={1} />
    </g>
  );
};

// ── AI Analysis ─────────────────────────────────────────────────
async function fetchAI(symbol, signals) {
  const { overallSignal, confidence, votes, last, rsiV, macdV, boll, sl, tp1, tp2, rr } = signals;
  const voteStr = votes.map(v => `${v.label}: ${v.signal} (${v.reason})`).join("; ");
  const prompt = `You are a senior swing-trading analyst. Stock: ${symbol}. Current price: ${last?.toFixed(4)}.

Technical signals: ${voteStr}.
Overall verdict: ${overallSignal} with ${confidence}% confidence.
RSI: ${rsiV?.toFixed(1)}, MACD: ${macdV?.toFixed(4)}, BB lower/upper: ${boll?.lower?.toFixed(2)}/${boll?.upper?.toFixed(2)}.
Stop loss: ${sl}, TP1: ${tp1}, TP2: ${tp2}, R/R ratio: ${rr}.

Write a professional 4-sentence swing-trading briefing:
1. Overall stance and why
2. Key confirming signals
3. Key risk / what to watch
4. Exact action plan (entry zone, stop, targets, position sizing hint)
Be direct, specific, no fluff.`;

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
  return data.content?.find(c => c.type === "text")?.text || "Analysis unavailable.";
}

// ═══════════════════════════════════════════════════════════════
// MAIN APP
// ═══════════════════════════════════════════════════════════════
export default function App() {
  const [query, setQuery]       = useState("");
  const [exchange, setExchange] = useState("US");
  const [interval, setInterval] = useState("1day");
  const [loading, setLoading]   = useState(false);
  const [error, setError]       = useState("");
  const [signals, setSignals]   = useState(null);
  const [symbol, setSymbol]     = useState("");
  const [displaySym, setDisplaySym] = useState("");
  const [chartType, setChartType]   = useState("price");
  const [aiText, setAiText]     = useState("");
  const [aiLoading, setAiLoading] = useState(false);
  const [watchlist, setWatchlist] = useState(["AAPL","MSFT","0700"]);
  const [tab, setTab]           = useState("analysis");
  const inputRef  = useRef(null);
  const skipSave  = useRef(true);
  const [wlReady, setWlReady]   = useState(false);

  // ── Persist watchlist ─────────────────────────────────────────
  useEffect(() => {
    const load = async () => {
      try {
        const r = await window.storage.get("swing:watchlist");
        if (r?.value) {
          const saved = JSON.parse(r.value);
          if (Array.isArray(saved) && saved.length) setWatchlist(saved);
        }
      } catch {}
      finally { setWlReady(true); setTimeout(()=>{ skipSave.current=false; },400); }
    };
    load();
  }, []);

  useEffect(() => {
    if (!wlReady || skipSave.current) return;
    const t = setTimeout(async () => {
      try { await window.storage.set("swing:watchlist", JSON.stringify(watchlist)); } catch {}
    }, 400);
    return () => clearTimeout(t);
  }, [watchlist, wlReady]);

  const INTERVALS = [
    { v:"1day", l:"1D" },{ v:"3day", l:"3D" },{ v:"1week", l:"1W" },{ v:"1month", l:"1M" },
  ];

  const fetchStock = useCallback(async (sym, exch, intv) => {
    if (!sym) return;
    setLoading(true); setError(""); setSignals(null); setAiText("");
    const fullSym = exch === "HK" ? `${sym.padStart(4,"0")}:HKEX` : sym;
    setDisplaySym(fullSym);

    try {
      const url = `${BASE}/time_series?symbol=${fullSym}&interval=${intv || interval}&outputsize=500&apikey=${API_KEY}`;
      const r = await fetch(url);
      const j = await r.json();
      if (j.status === "error" || !j.values) throw new Error(j.message || "No data returned");
      const raw = j.values.reverse().map(v => ({
        datetime: v.datetime, date: v.datetime?.slice(0,10),
        open: +v.open, high: +v.high, low: +v.low, close: +v.close, volume: +v.volume,
      }));
      const result = computeSignals(raw);
      if (!result) throw new Error("Insufficient data for analysis");
      setSignals(result);
      setSymbol(fullSym);
    } catch (e) {
      setError(e.message || "Failed to fetch data");
    }
    setLoading(false);
  }, [interval]);

  const handleSearch = () => {
    const s = query.trim().toUpperCase();
    if (!s) return;
    fetchStock(s, exchange, interval);
  };

  const addToWatchlist = () => {
    const s = query.trim().toUpperCase();
    if (s && !watchlist.includes(s)) setWatchlist(p => [...p, s]);
  };

  const getAIBriefing = async () => {
    if (!signals) return;
    setAiLoading(true);
    const text = await fetchAI(displaySym, signals);
    setAiText(text);
    setAiLoading(false);
  };

  const sigColor = signals ? (SIG_COLOR[signals.overallSignal] || "#94a3b8") : "#94a3b8";
  const sigBg    = signals ? (SIG_BG[signals.overallSignal]   || "#0f172a") : "#0f172a";

  // Chart Y domain helper
  const priceDomain = signals ? (() => {
    const vals = signals.chartData.flatMap(d => [d.high, d.low, d.bbUpper, d.bbLower].filter(Boolean));
    const mn = Math.min(...vals), mx = Math.max(...vals);
    const pad = (mx - mn) * 0.05;
    return [mn - pad, mx + pad];
  })() : ["auto","auto"];

  return (
    <div style={{ minHeight:"100vh", background:"#020617", color:"#e2e8f0",
      fontFamily:"'Inter',-apple-system,sans-serif" }}>

      {/* ── TOP BAR ── */}
      <div style={{ background:"linear-gradient(135deg,#0f172a,#1e1b4b)",
        borderBottom:"1px solid #1e293b", padding:"16px 20px" }}>
        <div style={{ maxWidth:1100, margin:"0 auto" }}>
          <div style={{ display:"flex", alignItems:"center", gap:12, flexWrap:"wrap" }}>
            <div>
              <div style={{ fontSize:10, letterSpacing:3, color:"#6366f1", fontWeight:700 }}>SWING TRADER PRO</div>
              <div style={{ fontSize:18, fontWeight:900, color:"#f8fafc", letterSpacing:-0.5 }}>
                Technical Analysis Engine
              </div>
            </div>
            <div style={{ flex:1 }} />
            {/* Exchange toggle */}
            <div style={{ display:"flex", background:"#0f172a", borderRadius:8, border:"1px solid #1e293b", overflow:"hidden" }}>
              {["US","HK"].map(ex => (
                <button key={ex} onClick={() => setExchange(ex)} style={{
                  padding:"8px 18px", border:"none", cursor:"pointer", fontWeight:700, fontSize:13,
                  background: exchange===ex ? "#3b82f6" : "transparent",
                  color: exchange===ex ? "#fff" : "#64748b", transition:"all 0.2s",
                }}>{ex === "US" ? "🇺🇸 US" : "🇭🇰 HK"}</button>
              ))}
            </div>
            {/* Interval */}
            <div style={{ display:"flex", background:"#0f172a", borderRadius:8, border:"1px solid #1e293b", overflow:"hidden" }}>
              {INTERVALS.map(iv => (
                <button key={iv.v} onClick={() => { setInterval(iv.v); if(symbol) fetchStock(symbol.split(":")[0], exchange, iv.v); }}
                  style={{ padding:"8px 14px", border:"none", cursor:"pointer", fontWeight:700, fontSize:12,
                    background: interval===iv.v ? "#1e293b" : "transparent",
                    color: interval===iv.v ? "#60a5fa" : "#64748b", transition:"all 0.2s" }}>
                  {iv.l}
                </button>
              ))}
            </div>
          </div>

          {/* Search bar */}
          <div style={{ display:"flex", gap:8, marginTop:14, flexWrap:"wrap" }}>
            <input ref={inputRef} value={query} onChange={e => setQuery(e.target.value.toUpperCase())}
              onKeyDown={e => e.key==="Enter" && handleSearch()}
              placeholder={exchange==="HK" ? "HK code e.g. 0700, 9988, 1299" : "US ticker e.g. AAPL, MSFT, NVDA"}
              style={{ flex:1, minWidth:200, background:"#0f172a", border:"1px solid #334155",
                borderRadius:10, padding:"12px 16px", color:"#e2e8f0", fontSize:15,
                fontWeight:700, outline:"none", letterSpacing:1 }} />
            <button onClick={handleSearch} disabled={loading} style={{
              background:"linear-gradient(135deg,#3b82f6,#6366f1)", color:"#fff",
              border:"none", borderRadius:10, padding:"0 28px", fontWeight:800,
              fontSize:14, cursor:"pointer", opacity: loading ? 0.6 : 1 }}>
              {loading ? "Analysing…" : "Analyse"}
            </button>
            <button onClick={addToWatchlist} title="Add to watchlist" style={{
              background:"#0f172a", color:"#64748b", border:"1px solid #1e293b",
              borderRadius:10, padding:"0 16px", fontSize:18, cursor:"pointer" }}>+</button>
          </div>

          {/* Quick picks */}
          <div style={{ display:"flex", gap:6, marginTop:10, flexWrap:"wrap" }}>
            {QUICK_PICKS[exchange].map(s => (
              <button key={s} onClick={() => { setQuery(s); fetchStock(s, exchange, interval); }} style={{
                background:"#0f172a", border:"1px solid #1e293b", borderRadius:6,
                padding:"4px 10px", fontSize:11, fontWeight:700, color:"#64748b",
                cursor:"pointer", letterSpacing:0.5 }}>{s}</button>
            ))}
          </div>
        </div>
      </div>

      {/* ── BODY ── */}
      <div style={{ maxWidth:1100, margin:"0 auto", padding:"20px 16px" }}>
        {error && (
          <div style={{ background:"#1c0505", border:"1px solid #dc2626", borderRadius:10,
            padding:16, marginBottom:16, color:"#fca5a5", fontSize:13 }}>
            ⚠️ {error} — Try a different ticker or check the symbol format.
          </div>
        )}

        {!signals && !loading && (
          <div style={{ textAlign:"center", padding:"80px 20px", color:"#334155" }}>
            <div style={{ fontSize:48, marginBottom:16 }}>📈</div>
            <div style={{ fontSize:18, fontWeight:700, color:"#475569" }}>Enter a ticker to begin analysis</div>
            <div style={{ fontSize:13, marginTop:8, color:"#334155" }}>
              Supports US (NYSE/NASDAQ) and HK (HKEX) stocks · Swing trading signals · 15+ indicators
            </div>
          </div>
        )}

        {loading && (
          <div style={{ textAlign:"center", padding:"80px 20px" }}>
            <div style={{ fontSize:13, color:"#6366f1", letterSpacing:2, fontWeight:700 }}>
              CALCULATING INDICATORS…
            </div>
            <div style={{ marginTop:16, display:"flex", justifyContent:"center", gap:6 }}>
              {[0,1,2].map(i => (
                <div key={i} style={{ width:8, height:8, borderRadius:"50%", background:"#6366f1",
                  animation:`pulse 1.2s ease-in-out ${i*0.2}s infinite alternate`,
                  opacity: 0.4 }} />
              ))}
            </div>
          </div>
        )}

        {signals && (
          <>
            {/* ── SIGNAL HERO ── */}
            <div style={{ background:sigBg, border:`1px solid ${sigColor}44`,
              borderRadius:16, padding:"20px 24px", marginBottom:20,
              boxShadow:`0 0 60px ${sigColor}11`, display:"flex",
              alignItems:"center", gap:20, flexWrap:"wrap" }}>
              <div style={{ flex:1 }}>
                <div style={{ fontSize:11, color:"#64748b", letterSpacing:2, fontWeight:700 }}>{displaySym} · {interval.toUpperCase()}</div>
                <div style={{ fontSize:36, fontWeight:900, color:sigColor, letterSpacing:-1, lineHeight:1 }}>
                  {signals.overallSignal}
                </div>
                <div style={{ fontSize:13, color:"#64748b", marginTop:4 }}>
                  Confidence: <span style={{ color:sigColor, fontWeight:700 }}>{signals.confidence}%</span>
                  &nbsp;·&nbsp;{signals.votes.filter(v=>v.signal==="BUY").length} buy ·{" "}
                  {signals.votes.filter(v=>v.signal==="SELL").length} sell signals
                </div>
              </div>
              <div style={{ fontSize:28, fontWeight:900, color:"#f8fafc", textAlign:"right" }}>
                {signals.last?.toFixed(exchange==="HK"?2:2)}
                <div style={{ fontSize:11, color:"#475569", fontWeight:400 }}>Current Price</div>
              </div>
              {/* Entry / SL / TP cards */}
              {[
                { label:"Stop Loss", val:signals.sl,  color:"#ef4444" },
                { label:"Target 1",  val:signals.tp1, color:"#22c55e" },
                { label:"Target 2",  val:signals.tp2, color:"#4ade80" },
              ].map(c => (
                <div key={c.label} style={{ background:"#020617", borderRadius:10, padding:"10px 16px", textAlign:"center", minWidth:100 }}>
                  <div style={{ fontSize:10, color:"#475569", fontWeight:700, letterSpacing:1 }}>{c.label}</div>
                  <div style={{ fontSize:17, fontWeight:800, color:c.color }}>{c.val?.toFixed(2) ?? "—"}</div>
                </div>
              ))}
              <div style={{ background:"#020617", borderRadius:10, padding:"10px 16px", textAlign:"center", minWidth:80 }}>
                <div style={{ fontSize:10, color:"#475569", fontWeight:700, letterSpacing:1 }}>R/R RATIO</div>
                <div style={{ fontSize:17, fontWeight:800, color: signals.rr >= 2 ? "#22c55e" : "#f59e0b" }}>
                  {signals.rr ?? "—"}:1
                </div>
              </div>
            </div>

            {/* ── TABS ── */}
            <div style={{ display:"flex", gap:4, marginBottom:16, borderBottom:"1px solid #1e293b", paddingBottom:8 }}>
              {["analysis","signals","ai","watchlist"].map(t => (
                <button key={t} onClick={() => setTab(t)} style={{
                  padding:"8px 18px", borderRadius:8, border:"none", cursor:"pointer",
                  fontWeight:700, fontSize:12, letterSpacing:0.5,
                  background: tab===t ? "#1e293b" : "transparent",
                  color: tab===t ? "#60a5fa" : "#475569", transition:"all 0.2s",
                }}>{t.charAt(0).toUpperCase()+t.slice(1)}</button>
              ))}
            </div>

            {/* ── ANALYSIS TAB: Charts ── */}
            {tab==="analysis" && (
              <div>
                {/* Chart type selector */}
                <div style={{ display:"flex", gap:6, marginBottom:12 }}>
                  {["price","candles","rsi","macd","stoch"].map(ct => (
                    <button key={ct} onClick={() => setChartType(ct)} style={{
                      padding:"6px 14px", borderRadius:6, border:`1px solid ${chartType===ct?"#3b82f6":"#1e293b"}`,
                      background: chartType===ct ? "#1e3a5f" : "transparent",
                      color: chartType===ct ? "#60a5fa" : "#64748b",
                      fontSize:11, fontWeight:700, cursor:"pointer", letterSpacing:1,
                    }}>{ct.toUpperCase()}</button>
                  ))}
                </div>

                <div style={{ background:"#0f172a", borderRadius:14, border:"1px solid #1e293b", padding:"16px 8px", marginBottom:16 }}>
                  {/* PRICE chart */}
                  {chartType==="price" && (
                    <ResponsiveContainer width="100%" height={320}>
                      <ComposedChart data={signals.chartData} margin={{ left:0, right:10 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                        <XAxis dataKey="date" tick={{ fill:"#475569", fontSize:10 }} tickLine={false}
                          tickFormatter={v => v?.slice(5)} interval={Math.floor(signals.chartData.length/8)} />
                        <YAxis domain={priceDomain} tick={{ fill:"#475569", fontSize:10 }} tickLine={false}
                          tickFormatter={v => v.toFixed(2)} width={60} />
                        <Tooltip contentStyle={{ background:"#0f172a", border:"1px solid #334155",
                          borderRadius:8, fontSize:12 }} labelStyle={{ color:"#94a3b8" }} />
                        <Area type="monotone" dataKey="close" stroke="#3b82f6" fill="#1e3a5f" strokeWidth={2} dot={false} />
                        <Area type="monotone" dataKey="bbUpper" stroke="#334155" fill="none" strokeDasharray="3 3" dot={false} strokeWidth={1} />
                        <Area type="monotone" dataKey="bbLower" stroke="#334155" fill="none" strokeDasharray="3 3" dot={false} strokeWidth={1} />
                        <Line type="monotone" dataKey="ma20"  stroke="#f59e0b" strokeWidth={1.5} dot={false} name="MA20" />
                        <Line type="monotone" dataKey="ma50"  stroke="#a78bfa" strokeWidth={1.5} dot={false} name="MA50" />
                        <Line type="monotone" dataKey="ma200" stroke="#f87171" strokeWidth={1.5} dot={false} name="MA200" />
                        {signals.sl  && <ReferenceLine y={signals.sl}  stroke="#ef4444" strokeDasharray="5 3" label={{ value:"SL", fill:"#ef4444", fontSize:10 }} />}
                        {signals.tp1 && <ReferenceLine y={signals.tp1} stroke="#22c55e" strokeDasharray="5 3" label={{ value:"TP1",fill:"#22c55e", fontSize:10 }} />}
                        {signals.tp2 && <ReferenceLine y={signals.tp2} stroke="#4ade80" strokeDasharray="5 3" label={{ value:"TP2",fill:"#4ade80", fontSize:10 }} />}
                      </ComposedChart>
                    </ResponsiveContainer>
                  )}
                  {/* CANDLES chart */}
                  {chartType==="candles" && (
                    <ResponsiveContainer width="100%" height={320}>
                      <ComposedChart data={signals.chartData} margin={{ left:0, right:10 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                        <XAxis dataKey="date" tick={{ fill:"#475569", fontSize:10 }} tickLine={false}
                          tickFormatter={v => v?.slice(5)} interval={Math.floor(signals.chartData.length/8)} />
                        <YAxis domain={priceDomain} tick={{ fill:"#475569", fontSize:10 }} tickLine={false}
                          tickFormatter={v => v.toFixed(2)} width={60} />
                        <Tooltip contentStyle={{ background:"#0f172a", border:"1px solid #334155",
                          borderRadius:8, fontSize:12 }} labelStyle={{ color:"#94a3b8" }}
                          formatter={(v,name,p) => {
                            if (name === "range") {
                              const d = p.payload;
                              return [`O ${d.open?.toFixed(2)}  H ${d.high?.toFixed(2)}  L ${d.low?.toFixed(2)}  C ${d.close?.toFixed(2)}`, "OHLC"];
                            }
                            return [v, name];
                          }} />
                        <Line type="monotone" dataKey="ma20"  stroke="#f59e0b" strokeWidth={1}   dot={false} name="MA20" />
                        <Line type="monotone" dataKey="ma50"  stroke="#a78bfa" strokeWidth={1}   dot={false} name="MA50" />
                        <Bar dataKey="range" shape={<CandleShape />} isAnimationActive={false} />
                        {signals.sl  && <ReferenceLine y={signals.sl}  stroke="#ef4444" strokeDasharray="5 3" label={{ value:"SL", fill:"#ef4444", fontSize:10 }} />}
                        {signals.tp1 && <ReferenceLine y={signals.tp1} stroke="#22c55e" strokeDasharray="5 3" label={{ value:"TP1",fill:"#22c55e", fontSize:10 }} />}
                        {signals.tp2 && <ReferenceLine y={signals.tp2} stroke="#4ade80" strokeDasharray="5 3" label={{ value:"TP2",fill:"#4ade80", fontSize:10 }} />}
                      </ComposedChart>
                    </ResponsiveContainer>
                  )}
                  {chartType==="candles" && (
                    <div style={{ display:"flex", gap:14, padding:"4px 14px 0",
                      fontSize:10, color:"#475569" }}>
                      <span><span style={{ color:"#22c55e" }}>■</span> Bullish (close ≥ open)</span>
                      <span><span style={{ color:"#ef4444" }}>■</span> Bearish (close &lt; open)</span>
                      <span>Wick = high/low range · Body = open/close</span>
                    </div>
                  )}
                  {/* RSI chart */}
                  {chartType==="rsi" && (
                    <ResponsiveContainer width="100%" height={280}>
                      <ComposedChart data={signals.chartData} margin={{ left:0, right:10 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                        <XAxis dataKey="date" tick={{ fill:"#475569", fontSize:10 }} tickLine={false}
                          tickFormatter={v=>v?.slice(5)} interval={Math.floor(signals.chartData.length/8)} />
                        <YAxis domain={[0,100]} tick={{ fill:"#475569", fontSize:10 }} tickLine={false} width={40} />
                        <Tooltip contentStyle={{ background:"#0f172a", border:"1px solid #334155", borderRadius:8, fontSize:12 }} />
                        <ReferenceLine y={70} stroke="#ef4444" strokeDasharray="4 3" label={{ value:"Overbought",fill:"#ef4444",fontSize:9 }} />
                        <ReferenceLine y={30} stroke="#22c55e" strokeDasharray="4 3" label={{ value:"Oversold",fill:"#22c55e",fontSize:9 }} />
                        <Line type="monotone" dataKey="rsi" stroke="#6366f1" strokeWidth={2} dot={false} name="RSI" />
                      </ComposedChart>
                    </ResponsiveContainer>
                  )}
                  {/* MACD chart */}
                  {chartType==="macd" && (
                    <ResponsiveContainer width="100%" height={280}>
                      <ComposedChart data={signals.chartData} margin={{ left:0, right:10 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                        <XAxis dataKey="date" tick={{ fill:"#475569", fontSize:10 }} tickLine={false}
                          tickFormatter={v=>v?.slice(5)} interval={Math.floor(signals.chartData.length/8)} />
                        <YAxis tick={{ fill:"#475569", fontSize:10 }} tickLine={false} width={55}
                          tickFormatter={v=>v?.toFixed(3)} />
                        <Tooltip contentStyle={{ background:"#0f172a", border:"1px solid #334155", borderRadius:8, fontSize:12 }} />
                        <ReferenceLine y={0} stroke="#334155" />
                        <Bar dataKey="hist" name="Histogram"
                          fill="#6366f1" opacity={0.6}
                          label={false} />
                        <Line type="monotone" dataKey="macd"   stroke="#60a5fa" strokeWidth={2} dot={false} name="MACD" />
                        <Line type="monotone" dataKey="signal" stroke="#f59e0b" strokeWidth={1.5} dot={false} name="Signal" />
                      </ComposedChart>
                    </ResponsiveContainer>
                  )}
                  {/* Stochastic */}
                  {chartType==="stoch" && (
                    <ResponsiveContainer width="100%" height={280}>
                      <ComposedChart data={signals.chartData} margin={{ left:0, right:10 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                        <XAxis dataKey="date" tick={{ fill:"#475569", fontSize:10 }} tickLine={false}
                          tickFormatter={v=>v?.slice(5)} interval={Math.floor(signals.chartData.length/8)} />
                        <YAxis domain={[0,100]} tick={{ fill:"#475569", fontSize:10 }} tickLine={false} width={40} />
                        <Tooltip contentStyle={{ background:"#0f172a", border:"1px solid #334155", borderRadius:8, fontSize:12 }} />
                        <ReferenceLine y={80} stroke="#ef4444" strokeDasharray="4 3" />
                        <ReferenceLine y={20} stroke="#22c55e" strokeDasharray="4 3" />
                        <Line type="monotone" dataKey="stochK" stroke="#a78bfa" strokeWidth={2} dot={false} name="%K" />
                        <Line type="monotone" dataKey="stochD" stroke="#f59e0b" strokeWidth={1.5} dot={false} name="%D" />
                      </ComposedChart>
                    </ResponsiveContainer>
                  )}
                </div>

                {/* Volume bar */}
                <div style={{ background:"#0f172a", borderRadius:14, border:"1px solid #1e293b", padding:"10px 8px" }}>
                  <div style={{ fontSize:10, color:"#475569", letterSpacing:1, fontWeight:700, paddingLeft:8, marginBottom:4 }}>VOLUME</div>
                  <ResponsiveContainer width="100%" height={80}>
                    <ComposedChart data={signals.chartData} margin={{ left:0, right:10 }}>
                      <XAxis hide />
                      <YAxis hide />
                      <Bar dataKey="volume" fill="#1e3a5f" opacity={0.8} />
                    </ComposedChart>
                  </ResponsiveContainer>
                </div>
              </div>
            )}

            {/* ── SIGNALS TAB ── */}
            {tab==="signals" && (
              <div>
                {/* Key stats grid */}
                <div style={{ display:"grid", gridTemplateColumns:"repeat(3,1fr)", gap:10, marginBottom:16 }}>
                  {[
                    { l:"RSI (14)",      v: signals.rsiV?.toFixed(1), note: signals.rsiV < 30 ? "Oversold" : signals.rsiV > 70 ? "Overbought" : "Neutral",
                      c: signals.rsiV < 30 ? "#22c55e" : signals.rsiV > 70 ? "#ef4444" : "#94a3b8" },
                    { l:"MACD",         v: signals.macdV?.toFixed(4), note: signals.macdV > signals.sigV ? "Bullish" : "Bearish",
                      c: signals.macdV > signals.sigV ? "#22c55e" : "#ef4444" },
                    { l:"MA20",         v: signals.ma20?.toFixed(2), note: signals.last > signals.ma20 ? "Price above" : "Price below",
                      c: signals.last > signals.ma20 ? "#22c55e" : "#ef4444" },
                    { l:"MA50",         v: signals.ma50?.toFixed(2), note: signals.last > signals.ma50 ? "Price above" : "Price below",
                      c: signals.last > signals.ma50 ? "#22c55e" : "#ef4444" },
                    { l:"MA200",        v: signals.ma200?.toFixed(2), note: signals.last > signals.ma200 ? "Price above" : "Price below",
                      c: signals.last > signals.ma200 ? "#22c55e" : "#ef4444" },
                    { l:"Stoch %K",     v: signals.stK?.toFixed(1), note: signals.stK < 20 ? "Oversold" : signals.stK > 80 ? "Overbought" : "Neutral",
                      c: signals.stK < 20 ? "#22c55e" : signals.stK > 80 ? "#ef4444" : "#94a3b8" },
                    { l:"BB Upper",     v: signals.boll?.upper?.toFixed(2), note: signals.last > signals.boll?.upper ? "Above band" : "Below band",
                      c: signals.last > signals.boll?.upper ? "#ef4444" : "#22c55e" },
                    { l:"BB Lower",     v: signals.boll?.lower?.toFixed(2), note: signals.last < signals.boll?.lower ? "Below band" : "Above band",
                      c: signals.last < signals.boll?.lower ? "#22c55e" : "#94a3b8" },
                    { l:"ATR (14)",     v: signals.atrV?.toFixed(4), note:"Volatility measure", c:"#94a3b8" },
                  ].map(s => (
                    <div key={s.l} style={{ background:"#0f172a", border:"1px solid #1e293b",
                      borderRadius:10, padding:"12px 14px" }}>
                      <div style={{ fontSize:10, color:"#475569", fontWeight:700, letterSpacing:1 }}>{s.l}</div>
                      <div style={{ fontSize:17, fontWeight:800, color:s.c, margin:"4px 0" }}>{s.v ?? "—"}</div>
                      <div style={{ fontSize:10, color:s.c }}>{s.note}</div>
                    </div>
                  ))}
                </div>

                {/* Pattern alerts */}
                {(signals.goldenCross || signals.deathCross) && (
                  <div style={{ background: signals.goldenCross ? "#052e16" : "#1c0505",
                    border:`1px solid ${signals.goldenCross?"#22c55e":"#ef4444"}44`,
                    borderRadius:10, padding:14, marginBottom:16 }}>
                    <div style={{ fontWeight:800, fontSize:14, color: signals.goldenCross?"#22c55e":"#ef4444" }}>
                      {signals.goldenCross ? "✨ GOLDEN CROSS DETECTED" : "☠️ DEATH CROSS DETECTED"}
                    </div>
                    <div style={{ fontSize:12, color:"#94a3b8", marginTop:4 }}>
                      {signals.goldenCross
                        ? "MA20 just crossed above MA50 — historically a strong bullish continuation signal for swing traders."
                        : "MA20 just crossed below MA50 — historically a strong bearish signal. Consider reducing exposure."}
                    </div>
                  </div>
                )}

                {/* Votes breakdown */}
                <div style={{ fontSize:11, color:"#475569", fontWeight:700, letterSpacing:1, marginBottom:10 }}>
                  INDICATOR BREAKDOWN
                </div>
                <div style={{ display:"flex", flexDirection:"column", gap:8 }}>
                  {signals.votes.map((v, i) => {
                    const vc = v.signal==="BUY" ? "#22c55e" : v.signal==="SELL" ? "#ef4444" : "#94a3b8";
                    const bars = v.strength;
                    return (
                      <div key={i} style={{ background:"#0f172a", border:"1px solid #1e293b",
                        borderRadius:10, padding:"10px 14px", display:"flex", alignItems:"center", gap:12 }}>
                        <div style={{ width:90, fontSize:11, color:"#64748b", fontWeight:700 }}>{v.label}</div>
                        <div style={{ flex:1, fontSize:12, color:"#94a3b8" }}>{v.reason}</div>
                        <div style={{ display:"flex", gap:3 }}>
                          {Array.from({length:3}).map((_,j) => (
                            <div key={j} style={{ width:8, height:8, borderRadius:2,
                              background: j < bars ? vc : "#1e293b" }} />
                          ))}
                        </div>
                        <div style={{ fontSize:11, fontWeight:800, color:vc, width:60, textAlign:"right" }}>{v.signal}</div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* ── AI TAB ── */}
            {tab==="ai" && (
              <div>
                <div style={{ background:"#0f172a", border:"1px solid #1e293b", borderRadius:14, padding:20 }}>
                  <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:16 }}>
                    <div>
                      <div style={{ fontSize:12, fontWeight:700, color:"#6366f1", letterSpacing:1 }}>AI SWING TRADING BRIEFING</div>
                      <div style={{ fontSize:11, color:"#475569", marginTop:2 }}>
                        GPT-grade analysis powered by Claude · {displaySym}
                      </div>
                    </div>
                    <button onClick={getAIBriefing} disabled={aiLoading} style={{
                      background:"linear-gradient(135deg,#6366f1,#8b5cf6)", color:"#fff",
                      border:"none", borderRadius:10, padding:"10px 22px",
                      fontWeight:800, fontSize:13, cursor:"pointer", opacity: aiLoading?0.7:1 }}>
                      {aiLoading ? "Analysing…" : "Get AI Briefing"}
                    </button>
                  </div>

                  {aiText ? (
                    <div style={{ fontSize:14, color:"#cbd5e1", lineHeight:1.9, whiteSpace:"pre-wrap" }}>
                      {aiText}
                    </div>
                  ) : (
                    <div style={{ textAlign:"center", padding:"40px 20px", color:"#334155" }}>
                      <div style={{ fontSize:32, marginBottom:12 }}>🤖</div>
                      <div style={{ fontSize:13 }}>Click "Get AI Briefing" for a professional swing-trade assessment based on all {signals.votes.length} technical signals.</div>
                    </div>
                  )}

                  {aiText && (
                    <div style={{ marginTop:20, padding:"14px 16px", background:"#020617",
                      borderRadius:10, border:"1px solid #1e293b" }}>
                      <div style={{ fontSize:11, fontWeight:700, color:"#f59e0b", letterSpacing:1, marginBottom:6 }}>
                        TRADE SETUP SUMMARY
                      </div>
                      <div style={{ display:"grid", gridTemplateColumns:"repeat(4,1fr)", gap:10 }}>
                        {[
                          { l:"Entry",  v: signals.last?.toFixed(2),  c:"#60a5fa" },
                          { l:"Stop",   v: signals.sl?.toFixed(2),     c:"#ef4444" },
                          { l:"TP1",    v: signals.tp1?.toFixed(2),    c:"#22c55e" },
                          { l:"TP2",    v: signals.tp2?.toFixed(2),    c:"#4ade80" },
                        ].map(i => (
                          <div key={i.l} style={{ textAlign:"center" }}>
                            <div style={{ fontSize:10, color:"#475569", fontWeight:700 }}>{i.l}</div>
                            <div style={{ fontSize:16, fontWeight:800, color:i.c }}>{i.v ?? "—"}</div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* ── WATCHLIST TAB ── */}
            {tab==="watchlist" && (
              <div>
                <div style={{ fontSize:11, color:"#475569", fontWeight:700, letterSpacing:1, marginBottom:12 }}>
                  YOUR WATCHLIST — Click to analyse
                </div>
                <div style={{ display:"flex", flexDirection:"column", gap:8 }}>
                  {watchlist.map(s => (
                    <div key={s} style={{ background:"#0f172a", border:"1px solid #1e293b",
                      borderRadius:10, padding:"12px 16px", display:"flex",
                      justifyContent:"space-between", alignItems:"center" }}>
                      <div style={{ fontWeight:800, fontSize:15, color:"#f1f5f9", letterSpacing:1 }}>{s}</div>
                      <div style={{ display:"flex", gap:8 }}>
                        <button onClick={() => {
                          const exch = /^\d/.test(s) ? "HK" : "US";
                          setExchange(exch); setQuery(s);
                          fetchStock(s, exch, interval); setTab("analysis");
                        }} style={{ background:"#1e3a5f", color:"#60a5fa", border:"none",
                          borderRadius:6, padding:"6px 14px", fontWeight:700, fontSize:12, cursor:"pointer" }}>
                          Analyse
                        </button>
                        <button onClick={() => setWatchlist(p => p.filter(x=>x!==s))}
                          style={{ background:"transparent", color:"#ef4444", border:"none",
                            fontSize:16, cursor:"pointer", padding:"0 4px" }}>×</button>
                      </div>
                    </div>
                  ))}
                </div>
                <div style={{ marginTop:20, background:"#0c1a0c", border:"1px solid #22c55e22",
                  borderRadius:10, padding:16 }}>
                  <div style={{ fontSize:11, fontWeight:700, color:"#22c55e", letterSpacing:1, marginBottom:8 }}>
                    SWING TRADE RULES
                  </div>
                  {[
                    "Only trade in direction of MA50 & MA200 trend",
                    "Enter only when RSI confirms: BUY <40, SELL >60",
                    "Always set stop loss at 2× ATR below entry",
                    "Take 50% profit at TP1, let 50% ride to TP2",
                    "Risk max 2% of portfolio per trade",
                    "Wait for MACD to confirm before entering",
                  ].map((r,i) => (
                    <div key={i} style={{ fontSize:12, color:"#86efac", marginBottom:6, display:"flex", gap:8 }}>
                      <span style={{ color:"#22c55e", fontWeight:700 }}>0{i+1}</span> {r}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </>
        )}
      </div>

      <style>{`
        @keyframes pulse { from{opacity:.3} to{opacity:1} }
        * { box-sizing:border-box }
        ::-webkit-scrollbar { width:6px }
        ::-webkit-scrollbar-track { background:#020617 }
        ::-webkit-scrollbar-thumb { background:#1e293b; border-radius:3px }
        input::placeholder { color:#334155 }
      `}</style>
    </div>
  );
}
