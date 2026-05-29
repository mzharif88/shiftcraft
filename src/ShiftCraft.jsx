import { useState, useEffect } from "react";

// ─── Constants ────────────────────────────────────────────────
const DAYS = ["Mon","Tue","Wed","Thu","Fri","Sat","Sun"];
const FULL_DAYS = ["Monday","Tuesday","Wednesday","Thursday","Friday","Saturday","Sunday"];
const ROLES = ["Manager","Cashier","Barista","Kitchen","Server","Cleaner","Security"];
const SHIFT_COLORS = [
  { name:"Coral",   bg:"#FF6B6B", text:"#fff" },
  { name:"Amber",   bg:"#FFB347", text:"#fff" },
  { name:"Mint",    bg:"#4ECDC4", text:"#fff" },
  { name:"Indigo",  bg:"#6C63FF", text:"#fff" },
  { name:"Rose",    bg:"#F72585", text:"#fff" },
  { name:"Sky",     bg:"#4CC9F0", text:"#fff" },
  { name:"Sage",    bg:"#52B788", text:"#fff" },
  { name:"Slate",   bg:"#64748B", text:"#fff" },
];
const AVATAR_COLORS = ["#6C63FF","#FF6B6B","#4ECDC4","#FFB347","#F72585","#4CC9F0","#52B788","#64748B"];
const MIN_COVERAGE = { Manager:1, Cashier:1, Barista:1, Kitchen:1, Server:1, Cleaner:0, Security:0 };
const STORAGE_KEY = "shiftcraft_v2";

// ─── Default Data ─────────────────────────────────────────────
const DEFAULT_STAFF = [
  { id:"s1", name:"Aiman Razif",  role:"Manager",  avatar:"AR", color:"#6C63FF", hourlyRate:25 },
  { id:"s2", name:"Nur Hafizah", role:"Barista",  avatar:"NH", color:"#FF6B6B", hourlyRate:16 },
  { id:"s3", name:"Wei Liang",    role:"Cashier",  avatar:"WL", color:"#4ECDC4", hourlyRate:15 },
  { id:"s4", name:"Priya Nair",   role:"Server",   avatar:"PN", color:"#FFB347", hourlyRate:15 },
  { id:"s5", name:"Zulaikha Md",  role:"Kitchen",  avatar:"ZM", color:"#F72585", hourlyRate:17 },
];
const DEFAULT_TEMPLATES = [
  { id:"t1", name:"Morning",   start:"08:00", end:"14:00", color:SHIFT_COLORS[2] },
  { id:"t2", name:"Afternoon", start:"14:00", end:"20:00", color:SHIFT_COLORS[0] },
  { id:"t3", name:"Evening",   start:"17:00", end:"23:00", color:SHIFT_COLORS[3] },
  { id:"t4", name:"Full Day",  start:"09:00", end:"21:00", color:SHIFT_COLORS[6] },
];
const DEFAULT_SCHEDULE = {
  s1:{ 0:["t1"], 2:["t1"], 4:["t1"] },
  s2:{ 1:["t2"], 3:["t2"], 5:["t3"] },
  s3:{ 0:["t3"], 1:["t1"], 4:["t2"] },
  s4:{ 2:["t4"], 6:["t2"] },
  s5:{ 0:["t2"], 3:["t1"], 5:["t4"] },
};
const DEFAULT_SWAPS = [
  { id:"sw1", fromStaff:"s2", toStaff:"s3", dayIdx:1, tplId:"t2", status:"pending", note:"Need to swap for appointment" },
];
const DEFAULT_OPEN_SHIFTS = [
  { id:"os1", dayIdx:3, tplId:"t3", role:"Server", note:"Cover needed Friday evening" },
];

function initials(n){ return n.split(" ").map(w=>w[0]).join("").toUpperCase().slice(0,2); }
function shiftHours(tpl){ if(!tpl) return 0; const[sh,sm]=tpl.start.split(":").map(Number); const[eh,em]=tpl.end.split(":").map(Number); return (eh*60+em-sh*60-sm)/60; }

// ─── Persistence helpers ──────────────────────────────────────
function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return JSON.parse(raw);
  } catch {}
  return null;
}
function saveState(s) {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(s)); } catch {}
}

