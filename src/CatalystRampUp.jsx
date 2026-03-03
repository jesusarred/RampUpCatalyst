import { useState, useMemo } from "react";
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, ReferenceLine, CartesianGrid, ComposedChart, Line, Area } from "recharts";

const SKU_DATA = [
  { id: 1, sku: "BA-S35NC",  size: "35ml", sterile: false, annualVol: 392000 },
  { id: 2, sku: "BP-S35NC",  size: "35ml", sterile: false, annualVol: 686000 },
  { id: 3, sku: "PNM-S35NC", size: "35ml", sterile: true,  annualVol: 8722000 },
  { id: 4, sku: "BA-S60NC",  size: "60ml", sterile: false, annualVol: 441000 },
  { id: 5, sku: "BP-S60NC",  size: "60ml", sterile: false, annualVol: 735000 },
  { id: 6, sku: "PNM-S60NC", size: "60ml", sterile: true,  annualVol: 13524000 },
];
const WEEKS_PER_YEAR = 50;
const FONT = "'JetBrains Mono', 'Fira Code', monospace";
const RAMP_PROFILES = {
  aggressive: { label: "Aggressive", startPct: 50, stepPct: 10, weeks: 6 },
  normal:     { label: "Normal",     startPct: 40, stepPct: 10, weeks: 8 },
  extended:   { label: "Extended",   startPct: 30, stepPct: 10, weeks: 10 },
};
const THEMES = {
  dark: {
    sterile35: "#0D9488", nonSterile35: "#2DD4BF", sterile60: "#7C3AED", nonSterile60: "#A78BFA",
    toolingExtra: "#F59E0B", bg: "#0F172A", card: "#1E293B", input: "#334155", border: "#475569",
    text: "#F8FAFC", textDim: "#94A3B8", accent: "#38BDF8", danger: "#EF4444",
    tooltipBg: "#1E293B", shadow: "0 4px 12px rgba(0,0,0,0.3)",
  },
  light: {
    sterile35: "#0D9488", nonSterile35: "#5EEAD4", sterile60: "#7C3AED", nonSterile60: "#C4B5FD",
    toolingExtra: "#D97706", bg: "#F1F5F9", card: "#FFFFFF", input: "#FFFFFF", border: "#CBD5E1",
    text: "#0F172A", textDim: "#64748B", accent: "#0369A1", danger: "#DC2626",
    tooltipBg: "#FFFFFF", shadow: "0 4px 12px rgba(0,0,0,0.08)",
  },
};

// Parse date string as local (avoids UTC midnight shifting to previous day in west timezones)
function localDate(s) { const [y,m,d] = s.split("-").map(Number); return new Date(y, m-1, d); }
function getMonday(d) { d = new Date(d); const dy = d.getDay(); d.setDate(d.getDate() - dy + (dy===0?-6:1)); d.setHours(0,0,0,0); return d; }
function addWks(d, n) { d = new Date(d); d.setDate(d.getDate() + n*7); return d; }
function fmtWk(d) { return `${d.toLocaleDateString("en-US",{month:"short"})} ${d.getDate()}`; }
function genWks(s, e) { const w=[]; let c=getMonday(localDate(s)); e=localDate(e); while(c<=e){w.push(new Date(c));c=addWks(c,1);} return w; }
function buildRamp(p) {
  // Distribute ramp from startPct to 100% across exactly p.weeks
  // Uses mix of 5% and 10% steps to fill all weeks naturally
  const {startPct, weeks} = p;
  const steps = weeks - 1;
  if(steps <= 0) return [1];
  const totalGain = 100 - startPct;
  // How many 10% steps fit? Remainder gets 5% steps
  // We want: n10*10 + n5*5 = totalGain, n10+n5 = steps
  // n10 = (totalGain - 5*steps) / 5
  const n10 = Math.round((totalGain - 5 * steps) / 5);
  const n5 = steps - n10;
  // Build increment list: alternate 10s and 5s for natural feel
  const incs = [];
  let i10 = 0, i5 = 0;
  for(let i = 0; i < steps; i++) {
    // Alternate: put 10% on odd positions, 5% on even (or vice versa)
    if(i10 < n10 && (i % 2 === 0 || i5 >= n5)) { incs.push(10); i10++; }
    else if(i5 < n5) { incs.push(5); i5++; }
    else { incs.push(10); i10++; }
  }
  // Adjust if sum doesn't match exactly (rounding edge cases)
  let sum = incs.reduce((a,b)=>a+b,0);
  let idx = incs.length - 1;
  while(sum !== totalGain && idx >= 0) {
    const diff = totalGain - sum;
    if(diff > 0) { incs[idx] += Math.min(diff, 5); }
    else { incs[idx] = Math.max(5, incs[idx] + diff); }
    sum = incs.reduce((a,b)=>a+b,0);
    idx--;
  }
  const r = [startPct / 100];
  let cum = startPct;
  for(const inc of incs) { cum += inc; r.push(Math.min(cum, 100) / 100); }
  return r;
}
function fmt(n) { if(n>=1e6) return (n/1e6).toFixed(2)+"M"; if(n>=1e3) return (n/1e3).toFixed(1)+"K"; return n.toFixed(0); }
function fmtClean(n) { if(n>=1e6) return (n/1e6).toFixed(1)+"M"; if(n>=1e3) return Math.round(n/1e3).toString(); return n.toFixed(0); }

