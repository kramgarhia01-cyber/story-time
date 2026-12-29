import React, {useEffect,useState} from "react";
export function ReaderAnalytics({supabase,chapters}) {
 const [rows,setRows]=useState(null),[error,setError]=useState("");
 async function load(){
 setError("");setRows(null);
 const all=[];
 for(let offset=0;;offset+=500){
 const {data,error}=await supabase.from("reader_analytics").select("visitor,day,chapter,progress").order("visitor").order("day").order("chapter").range(offset,offset+499);
 if(error){setError("Analytics unavailable. Check database setup.");return;}
 all.push(...data);if(data.length<500)break;
 }
 setRows(all);
 }
 useEffect(()=>{load();},[]);
 const unique=r=>new Set(r.map(x=>x.visitor)).size;
 const today=new Date().toISOString().slice(0,10);
 const days=new Map();
 for(const r of rows||[]){if(!days.has(r.visitor))days.set(r.visitor,new Set());days.get(r.visitor).add(r.day);}
 const stats=chapters.filter(c=>c.status==="published").map(c=>{
 const readers=new Map();
 for(const r of rows||[])if(r.chapter===c.id)readers.set(r.visitor,Math.max(readers.get(r.visitor)||0,r.progress));
 return {id:c.id,title:c.title,views:(rows||[]).filter(r=>r.chapter===c.id).length,readers:readers.size,completed: [...readers.values()].filter(p=>p>=95).length,partial:[...readers.values()].filter(p=>p>=10&&p<95).length,quick:[...readers.values()].filter(p=>p<10).length};
 });
 return <section className="panel" style={{gridColumn:"1 / -1"}}><div className="panel-title"><h2>Private reader analytics</h2><button className="secondary" onClick={load}>Refresh</button></div><p className="muted">Estimated anonymous browsers; days use UTC. Chapter views count one per browser per day.</p>{error?<p role="alert">{error}</p>:!rows?<p>Loading analytics…</p>:<><div className="two-fields"><p>Visitors today: <strong>{unique(rows.filter(r=>r.day===today))}</strong></p><p>All-time visitors: <strong>{unique(rows)}</strong></p><p>Returning readers: <strong>{[...days.values()].filter(d=>d.size>1).length}</strong></p><p>Most read: <strong>{[...stats].sort((a,b)=>b.views-a.views)[0]?.views? [...stats].sort((a,b)=>b.views-a.views)[0].title:"No data"}</strong></p></div>{stats.map(s=><div className="manage-row" key={s.id}><strong>{s.title}</strong><span>{s.views} daily views · {s.readers} readers · {s.completed} completed · {s.partial} partial · {s.quick} quick visits · {s.readers?Math.round(s.completed/s.readers*100):0}% completed</span></div>)}</>}</section>;
}