// ─── Main App ─────────────────────────────────────────────────
export default function ShiftCraft() {
  const saved = loadState();
  const [view, setView]           = useState("schedule");
  const [staff, setStaff]         = useState(saved?.staff       || DEFAULT_STAFF);
  const [templates, setTemplates] = useState(saved?.templates   || DEFAULT_TEMPLATES);
  const [schedule, setSchedule]   = useState(saved?.schedule    || DEFAULT_SCHEDULE);
  const [swaps, setSwaps]         = useState(saved?.swaps       || DEFAULT_SWAPS);
  const [openShifts, setOpenShifts] = useState(saved?.openShifts || DEFAULT_OPEN_SHIFTS);
  const [dragging, setDragging]   = useState(null);
  const [dragOver, setDragOver]   = useState(null);
  const [showShiftModal, setShowShiftModal]   = useState(false);
  const [showStaffModal, setShowStaffModal]   = useState(false);
  const [showSwapModal, setShowSwapModal]     = useState(false);
  const [showOpenModal, setShowOpenModal]     = useState(false);
  const [editingTemplate, setEditingTemplate] = useState(null);
  const [editingStaff, setEditingStaff]       = useState(null);
  const [notification, setNotification]       = useState(null);
  const [saveStatus, setSaveStatus]           = useState("saved"); // saved | saving | unsaved

  // Persist on change
  useEffect(() => {
    setSaveStatus("unsaved");
    const t = setTimeout(() => {
      saveState({ staff, templates, schedule, swaps, openShifts });
      setSaveStatus("saved");
    }, 800);
    return () => clearTimeout(t);
  }, [staff, templates, schedule, swaps, openShifts]);

  const notify = (msg, type="ok") => {
    setNotification({ msg, type });
    setTimeout(() => setNotification(null), 2400);
  };

  const getTpl = id => templates.find(t => t.id === id);
  const getStaff = id => staff.find(s => s.id === id);

  // ── Weekly hours & cost ──
  const weeklyHours = sId => {
    let h = 0;
    Object.values(schedule[sId]||{}).forEach(tids => tids.forEach(tid => { h += shiftHours(getTpl(tid)); }));
    return h.toFixed(1);
  };
  const weeklyCost = sId => {
    const s = getStaff(sId); if (!s) return 0;
    return (parseFloat(weeklyHours(sId)) * (s.hourlyRate||0)).toFixed(2);
  };
  const totalWeeklyCost = () => staff.reduce((sum,s) => sum + parseFloat(weeklyCost(s.id)), 0).toFixed(2);

  // ── Conflict detection ──
  const getConflicts = (sId, dayIdx, tplId) => {
    const existing = (schedule[sId]?.[dayIdx] || []).filter(id => id !== tplId);
    const newTpl = getTpl(tplId);
    if (!newTpl) return [];
    const conflicts = [];
    existing.forEach(eid => {
      const e = getTpl(eid);
      if (!e) return;
      const [ns,ne] = [toMin(newTpl.start), toMin(newTpl.end)];
      const [es,ee] = [toMin(e.start), toMin(e.end)];
      if (ns < ee && ne > es) conflicts.push(e.name);
    });
    return conflicts;
  };
  const toMin = t => { const[h,m]=t.split(":").map(Number); return h*60+m; };

  // ── Coverage warnings per day ──
  const coverageWarnings = dayIdx => {
    const warns = [];
    Object.entries(MIN_COVERAGE).forEach(([role, min]) => {
      if (min === 0) return;
      const count = staff.filter(s => {
        const shifts = schedule[s.id]?.[dayIdx] || [];
        return s.role === role && shifts.length > 0;
      }).length;
      if (count < min) warns.push(`${role} understaffed`);
    });
    return warns;
  };

  // ── Drag & Drop ──
  const handleDragStart = (staffId, dayIdx, tplId) => setDragging({ staffId, dayIdx, tplId });
  const handleDragOver  = (e, staffId, dayIdx) => { e.preventDefault(); setDragOver({ staffId, dayIdx }); };
  const handleDrop = (e, targetStaffId, targetDay) => {
    e.preventDefault();
    if (!dragging) return;
    const { staffId, dayIdx, tplId } = dragging;
    if (staffId === targetStaffId && dayIdx === targetDay) { setDragging(null); setDragOver(null); return; }
    const conflicts = getConflicts(targetStaffId, targetDay, tplId);
    setSchedule(prev => {
      const next = JSON.parse(JSON.stringify(prev));
      if (!next[targetStaffId]) next[targetStaffId] = {};
      if (!next[targetStaffId][targetDay]) next[targetStaffId][targetDay] = [];
      if (!next[targetStaffId][targetDay].includes(tplId))
        next[targetStaffId][targetDay] = [...next[targetStaffId][targetDay], tplId];
      return next;
    });
    setDragging(null); setDragOver(null);
    if (conflicts.length) notify(`⚠️ Shift overlap with ${conflicts.join(", ")}`, "warn");
    else notify("Shift copied ✓");
  };
  const handleDragEnd = () => { setDragging(null); setDragOver(null); };

  const removeShift = (staffId, dayIdx, tplId) => {
    setSchedule(prev => {
      const next = JSON.parse(JSON.stringify(prev));
      if (next[staffId]?.[dayIdx]) next[staffId][dayIdx] = next[staffId][dayIdx].filter(t => t !== tplId);
      return next;
    });
  };

  const addShiftToCell = (staffId, dayIdx, tplId) => {
    const conflicts = getConflicts(staffId, dayIdx, tplId);
    setSchedule(prev => {
      const next = JSON.parse(JSON.stringify(prev));
      if (!next[staffId]) next[staffId] = {};
      if (!next[staffId][dayIdx]) next[staffId][dayIdx] = [];
      if (!next[staffId][dayIdx].includes(tplId)) next[staffId][dayIdx].push(tplId);
      return next;
    });
    if (conflicts.length) notify(`⚠️ Overlap with ${conflicts.join(", ")}`, "warn");
  };

  // ── Swap actions ──
  const approveSwap = sw => {
    setSchedule(prev => {
      const next = JSON.parse(JSON.stringify(prev));
      // Remove from original staff
      if (next[sw.fromStaff]?.[sw.dayIdx])
        next[sw.fromStaff][sw.dayIdx] = next[sw.fromStaff][sw.dayIdx].filter(t => t !== sw.tplId);
      // Add to target staff
      if (!next[sw.toStaff]) next[sw.toStaff] = {};
      if (!next[sw.toStaff][sw.dayIdx]) next[sw.toStaff][sw.dayIdx] = [];
      if (!next[sw.toStaff][sw.dayIdx].includes(sw.tplId)) next[sw.toStaff][sw.dayIdx].push(sw.tplId);
      return next;
    });
    setSwaps(prev => prev.map(s => s.id===sw.id ? {...s, status:"approved"} : s));
    notify("Swap approved ✓");
  };
  const rejectSwap = sw => {
    setSwaps(prev => prev.map(s => s.id===sw.id ? {...s, status:"rejected"} : s));
    notify("Swap rejected");
  };

  // ── Open shift claim ──
  const claimOpenShift = (os, sId) => {
    addShiftToCell(sId, os.dayIdx, os.tplId);
    setOpenShifts(prev => prev.filter(o => o.id !== os.id));
    notify(`${getStaff(sId)?.name} claimed shift ✓`);
  };

  const pendingSwaps = swaps.filter(s => s.status === "pending").length;

  return (
    <div style={{ fontFamily:"'DM Sans',system-ui,sans-serif", background:"#F7F8FA", minHeight:"100vh", color:"#1a1a2e" }}>
      <link href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@300;400;500;600;700&display=swap" rel="stylesheet"/>

      {/* Toast */}
      {notification && (
        <div style={{ position:"fixed", top:20, right:20, background: notification.type==="warn" ? "#1a1a2e" : "#1a1a2e",
          borderLeft: `3px solid ${notification.type==="warn" ? "#FFB347" : "#52B788"}`,
          color:"#fff", padding:"10px 18px", borderRadius:8, fontSize:13, fontWeight:500, zIndex:9999,
          boxShadow:"0 4px 20px rgba(0,0,0,0.18)", animation:"fadeIn .2s ease" }}>
          {notification.msg}
        </div>
      )}

      <div style={{ display:"flex", height:"100vh", overflow:"hidden" }}>
        {/* Sidebar */}
        <aside style={{ width:56, background:"#1a1a2e", display:"flex", flexDirection:"column", alignItems:"center", padding:"16px 0", gap:6, flexShrink:0, zIndex:10 }}>
          <div style={{ width:32, height:32, background:"#6C63FF", borderRadius:8, display:"flex", alignItems:"center", justifyContent:"center", marginBottom:16 }}>
            <span style={{ color:"#fff", fontWeight:700, fontSize:14 }}>S</span>
          </div>
          {[
            { id:"schedule", icon:"⬡", label:"Schedule" },
            { id:"staff",    icon:"👤", label:"Staff" },
            { id:"templates",icon:"🗂", label:"Shifts" },
            { id:"swaps",    icon:"🔁", label:"Swaps", badge: pendingSwaps },
            { id:"costs",    icon:"💰", label:"Labor Cost" },
          ].map(item => (
            <button key={item.id} onClick={() => setView(item.id)} title={item.label}
              style={{ width:40, height:40, border:"none", borderRadius:8, cursor:"pointer", display:"flex", alignItems:"center", justifyContent:"center", fontSize:16, transition:"all .15s", position:"relative",
                background: view===item.id ? "rgba(108,99,255,0.25)" : "transparent",
                outline: view===item.id ? "1.5px solid rgba(108,99,255,0.6)" : "none" }}>
              {item.icon}
              {item.badge > 0 && (
                <div style={{ position:"absolute", top:5, right:5, width:14, height:14, background:"#FF6B6B", borderRadius:"50%", fontSize:9, fontWeight:700, color:"#fff", display:"flex", alignItems:"center", justifyContent:"center" }}>
                  {item.badge}
                </div>
              )}
            </button>
          ))}
          {/* Save status */}
          <div style={{ marginTop:"auto", marginBottom:8 }} title={saveStatus==="saved" ? "All changes saved" : "Saving..."}>
            <div style={{ width:8, height:8, borderRadius:"50%", background: saveStatus==="saved" ? "#52B788" : "#FFB347", transition:"background .3s" }}/>
          </div>
        </aside>

        {/* Main */}
        <main style={{ flex:1, display:"flex", flexDirection:"column", overflow:"hidden" }}>
          {/* Header */}
          <header style={{ background:"#fff", borderBottom:"1px solid #E8E9EF", padding:"0 24px", height:52, display:"flex", alignItems:"center", justifyContent:"space-between", flexShrink:0 }}>
            <div style={{ display:"flex", alignItems:"center", gap:12 }}>
              <span style={{ fontWeight:600, fontSize:15 }}>
                {{ schedule:"Week Schedule", staff:"Staff & Roles", templates:"Shift Templates", swaps:"Swap Requests", costs:"Labor Cost" }[view]}
              </span>
              {view==="schedule" && <span style={{ fontSize:12, color:"#8890A4", background:"#F0F1F5", padding:"3px 10px", borderRadius:20, fontWeight:500 }}>Jun 2–8, 2025</span>}
              {view==="costs" && <span style={{ fontSize:12, color:"#52B788", background:"#F0FAF6", padding:"3px 10px", borderRadius:20, fontWeight:600 }}>Total: RM {totalWeeklyCost()}/wk</span>}
            </div>
            <div style={{ display:"flex", gap:8 }}>
              {view==="templates" && <button onClick={() => { setEditingTemplate({ id:"", name:"", start:"09:00", end:"17:00", color:SHIFT_COLORS[0], applyDays:[] }); setShowShiftModal(true); }} style={btnPrimary}>+ New Shift</button>}
              {view==="staff" && <button onClick={() => { setEditingStaff({ id:"", name:"", role:ROLES[0], color:AVATAR_COLORS[0], hourlyRate:15 }); setShowStaffModal(true); }} style={btnPrimary}>+ Add Staff</button>}
              {view==="swaps" && <button onClick={() => setShowOpenModal(true)} style={btnSecondary}>+ Open Shift</button>}
            </div>
          </header>

          {/* Content */}
          <div style={{ flex:1, overflow:"auto", padding:20 }}>
            {view==="schedule" && <ScheduleView {...{ staff, templates, schedule, dragging, dragOver, getTpl, weeklyHours, handleDragStart, handleDragOver, handleDrop, handleDragEnd, removeShift, addShiftToCell, coverageWarnings }}/>}
            {view==="staff"    && <StaffView staff={staff} schedule={schedule} getTpl={getTpl} weeklyHours={weeklyHours} weeklyCost={weeklyCost}
              onEdit={s => { setEditingStaff(s); setShowStaffModal(true); }}
              onDelete={id => setStaff(prev => prev.filter(s => s.id !== id))}/>}
            {view==="templates" && <TemplatesView templates={templates}
              onEdit={t => { setEditingTemplate({...t, applyDays:[]}); setShowShiftModal(true); }}
              onDelete={id => setTemplates(prev => prev.filter(t => t.id !== id))}/>}
            {view==="swaps" && <SwapsView swaps={swaps} openShifts={openShifts} staff={staff} getTpl={getTpl} getStaff={getStaff}
              onApprove={approveSwap} onReject={rejectSwap} onClaim={claimOpenShift}
              onAddSwap={sw => { setSwaps(prev => [...prev, { ...sw, id:"sw"+Date.now(), status:"pending" }]); notify("Swap request created"); }}
              onDeleteOpen={id => setOpenShifts(prev => prev.filter(o => o.id !== id))}
              staff_list={staff} templates={templates}/>}
            {view==="costs" && <CostsView staff={staff} schedule={schedule} getTpl={getTpl} weeklyHours={weeklyHours} weeklyCost={weeklyCost} totalWeeklyCost={totalWeeklyCost} shiftHours={shiftHours}/>}
          </div>
        </main>
      </div>

      {/* Modals */}
      {showShiftModal && editingTemplate && (
        <ShiftModal template={editingTemplate} onChange={setEditingTemplate}
          onSave={() => {
            if (!editingTemplate.name.trim()) return;
            if (editingTemplate.id) {
              setTemplates(prev => prev.map(t => t.id===editingTemplate.id ? {...editingTemplate} : t));
            } else {
              const nTpl = { ...editingTemplate, id:"t"+Date.now() };
              setTemplates(prev => [...prev, nTpl]);
              if (editingTemplate.applyDays?.length) {
                setSchedule(prev => {
                  const next = JSON.parse(JSON.stringify(prev));
                  staff.forEach(s => {
                    if (!next[s.id]) next[s.id] = {};
                    editingTemplate.applyDays.forEach(d => {
                      if (!next[s.id][d]) next[s.id][d] = [];
                      if (!next[s.id][d].includes(nTpl.id)) next[s.id][d].push(nTpl.id);
                    });
                  });
                  return next;
                });
              }
            }
            setShowShiftModal(false); notify("Shift saved ✓");
          }}
          onClose={() => setShowShiftModal(false)}/>
      )}
      {showStaffModal && editingStaff && (
        <StaffModal person={editingStaff} onChange={setEditingStaff}
          onSave={() => {
            if (!editingStaff.name.trim()) return;
            if (editingStaff.id) {
              setStaff(prev => prev.map(s => s.id===editingStaff.id ? {...editingStaff, avatar:initials(editingStaff.name)} : s));
            } else {
              setStaff(prev => [...prev, { ...editingStaff, id:"s"+Date.now(), avatar:initials(editingStaff.name) }]);
            }
            setShowStaffModal(false); notify("Staff saved ✓");
          }}
          onClose={() => setShowStaffModal(false)}/>
      )}
      {showOpenModal && (
        <OpenShiftModal staff={staff} templates={templates}
          onSave={os => { setOpenShifts(prev => [...prev, { ...os, id:"os"+Date.now() }]); setShowOpenModal(false); notify("Open shift posted ✓"); }}
          onClose={() => setShowOpenModal(false)}/>
      )}

      <style>{`
        @keyframes fadeIn { from{opacity:0;transform:translateY(-6px)} to{opacity:1;transform:translateY(0)} }
        ::-webkit-scrollbar { width:5px; height:5px; }
        ::-webkit-scrollbar-track { background:transparent; }
        ::-webkit-scrollbar-thumb { background:#d0d3e0; border-radius:4px; }
        * { box-sizing:border-box; }
      `}</style>
    </div>
  );
}