// Compact UI
function Sl({label,value,onChange,min,max,step=1,unit="",disabled=false,T}){return(
  <div style={{marginBottom:3}}>
    <div style={{display:"flex",justifyContent:"space-between"}}>
      <span style={{color:T.textDim,fontSize:12,fontFamily:FONT}}>{label}</span>
      <span style={{color:disabled?T.textDim:T.accent,fontSize:13,fontWeight:700,fontFamily:FONT}}>{value}{unit}</span>
    </div>
    <input type="range" min={min} max={max} step={step} value={value} onChange={e=>onChange(+e.target.value)} disabled={disabled}
      style={{width:"100%",accentColor:T.accent,opacity:disabled?0.3:1,height:3}}/>
  </div>
);}
function DI({label,value,onChange,T}){return(
  <div style={{marginBottom:3}}>
    <label style={{color:T.textDim,fontSize:12,display:"block",marginBottom:1,fontFamily:FONT}}>{label}</label>
    <input type="date" value={value} onChange={e=>onChange(e.target.value)}
      style={{background:T.input,color:T.text,border:`1px solid ${T.border}`,borderRadius:4,padding:"4px 7px",fontSize:13,width:"100%",boxSizing:"border-box",fontFamily:FONT}}/>
  </div>
);}
function Se({label,value,onChange,options,T}){return(
  <div style={{marginBottom:3}}>
    <label style={{color:T.textDim,fontSize:12,display:"block",marginBottom:1,fontFamily:FONT}}>{label}</label>
    <select value={value} onChange={e=>onChange(e.target.value)}
      style={{background:T.input,color:T.text,border:`1px solid ${T.border}`,borderRadius:4,padding:"4px 7px",fontSize:13,width:"100%",boxSizing:"border-box",fontFamily:FONT}}>
      {options.map(o=><option key={o.value} value={o.value}>{o.label}</option>)}
    </select>
  </div>
);}
function Bt({active,onClick,children,color,T}){
  const bg=active?(color||T.accent):"transparent";
  return <button onClick={onClick} style={{background:bg,color:active?"#FFF":T.textDim,border:`1px solid ${active?bg:T.border}`,borderRadius:4,padding:"4px 10px",fontSize:12,cursor:"pointer",fontWeight:active?700:400,fontFamily:FONT,lineHeight:1.4,transition:"all 0.15s"}}>{children}</button>;
}
function Sc({title,children,color,T,defaultOpen=true}){
  const [open,setOpen]=useState(defaultOpen);
  return(
    <div style={{background:T.card,borderRadius:5,border:`1px solid ${T.border}`,borderLeft:color?`3px solid ${color}`:undefined,overflow:"hidden"}}>
      {title&&<div onClick={()=>setOpen(!open)} style={{color:T.text,fontSize:12,fontWeight:700,padding:"6px 8px",fontFamily:FONT,textTransform:"uppercase",letterSpacing:.7,cursor:"pointer",display:"flex",justifyContent:"space-between",alignItems:"center",userSelect:"none"}}>
        <span>{title}</span>
        <span style={{fontSize:10,color:T.textDim,transition:"transform 0.2s",transform:open?"rotate(0)":"rotate(-90deg)"}}>▼</span>
      </div>}
      {open&&<div style={{padding:"0 8px 6px"}}>{children}</div>}
    </div>
  );
}
function Cd({title,children,style={},T}){return(
  <div style={{background:T.card,borderRadius:6,padding:12,border:`1px solid ${T.border}`,boxShadow:T.shadow,...style}}>
    {title&&<h3 style={{color:T.text,fontSize:15,marginTop:0,marginBottom:6,fontFamily:FONT,fontWeight:700}}>{title}</h3>}
    {children}
  </div>
);}

