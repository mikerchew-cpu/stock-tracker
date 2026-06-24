import { useState, useMemo, useCallback } from "react";
import {
  LineChart, Line, AreaChart, Area, BarChart, Bar,
  XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  ReferenceLine, Cell, ComposedChart, Legend
} from "recharts";

// ── Black-Scholes option pricing model ───────────────────────────
// Standard BSM — European options on non-dividend-paying stock.
// For dividend-paying stocks we subtract dividend yield from r.
function normalCDF(x) {
  const a1=0.254829592,a2=-0.284496736,a3=1.421413741;
  const a4=-1.453152027,a5=1.061405429,p=0.3275911;
  const sign = x<0?-1:1;
  const t = 1/(1+p*Math.abs(x));
  const y = 1-(((((a5*t+a4)*t)+a3)*t+a2)*t+a1)*t*Math.exp(-x*x/2);
  return 0.5*(1+sign*y);
}

function blackScholes({ S, K, T, r=0.045, sigma, type="call", q=0 }) {
  // S=stock price, K=strike, T=time to expiry (years), r=risk-free rate,
  // sigma=implied vol, type="call"|"put", q=dividend yield
  if (T<=0 || S<=0 || K<=0 || sigma<=0) return { price:0,delta:0,gamma:0,theta:0,vega:0 };
  const d1 = (Math.log(S/K)+(r-q+sigma*sigma/2)*T)/(sigma*Math.sqrt(T));
  const d2 = d1 - sigma*Math.sqrt(T);
  const Nd1 = normalCDF(d1), Nd2 = normalCDF(d2);
  const Nd1n= normalCDF(-d1), Nd2n= normalCDF(-d2);

  let price, delta;
  if (type==="call") {
    price = S*Math.exp(-q*T)*Nd1 - K*Math.exp(-r*T)*Nd2;
    delta = Math.exp(-q*T)*Nd1;
  } else {
    price = K*Math.exp(-r*T)*Nd2n - S*Math.exp(-q*T)*Nd1n;
    delta = -Math.exp(-q*T)*Nd1n;
  }
  const gamma  = Math.exp(-q*T)*Math.exp(-d1*d1/2)/(S*sigma*Math.sqrt(2*Math.PI*T));
  const theta  = (type==="call")
    ? (-S*Math.exp(-q*T)*Math.exp(-d1*d1/2)*sigma/(2*Math.sqrt(2*Math.PI*T))
       - r*K*Math.exp(-r*T)*Nd2 + q*S*Math.exp(-q*T)*Nd1)/365
    : (-S*Math.exp(-q*T)*Math.exp(-d1*d1/2)*sigma/(2*Math.sqrt(2*Math.PI*T))
       + r*K*Math.exp(-r*T)*Nd2n - q*S*Math.exp(-q*T)*Nd1n)/365;
  const vega   = S*Math.exp(-q*T)*Math.sqrt(T)*Math.exp(-d1*d1/2)/Math.sqrt(2*Math.PI)/100;
  return { price:Math.max(0,price), delta, gamma, theta, vega };
}

// ── Stock universe ────────────────────────────────────────────────
const STOCKS = {
  AAPL: { name:"Apple",     price:195,  vol:0.26, divYield:0.005, beta:1.24, sector:"Technology" },
  MSFT: { name:"Microsoft", price:425,  vol:0.22, divYield:0.008, beta:0.90, sector:"Technology" },
  NVDA: { name:"NVIDIA",    price:118,  vol:0.58, divYield:0.0003,beta:1.95, sector:"Technology" },
  JNJ:  { name:"J&J",       price:155,  vol:0.16, divYield:0.032, beta:0.65, sector:"Healthcare" },
  JPM:  { name:"JPMorgan",  price:218,  vol:0.24, divYield:0.021, beta:1.12, sector:"Financials" },
  CVX:  { name:"Chevron",   price:148,  vol:0.28, divYield:0.044, beta:1.15, sector:"Energy"     },
  KO:   { name:"Coca-Cola", price:63,   vol:0.15, divYield:0.031, beta:0.55, sector:"Staples"    },
  MSFT2:null, // placeholder
  TSLA: { name:"Tesla",     price:240,  vol:0.72, divYield:0,     beta:2.10, sector:"Cons. Disc."},
  GOOGL:{ name:"Alphabet",  price:178,  vol:0.28, divYield:0.004, beta:1.05, sector:"Technology" },
  SPY:  { name:"S&P 500 ETF",price:583, vol:0.17, divYield:0.013, beta:1.00, sector:"ETF"        },
};
delete STOCKS.MSFT2;

// ── Strategy definitions ──────────────────────────────────────────
const STRATEGIES = [
  {
    id:"covered_call",
    name:"Covered Call",
    icon:"📞",
    color:"#22c55e",
    desc:"Own stock, sell call above current price. Caps upside, earns premium income.",
    sentiment:"Neutral-to-bullish",
    best:"Sideways or slow-grind-up market. Seeking yield on existing holdings.",
    risk:"Capped upside. Stock called away if price spikes.",
    legs:["long_stock","short_call"],
  },
  {
    id:"protective_put",
    name:"Protective Put",
    icon:"🛡️",
    color:"#6366f1",
    desc:"Own stock, buy put below current price. Insurance against a crash.",
    sentiment:"Bullish with downside protection",
    best:"Holding a big winner with concentrated risk. Before major macro events.",
    risk:"Premium cost. Loses value if stock stays flat or rises slowly.",
    legs:["long_stock","long_put"],
  },
  {
    id:"collar",
    name:"Collar",
    icon:"🔗",
    color:"#f59e0b",
    desc:"Own stock + buy put + sell call. Zero or low cost. Defines a price range.",
    sentiment:"Neutral",
    best:"Protecting gains on large positions. Low cost hedge around macro uncertainty.",
    risk:"Limited upside AND downside. Best for position preservation, not growth.",
    legs:["long_stock","long_put","short_call"],
  },
  {
    id:"cash_secured_put",
    name:"Cash-Secured Put",
    icon:"💰",
    color:"#06b6d4",
    desc:"Sell put at or below market. Earn premium, or buy stock at a discount.",
    sentiment:"Bullish",
    best:"Want to buy a stock at lower price while getting paid to wait.",
    risk:"Obligated to buy stock if it falls below strike. Hold enough cash.",
    legs:["short_put"],
  },
  {
    id:"bull_call_spread",
    name:"Bull Call Spread",
    icon:"🚀",
    color:"#a855f7",
    desc:"Buy lower-strike call, sell higher-strike call. Defined risk + reward.",
    sentiment:"Moderately bullish",
    best:"Expecting moderate upside. Want leverage with limited downside.",
    risk:"Max loss = net premium paid. Max gain = spread width minus premium.",
    legs:["long_call","short_call_otm"],
  },
];