// ─── Schedule View ────────────────────────────────────────────
function ScheduleView({ staff, templates, schedule, dragging, dragOver, getTpl, weeklyHours,
  handleDragStart, handleDragOver, handleDrop, handleDragEnd, removeShift, addShiftToCell, coverageWarnings }) {
  const [addingTo, setAddingTo] = useState(null);

  return (
    <div style={{ overflowX:"auto" }}>
      <table style={{ borderCollapse:"separate", borderSpacing:0, width:"100%", minWidth:820, background:"#fff", borderRadius:12, boxShadow:"0 1px 4px rgba(0,0,0,0.06)", overflow:"hidden" }}>
        <thead>
          <tr>
            <th style={thStyle({ width:160, textAlign:"left", paddingLeft:16 })}>Staff</th>
            {DAYS.map((d,i) => {
              const warns = coverageWarnings(i);
              return (
                <th key={d} style={thStyle({ textAlign:"center", position:"relative" })}>
                  <div style={{ fontWeight:600, fontSize:12, color:"#1a1a2e" }}>{d}</div>
                  <div style={{ fontSize:10, color:"#8890A4", fontWeight:400, marginTop:1 }}>Jun {i+2}</div>
                  {warns.length > 0 && (
                    <div title={warns.join(", ")} style={{ position:"absolute", top:6, right:6, width:7, height:7, borderRadius:"50%", background:"#FF6B6B" }}/>
                  )}
                </th>
              );
            })}
            <th style={thStyle({ textAlign:"center", width:68 })}>Hrs</th>
          </tr>
        </thead>
        <tbody>
          {staff.map((s, si) => (
            <tr key={s.id} style={{ background: si%2===0 ? "#fff" : "#FAFBFD" }}>
              <td style={{ padding:"10px 12px 10px 16px", borderBottom:"1px solid #F0F1F5" }}>
                <div style={{ display:"flex", alignItems:"center", gap:10 }}>
                  <div style={{ width:30, height:30, borderRadius:"50%", background:s.color, display:"flex", alignItems:"center", justifyContent:"center", fontSize:11, fontWeight:700, color:"#fff", flexShrink:0 }}>{s.avatar}</div>
                  <div>
                    <div style={{ fontWeight:500, fontSize:13, whiteSpace:"nowrap" }}>{s.name}</div>
                    <div style={{ fontSize:11, color:"#8890A4" }}>{s.role}</div>
                  </div>
                </div>
              </td>
              {DAYS.map((_, dayIdx) => {
                const cellShifts = schedule[s.id]?.[dayIdx] || [];
                const isOver = dragOver?.staffId===s.id && dragOver?.dayIdx===dayIdx;
                const isAdding = addingTo?.staffId===s.id && addingTo?.dayIdx===dayIdx;
                return (
                  <td key={dayIdx}
                    onDragOver={e => handleDragOver(e, s.id, dayIdx)}
                    onDrop={e => { handleDrop(e, s.id, dayIdx); setAddingTo(null); }}
                    style={{ padding:"6px 5px", borderBottom:"1px solid #F0F1F5", verticalAlign:"top", minWidth:100,
                      background: isOver ? "rgba(108,99,255,0.06)" : "transparent",
                      outline: isOver ? "1.5px dashed #6C63FF" : "none", transition:"background .1s" }}>
                    <div style={{ display:"flex", flexDirection:"column", gap:3, minHeight:36 }}>
                      {cellShifts.map(tid => {
                        const tpl = getTpl(tid);
                        if (!tpl) return null;
                        return (
                          <div key={tid} draggable
                            onDragStart={() => handleDragStart(s.id, dayIdx, tid)}
                            onDragEnd={handleDragEnd}
                            style={{ background:tpl.color.bg, color:tpl.color.text, borderRadius:6, padding:"3px 7px",
                              fontSize:11, fontWeight:500, cursor:"grab", display:"flex", alignItems:"center", justifyContent:"space-between",
                              boxShadow:"0 1px 3px rgba(0,0,0,0.15)", userSelect:"none" }}>
                            <span style={{ whiteSpace:"nowrap", overflow:"hidden", textOverflow:"ellipsis" }}>{tpl.name}</span>
                            <button onClick={() => removeShift(s.id, dayIdx, tid)}
                              style={{ border:"none", background:"rgba(255,255,255,0.25)", color:"#fff", borderRadius:3, fontSize:10, padding:"0 3px", cursor:"pointer", marginLeft:4, lineHeight:1.4 }}>✕</button>
                          </div>
                        );
                      })}
                      {isAdding ? (
                        <div style={{ background:"#fff", border:"1px solid #E0E2EA", borderRadius:6, overflow:"hidden", boxShadow:"0 4px 12px rgba(0,0,0,0.1)", zIndex:20, position:"relative" }}>
                          {templates.map(t => (
                            <div key={t.id} onClick={() => { addShiftToCell(s.id, dayIdx, t.id); setAddingTo(null); }}
                              style={{ display:"flex", alignItems:"center", gap:7, padding:"5px 8px", cursor:"pointer", fontSize:11, fontWeight:500 }}
                              onMouseEnter={e=>e.currentTarget.style.background="#F0F1F5"}
                              onMouseLeave={e=>e.currentTarget.style.background="#fff"}>
                              <div style={{ width:8, height:8, borderRadius:"50%", background:t.color.bg, flexShrink:0 }}/>
                              <span>{t.name}</span>
                              <span style={{ color:"#8890A4", marginLeft:"auto" }}>{t.start}–{t.end}</span>
                            </div>
                          ))}
                          <div onClick={() => setAddingTo(null)} style={{ padding:"5px 8px", fontSize:11, color:"#8890A4", cursor:"pointer", borderTop:"1px solid #F0F1F5" }}>Cancel</div>
                        </div>
                      ) : (
                        <div onClick={() => setAddingTo({ staffId:s.id, dayIdx })}
                          style={{ display:"flex", alignItems:"center", justifyContent:"center", height:22, borderRadius:5, border:"1.5px dashed #D0D3DE", color:"#B0B5C3", fontSize:16, cursor:"pointer", transition:"all .1s" }}
                          onMouseEnter={e=>{ e.currentTarget.style.borderColor="#6C63FF"; e.currentTarget.style.color="#6C63FF"; }}
                          onMouseLeave={e=>{ e.currentTarget.style.borderColor="#D0D3DE"; e.currentTarget.style.color="#B0B5C3"; }}>+</div>
                      )}
                    </div>
                  </td>
                );
              })}
              <td style={{ textAlign:"center", fontSize:12, fontWeight:600, color:"#6C63FF", borderBottom:"1px solid #F0F1F5", padding:"0 8px" }}>
                {weeklyHours(s.id)}h
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {/* Coverage legend */}
      <div style={{ marginTop:10, display:"flex", alignItems:"center", gap:6 }}>
        <div style={{ width:7, height:7, borderRadius:"50%", background:"#FF6B6B" }}/>
        <span style={{ fontSize:11, color:"#8890A4" }}>Red dot = coverage warning on that day. Hover to see details.</span>
        <span style={{ fontSize:11, color:"#8890A4", marginLeft:16 }}>Drag shift to copy → another cell.</span>
      </div>
    </div>
  );
}

// ─── Staff View ───────────────────────────────────────────────
function StaffView({ staff, schedule, getTpl, weeklyHours, weeklyCost, onEdit, onDelete }) {
  return (
    <div style={{ display:"grid", gridTemplateColumns:"repeat(auto-fill,minmax(270px,1fr))", gap:14 }}>
      {staff.map(s => {
        const assignedDays = Object.entries(schedule[s.id]||{}).filter(([,v])=>v.length>0).length;
        return (
          <div key={s.id} style={{ background:"#fff", borderRadius:12, padding:18, boxShadow:"0 1px 4px rgba(0,0,0,0.06)", border:"1px solid #F0F1F5" }}>
            <div style={{ display:"flex", alignItems:"center", gap:12, marginBottom:14 }}>
              <div style={{ width:44, height:44, borderRadius:"50%", background:s.color, display:"flex", alignItems:"center", justifyContent:"center", fontSize:15, fontWeight:700, color:"#fff" }}>{s.avatar}</div>
              <div style={{ flex:1 }}>
                <div style={{ fontWeight:600, fontSize:14 }}>{s.name}</div>
                <div style={{ fontSize:12, color:"#8890A4" }}>{s.role} · RM {s.hourlyRate||0}/hr</div>
              </div>
            </div>
            <div style={{ display:"flex", gap:8, marginBottom:14 }}>
              <Stat label="Hours/wk" val={weeklyHours(s.id)+"h"} />
              <Stat label="Days/wk" val={assignedDays} />
              <Stat label="Cost/wk" val={"RM "+weeklyCost(s.id)} color="#52B788"/>
            </div>
            <div style={{ display:"flex", gap:3, marginBottom:14 }}>
              {DAYS.map((d,i) => {
                const shifts = schedule[s.id]?.[i] || [];
                const color = shifts.length > 0 ? getTpl(shifts[0])?.color.bg || "#6C63FF" : "#F0F1F5";
                return <div key={d} title={shifts.length ? shifts.map(tid=>getTpl(tid)?.name).join(", ") : "Off"} style={{ flex:1, height:5, borderRadius:3, background:color }}/>;
              })}
            </div>
            <div style={{ display:"flex", gap:6 }}>
              <button onClick={() => onEdit(s)} style={{ flex:1, padding:"6px 0", border:"1px solid #E0E2EA", borderRadius:7, background:"#fff", cursor:"pointer", fontSize:12, fontWeight:500 }}>Edit</button>
              <button onClick={() => onDelete(s.id)} style={{ padding:"6px 12px", border:"none", borderRadius:7, background:"#FFF0F0", cursor:"pointer", fontSize:12, fontWeight:500, color:"#FF6B6B" }}>Remove</button>
            </div>
          </div>
        );
      })}
    </div>
  );
}

// ─── Templates View ───────────────────────────────────────────
function TemplatesView({ templates, onEdit, onDelete }) {
  return (
    <div style={{ display:"grid", gridTemplateColumns:"repeat(auto-fill,minmax(220px,1fr))", gap:12 }}>
      {templates.map(t => (
        <div key={t.id} style={{ background:"#fff", borderRadius:12, overflow:"hidden", boxShadow:"0 1px 4px rgba(0,0,0,0.06)", border:"1px solid #F0F1F5" }}>
          <div style={{ background:t.color.bg, padding:"14px 16px" }}>
            <div style={{ color:"#fff", fontWeight:700, fontSize:15 }}>{t.name}</div>
            <div style={{ color:"rgba(255,255,255,0.8)", fontSize:12, marginTop:2 }}>{t.start} – {t.end}</div>
            <div style={{ color:"rgba(255,255,255,0.7)", fontSize:11, marginTop:2 }}>{shiftHours(t).toFixed(1)} hrs</div>
          </div>
          <div style={{ padding:"10px 14px", display:"flex", gap:6 }}>
            <button onClick={() => onEdit(t)} style={{ flex:1, padding:"6px 0", border:"1px solid #E0E2EA", borderRadius:7, background:"#fff", cursor:"pointer", fontSize:12, fontWeight:500 }}>Edit</button>
            <button onClick={() => onDelete(t.id)} style={{ padding:"6px 12px", border:"none", borderRadius:7, background:"#FFF0F0", cursor:"pointer", fontSize:12, fontWeight:500, color:"#FF6B6B" }}>Delete</button>
          </div>
        </div>
      ))}
    </div>
  );
}

// ─── Swaps View ───────────────────────────────────────────────
function SwapsView({ swaps, openShifts, getTpl, getStaff, onApprove, onReject, onDeleteOpen, onClaim, staff_list, templates }) {
  const [claimShift, setClaimShift] = useState(null);
  const [claimStaff, setClaimStaff] = useState("");

  return (
    <div style={{ display:"flex", flexDirection:"column", gap:20 }}>
      {/* Swap requests */}
      <Section title="Shift Swap Requests" count={swaps.length}>
        {swaps.length === 0 && <Empty msg="No swap requests"/>}
        {swaps.map(sw => {
          const from = getStaff(sw.fromStaff);
          const to   = getStaff(sw.toStaff);
          const tpl  = getTpl(sw.tplId);
          return (
            <div key={sw.id} style={{ background:"#fff", borderRadius:10, padding:"14px 16px", border:"1px solid #F0F1F5", display:"flex", alignItems:"center", gap:14, flexWrap:"wrap" }}>
              <div style={{ display:"flex", alignItems:"center", gap:8, flex:1 }}>
                <Avatar person={from}/>
                <span style={{ fontSize:13, color:"#8890A4" }}>→</span>
                <Avatar person={to}/>
                <div style={{ marginLeft:4 }}>
                  <div style={{ fontSize:13, fontWeight:500 }}>{from?.name} → {to?.name}</div>
                  <div style={{ fontSize:12, color:"#8890A4" }}>{DAYS[sw.dayIdx]} · {tpl?.name} ({tpl?.start}–{tpl?.end})</div>
                  {sw.note && <div style={{ fontSize:11, color:"#8890A4", marginTop:2, fontStyle:"italic" }}>{sw.note}</div>}
                </div>
              </div>
              <StatusBadge status={sw.status}/>
              {sw.status === "pending" && (
                <div style={{ display:"flex", gap:6 }}>
                  <button onClick={() => onApprove(sw)} style={{ padding:"5px 12px", background:"#F0FAF6", border:"1px solid #52B788", borderRadius:7, color:"#52B788", fontSize:12, fontWeight:600, cursor:"pointer" }}>Approve</button>
                  <button onClick={() => onReject(sw)} style={{ padding:"5px 12px", background:"#FFF0F0", border:"1px solid #FF6B6B", borderRadius:7, color:"#FF6B6B", fontSize:12, fontWeight:600, cursor:"pointer" }}>Reject</button>
                </div>
              )}
            </div>
          );
        })}
      </Section>

      {/* Open shifts */}
      <Section title="Open Shifts" count={openShifts.length}>
        {openShifts.length === 0 && <Empty msg="No open shifts posted"/>}
        {openShifts.map(os => {
          const tpl = getTpl(os.tplId);
          return (
            <div key={os.id} style={{ background:"#fff", borderRadius:10, padding:"14px 16px", border:"1px solid #F0F1F5", display:"flex", alignItems:"center", gap:14, flexWrap:"wrap" }}>
              <div style={{ width:10, height:10, borderRadius:"50%", background:tpl?.color.bg || "#ccc", flexShrink:0 }}/>
              <div style={{ flex:1 }}>
                <div style={{ fontSize:13, fontWeight:500 }}>{tpl?.name || "?"} — {DAYS[os.dayIdx]}</div>
                <div style={{ fontSize:12, color:"#8890A4" }}>{tpl?.start}–{tpl?.end} · {os.role}</div>
                {os.note && <div style={{ fontSize:11, color:"#8890A4", fontStyle:"italic" }}>{os.note}</div>}
              </div>
              {claimShift?.id === os.id ? (
                <div style={{ display:"flex", gap:6, alignItems:"center" }}>
                  <select value={claimStaff} onChange={e=>setClaimStaff(e.target.value)} style={{ ...inputStyle, width:140 }}>
                    <option value="">Select staff</option>
                    {staff_list.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}
                  </select>
                  <button onClick={() => { if(claimStaff){ onClaim(os, claimStaff); setClaimShift(null); setClaimStaff(""); }}} style={{ padding:"5px 10px", background:"#6C63FF", border:"none", borderRadius:7, color:"#fff", fontSize:12, fontWeight:600, cursor:"pointer" }}>Assign</button>
                  <button onClick={() => setClaimShift(null)} style={{ padding:"5px 8px", background:"#F0F1F5", border:"none", borderRadius:7, fontSize:12, cursor:"pointer" }}>✕</button>
                </div>
              ) : (
                <div style={{ display:"flex", gap:6 }}>
                  <button onClick={() => { setClaimShift(os); setClaimStaff(""); }} style={{ padding:"5px 12px", background:"#EEF0FF", border:"1px solid #6C63FF", borderRadius:7, color:"#6C63FF", fontSize:12, fontWeight:600, cursor:"pointer" }}>Assign</button>
                  <button onClick={() => onDeleteOpen(os.id)} style={{ padding:"5px 8px", background:"#FFF0F0", border:"none", borderRadius:7, color:"#FF6B6B", fontSize:12, cursor:"pointer" }}>✕</button>
                </div>
              )}
            </div>
          );
        })}
      </Section>
    </div>
  );
}

// ─── Costs View ───────────────────────────────────────────────
function CostsView({ staff, schedule, getTpl, weeklyHours, weeklyCost, totalWeeklyCost, shiftHours }) {
  const total = parseFloat(totalWeeklyCost());
  const maxCost = Math.max(...staff.map(s => parseFloat(weeklyCost(s.id))), 1);

  return (
    <div style={{ display:"flex", flexDirection:"column", gap:16 }}>
      {/* Summary cards */}
      <div style={{ display:"grid", gridTemplateColumns:"repeat(auto-fill,minmax(160px,1fr))", gap:12 }}>
        <SummaryCard label="Total Weekly Cost" val={`RM ${totalWeeklyCost()}`} color="#6C63FF"/>
        <SummaryCard label="Total Staff Hours" val={`${staff.reduce((a,s)=>a+parseFloat(weeklyHours(s.id)),0).toFixed(1)}h`} color="#4ECDC4"/>
        <SummaryCard label="Avg Cost / Staff" val={`RM ${staff.length ? (total/staff.length).toFixed(2) : 0}`} color="#FFB347"/>
        <SummaryCard label="Staff Count" val={staff.length} color="#52B788"/>
      </div>

      {/* Per-staff breakdown */}
      <div style={{ background:"#fff", borderRadius:12, padding:20, boxShadow:"0 1px 4px rgba(0,0,0,0.06)", border:"1px solid #F0F1F5" }}>
        <div style={{ fontWeight:600, fontSize:14, marginBottom:16 }}>Staff Cost Breakdown</div>
        <div style={{ display:"flex", flexDirection:"column", gap:12 }}>
          {[...staff].sort((a,b) => parseFloat(weeklyCost(b.id)) - parseFloat(weeklyCost(a.id))).map(s => {
            const cost = parseFloat(weeklyCost(s.id));
            const pct = maxCost > 0 ? (cost/maxCost)*100 : 0;
            return (
              <div key={s.id}>
                <div style={{ display:"flex", alignItems:"center", gap:10, marginBottom:4 }}>
                  <Avatar person={s} size={26}/>
                  <span style={{ fontSize:13, fontWeight:500, flex:1 }}>{s.name}</span>
                  <span style={{ fontSize:12, color:"#8890A4" }}>{weeklyHours(s.id)}h × RM {s.hourlyRate}/hr</span>
                  <span style={{ fontSize:13, fontWeight:700, color:"#1a1a2e", minWidth:70, textAlign:"right" }}>RM {cost.toFixed(2)}</span>
                </div>
                <div style={{ height:6, background:"#F0F1F5", borderRadius:3, overflow:"hidden" }}>
                  <div style={{ height:"100%", width:`${pct}%`, background:s.color, borderRadius:3, transition:"width .4s" }}/>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Daily cost table */}
      <div style={{ background:"#fff", borderRadius:12, padding:20, boxShadow:"0 1px 4px rgba(0,0,0,0.06)", border:"1px solid #F0F1F5" }}>
        <div style={{ fontWeight:600, fontSize:14, marginBottom:14 }}>Daily Labor Cost</div>
        <div style={{ display:"flex", gap:8 }}>
          {DAYS.map((d,i) => {
            const dayCost = staff.reduce((sum, s) => {
              const shifts = schedule[s.id]?.[i] || [];
              const hrs = shifts.reduce((h,tid) => h + shiftHours(getTpl(tid)), 0);
              return sum + hrs * (s.hourlyRate||0);
            }, 0);
            const maxDay = 2000;
            return (
              <div key={d} style={{ flex:1, textAlign:"center" }}>
                <div style={{ fontSize:11, color:"#8890A4", fontWeight:600, marginBottom:6 }}>{d}</div>
                <div style={{ height:80, background:"#F7F8FA", borderRadius:6, display:"flex", alignItems:"flex-end", overflow:"hidden" }}>
                  <div style={{ width:"100%", height:`${Math.min((dayCost/maxDay)*100,100)}%`, background:"#6C63FF", opacity:.8, borderRadius:"4px 4px 0 0", transition:"height .4s", minHeight: dayCost>0?4:0 }}/>
                </div>
                <div style={{ fontSize:11, fontWeight:600, marginTop:4, color:"#1a1a2e" }}>RM {dayCost.toFixed(0)}</div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

// ─── Shift Modal ──────────────────────────────────────────────
function ShiftModal({ template, onChange, onSave, onClose }) {
  return (
    <Modal title={template.id ? "Edit Shift" : "New Shift"} onClose={onClose} onSave={onSave}>
      <Field label="Shift Name">
        <input value={template.name} onChange={e=>onChange({...template,name:e.target.value})} placeholder="e.g. Morning" style={inputStyle}/>
      </Field>
      <div style={{ display:"flex", gap:10 }}>
        <Field label="Start Time" style={{ flex:1 }}>
          <input type="time" value={template.start} onChange={e=>onChange({...template,start:e.target.value})} style={inputStyle}/>
        </Field>
        <Field label="End Time" style={{ flex:1 }}>
          <input type="time" value={template.end} onChange={e=>onChange({...template,end:e.target.value})} style={inputStyle}/>
        </Field>
      </div>
      <Field label="Color Tag">
        <div style={{ display:"flex", flexWrap:"wrap", gap:7, marginTop:4 }}>
          {SHIFT_COLORS.map(c => (
            <button key={c.name} onClick={() => onChange({...template,color:c})} title={c.name}
              style={{ width:26, height:26, borderRadius:"50%", background:c.bg, border: template.color.name===c.name ? "2.5px solid #1a1a2e" : "2px solid transparent", cursor:"pointer" }}/>
          ))}
        </div>
      </Field>
      {!template.id && (
        <Field label="Apply to Days">
          <div style={{ display:"flex", gap:6, flexWrap:"wrap", marginTop:4 }}>
            {FULL_DAYS.map((d,i) => {
              const sel = template.applyDays?.includes(i);
              return (
                <button key={d} onClick={() => {
                  const days = template.applyDays||[];
                  onChange({...template, applyDays: sel ? days.filter(x=>x!==i) : [...days,i]});
                }} style={{ padding:"4px 10px", borderRadius:20, border:"1.5px solid", fontSize:12, cursor:"pointer", fontWeight:500,
                  background: sel ? "#6C63FF" : "#fff", color: sel ? "#fff" : "#8890A4", borderColor: sel ? "#6C63FF" : "#E0E2EA" }}>
                  {d.slice(0,3)}
                </button>
              );
            })}
          </div>
          <div style={{ fontSize:11, color:"#8890A4", marginTop:5 }}>Auto-applies to all staff on selected days</div>
        </Field>
      )}
      <div style={{ marginTop:4 }}>
        <div style={{ fontSize:11, color:"#8890A4", marginBottom:6, fontWeight:500 }}>Preview</div>
        <div style={{ background:template.color.bg, color:template.color.text, borderRadius:7, padding:"6px 12px", display:"inline-block", fontSize:12, fontWeight:600 }}>
          {template.name||"Shift"} · {template.start}–{template.end}
        </div>
      </div>
    </Modal>
  );
}

// ─── Staff Modal ──────────────────────────────────────────────
function StaffModal({ person, onChange, onSave, onClose }) {
  return (
    <Modal title={person.id ? "Edit Staff" : "Add Staff"} onClose={onClose} onSave={onSave}>
      <Field label="Full Name">
        <input value={person.name} onChange={e=>onChange({...person,name:e.target.value})} placeholder="e.g. Ahmad Razif" style={inputStyle}/>
      </Field>
      <Field label="Role">
        <select value={person.role} onChange={e=>onChange({...person,role:e.target.value})} style={inputStyle}>
          {ROLES.map(r=><option key={r} value={r}>{r}</option>)}
        </select>
      </Field>
      <Field label="Hourly Rate (RM)">
        <input type="number" value={person.hourlyRate||""} onChange={e=>onChange({...person,hourlyRate:parseFloat(e.target.value)||0})} placeholder="e.g. 18" style={inputStyle}/>
      </Field>
      <Field label="Avatar Color">
        <div style={{ display:"flex", gap:7, marginTop:4 }}>
          {AVATAR_COLORS.map(c => (
            <button key={c} onClick={() => onChange({...person,color:c})}
              style={{ width:26, height:26, borderRadius:"50%", background:c, border: person.color===c ? "2.5px solid #1a1a2e" : "2px solid transparent", cursor:"pointer" }}/>
          ))}
        </div>
      </Field>
      <div style={{ marginTop:4 }}>
        <div style={{ fontSize:11, color:"#8890A4", marginBottom:6, fontWeight:500 }}>Preview</div>
        <div style={{ display:"flex", alignItems:"center", gap:10 }}>
          <div style={{ width:40, height:40, borderRadius:"50%", background:person.color, display:"flex", alignItems:"center", justifyContent:"center", fontSize:14, fontWeight:700, color:"#fff" }}>
            {person.name ? initials(person.name) : "??"}
          </div>
          <div>
            <div style={{ fontWeight:600, fontSize:14 }}>{person.name||"Name"}</div>
            <div style={{ fontSize:12, color:"#8890A4" }}>{person.role} · RM {person.hourlyRate||0}/hr</div>
          </div>
        </div>
      </div>
    </Modal>
  );
}

// ─── Open Shift Modal ─────────────────────────────────────────
function OpenShiftModal({ staff, templates, onSave, onClose }) {
  const [form, setForm] = useState({ dayIdx:0, tplId: templates[0]?.id || "", role:ROLES[0], note:"" });
  return (
    <Modal title="Post Open Shift" onClose={onClose} onSave={() => { if(form.tplId) onSave(form); }}>
      <Field label="Day">
        <select value={form.dayIdx} onChange={e=>setForm({...form,dayIdx:parseInt(e.target.value)})} style={inputStyle}>
          {FULL_DAYS.map((d,i)=><option key={d} value={i}>{d}</option>)}
        </select>
      </Field>
      <Field label="Shift">
        <select value={form.tplId} onChange={e=>setForm({...form,tplId:e.target.value})} style={inputStyle}>
          {templates.map(t=><option key={t.id} value={t.id}>{t.name} ({t.start}–{t.end})</option>)}
        </select>
      </Field>
      <Field label="Role Required">
        <select value={form.role} onChange={e=>setForm({...form,role:e.target.value})} style={inputStyle}>
          {ROLES.map(r=><option key={r} value={r}>{r}</option>)}
        </select>
      </Field>
      <Field label="Note (optional)">
        <input value={form.note} onChange={e=>setForm({...form,note:e.target.value})} placeholder="e.g. Urgent cover needed" style={inputStyle}/>
      </Field>
    </Modal>
  );
}

// ─── Reusables ────────────────────────────────────────────────
function Modal({ title, children, onSave, onClose }) {
  return (
    <div style={{ position:"fixed", inset:0, background:"rgba(26,26,46,0.45)", display:"flex", alignItems:"center", justifyContent:"center", zIndex:1000, backdropFilter:"blur(2px)" }}>
      <div style={{ background:"#fff", borderRadius:14, width:"100%", maxWidth:420, padding:24, boxShadow:"0 20px 60px rgba(0,0,0,0.15)", animation:"fadeIn .2s ease", maxHeight:"90vh", overflowY:"auto" }}>
        <div style={{ display:"flex", alignItems:"center", justifyContent:"space-between", marginBottom:20 }}>
          <span style={{ fontWeight:700, fontSize:16 }}>{title}</span>
          <button onClick={onClose} style={{ border:"none", background:"#F0F1F5", borderRadius:6, width:28, height:28, cursor:"pointer", fontSize:14, color:"#64748B" }}>✕</button>
        </div>
        <div style={{ display:"flex", flexDirection:"column", gap:14 }}>{children}</div>
        <div style={{ display:"flex", gap:8, marginTop:22 }}>
          <button onClick={onClose} style={{ flex:1, padding:"9px 0", border:"1px solid #E0E2EA", borderRadius:8, background:"#fff", cursor:"pointer", fontSize:13, fontWeight:500 }}>Cancel</button>
          <button onClick={onSave} style={{ ...btnPrimary, flex:1, padding:"9px 0", borderRadius:8, fontSize:13 }}>Save</button>
        </div>
      </div>
    </div>
  );
}

function Section({ title, count, children }) {
  return (
    <div>
      <div style={{ fontWeight:600, fontSize:14, marginBottom:10, display:"flex", alignItems:"center", gap:8 }}>
        {title}
        <span style={{ background:"#F0F1F5", borderRadius:20, padding:"1px 8px", fontSize:12, color:"#8890A4", fontWeight:500 }}>{count}</span>
      </div>
      <div style={{ display:"flex", flexDirection:"column", gap:8 }}>{children}</div>
    </div>
  );
}

function Avatar({ person, size=30 }) {
  if (!person) return <div style={{ width:size, height:size, borderRadius:"50%", background:"#E0E2EA" }}/>;
  return (
    <div style={{ width:size, height:size, borderRadius:"50%", background:person.color, display:"flex", alignItems:"center", justifyContent:"center", fontSize:size*0.35, fontWeight:700, color:"#fff", flexShrink:0 }}>
      {person.avatar}
    </div>
  );
}

function StatusBadge({ status }) {
  const map = { pending:["#FFB347","#FFF8EF"], approved:["#52B788","#F0FAF6"], rejected:["#FF6B6B","#FFF0F0"] };
  const [color, bg] = map[status] || ["#8890A4","#F0F1F5"];
  return <span style={{ fontSize:11, fontWeight:600, color, background:bg, padding:"3px 10px", borderRadius:20 }}>{status}</span>;
}

function SummaryCard({ label, val, color }) {
  return (
    <div style={{ background:"#fff", borderRadius:10, padding:"14px 16px", border:"1px solid #F0F1F5", boxShadow:"0 1px 4px rgba(0,0,0,0.04)" }}>
      <div style={{ fontSize:20, fontWeight:700, color: color||"#1a1a2e" }}>{val}</div>
      <div style={{ fontSize:11, color:"#8890A4", marginTop:3, fontWeight:500 }}>{label}</div>
    </div>
  );
}

function Empty({ msg }) {
  return <div style={{ padding:"20px 0", textAlign:"center", color:"#B0B5C3", fontSize:13 }}>{msg}</div>;
}

function Field({ label, children, style }) {
  return (
    <div style={{ display:"flex", flexDirection:"column", gap:5, ...style }}>
      <label style={{ fontSize:12, fontWeight:600, color:"#64748B" }}>{label}</label>
      {children}
    </div>
  );
}

function Stat({ label, val, color }) {
  return (
    <div style={{ flex:1, background:"#F7F8FA", borderRadius:8, padding:"8px 10px", textAlign:"center" }}>
      <div style={{ fontSize:14, fontWeight:700, color: color||"#1a1a2e" }}>{val}</div>
      <div style={{ fontSize:10, color:"#8890A4", fontWeight:500, marginTop:1 }}>{label}</div>
    </div>
  );
}

const inputStyle = { padding:"8px 11px", border:"1px solid #E0E2EA", borderRadius:8, fontSize:13, outline:"none", width:"100%", fontFamily:"inherit", color:"#1a1a2e", background:"#FAFBFD" };
const btnPrimary   = { background:"#6C63FF", color:"#fff", border:"none", padding:"7px 16px", borderRadius:8, cursor:"pointer", fontSize:13, fontWeight:600 };
const btnSecondary = { background:"#fff", color:"#1a1a2e", border:"1px solid #E0E2EA", padding:"7px 16px", borderRadius:8, cursor:"pointer", fontSize:13, fontWeight:600 };
const thStyle = (extra={}) => ({ padding:"10px 6px", background:"#F7F8FA", borderBottom:"1px solid #E8E9EF", fontSize:11, fontWeight:600, color:"#8890A4", textTransform:"uppercase", letterSpacing:".5px", ...extra });