// Clickable legend
function CLeg({items,hidden,onToggle,T}){return(
  <div style={{display:"flex",flexWrap:"wrap",gap:"2px 14px",marginBottom:6,justifyContent:"center"}}>
    {items.map((it,i)=>{
      const off=hidden.has(it.key);
      return(
        <div key={i} onClick={()=>onToggle(it.key)} style={{display:"flex",alignItems:"center",gap:5,cursor:"pointer",opacity:off?0.25:1,transition:"opacity 0.2s",padding:"3px 0"}}>
          <div style={{width:12,height:12,borderRadius:2,background:it.color,flexShrink:0}}/>
          <span style={{fontSize:13,fontFamily:FONT,color:T.textDim,userSelect:"none",textDecoration:off?"line-through":"none"}}>{it.name}</span>
        </div>
      );
    })}
  </div>
);}

export default function CatalystRampUp(){
  const [theme,setTheme]=useState("light"); const T=THEMES[theme];
  const [start35,setStart35]=useState("2026-04-20");
  const [start60,setStart60]=useState("2026-04-20");
  const [plan35,setPlan35]=useState("normal");
  const [plan60,setPlan60]=useState("normal");
  const [showSize,setShowSize]=useState("all");
  const [showType,setShowType]=useState("all");
  // Refurbished molds - independent per size
  const [mold35on,setMold35on]=useState(false);
  const [mold35pct,setMold35pct]=useState(30);
  const [mold35start,setMold35start]=useState("2026-07-06");
  const [mold60on,setMold60on]=useState(false);
  const [mold60pct,setMold60pct]=useState(20);
  const [mold60start,setMold60start]=useState("2026-07-06");
  const [decShutdown,setDecShutdown]=useState(false);
  const [hiddenBar,setHiddenBar]=useState(new Set());
  const [hiddenCum,setHiddenCum]=useState(new Set());
  const toggleBar=k=>setHiddenBar(p=>{const n=new Set(p);n.has(k)?n.delete(k):n.add(k);return n;});
  const toggleCum=k=>setHiddenCum(p=>{const n=new Set(p);n.has(k)?n.delete(k):n.add(k);return n;});

  const END_DATE="2026-12-31";

  const chartData=useMemo(()=>{
    const d35=localDate(start35),d60=localDate(start60);
    const earliest=d35<d60?d35:d60;
    const eStr=`${earliest.getFullYear()}-${String(earliest.getMonth()+1).padStart(2,'0')}-${String(earliest.getDate()).padStart(2,'0')}`;
    const allWks=genWks(eStr,END_DATE);
    const r35=buildRamp(RAMP_PROFILES[plan35]),r60=buildRamp(RAMP_PROFILES[plan60]);
    const s35=getMonday(localDate(start35)),s60=getMonday(localDate(start60));
    const tD35=mold35on?getMonday(localDate(mold35start)):null;
    const tD60=mold60on?getMonday(localDate(mold60start)):null;
    return allWks.map(wd=>{
      const res={week:fmtWk(wd),weekDate:wd,sterile35:0,nonSterile35:0,sterile60:0,nonSterile60:0,toolingSterile35:0,toolingNonSterile35:0,toolingSterile60:0,toolingNonSterile60:0};
      SKU_DATA.forEach(sk=>{
        const wv=sk.annualVol/WEEKS_PER_YEAR,is35=sk.size==="35ml",sd=is35?s35:s60,rp=is35?r35:r60;
        const ws=Math.round((wd-sd)/(7*864e5));
        let pct=0;if(ws>=0)pct=ws<rp.length?rp[ws]:1;
        const key=sk.sterile?(is35?"sterile35":"sterile60"):(is35?"nonSterile35":"nonSterile60");
        res[key]+=wv*pct;
        const moldOn=is35?mold35on:mold60on;
        const moldDate=is35?tD35:tD60;
        const moldPct=is35?mold35pct:mold60pct;
        if(moldOn&&moldDate&&wd>=moldDate) res["tooling"+key.charAt(0).toUpperCase()+key.slice(1)]+=wv*pct*(moldPct/100);
      });
      if(decShutdown&&wd.getMonth()===11&&wd.getDate()>=15){
        ["sterile35","nonSterile35","sterile60","nonSterile60","toolingSterile35","toolingNonSterile35","toolingSterile60","toolingNonSterile60"].forEach(k=>res[k]=0);
        res.shutdown=true;
      }
      return res;
    });
  },[start35,start60,plan35,plan60,mold35on,mold35pct,mold35start,mold60on,mold60pct,mold60start,decShutdown]);

  const visibleBars=useMemo(()=>{
    const b=[];
    if(showSize!=="60ml"){
      if(showType!=="sterile") b.push({key:"nonSterile35",name:"35ml Non-Sterile",color:T.nonSterile35,stackId:"base"});
      if(showType!=="non-sterile") b.push({key:"sterile35",name:"35ml Sterile",color:T.sterile35,stackId:"base"});
      if(mold35on){
        if(showType!=="sterile") b.push({key:"toolingNonSterile35",name:"35ml NS +Mold",color:T.nonSterile35,stackId:"tooling",fillOpacity:.35});
        if(showType!=="non-sterile") b.push({key:"toolingSterile35",name:"35ml ST +Mold",color:T.sterile35,stackId:"tooling",fillOpacity:.35});
      }
    }
    if(showSize!=="35ml"){
      if(showType!=="sterile") b.push({key:"nonSterile60",name:"60ml Non-Sterile",color:T.nonSterile60,stackId:"base"});
      if(showType!=="non-sterile") b.push({key:"sterile60",name:"60ml Sterile",color:T.sterile60,stackId:"base"});
      if(mold60on){
        if(showType!=="sterile") b.push({key:"toolingNonSterile60",name:"60ml NS +Mold",color:T.nonSterile60,stackId:"tooling",fillOpacity:.35});
        if(showType!=="non-sterile") b.push({key:"toolingSterile60",name:"60ml ST +Mold",color:T.sterile60,stackId:"tooling",fillOpacity:.35});
      }
    }
    return b;
  },[showSize,showType,mold35on,mold60on,T]);

  const summary=useMemo(()=>{
    let t35s=0,t35ns=0,t60s=0,t60ns=0;
    chartData.forEach(d=>{
      t35s+=d.sterile35+d.toolingSterile35; t35ns+=d.nonSterile35+d.toolingNonSterile35;
      t60s+=d.sterile60+d.toolingSterile60; t60ns+=d.nonSterile60+d.toolingNonSterile60;
    });
    const total35=t35s+t35ns, total60=t60s+t60ns;
    // Filtered totals: sum only what's visible per size/type filters
    let filt35=0,filt60=0;
    if(showSize!=="60ml"){
      if(showType!=="sterile") filt35+=t35ns;
      if(showType!=="non-sterile") filt35+=t35s;
    }
    if(showSize!=="35ml"){
      if(showType!=="sterile") filt60+=t60ns;
      if(showType!=="non-sterile") filt60+=t60s;
    }
    const wks35=chartData.filter(d=>(d.sterile35+d.nonSterile35+d.toolingSterile35+d.toolingNonSterile35)>0).length;
    const wks60=chartData.filter(d=>(d.sterile60+d.nonSterile60+d.toolingSterile60+d.toolingNonSterile60)>0).length;
    const ad=SKU_DATA.reduce((s,k)=>s+k.annualVol,0),fcw=ad/WEEKS_PER_YEAR;
    const fcw35=SKU_DATA.filter(s=>s.size==="35ml").reduce((s,k)=>s+k.annualVol,0)/WEEKS_PER_YEAR;
    const fcw60=SKU_DATA.filter(s=>s.size==="60ml").reduce((s,k)=>s+k.annualVol,0)/WEEKS_PER_YEAR;
    const anyMold=mold35on||mold60on;
    const fcwWithMold=fcw35*(1+(mold35on?mold35pct/100:0))+fcw60*(1+(mold60on?mold60pct/100:0));
    const ra35=buildRamp(RAMP_PROFILES[plan35]),ra60=buildRamp(RAMP_PROFILES[plan60]);
    return{total35,total60,filt35,filt60,filtAll:filt35+filt60,totalAll:total35+total60,
      annualDemand:ad,fullCapWeekly:fcw,fullCapWeeklyWithMold:fcwWithMold,anyMold,
      wks35,wks60,
      full35Date:fmtWk(addWks(getMonday(localDate(start35)),ra35.length-1)),
      full60Date:fmtWk(addWks(getMonday(localDate(start60)),ra60.length-1)),weeksInView:chartData.length};
  },[chartData,plan35,plan60,start35,start60,mold35on,mold35pct,mold60on,mold60pct,showSize,showType]);

  const cumData=useMemo(()=>{
    let a=0,b=0,c=0,d=0;
    return chartData.map(r=>{
      a+=r.sterile35+r.toolingSterile35;b+=r.nonSterile35+r.toolingNonSterile35;
      c+=r.sterile60+r.toolingSterile60;d+=r.nonSterile60+r.toolingNonSterile60;
      // Filtered cumulative total matching the same logic as summary
      let filtTotal=0;
      if(showSize!=="60ml"&&showType!=="sterile") filtTotal+=b;
      if(showSize!=="60ml"&&showType!=="non-sterile") filtTotal+=a;
      if(showSize!=="35ml"&&showType!=="sterile") filtTotal+=d;
      if(showSize!=="35ml"&&showType!=="non-sterile") filtTotal+=c;
      return{...r,cumSterile35:a,cumNonSterile35:b,cumSterile60:c,cumNonSterile60:d,cumulative:filtTotal};
    });
  },[chartData,showSize,showType]);

  const cumLeg=useMemo(()=>{
    const i=[];
    if(showSize!=="60ml"){
      if(showType!=="sterile") i.push({key:"cumNonSterile35",name:"35ml Non-Sterile",color:T.nonSterile35});
      if(showType!=="non-sterile") i.push({key:"cumSterile35",name:"35ml Sterile",color:T.sterile35});
    }
    if(showSize!=="35ml"){
      if(showType!=="sterile") i.push({key:"cumNonSterile60",name:"60ml Non-Sterile",color:T.nonSterile60});
      if(showType!=="non-sterile") i.push({key:"cumSterile60",name:"60ml Sterile",color:T.sterile60});
    }
    i.push({key:"cumulative",name:"Total",color:T.accent});
    return i;
  },[showSize,showType,T]);

  const planOpts=Object.entries(RAMP_PROFILES).map(([k,v])=>({value:k,label:`${v.label} (${v.weeks}wk / ${v.startPct}%)`}));

  const TTip=({active,payload,label})=>{
    if(!active||!payload?.length)return null;
    const total=payload.reduce((s,p)=>s+(p.value||0),0);
    return(
      <div style={{background:T.tooltipBg,border:`1px solid ${T.border}`,borderRadius:5,padding:"6px 10px",fontFamily:FONT,fontSize:12,boxShadow:T.shadow}}>
        <div style={{color:T.text,fontWeight:700,marginBottom:3}}>{label}</div>
        {payload.map((p,i)=>p.value>0&&<div key={i} style={{color:p.color,marginBottom:1}}>{p.name}: {fmt(p.value)}</div>)}
        <div style={{color:T.accent,fontWeight:700,marginTop:3,borderTop:`1px solid ${T.border}`,paddingTop:2}}>Total: {fmt(total)}</div>
      </div>
    );
  };

  return(
    <div style={{background:T.bg,minHeight:"100vh",color:T.text,padding:"12px 16px",fontFamily:FONT,transition:"background 0.3s,color 0.3s"}}>

      {/* Header */}
      <div style={{marginBottom:8,display:"flex",alignItems:"center",justifyContent:"space-between"}}>
        <div style={{display:"flex",alignItems:"baseline",gap:10}}>
          <h1 style={{fontSize:20,margin:0,fontWeight:700,letterSpacing:1}}><span style={{color:T.accent}}>CATALYST</span> Ramp-Up Planner</h1>
          <span style={{color:T.textDim,fontSize:13}}>T8 Production Line</span>
        </div>
        <button onClick={()=>setTheme(theme==="dark"?"light":"dark")}
          style={{background:T.card,border:`1px solid ${T.border}`,borderRadius:4,padding:"3px 10px",cursor:"pointer",fontFamily:FONT,fontSize:12,color:T.text,fontWeight:600}}>
          {theme==="dark"?"☀ Light":"● Dark"}
        </button>
      </div>

      {/* KPIs */}
      <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit, minmax(150px, 1fr))",gap:5,marginBottom:8}}>
        {[
          {label:"Actual Annual Projection",value:fmt(summary.filtAll),sub:`35ml: ${fmt(summary.filt35)} (${summary.wks35} wks)  ·  60ml: ${fmt(summary.filt60)} (${summary.wks60} wks)`},
          {label:"Annual Demand",value:fmt(summary.annualDemand),sub:"all SKUs"},
          {label:"Weekly @ 100%",value:fmt(summary.fullCapWeekly),sub:summary.anyMold?`+molds: ${fmt(summary.fullCapWeeklyWithMold)}`:"base"},
          {label:"35ml Full Cap",value:summary.full35Date,sub:RAMP_PROFILES[plan35].label},
          {label:"60ml Full Cap",value:summary.full60Date,sub:RAMP_PROFILES[plan60].label},
        ].map((kpi,i)=>(
          <div key={i} style={{background:T.card,borderRadius:5,padding:"5px 8px",border:`1px solid ${T.border}`}}>
            <div style={{color:T.textDim,fontSize:11,textTransform:"uppercase",letterSpacing:.7}}>{kpi.label}</div>
            <div style={{color:T.accent,fontSize:22,fontWeight:700,marginTop:1}}>{kpi.value}</div>
            <div style={{color:T.textDim,fontSize:11}}>{kpi.sub}</div>
          </div>
        ))}
      </div>

      {/* Main Grid */}
      <div style={{display:"grid",gridTemplateColumns:"210px 1fr",gap:8}}>
        {/* Left */}
        <div style={{display:"flex",flexDirection:"column",gap:4}}>
          <Sc title="35ml Config" color={T.sterile35} T={T}>
            <DI label="Start" value={start35} onChange={setStart35} T={T}/>
            <Se label="Plan" value={plan35} onChange={setPlan35} options={planOpts} T={T}/>
          </Sc>
          <Sc title="60ml Config" color={T.sterile60} T={T}>
            <DI label="Start" value={start60} onChange={setStart60} T={T}/>
            <Se label="Plan" value={plan60} onChange={setPlan60} options={planOpts} T={T}/>
          </Sc>
          <Sc title="Refurbished Molds" color={T.toolingExtra} T={T} defaultOpen={false}>
            <div style={{marginBottom:5}}>
              <div style={{display:"flex",alignItems:"center",gap:5,marginBottom:3}}>
                <Bt active={mold35on} onClick={()=>setMold35on(!mold35on)} color={T.sterile35} T={T}>{mold35on?"35ml ON":"35ml OFF"}</Bt>
              </div>
              <Sl label="35ml Capacity +" value={mold35pct} onChange={setMold35pct} min={5} max={80} step={5} unit="%" disabled={!mold35on} T={T}/>
              <DI label="35ml Available" value={mold35start} onChange={setMold35start} T={T}/>
            </div>
            <div style={{borderTop:`1px solid ${T.border}`,paddingTop:5}}>
              <div style={{display:"flex",alignItems:"center",gap:5,marginBottom:3}}>
                <Bt active={mold60on} onClick={()=>setMold60on(!mold60on)} color={T.sterile60} T={T}>{mold60on?"60ml ON":"60ml OFF"}</Bt>
              </div>
              <Sl label="60ml Capacity +" value={mold60pct} onChange={setMold60pct} min={5} max={80} step={5} unit="%" disabled={!mold60on} T={T}/>
              <DI label="60ml Available" value={mold60start} onChange={setMold60start} T={T}/>
            </div>
          </Sc>
          <Sc title="Options" T={T}>
            <label style={{display:"flex",alignItems:"center",gap:5,cursor:"pointer",marginBottom:6}}>
              <input type="checkbox" checked={decShutdown} onChange={e=>setDecShutdown(e.target.checked)} style={{accentColor:T.danger,width:15,height:15}}/>
              <span style={{color:decShutdown?T.danger:T.textDim,fontSize:12,fontFamily:FONT,fontWeight:decShutdown?600:400}}>Dec Shutdown (−2 wks)</span>
            </label>
            <div style={{marginBottom:5}}>
              <div style={{color:T.textDim,fontSize:10,marginBottom:3,fontFamily:FONT}}>Size</div>
              <div style={{display:"flex",gap:3}}>
                {[{val:"all",label:"All"},{val:"35ml",label:"35ml",color:T.sterile35},{val:"60ml",label:"60ml",color:T.sterile60}].map(s=>(
                  <Bt key={s.val} active={showSize===s.val} onClick={()=>setShowSize(s.val)} color={s.color} T={T}>{s.label}</Bt>
                ))}
              </div>
            </div>
            <div>
              <div style={{color:T.textDim,fontSize:10,marginBottom:3,fontFamily:FONT}}>Type</div>
              <div style={{display:"flex",gap:3}}>
                {[{val:"all",label:"All"},{val:"sterile",label:"Sterile",color:T.sterile35},{val:"non-sterile",label:"Non-Sterile",color:T.nonSterile60}].map(s=>(
                  <Bt key={s.val} active={showType===s.val} onClick={()=>setShowType(s.val)} color={s.color} T={T}>{s.label}</Bt>
                ))}
              </div>
            </div>
          </Sc>
        </div>

        {/* Right */}
        <div style={{display:"flex",flexDirection:"column",gap:8}}>
          <Cd title="Weekly Production Volume" T={T}>
            <div style={{display:"flex",justifyContent:"space-between",alignItems:"baseline",marginBottom:2}}>
              <span style={{color:T.textDim,fontSize:10,fontFamily:FONT,fontStyle:"italic"}}>Values in thousands</span>
            </div>
            <CLeg items={visibleBars} hidden={hiddenBar} onToggle={toggleBar} T={T}/>
            <div style={{width:"100%",height:380}}>
              <ResponsiveContainer>
                <BarChart data={cumData} margin={{top:18,right:14,bottom:38,left:14}}>
                  <CartesianGrid strokeDasharray="3 3" stroke={T.border} opacity={.4}/>
                  <XAxis dataKey="week" tick={{fill:T.textDim,fontSize:11}} angle={-45} textAnchor="end" height={50} interval={1}/>
                  <YAxis tick={{fill:T.textDim,fontSize:12}} tickFormatter={fmt} label={{value:"Units/Week",angle:-90,position:"insideLeft",fill:T.textDim,fontSize:12,dx:-8}}/>
                  <Tooltip content={<TTip/>}/>
                  {visibleBars.filter(b=>!hiddenBar.has(b.key)).map((bar,idx,arr)=>(
                    <Bar key={bar.key} dataKey={bar.key} name={bar.name} stackId={bar.stackId} fill={bar.color} fillOpacity={bar.fillOpacity||.85} radius={0}
                      label={idx===arr.filter(x=>x.stackId==="base").length-1?({x,y,width,index})=>{
                        const d=cumData[index];if(!d)return null;
                        let total=0;
                        arr.forEach(b=>{if(d[b.key])total+=d[b.key];});
                        if(total===0)return null;
                        return <text x={x+width/2} y={y-4} fill={T.text} fontSize={9} fontWeight={600} fontFamily={FONT} textAnchor="middle" opacity={.7}>{fmtClean(total)}</text>;
                      }:false}
                    />
                  ))}
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Cd>

          <Cd title="Cumulative Production" T={T}>
            <CLeg items={cumLeg} hidden={hiddenCum} onToggle={toggleCum} T={T}/>
            <div style={{width:"100%",height:290}}>
              <ResponsiveContainer>
                <ComposedChart data={cumData} margin={{top:14,right:14,bottom:38,left:14}}>
                  <CartesianGrid strokeDasharray="3 3" stroke={T.border} opacity={.4}/>
                  <XAxis dataKey="week" tick={{fill:T.textDim,fontSize:11}} angle={-45} textAnchor="end" height={50} interval={1}/>
                  <YAxis tick={{fill:T.textDim,fontSize:12}} tickFormatter={fmt} label={{value:"Cumulative Units",angle:-90,position:"insideLeft",fill:T.textDim,fontSize:12,dx:-8}}/>
                  <Tooltip content={({active,payload,label})=>{
                    if(!active||!payload?.length)return null;
                    const dd=payload[0]?.payload;if(!dd)return null;
                    const items=[
                      showSize!=="60ml"&&showType!=="sterile"&&{label:"35ml Non-Sterile",value:dd.cumNonSterile35,color:T.nonSterile35},
                      showSize!=="60ml"&&showType!=="non-sterile"&&{label:"35ml Sterile",value:dd.cumSterile35,color:T.sterile35},
                      showSize!=="35ml"&&showType!=="sterile"&&{label:"60ml Non-Sterile",value:dd.cumNonSterile60,color:T.nonSterile60},
                      showSize!=="35ml"&&showType!=="non-sterile"&&{label:"60ml Sterile",value:dd.cumSterile60,color:T.sterile60},
                    ].filter(Boolean);
                    return(
                      <div style={{background:T.tooltipBg,border:`1px solid ${T.border}`,borderRadius:5,padding:"6px 10px",fontFamily:FONT,fontSize:12,boxShadow:T.shadow}}>
                        <div style={{color:T.text,fontWeight:700,marginBottom:3}}>{label}</div>
                        {items.map((it,i)=><div key={i} style={{color:it.color,marginBottom:1}}>{it.label}: {fmt(it.value)}</div>)}
                        <div style={{color:T.accent,fontWeight:700,marginTop:3,borderTop:`1px solid ${T.border}`,paddingTop:2}}>Total: {fmt(dd.cumulative)}</div>
                      </div>
                    );
                  }}/>

                  {showSize!=="60ml"&&showType!=="sterile"&&!hiddenCum.has("cumNonSterile35")&&<Area type="monotone" dataKey="cumNonSterile35" name="35ml Non-Sterile" stackId="cum" fill={T.nonSterile35} fillOpacity={.5} stroke={T.nonSterile35} strokeWidth={0}/>}
                  {showSize!=="60ml"&&showType!=="non-sterile"&&!hiddenCum.has("cumSterile35")&&<Area type="monotone" dataKey="cumSterile35" name="35ml Sterile" stackId="cum" fill={T.sterile35} fillOpacity={.6} stroke={T.sterile35} strokeWidth={0}/>}
                  {showSize!=="35ml"&&showType!=="sterile"&&!hiddenCum.has("cumNonSterile60")&&<Area type="monotone" dataKey="cumNonSterile60" name="60ml Non-Sterile" stackId="cum" fill={T.nonSterile60} fillOpacity={.5} stroke={T.nonSterile60} strokeWidth={0}/>}
                  {showSize!=="35ml"&&showType!=="non-sterile"&&!hiddenCum.has("cumSterile60")&&<Area type="monotone" dataKey="cumSterile60" name="60ml Sterile" stackId="cum" fill={T.sterile60} fillOpacity={.6} stroke={T.sterile60} strokeWidth={0}/>}

                  {!hiddenCum.has("cumulative")&&<Line type="monotone" dataKey="cumulative" stroke={T.accent} strokeWidth={2} name="Total" dot={false}
                    label={({x,y,value,index})=>{
                      if(index%4!==0&&index!==cumData.length-1)return null;
                      return <text x={x} y={y-10} fill={T.accent} fontSize={12} fontWeight={700} fontFamily={FONT} textAnchor="middle">{fmt(value)}</text>;
                    }}/>}

                  <ReferenceLine y={summary.annualDemand} stroke={T.danger} strokeDasharray="6 3" strokeWidth={1.5}
                    label={{value:`Annual Demand: ${fmt(summary.annualDemand)}`,position:"top",fill:T.danger,fontSize:11}}/>
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          </Cd>

          <Cd title="SKU Weekly Volume @ 100% Capacity" T={T}>
            <div style={{overflowX:"auto"}}>
              <table style={{width:"100%",borderCollapse:"collapse",fontSize:13}}>
                <thead>
                  <tr style={{borderBottom:`2px solid ${T.border}`}}>
                    {["SKU","Size","Type","Annual Vol","Weekly Vol",(mold35on||mold60on)?"+Mold":null].filter(Boolean).map((h,i)=>(
                      <th key={i} style={{textAlign:"left",padding:"3px 8px",color:T.textDim,fontWeight:600,fontSize:12}}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {SKU_DATA.filter(s=>(showSize==="all"||s.size===showSize)&&(showType==="all"||(showType==="sterile"?s.sterile:!s.sterile))).map(sk=>{
                    const w=sk.annualVol/WEEKS_PER_YEAR;
                    const moldOn=sk.size==="35ml"?mold35on:mold60on;
                    const moldPct=sk.size==="35ml"?mold35pct:mold60pct;
                    return(
                      <tr key={sk.id} style={{borderBottom:`1px solid ${T.border}`}}>
                        <td style={{padding:"3px 8px",fontWeight:600}}>{sk.sku}</td>
                        <td style={{padding:"3px 8px",color:sk.size==="35ml"?T.sterile35:T.sterile60,fontWeight:600}}>{sk.size}</td>
                        <td style={{padding:"3px 8px"}}><span style={{background:(sk.sterile?T.sterile35:T.nonSterile60)+"18",color:sk.sterile?T.sterile35:T.sterile60,padding:"1px 5px",borderRadius:3,fontSize:12}}>{sk.sterile?"Sterile":"Non-Sterile"}</span></td>
                        <td style={{padding:"3px 8px"}}>{fmt(sk.annualVol)}</td>
                        <td style={{padding:"3px 8px",color:T.accent,fontWeight:700}}>{fmt(w)}</td>
                        {(mold35on||mold60on)&&<td style={{padding:"3px 8px",color:moldOn?T.toolingExtra:T.textDim,fontWeight:700}}>{moldOn?`+${fmt(w*moldPct/100)} (${moldPct}%)`:"—"}</td>}
                      </tr>
                    );
                  })}
                </tbody>
                {(()=>{
                  const filtered=SKU_DATA.filter(s=>(showSize==="all"||s.size===showSize)&&(showType==="all"||(showType==="sterile"?s.sterile:!s.sterile)));
                  const totAnnual=filtered.reduce((s,k)=>s+k.annualVol,0);
                  const totWeekly=totAnnual/WEEKS_PER_YEAR;
                  const totMold=filtered.reduce((s,k)=>{const mp=k.size==="35ml"?mold35pct:mold60pct;const mo=k.size==="35ml"?mold35on:mold60on;return s+(mo?k.annualVol/WEEKS_PER_YEAR*mp/100:0);},0);
                  return(
                    <tfoot>
                      <tr style={{borderTop:`2px solid ${T.border}`}}>
                        <td colSpan={3} style={{padding:"5px 8px",fontWeight:700,color:T.text}}>TOTAL</td>
                        <td style={{padding:"5px 8px",fontWeight:700,color:T.text}}>{fmt(totAnnual)}</td>
                        <td style={{padding:"5px 8px",fontWeight:700,color:T.accent}}>{fmt(totWeekly)}</td>
                        {(mold35on||mold60on)&&<td style={{padding:"5px 8px",fontWeight:700,color:T.toolingExtra}}>+{fmt(totMold)}</td>}
                      </tr>
                    </tfoot>
                  );
                })()}
              </table>
            </div>
          </Cd>
        </div>
      </div>
    </div>
  );
}