// ── Helpers ───────────────────────────────────────────────────────
const fmt   = (v,dp=2) => (+v).toLocaleString("en-US",{minimumFractionDigits:dp,maximumFractionDigits:dp});
const fmtP  = v => `$${(+v).toFixed(2)}`;
const pct   = (v,dp=1) => `${v>=0?"+":""}${(+v).toFixed(dp)}%`;
const round5= v => Math.round(v/5)*5;

// ── Payoff calculator ─────────────────────────────────────────────
function calcPayoff({ strategyId, S0, K1, K2=null, premium1, premium2=0,
  shares=100, contractSize=100 }) {
  const range = 0.40;
  const points = 80;
  const prices = Array.from({length:points},(_,i)=>
    S0*(1-range) + (S0*range*2*i/(points-1)));

  return prices.map(S => {
    let pnl = 0;
    switch(strategyId) {
      case "covered_call":
        pnl = (S-S0)*shares + premium1*contractSize
            - Math.max(0,S-K1)*contractSize;
        break;
      case "protective_put":
        pnl = (S-S0)*shares - premium1*contractSize
            + Math.max(0,K1-S)*contractSize;
        break;
      case "collar":
        pnl = (S-S0)*shares
            - premium1*contractSize + premium2*contractSize
            + Math.max(0,K1-S)*contractSize
            - Math.max(0,S-K2)*contractSize;
        break;
      case "cash_secured_put":
        pnl = premium1*contractSize - Math.max(0,K1-S)*contractSize;
        break;
      case "bull_call_spread":
        pnl = (Math.max(0,S-K1) - Math.max(0,S-K2))*contractSize
            - (premium1-premium2)*contractSize;
        break;
      default:
        pnl = (S-S0)*shares;
    }
    return { price: +S.toFixed(2), pnl: +pnl.toFixed(2) };
  });
}

// ── Greeks display pill ───────────────────────────────────────────
function GreekPill({ label, value, desc, color="#06b6d4" }) {
  return (
    <div style={{ background:"#0a0f14", border:`1px solid ${color}22`,
      borderRadius:8, padding:"10px 14px", textAlign:"center" }}>
      <div style={{ fontSize:9, color:"#334155", fontWeight:700,
        letterSpacing:1 }}>{label}</div>
      <div style={{ fontSize:18, fontWeight:900, color, lineHeight:1,
        margin:"4px 0" }}>{value}</div>
      <div style={{ fontSize:9, color:"#334155", lineHeight:1.4 }}>{desc}</div>
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════
// MAIN APP
// ═══════════════════════════════════════════════════════════════════
export default function App() {
  const [tickerKey,  setTickerKey]  = useState("AAPL");
  const [stratId,    setStratId]    = useState("covered_call");
  const [daysToExp,  setDaysToExp]  = useState(30);
  const [shares,     setShares]     = useState(100);
  const [strikeOff1, setStrikeOff1] = useState(5);   // % above/below spot for strike 1
  const [strikeOff2, setStrikeOff2] = useState(-5);  // % below for put in collar / OTM call in spread
  const [tab,        setTab]        = useState("builder");
  const [aiText,     setAiText]     = useState("");
  const [aiLoading,  setAiLoading]  = useState(false);
  const [volOverride,setVolOverride] = useState(null); // manual IV override (null = use stock IV)

  const stock    = STOCKS[tickerKey];
  const strategy = STRATEGIES.find(s=>s.id===stratId);
  const S0       = stock.price;
  const T        = daysToExp / 365;
  const IV       = volOverride ?? stock.vol;
  const q        = stock.divYield;

  // ── Strike prices ──────────────────────────────────────────────
  const K1 = useMemo(() => round5(S0 * (1 + strikeOff1/100)), [S0, strikeOff1]);
  const K2 = useMemo(() => {
    if (stratId==="collar") return round5(S0 * (1 + strikeOff1/100));
    if (stratId==="bull_call_spread") return round5(S0 * (1 + (strikeOff1+5)/100));
    return round5(S0 * (1 + strikeOff2/100));
  }, [S0, strikeOff1, strikeOff2, stratId]);
  const Kput  = useMemo(()=> round5(S0*(1+strikeOff2/100)),[S0,strikeOff2]);

  // ── BSM pricing ────────────────────────────────────────────────
  const callBS = useMemo(()=>blackScholes({S:S0,K:K1,T,sigma:IV,type:"call",q}),
    [S0,K1,T,IV,q]);
  const putBS  = useMemo(()=>blackScholes({S:S0,K:Kput,T,sigma:IV,type:"put",q}),
    [S0,Kput,T,IV,q]);
  const callOTM= useMemo(()=>blackScholes({S:S0,K:K2,T,sigma:IV,type:"call",q}),
    [S0,K2,T,IV,q]);

  // Premium / cost per strategy
  const { netPremium, maxGain, maxLoss, breakeven } = useMemo(() => {
    const cs = callBS.price, ps = putBS.price, co = callOTM.price;
    switch(stratId) {
      case "covered_call":
        return {
          netPremium: cs,
          maxGain: (K1-S0+cs)*shares,
          maxLoss: (S0-cs)*shares,
          breakeven: S0-cs,
        };
      case "protective_put":
        return {
          netPremium: -ps,
          maxGain: Infinity,
          maxLoss: (S0-Kput+ps)*shares,
          breakeven: S0+ps,
        };
      case "collar": {
        const callK2 = round5(S0*(1+strikeOff1/100));
        const callP = blackScholes({S:S0,K:callK2,T,sigma:IV,type:"call",q}).price;
        const net = callP-ps;
        return {
          netPremium: net,
          maxGain: (callK2-S0+net)*shares,
          maxLoss: (S0-Kput-net)*shares,
          breakeven: S0-net,
        };
      }
      case "cash_secured_put":
        return {
          netPremium: ps,
          maxGain: ps*100,
          maxLoss: (Kput-ps)*100,
          breakeven: Kput-ps,
        };
      case "bull_call_spread":
        return {
          netPremium: -(cs-co),
          maxGain: (K2-K1-(cs-co))*100,
          maxLoss: (cs-co)*100,
          breakeven: K1+(cs-co),
        };
      default:
        return { netPremium:0,maxGain:0,maxLoss:0,breakeven:S0 };
    }
  },[stratId,callBS,putBS,callOTM,S0,K1,K2,Kput,shares,strikeOff1,IV,T,q]);

  // ── Payoff diagram data ────────────────────────────────────────
  const payoffData = useMemo(()=>calcPayoff({
    strategyId:stratId, S0, K1:stratId==="collar"?round5(S0*(1+strikeOff1/100)):K1,
    K2, premium1:stratId==="protective_put"?putBS.price:callBS.price,
    premium2:stratId==="collar"?putBS.price:callOTM.price,
    shares, contractSize:100,
  }),[stratId,S0,K1,K2,Kput,callBS,putBS,callOTM,shares,strikeOff1]);

  // ── Vol sensitivity table ──────────────────────────────────────
  const volSensitivity = useMemo(()=>[0.8,0.9,1.0,1.1,1.2].map(mult=>{
    const v = IV*mult;
    const c = blackScholes({S:S0,K:K1,T,sigma:v,type:"call",q}).price;
    const p = blackScholes({S:S0,K:Kput,T,sigma:v,type:"put",q}).price;
    return { vol:`${(v*100).toFixed(0)}%`, call:+c.toFixed(2), put:+p.toFixed(2) };
  }),[IV,S0,K1,Kput,T,q]);

  // ── Moneyness label ────────────────────────────────────────────
  const moneynessLabel = (K,S,type) => {
    const diff = ((K-S)/S)*100;
    if (Math.abs(diff)<1) return "ATM";
    if (type==="call") return diff>0?"OTM":"ITM";
    return diff<0?"OTM":"ITM";
  };

  // ── AI hedging strategy ────────────────────────────────────────
  const getAIStrategy = useCallback(async()=>{
    setAiLoading(true); setAiText("");
    const prompt=`You are a senior options strategist at a hedge fund. Analyse this options position:

Stock: ${stock.name} (${tickerKey}) @ $${S0}
Strategy: ${strategy.name}
Days to expiry: ${daysToExp} (T=${T.toFixed(3)} years)
Implied volatility: ${(IV*100).toFixed(0)}% (stock's historical vol)
Strike 1: $${K1} (${moneynessLabel(K1,S0,"call")} ${pct(((K1-S0)/S0)*100)})
${["collar","protective_put","bull_call_spread"].includes(stratId)?`Strike 2 (put/OTM call): $${Kput||K2} (${pct(((Kput||K2-S0)/S0)*100)})`:""}
Shares: ${shares} (${shares/100} contracts)

BSM Pricing:
- Call @ $${K1}: $${fmtP(callBS.price)} | Δ ${callBS.delta.toFixed(3)} | Γ ${callBS.gamma.toFixed(4)} | Θ ${callBS.theta.toFixed(3)}/day | Vega ${callBS.vega.toFixed(3)}
- Put @ $${Kput}: $${fmtP(putBS.price)} | Δ ${putBS.delta.toFixed(3)}

Strategy economics:
- Net premium: ${netPremium>=0?"+":""}$${fmtP(netPremium*100)} per contract
- Max gain: ${maxGain===Infinity?"Unlimited":fmtP(maxGain)}
- Max loss: $${fmtP(maxLoss)}
- Breakeven: $${breakeven.toFixed(2)} (${pct(((breakeven-S0)/S0)*100)})
- Stock beta: ${stock.beta} | Dividend yield: ${(stock.divYield*100).toFixed(1)}%

Write a professional options brief in 6 sentences:
1. Is this strategy appropriate for ${tickerKey}'s current profile (volatility, beta, dividend)?
2. Timing assessment — is IV at ${(IV*100).toFixed(0)}% rich or cheap for this strategy? Should you buy or sell vol?
3. Strike selection critique — are $${K1}${Kput?` and $${Kput}`:""} optimal or is there a better strike?
4. Risk management: what's the exit plan if this goes wrong?
5. Alternative: is there a better strategy for the same objective right now?
6. The one thing to watch that would trigger an early exit or adjustment.
Be specific with dollar amounts, strike prices, and profit/loss scenarios. Think Goldman Sachs options desk.`;

    try {
      const res=await fetch("https://api.anthropic.com/v1/messages",{
        method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({model:"claude-sonnet-4-6",max_tokens:1000,
          messages:[{role:"user",content:prompt}]})});
      const d=await res.json();
      setAiText(d.content?.find(c=>c.type==="text")?.text||"Unavailable.");
    } catch { setAiText("AI unavailable."); }
    setAiLoading(false);
  },[tickerKey,stock,stratId,strategy,S0,K1,K2,Kput,callBS,putBS,
     daysToExp,T,IV,shares,netPremium,maxGain,maxLoss,breakeven]);

  const TABS = ["builder","payoff","greeks","strategies","ai advisor"];

  return (
    <div style={{ minHeight:"100vh", background:"#040708",
      color:"#e2e8f0", fontFamily:"'Inter',-apple-system,sans-serif" }}>

      {/* ── HEADER ── */}
      <div style={{ background:"linear-gradient(160deg,#040708 0%,#070d0a 50%,#0a1210 100%)",
        borderBottom:"1px solid #0f1f18", padding:"18px 20px 0" }}>
        <div style={{ maxWidth:1100, margin:"0 auto" }}>

          <div style={{ display:"flex", alignItems:"flex-start",
            justifyContent:"space-between", flexWrap:"wrap",
            gap:12, marginBottom:18 }}>
            <div>
              <div style={{ fontSize:9, letterSpacing:4, color:"#22c55e",
                fontWeight:800, marginBottom:3 }}>OPTIONS & DERIVATIVES</div>
              <div style={{ fontSize:22, fontWeight:900, color:"#f8fafc",
                letterSpacing:-0.5 }}>Hedging Advisor</div>
              <div style={{ fontSize:11, color:"#0f2018", marginTop:2 }}>
                Black-Scholes pricing · Real-time Greeks · P&L payoff diagrams
              </div>
            </div>

            {/* Strategy hero */}
            <div style={{ textAlign:"right" }}>
              <div style={{ fontSize:10, color:"#065f46", letterSpacing:1 }}>
                {strategy?.name} · {tickerKey} @ ${S0}
              </div>
              <div style={{ fontSize:11, color:"#22c55e", marginTop:4, fontWeight:700 }}>
                Net premium: {netPremium>=0?"+":""}{fmtP(netPremium*100)}/contract
              </div>
              <div style={{ fontSize:11, color:"#ef4444", marginTop:2 }}>
                Max loss: ${fmt(maxLoss,0)}
              </div>
              <div style={{ fontSize:11, color:"#22c55e" }}>
                Breakeven: ${breakeven.toFixed(2)} ({pct(((breakeven-S0)/S0)*100)})
              </div>
            </div>
          </div>

          {/* Controls */}
          <div style={{ display:"grid",
            gridTemplateColumns:"repeat(auto-fill,minmax(180px,1fr))",
            gap:10, marginBottom:14 }}>

            {/* Stock selector */}
            <div>
              <div style={{ fontSize:9, color:"#065f46", fontWeight:700,
                letterSpacing:1, marginBottom:4 }}>UNDERLYING STOCK</div>
              <select value={tickerKey} onChange={e=>setTickerKey(e.target.value)}
                style={{ width:"100%", background:"#070d0a",
                  border:"1px solid #0f1f18", borderRadius:8,
                  padding:"10px 12px", color:"#94a3b8",
                  fontSize:13, fontWeight:700, outline:"none" }}>
                {Object.keys(STOCKS).map(t=>(
                  <option key={t} value={t}>
                    {t} — {STOCKS[t].name} (${STOCKS[t].price})
                  </option>
                ))}
              </select>
            </div>

            {/* Days to expiry */}
            <div>
              <div style={{ fontSize:9, color:"#065f46", fontWeight:700,
                letterSpacing:1, marginBottom:4 }}>DAYS TO EXPIRY: {daysToExp}</div>
              <input type="range" min={7} max={365} step={1}
                value={daysToExp} onChange={e=>setDaysToExp(+e.target.value)}
                style={{ width:"100%", accentColor:"#22c55e" }} />
              <div style={{ display:"flex", gap:4, marginTop:4 }}>
                {[7,14,30,45,60,90].map(d=>(
                  <button key={d} onClick={()=>setDaysToExp(d)} style={{
                    flex:1, padding:"3px 0", borderRadius:4, border:"none",
                    background:daysToExp===d?"#14532d":"#070d0a",
                    color:daysToExp===d?"#22c55e":"#334155",
                    fontSize:9, fontWeight:700, cursor:"pointer" }}>{d}d</button>
                ))}
              </div>
            </div>

            {/* Strike 1 offset */}
            <div>
              <div style={{ fontSize:9, color:"#065f46", fontWeight:700,
                letterSpacing:1, marginBottom:4 }}>
                STRIKE 1 OFFSET: {strikeOff1>0?"+":""}{strikeOff1}%
                {" "}→ ${K1}
              </div>
              <input type="range" min={-20} max={30} step={1}
                value={strikeOff1} onChange={e=>setStrikeOff1(+e.target.value)}
                style={{ width:"100%", accentColor:"#22c55e" }} />
              <div style={{ fontSize:9, color:"#334155", marginTop:3 }}>
                {moneynessLabel(K1,S0,"call")} ·{" "}
                {stratId==="covered_call"?"Call strike":
                 stratId==="bull_call_spread"?"Long call strike":"Strike"}
              </div>
            </div>

            {/* Strike 2 offset (for collar, spread, protective put) */}
            {["collar","protective_put","cash_secured_put"].includes(stratId) && (
              <div>
                <div style={{ fontSize:9, color:"#065f46", fontWeight:700,
                  letterSpacing:1, marginBottom:4 }}>
                  PUT STRIKE OFFSET: {strikeOff2}% → ${Kput}
                </div>
                <input type="range" min={-30} max={5} step={1}
                  value={strikeOff2} onChange={e=>setStrikeOff2(+e.target.value)}
                  style={{ width:"100%", accentColor:"#6366f1" }} />
                <div style={{ fontSize:9, color:"#334155", marginTop:3 }}>
                  {moneynessLabel(Kput,S0,"put")} · Put strike
                </div>
              </div>
            )}

            {/* Shares */}
            <div>
              <div style={{ fontSize:9, color:"#065f46", fontWeight:700,
                letterSpacing:1, marginBottom:4 }}>SHARES: {shares} ({shares/100} contracts)</div>
              <input type="range" min={100} max={1000} step={100}
                value={shares} onChange={e=>setShares(+e.target.value)}
                style={{ width:"100%", accentColor:"#22c55e" }} />
            </div>

            {/* IV Override */}
            <div>
              <div style={{ fontSize:9, color:"#065f46", fontWeight:700,
                letterSpacing:1, marginBottom:4 }}>
                IMPLIED VOL: {((volOverride??IV)*100).toFixed(0)}%
                {volOverride && (
                  <span onClick={()=>setVolOverride(null)}
                    style={{ color:"#475569", cursor:"pointer",
                      marginLeft:6, fontWeight:500 }}>✕ reset</span>
                )}
              </div>
              <input type="range" min={5} max={120} step={1}
                value={(volOverride??IV)*100}
                onChange={e=>setVolOverride(+e.target.value/100)}
                style={{ width:"100%", accentColor:"#22c55e" }} />
              <div style={{ fontSize:9, color:"#334155", marginTop:3 }}>
                Historical IV for {tickerKey}: {(stock.vol*100).toFixed(0)}%
              </div>
            </div>
          </div>

          {/* Tabs */}
          <div style={{ display:"flex", gap:2, overflowX:"auto" }}>
            {TABS.map(t=>(
              <button key={t} onClick={()=>setTab(t)} style={{
                padding:"10px 16px", borderRadius:"8px 8px 0 0",
                border:"none", cursor:"pointer", fontWeight:700,
                fontSize:11, textTransform:"capitalize", flexShrink:0,
                whiteSpace:"nowrap",
                background:tab===t?"#070d0a":"transparent",
                color:tab===t?"#22c55e":"#0f2018",
                borderBottom:tab===t?"2px solid #22c55e":"2px solid transparent",
                transition:"all 0.2s" }}>{t}</button>
            ))}
          </div>
        </div>
      </div>

      {/* ── BODY ── */}
      <div style={{ maxWidth:1100, margin:"0 auto", padding:"20px 16px" }}>

        {/* ══ BUILDER TAB ══ */}
        {tab==="builder" && (
          <div>
            {/* Strategy selector */}
            <div style={{ display:"grid",
              gridTemplateColumns:"repeat(auto-fill,minmax(200px,1fr))",
              gap:10, marginBottom:16 }}>
              {STRATEGIES.map(s=>(
                <div key={s.id} onClick={()=>{setStratId(s.id);setAiText("");}}
                  style={{ background:stratId===s.id?`${s.color}11`:"#070d0a",
                    border:`1px solid ${stratId===s.id?s.color+"44":"#0f1f18"}`,
                    borderRadius:12, padding:"14px 16px", cursor:"pointer",
                    transition:"all 0.2s" }}>
                  <div style={{ fontSize:22, marginBottom:6 }}>{s.icon}</div>
                  <div style={{ fontSize:13, fontWeight:800,
                    color:stratId===s.id?s.color:"#94a3b8" }}>{s.name}</div>
                  <div style={{ fontSize:10, color:"#334155",
                    lineHeight:1.6, marginTop:4 }}>{s.desc}</div>
                  <div style={{ fontSize:9, color:s.color,
                    marginTop:6, fontWeight:700 }}>{s.sentiment}</div>
                </div>
              ))}
            </div>

            {/* Position summary */}
            <div style={{ background:"#070d0a", border:`1px solid ${strategy?.color}33`,
              borderRadius:14, padding:20, marginBottom:16 }}>
              <div style={{ fontSize:10, color:"#065f46", fontWeight:800,
                letterSpacing:2, marginBottom:14 }}>POSITION SUMMARY — {strategy?.name}</div>

              <div style={{ display:"grid",
                gridTemplateColumns:"repeat(auto-fill,minmax(160px,1fr))",
                gap:10, marginBottom:16 }}>
                {[
                  { l:"Stock Price",     v:`$${S0}` },
                  { l:"Call Strike",     v:`$${K1}`,   sub:moneynessLabel(K1,S0,"call") },
                  ...(["collar","protective_put","cash_secured_put"].includes(stratId)?
                    [{ l:"Put Strike", v:`$${Kput}`, sub:moneynessLabel(Kput,S0,"put") }]:[]),
                  { l:"Days to Expiry",  v:daysToExp },
                  { l:"Implied Vol",     v:`${(IV*100).toFixed(0)}%` },
                  { l:"Call Price (BSM)",v:fmtP(callBS.price) },
                  ...(["collar","protective_put","cash_secured_put"].includes(stratId)?
                    [{ l:"Put Price (BSM)", v:fmtP(putBS.price) }]:[]),
                ].map(s=>(
                  <div key={s.l} style={{ background:"#040708",
                    borderRadius:8, padding:"10px 12px" }}>
                    <div style={{ fontSize:9, color:"#065f46",
                      fontWeight:700, letterSpacing:1 }}>{s.l}</div>
                    <div style={{ fontSize:16, fontWeight:800,
                      color:"#f1f5f9", marginTop:2 }}>{s.v}</div>
                    {s.sub && <div style={{ fontSize:9,
                      color:"#475569", marginTop:1 }}>{s.sub}</div>}
                  </div>
                ))}
              </div>

              {/* Economics */}
              <div style={{ display:"grid",
                gridTemplateColumns:"1fr 1fr 1fr 1fr",
                gap:8 }}>
                {[
                  { l:"Net Premium",
                    v:`${netPremium>=0?"+":""}${fmtP(netPremium*100)}/contract`,
                    c:netPremium>=0?"#22c55e":"#ef4444",
                    sub:netPremium>=0?"You receive":"You pay" },
                  { l:"Max Gain",
                    v:maxGain===Infinity?"Unlimited":`$${fmt(maxGain,0)}`,
                    c:"#22c55e", sub:"Best case" },
                  { l:"Max Loss",
                    v:`$${fmt(maxLoss,0)}`,
                    c:"#ef4444", sub:"Worst case" },
                  { l:"Breakeven",
                    v:`$${breakeven.toFixed(2)}`,
                    c:"#f59e0b",
                    sub:pct(((breakeven-S0)/S0)*100)+" from here" },
                ].map(s=>(
                  <div key={s.l} style={{ background:"#040708",
                    border:`1px solid ${s.c}22`,
                    borderRadius:8, padding:"12px 14px" }}>
                    <div style={{ fontSize:9, color:"#065f46",
                      fontWeight:700, letterSpacing:1 }}>{s.l}</div>
                    <div style={{ fontSize:14, fontWeight:900,
                      color:s.c, marginTop:3 }}>{s.v}</div>
                    <div style={{ fontSize:9, color:"#334155",
                      marginTop:2 }}>{s.sub}</div>
                  </div>
                ))}
              </div>
            </div>

            {/* When to use */}
            <div style={{ display:"grid",
              gridTemplateColumns:"1fr 1fr", gap:14 }}>
              <div style={{ background:"#070d0a", border:"1px solid #0f1f18",
                borderRadius:12, padding:16 }}>
                <div style={{ fontSize:10, color:"#065f46", fontWeight:800,
                  letterSpacing:2, marginBottom:10 }}>✓ BEST USED WHEN</div>
                <div style={{ fontSize:12, color:"#94a3b8",
                  lineHeight:1.8 }}>{strategy?.best}</div>
              </div>
              <div style={{ background:"#070d0a", border:"1px solid #0f1f18",
                borderRadius:12, padding:16 }}>
                <div style={{ fontSize:10, color:"#7f1d1d", fontWeight:800,
                  letterSpacing:2, marginBottom:10 }}>⚠️ KEY RISK</div>
                <div style={{ fontSize:12, color:"#94a3b8",
                  lineHeight:1.8 }}>{strategy?.risk}</div>
              </div>
            </div>
          </div>
        )}

        {/* ══ PAYOFF TAB ══ */}
        {tab==="payoff" && (
          <div>
            {/* The signature P&L payoff diagram */}
            <div style={{ background:"#070d0a", border:"1px solid #0f1f18",
              borderRadius:14, padding:"16px 8px", marginBottom:14 }}>
              <div style={{ paddingLeft:12, marginBottom:4 }}>
                <div style={{ fontSize:10, color:"#065f46", fontWeight:800,
                  letterSpacing:2 }}>P&L PAYOFF AT EXPIRY — {strategy?.name}</div>
                <div style={{ fontSize:11, color:"#334155", marginTop:2 }}>
                  {tickerKey} @ ${S0} · Strike ${K1}
                  {["collar","protective_put","cash_secured_put"].includes(stratId)
                    ? ` · Put $${Kput}` : ""}
                  {" "}· {daysToExp}d to expiry
                </div>
              </div>
              <ResponsiveContainer width="100%" height={320}>
                <ComposedChart data={payoffData}
                  margin={{left:0,right:10,top:10,bottom:0}}>
                  <CartesianGrid strokeDasharray="2 4" stroke="#0f1f18" />
                  <XAxis dataKey="price"
                    tick={{fill:"#1e3a2e",fontSize:10}} tickLine={false}
                    tickFormatter={v=>`$${v.toFixed(0)}`}
                    interval={Math.floor(payoffData.length/8)} />
                  <YAxis tick={{fill:"#065f46",fontSize:9}} tickLine={false}
                    width={65}
                    tickFormatter={v=>v>=0?`+$${v.toFixed(0)}`:`-$${Math.abs(v).toFixed(0)}`} />
                  <Tooltip contentStyle={{background:"#070d0a",
                    border:"1px solid #0f1f18",borderRadius:8,fontSize:12}}
                    formatter={(v)=>[v>=0?`Profit: $${v.toFixed(2)}`:`Loss: -$${Math.abs(v).toFixed(2)}`,"P&L"]}
                    labelFormatter={v=>`Stock @ $${(+v).toFixed(2)}`} />
                  <ReferenceLine y={0} stroke="#334155" strokeWidth={1.5} />
                  <ReferenceLine x={S0} stroke="#f59e0b" strokeDasharray="5 3"
                    label={{value:"Current",fill:"#f59e0b",fontSize:9,position:"top"}} />
                  <ReferenceLine x={breakeven} stroke="#22c55e" strokeDasharray="4 2"
                    label={{value:"Breakeven",fill:"#22c55e",fontSize:9,position:"top"}} />
                  {/* Profit area (green) */}
                  <Area type="monotone" dataKey="pnl"
                    stroke={strategy?.color||"#22c55e"} strokeWidth={2.5}
                    fill="none" dot={false} name="P&L at expiry"
                    activeDot={{r:4,fill:strategy?.color}} />
                  {/* Shade profit zones */}
                  {payoffData.filter(p=>p.pnl>0).length > 0 && (
                    <ReferenceLine y={0} stroke="transparent" />
                  )}
                </ComposedChart>
              </ResponsiveContainer>
              <div style={{ display:"flex", gap:16, paddingLeft:12,
                marginTop:6, fontSize:10, color:"#334155" }}>
                <span style={{ color:"#f59e0b" }}>│ Current price</span>
                <span style={{ color:"#22c55e" }}>│ Breakeven</span>
                <span>Strategy settles at expiry — early exit changes curve shape</span>
              </div>
            </div>

            {/* Scenario P&L table */}
            <div style={{ background:"#070d0a", border:"1px solid #0f1f18",
              borderRadius:14, overflow:"hidden" }}>
              <div style={{ padding:"10px 16px", background:"#040708",
                fontSize:10, color:"#065f46", fontWeight:800, letterSpacing:2 }}>
                P&L AT EXPIRY — PRICE SCENARIOS
              </div>
              {[-30,-20,-10,-5,0,5,10,20,30].map(chg=>{
                const targetPrice = S0*(1+chg/100);
                const row = payoffData.reduce((closest,p)=>
                  Math.abs(p.price-targetPrice) < Math.abs(closest.price-targetPrice)
                    ? p : closest, payoffData[0]);
                return (
                  <div key={chg} style={{ display:"grid",
                    gridTemplateColumns:"80px 80px 100px 100px 1fr",
                    gap:8, padding:"10px 16px", fontSize:12,
                    background:chg===0?"#0a1410":"#070d0a",
                    borderBottom:"1px solid #0f1f18",
                    alignItems:"center" }}>
                    <div style={{ fontWeight:700,
                      color:chg>0?"#22c55e":chg<0?"#ef4444":"#f59e0b" }}>
                      {chg>0?"+":""}{chg}%
                    </div>
                    <div style={{ color:"#94a3b8" }}>${targetPrice.toFixed(1)}</div>
                    <div style={{ fontWeight:800,
                      color:row.pnl>0?"#22c55e":row.pnl<0?"#ef4444":"#f59e0b" }}>
                      {row.pnl>=0?"+":""}{fmtP(row.pnl)}
                    </div>
                    <div style={{ color:"#475569",fontSize:11 }}>
                      {(row.pnl/Math.abs(maxLoss)*100).toFixed(0)}% of max loss
                    </div>
                    <div style={{ height:6, background:"#0f1f18",
                      borderRadius:3, overflow:"hidden" }}>
                      <div style={{
                        width:`${Math.min(Math.abs(row.pnl)/(Math.abs(maxLoss)||1)*100,100)}%`,
                        height:"100%", borderRadius:3,
                        background:row.pnl>=0?"#22c55e":"#ef4444" }} />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* ══ GREEKS TAB ══ */}
        {tab==="greeks" && (
          <div>
            {/* Greeks grid */}
            <div style={{ marginBottom:16 }}>
              <div style={{ fontSize:10, color:"#065f46", fontWeight:800,
                letterSpacing:2, marginBottom:12 }}>CALL @ ${K1} — OPTION GREEKS</div>
              <div style={{ display:"grid",
                gridTemplateColumns:"repeat(auto-fill,minmax(160px,1fr))", gap:10 }}>
                <GreekPill label="DELTA (Δ)"
                  value={callBS.delta.toFixed(3)}
                  desc={`Stock moves $1 → option moves $${(callBS.delta).toFixed(2)}`} />
                <GreekPill label="GAMMA (Γ)"
                  value={callBS.gamma.toFixed(4)}
                  desc="Delta change per $1 stock move" color="#a78bfa" />
                <GreekPill label="THETA (Θ)"
                  value={`$${callBS.theta.toFixed(3)}/day`}
                  desc="Time decay — value lost per day" color="#ef4444" />
                <GreekPill label="VEGA (V)"
                  value={`$${callBS.vega.toFixed(3)}`}
                  desc="Value change per 1% IV move" color="#f59e0b" />
                <GreekPill label="PRICE (BSM)"
                  value={fmtP(callBS.price)}
                  desc={`Per share · $${(callBS.price*100).toFixed(2)}/contract`} color="#22c55e" />
                <GreekPill label="IV"
                  value={`${(IV*100).toFixed(0)}%`}
                  desc="Implied volatility used" color="#06b6d4" />
              </div>
            </div>

            {["collar","protective_put","cash_secured_put"].includes(stratId) && (
              <div style={{ marginBottom:16 }}>
                <div style={{ fontSize:10, color:"#065f46", fontWeight:800,
                  letterSpacing:2, marginBottom:12 }}>PUT @ ${Kput} — OPTION GREEKS</div>
                <div style={{ display:"grid",
                  gridTemplateColumns:"repeat(auto-fill,minmax(160px,1fr))", gap:10 }}>
                  <GreekPill label="DELTA (Δ)"
                    value={putBS.delta.toFixed(3)}
                    desc="Negative — rises when stock falls" color="#6366f1" />
                  <GreekPill label="THETA (Θ)"
                    value={`$${putBS.theta.toFixed(3)}/day`}
                    desc="Time decay per day" color="#ef4444" />
                  <GreekPill label="VEGA (V)"
                    value={`$${putBS.vega.toFixed(3)}`}
                    desc="Value change per 1% IV move" color="#f59e0b" />
                  <GreekPill label="PRICE (BSM)"
                    value={fmtP(putBS.price)}
                    desc={`Per share · $${(putBS.price*100).toFixed(2)}/contract`}
                    color="#22c55e" />
                </div>
              </div>
            )}

            {/* Vol sensitivity table */}
            <div style={{ background:"#070d0a", border:"1px solid #0f1f18",
              borderRadius:14, overflow:"hidden", marginBottom:14 }}>
              <div style={{ padding:"10px 16px", background:"#040708",
                fontSize:10, color:"#065f46", fontWeight:800, letterSpacing:2 }}>
                VOLATILITY SENSITIVITY — HOW PRICE CHANGES WITH IV
              </div>
              <div style={{ display:"grid",
                gridTemplateColumns:"1fr 1fr 1fr 80px",
                gap:8, padding:"8px 16px",
                fontSize:9, color:"#065f46", fontWeight:700, letterSpacing:1 }}>
                <div>IV SCENARIO</div>
                <div>CALL @ ${K1}</div>
                <div>PUT @ ${Kput}</div>
                <div>CHANGE</div>
              </div>
              {volSensitivity.map((row,i)=>{
                const isBase = i===2;
                return (
                  <div key={row.vol} style={{ display:"grid",
                    gridTemplateColumns:"1fr 1fr 1fr 80px",
                    gap:8, padding:"10px 16px", fontSize:12,
                    background:isBase?"#0a1410":"#070d0a",
                    borderBottom:"1px solid #0f1f18", alignItems:"center" }}>
                    <div style={{ fontWeight:isBase?800:400,
                      color:isBase?"#22c55e":"#94a3b8" }}>
                      {row.vol}{isBase?" (current)":""}
                    </div>
                    <div style={{ color:"#f1f5f9", fontWeight:700 }}>{fmtP(row.call)}</div>
                    <div style={{ color:"#f1f5f9", fontWeight:700 }}>{fmtP(row.put)}</div>
                    <div style={{ fontSize:10,
                      color:i>2?"#22c55e":i<2?"#ef4444":"#f59e0b" }}>
                      {i===2?"baseline":i>2?"↑ vol":"↓ vol"}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Time decay chart */}
            <div style={{ background:"#070d0a", border:"1px solid #0f1f18",
              borderRadius:14, padding:"16px 8px" }}>
              <div style={{ fontSize:10, color:"#065f46", fontWeight:800,
                letterSpacing:2, paddingLeft:12, marginBottom:10 }}>
                TIME DECAY — CALL PRICE AS DAYS TO EXPIRY DECREASE
              </div>
              <ResponsiveContainer width="100%" height={200}>
                <LineChart
                  data={[90,75,60,45,30,21,14,10,7,5,3,1].map(d=>({
                    days:d,
                    price:+blackScholes({S:S0,K:K1,T:d/365,sigma:IV,type:"call",q}).price.toFixed(2)
                  }))}
                  margin={{left:0,right:10,top:4,bottom:0}}>
                  <CartesianGrid strokeDasharray="2 4" stroke="#0f1f18" />
                  <XAxis dataKey="days" tick={{fill:"#1e3a2e",fontSize:10}}
                    tickLine={false} reversed
                    label={{value:"Days remaining",fill:"#334155",fontSize:9,position:"bottom",offset:-2}} />
                  <YAxis tick={{fill:"#065f46",fontSize:9}} tickLine={false}
                    width={45} tickFormatter={v=>`$${v.toFixed(1)}`} />
                  <Tooltip contentStyle={{background:"#070d0a",
                    border:"1px solid #0f1f18",borderRadius:8,fontSize:11}}
                    formatter={(v)=>[`$${v.toFixed(2)}`,"Call Price"]}
                    labelFormatter={v=>`${v} days left`} />
                  <ReferenceLine x={daysToExp}
                    stroke="#f59e0b" strokeDasharray="4 2"
                    label={{value:"Now",fill:"#f59e0b",fontSize:9}} />
                  <Line dataKey="price" stroke="#ef4444" strokeWidth={2}
                    dot={{fill:"#ef4444",r:3}} name="Call Price" />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>
        )}

        {/* ══ STRATEGIES TAB ══ */}
        {tab==="strategies" && (
          <div>
            {STRATEGIES.map(s=>(
              <div key={s.id}
                onClick={()=>{setStratId(s.id);setTab("builder");}}
                style={{ background:stratId===s.id?`${s.color}11`:"#070d0a",
                  border:`1px solid ${stratId===s.id?s.color+"44":"#0f1f18"}`,
                  borderRadius:14, padding:20, marginBottom:12, cursor:"pointer",
                  transition:"all 0.2s" }}>
                <div style={{ display:"flex", gap:14,
                  alignItems:"flex-start", flexWrap:"wrap" }}>
                  <div style={{ fontSize:32 }}>{s.icon}</div>
                  <div style={{ flex:1 }}>
                    <div style={{ fontSize:15, fontWeight:800,
                      color:s.color, marginBottom:6 }}>{s.name}</div>
                    <div style={{ fontSize:12, color:"#94a3b8",
                      lineHeight:1.7, marginBottom:8 }}>{s.desc}</div>
                    <div style={{ display:"flex", gap:16, flexWrap:"wrap",
                      fontSize:11 }}>
                      <span>
                        <span style={{ color:"#334155" }}>Sentiment: </span>
                        <span style={{ color:s.color, fontWeight:700 }}>{s.sentiment}</span>
                      </span>
                    </div>
                  </div>
                  <div style={{ minWidth:200 }}>
                    <div style={{ fontSize:10, color:"#065f46",
                      fontWeight:700, letterSpacing:1, marginBottom:4 }}>✓ WHEN TO USE</div>
                    <div style={{ fontSize:11, color:"#475569",
                      lineHeight:1.7, marginBottom:8 }}>{s.best}</div>
                    <div style={{ fontSize:10, color:"#7f1d1d",
                      fontWeight:700, letterSpacing:1, marginBottom:4 }}>⚠️ RISK</div>
                    <div style={{ fontSize:11, color:"#475569",
                      lineHeight:1.7 }}>{s.risk}</div>
                  </div>
                </div>
              </div>
            ))}

            {/* Options basics cheatsheet */}
            <div style={{ background:"#070d0a", border:"1px solid #0f1f18",
              borderRadius:14, padding:20, marginTop:8 }}>
              <div style={{ fontSize:10, color:"#065f46", fontWeight:800,
                letterSpacing:2, marginBottom:14 }}>OPTIONS CHEATSHEET</div>
              {[
                ["Call option","Right to BUY shares at strike price before expiry","Bullish"],
                ["Put option","Right to SELL shares at strike price before expiry","Bearish"],
                ["ITM","In-The-Money — intrinsic value exists now","Profitable if exercised today"],
                ["ATM","At-The-Money — strike ≈ stock price","Highest time value"],
                ["OTM","Out-of-The-Money — no intrinsic value yet","Cheapest, riskiest"],
                ["IV (Implied Vol)","Market's forecast of future volatility — the 'price' of uncertainty","High IV = expensive options"],
                ["Theta","Time decay. Every day you lose option value. Time is your enemy when LONG options.","Sell options to profit from theta"],
                ["Delta","How much option moves per $1 stock move. Call Δ=0.5 → option gains $0.50 if stock +$1.","Hedge ratio"],
              ].map(([term,def,note])=>(
                <div key={term} style={{ display:"flex", gap:12,
                  marginBottom:10, borderBottom:"1px solid #0f1f18",
                  paddingBottom:10 }}>
                  <div style={{ width:120, fontSize:11, fontWeight:800,
                    color:"#22c55e", flexShrink:0 }}>{term}</div>
                  <div>
                    <div style={{ fontSize:11, color:"#94a3b8",
                      lineHeight:1.6 }}>{def}</div>
                    <div style={{ fontSize:10, color:"#334155",
                      marginTop:2 }}>{note}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ══ AI ADVISOR TAB ══ */}
        {tab==="ai advisor" && (
          <div>
            <div style={{ background:"#070d0a", border:"1px solid #0f1f18",
              borderRadius:14, padding:24, marginBottom:14 }}>
              <div style={{ display:"flex", justifyContent:"space-between",
                alignItems:"flex-start", flexWrap:"wrap",
                gap:12, marginBottom:20 }}>
                <div>
                  <div style={{ fontSize:11, fontWeight:800,
                    color:"#22c55e", letterSpacing:2 }}>AI OPTIONS STRATEGIST</div>
                  <div style={{ fontSize:13, color:"#065f46", marginTop:3 }}>
                    {strategy?.name} · {tickerKey} · {daysToExp}d · IV {(IV*100).toFixed(0)}%
                  </div>
                </div>
                <button onClick={getAIStrategy} disabled={aiLoading} style={{
                  background:"linear-gradient(135deg,#14532d,#22c55e)",
                  color:"#fff", border:"none", borderRadius:10,
                  padding:"12px 24px", fontWeight:800, fontSize:13,
                  cursor:"pointer", opacity:aiLoading?0.7:1 }}>
                  {aiLoading?"Analysing…":"Get Strategy Brief"}
                </button>
              </div>

              {/* Position snapshot */}
              <div style={{ display:"grid",
                gridTemplateColumns:"repeat(auto-fill,minmax(120px,1fr))",
                gap:8, marginBottom:20 }}>
                {[
                  { l:"Strategy",   v:strategy?.name,  c:strategy?.color },
                  { l:"Stock",      v:tickerKey,        c:"#f8fafc" },
                  { l:"Call Strike",v:`$${K1}`,         c:"#22c55e" },
                  { l:"Days",       v:daysToExp,        c:"#f59e0b" },
                  { l:"Net Premium",v:`${netPremium>=0?"+":""}${fmtP(netPremium*100)}`,
                    c:netPremium>=0?"#22c55e":"#ef4444" },
                  { l:"Breakeven",  v:`$${breakeven.toFixed(1)}`,c:"#f59e0b" },
                ].map(s=>(
                  <div key={s.l} style={{ background:"#040708",
                    borderRadius:8, padding:"8px 12px" }}>
                    <div style={{ fontSize:9, color:"#065f46", fontWeight:700 }}>{s.l}</div>
                    <div style={{ fontSize:13, fontWeight:800,
                      color:s.c, marginTop:2 }}>{s.v}</div>
                  </div>
                ))}
              </div>

              {aiText ? (
                <div style={{ borderLeft:"3px solid #22c55e", paddingLeft:20 }}>
                  <div style={{ fontSize:13, color:"#cbd5e1",
                    lineHeight:2, whiteSpace:"pre-wrap" }}>{aiText}</div>
                </div>
              ) : (
                <div style={{ textAlign:"center", padding:"40px 0",
                  color:"#065f46" }}>
                  <div style={{ fontSize:40, marginBottom:12 }}>📊</div>
                  <div style={{ fontSize:13 }}>
                    Configure your strategy above, then click "Get Strategy Brief"
                    for a Goldman Sachs options desk–style analysis covering
                    IV assessment, strike selection, exit plan, and alternatives.
                  </div>
                </div>
              )}
            </div>

            {/* Risk rules */}
            <div style={{ background:"#070d0a", border:"1px solid #0f1f18",
              borderRadius:14, padding:20 }}>
              <div style={{ fontSize:10, color:"#065f46", fontWeight:800,
                letterSpacing:2, marginBottom:14 }}>
                THE 7 RULES OF OPTIONS RISK MANAGEMENT
              </div>
              {[
                ["Never risk more than 2% of portfolio on a single options trade.",
                 "Options can go to zero. Size accordingly, not optimistically.","#22c55e"],
                ["Sell volatility when IV is high, buy it when IV is low.",
                 "IV reverts to mean. Selling expensive options in high-IV environments is the edge most retail traders miss.","#f59e0b"],
                ["Time is your enemy when you're long options.",
                 "Theta decay accelerates in the last 30 days. Close long positions before the theta cliff, or go shorter expiry with smaller size.","#ef4444"],
                ["Always know your max loss before entering.",
                 "If you can't clearly state the worst case in dollars, you don't understand the position.","#22c55e"],
                ["Use spreads instead of naked options when possible.",
                 "Defined-risk structures cap your loss AND reduce margin requirements. Win-win.","#a78bfa"],
                ["Exit winners at 50% of max profit — don't get greedy.",
                 "Statistically, taking 50% early lets you put capital to work on the next trade without waiting for expiry.","#06b6d4"],
                ["Always have a hedge. The purpose of options is protection, not speculation.",
                 "If you're using options purely for leverage without a hedge, you're speculating. That's fine — but call it what it is.","#f59e0b"],
              ].map(([rule,detail,color],i)=>(
                <div key={i} style={{ display:"flex", gap:12,
                  marginBottom:14, alignItems:"flex-start" }}>
                  <div style={{ width:22, height:22, borderRadius:"50%",
                    background:"#0a1410", color, fontWeight:900,
                    fontSize:10, display:"flex", flexShrink:0,
                    alignItems:"center", justifyContent:"center" }}>{i+1}</div>
                  <div>
                    <div style={{ fontSize:12, fontWeight:800,
                      color:"#f1f5f9", marginBottom:3 }}>{rule}</div>
                    <div style={{ fontSize:11, color:"#475569",
                      lineHeight:1.7 }}>{detail}</div>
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
        ::-webkit-scrollbar-track { background:#040708 }
        ::-webkit-scrollbar-thumb { background:#0f1f18; border-radius:2px }
        input::placeholder { color:#065f46 }
        select option { background:#070d0a }
        input[type=range] { cursor:pointer }
        @media (max-width: 640px) {
          .responsive-2col { grid-template-columns: 1fr !important }
        }
      `}</style>
    </div>
  );
}
