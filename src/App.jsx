import { useState, useEffect, useMemo } from "react";

/* ───────────────────────── Datos base ───────────────────────── */

const EXERCISES_BY_GROUP = {
  "Pecho":    ["Press banca", "Press inclinado", "Press declinado", "Aperturas", "Fondos en paralelas", "Crossover"],
  "Hombros":  ["Press militar", "Elevaciones laterales", "Elevaciones frontales", "Pájaros", "Press Arnold"],
  "Espalda":  ["Remo con barra", "Remo con mancuerna", "Dominadas", "Jalón al pecho", "Peso muerto", "Remo en polea"],
  "Piernas":  ["Sentadilla", "Prensa", "Extensión de cuádriceps", "Curl femoral", "Hip thrust", "Zancadas", "Peso muerto rumano", "Gemelos en máquina"],
  "Bíceps":   ["Curl de bíceps", "Curl martillo", "Curl en polea", "Curl concentrado"],
  "Tríceps":  ["Press francés", "Extensión de tríceps", "Fondos en banco", "Tríceps en polea"],
  "Core":     ["Plancha", "Crunch", "Elevación de piernas", "Rueda abdominal", "Oblicuos"],
  "Cardio":   ["Cinta", "Bicicleta estática", "Elíptica", "Remo ergómetro", "Escaladora"],
};
const ALL_GROUPS = Object.keys(EXERCISES_BY_GROUP);

const GROUP_COLORS = {
  "Pecho": "#ef4444", "Hombros": "#f97316", "Espalda": "#3b82f6", "Piernas": "#22c55e",
  "Bíceps": "#a855f7", "Tríceps": "#ec4899", "Core": "#eab308", "Cardio": "#06b6d4",
};

const STORAGE_KEY = "gym-journal-v2"; // mismo formato que antes: no se pierde nada
const THEME_KEY = "gym-theme";

/* ───────────────────────── Utilidades ───────────────────────── */

const pad = n => String(n).padStart(2, "0");
const dateStr = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const todayStr = () => dateStr(new Date()); // fecha local (antes usaba UTC)
const parseDate = s => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d); };
const addDays = (s, n) => { const d = parseDate(s); d.setDate(d.getDate() + n); return dateStr(d); };
const weekDays = s => { const dow = (parseDate(s).getDay() + 6) % 7; return Array.from({ length: 7 }, (_, i) => addDays(s, i - dow)); };
const DOW = ["L", "M", "X", "J", "V", "S", "D"];
const fmtShort = s => { const [, m, d] = s.split("-"); return `${d}/${m}`; };
const fmtNum = n => Math.round(n).toLocaleString("es-ES");
const fmtDec = n => n.toLocaleString("es-ES", { maximumFractionDigits: 1 });
const num = v => parseFloat(v) || 0;
const norm = t => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

function loadData() {
  try { return JSON.parse(localStorage.getItem(STORAGE_KEY)) || {}; } catch { return {}; }
}
function saveData(d) {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(d)); } catch {}
}

const exVolume = ex => ex.sets.reduce((s, set) => (set.weight && set.reps) ? s + num(set.weight) * num(set.reps) : s, 0);
const sessionVolume = s => s.exercises.reduce((n, e) => n + exVolume(e), 0);
const sessionSets = s => s.exercises.reduce((n, e) => n + e.sets.length, 0);

function setText(ex, set) {
  if (ex.group === "Cardio") return [set.minutes && `${set.minutes} min`, set.km && `${set.km} km`].filter(Boolean).join(" · ");
  if (set.weight && set.reps) return `${set.weight} kg × ${set.reps}`;
  if (set.weight) return `${set.weight} kg`;
  if (set.reps) return `× ${set.reps}`;
  return "";
}

// Última vez (antes de `before`) que se hizo el ejercicio
function getLastSession(data, name, before) {
  const dates = Object.keys(data).filter(d => d < before).sort((a, b) => b.localeCompare(a));
  for (const date of dates) {
    const ex = data[date].exercises?.find(e => e.name === name);
    if (ex && ex.sets?.length) {
      const maxWeight = Math.max(...ex.sets.map(s => parseFloat(s.weight) || 0));
      return { date, maxWeight: maxWeight > 0 ? maxWeight : null, sets: ex.sets };
    }
  }
  return null;
}

// Evolución para la gráfica
function getProgressHistory(data, name) {
  return Object.keys(data).sort((a, b) => a.localeCompare(b)).map(date => {
    const ex = data[date].exercises?.find(e => e.name === name);
    if (!ex) return null;
    const maxWeight = Math.max(...ex.sets.map(s => parseFloat(s.weight) || 0));
    return maxWeight > 0 ? { date, maxWeight, volume: exVolume(ex) } : null;
  }).filter(Boolean);
}

/* ───────────────────────── Iconos ───────────────────────── */

const ICONS = {
  dumbbell: <path d="M6.5 6.5v11M17.5 6.5v11M3.5 9v6M20.5 9v6M6.5 12h11" />,
  calendar: <><rect x="3" y="4.5" width="18" height="16" rx="3" /><path d="M3 9.5h18M8 2.5v4M16 2.5v4" /></>,
  sliders: <><path d="M4 6h8M18 6h2M4 12h2M12 12h8M4 18h9M19 18h1" /><circle cx="15" cy="6" r="2.2" /><circle cx="9" cy="12" r="2.2" /><circle cx="16" cy="18" r="2.2" /></>,
  plus: <path d="M12 5v14M5 12h14" />,
  minus: <path d="M5 12h14" />,
  chevDown: <path d="m6 9 6 6 6-6" />,
  chevLeft: <path d="m15 18-6-6 6-6" />,
  chevRight: <path d="m9 18 6-6-6-6" />,
  check: <path d="m5 12.5 4.5 4.5L19 7.5" />,
  trash: <path d="M4 7h16M10 11v6M14 11v6M6 7l1 12.5A1.5 1.5 0 0 0 8.5 21h7a1.5 1.5 0 0 0 1.5-1.5L18 7M9 7V4.5h6V7" />,
  chart: <><path d="M4 4v16h16" /><path d="m8 15 4-4 3 3 5-6" /></>,
  x: <path d="m6 6 12 12M18 6 6 18" />,
  download: <path d="M12 4v11m0 0-4-4m4 4 4-4M5 20h14" />,
  upload: <path d="M12 16V5m0 0-4 4m4-4 4 4M5 20h14" />,
  edit: <path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16v4Z" />,
};
function Icon({ name, size = 24, className }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor"
      strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      {ICONS[name]}
    </svg>
  );
}

/* ───────────────────────── Componentes ───────────────────────── */

function Sheet({ title, onClose, children }) {
  return (
    <div className="overlay" onClick={onClose}>
      <div className="sheet" onClick={e => e.stopPropagation()} role="dialog" aria-label={title}>
        <div className="grab" />
        <div className="sheet-head">
          <h2>{title}</h2>
          <button className="icon-btn" onClick={onClose} aria-label="Cerrar"><Icon name="x" /></button>
        </div>
        <div className="sheet-body">{children}</div>
      </div>
    </div>
  );
}

function ExerciseCard({ ex, last, collapsed, onToggle, onRemove, onProgress, onPatch, onAddSet, onRemoveSet }) {
  const color = GROUP_COLORS[ex.group] || "#64748b";
  const isCardio = ex.group === "Cardio";
  const fields = isCardio ? [["minutes", "MIN"], ["km", "KM"]] : [["weight", "KG"], ["reps", "REPS"]];
  const maxW = Math.max(0, ...ex.sets.map(s => num(s.weight)));
  const doneCount = ex.sets.filter(s => s.done).length;

  return (
    <section className="card ex" style={{ "--c": color }}>
      <div className="ex-head" onClick={onToggle}>
        <div className="ex-title">
          <h3>{ex.name}</h3>
          <div className="meta">
            <span className="chip">{ex.group}</span>
            {collapsed ? (
              <span>{ex.sets.length} series{maxW > 0 ? ` · máx ${fmtDec(maxW)} kg` : ""}{doneCount ? ` · ${doneCount} ✓` : ""}</span>
            ) : last?.maxWeight ? (
              <span>Última vez: {fmtDec(last.maxWeight)} kg</span>
            ) : null}
          </div>
        </div>
        <button className="icon-btn" onClick={e => { e.stopPropagation(); onProgress(); }} aria-label="Ver progreso"><Icon name="chart" size={22} /></button>
        <button className="icon-btn" onClick={e => { e.stopPropagation(); onRemove(); }} aria-label="Quitar ejercicio"><Icon name="trash" size={22} /></button>
        <Icon name="chevDown" size={22} className={"chev" + (collapsed ? "" : " open")} />
      </div>

      {!collapsed && (
        <div className="sets">
          <div className="srow head">
            <span>#</span><span>ANTERIOR</span><span>{fields[0][1]}</span><span>{fields[1][1]}</span><span />
          </div>

          {ex.sets.map((set, si) => {
            const p = last?.sets?.[si];
            const prevTxt = p
              ? (isCardio
                  ? [p.minutes && `${p.minutes}′`, p.km && `${p.km}km`].filter(Boolean).join(" ")
                  : (p.weight || p.reps) ? `${p.weight || "–"} × ${p.reps || "–"}` : "")
              : "";
            return (
              <div className={"srow" + (set.done ? " done" : "")} key={si}>
                <span className="idx">{si + 1}</span>
                <button className="prev" disabled={!prevTxt}
                  onClick={() => onPatch(si, { [fields[0][0]]: p[fields[0][0]] ?? "", [fields[1][0]]: p[fields[1][0]] ?? "" })}
                  aria-label="Copiar serie anterior">{prevTxt || "—"}</button>
                {fields.map(([key]) => (
                  <input key={key} className="field" type="number" inputMode="decimal"
                    value={set[key] ?? ""} placeholder={p?.[key] || "0"}
                    onFocus={e => e.target.select()}
                    onChange={e => onPatch(si, { [key]: e.target.value })} />
                ))}
                <button className="check" onClick={() => onPatch(si, { done: !set.done })} aria-label="Marcar serie hecha">
                  <Icon name="check" size={26} />
                </button>
              </div>
            );
          })}

          <div className="set-actions">
            <button className="btn-soft" onClick={onAddSet}><Icon name="plus" size={20} /> Añadir serie</button>
            {ex.sets.length > 1 && (
              <button className="btn-soft small" onClick={onRemoveSet} aria-label="Quitar última serie"><Icon name="minus" size={20} /></button>
            )}
          </div>
        </div>
      )}
    </section>
  );
}

function ProgressChart({ points, unit }) {
  if (points.length < 2) {
    return (
      <div className="empty" style={{ padding: "28px 8px" }}>
        <h2>Aún no hay progresión</h2>
        <p>Necesitas al menos 2 sesiones con peso registrado.</p>
      </div>
    );
  }
  const W = 340, H = 200, PL = 46, PR = 16, PT = 24, PB = 30;
  const vals = points.map(p => p.value);
  let lo = Math.min(...vals), hi = Math.max(...vals);
  if (lo === hi) { lo -= 1; hi += 1; }
  const pad10 = (hi - lo) * 0.12; lo -= pad10; hi += pad10;
  const cw = W - PL - PR, ch = H - PT - PB;
  const X = i => PL + (i / (points.length - 1)) * cw;
  const Y = v => PT + ch - ((v - lo) / (hi - lo)) * ch;
  const pts = points.map((p, i) => ({ ...p, x: X(i), y: Y(p.value) }));
  const line = pts.map((p, i) => `${i ? "L" : "M"}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(" ");
  const area = `${line} L${pts[pts.length - 1].x} ${PT + ch} L${pts[0].x} ${PT + ch}Z`;
  const ticks = [0, 1, 2, 3].map(i => lo + ((hi - lo) * i) / 3);
  const lastPt = pts[pts.length - 1];
  const txt = { fontFamily: "Jakarta, sans-serif", fontSize: 11, fontWeight: 700, fill: "var(--muted)" };

  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{ display: "block" }}>
      <defs>
        <linearGradient id="area" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" style={{ stopColor: "var(--accent)", stopOpacity: 0.32 }} />
          <stop offset="1" style={{ stopColor: "var(--accent)", stopOpacity: 0 }} />
        </linearGradient>
      </defs>
      {ticks.map((t, i) => (
        <g key={i}>
          <line x1={PL} x2={W - PR} y1={Y(t)} y2={Y(t)} style={{ stroke: "var(--border)", strokeWidth: 1 }} />
          <text x={PL - 8} y={Y(t) + 4} textAnchor="end" style={txt}>{fmtNum(t)}</text>
        </g>
      ))}
      <path d={area} fill="url(#area)" />
      <path d={line} fill="none" strokeLinejoin="round" strokeLinecap="round" style={{ stroke: "var(--accent)", strokeWidth: 3 }} />
      {pts.map((p, i) => (
        <circle key={i} cx={p.x} cy={p.y} r={i === pts.length - 1 ? 6 : 4}
          style={{ fill: "var(--accent)", stroke: "var(--card)", strokeWidth: 2 }} />
      ))}
      <text x={lastPt.x} y={lastPt.y - 12} textAnchor="end" style={{ ...txt, fill: "var(--text)", fontSize: 13, fontWeight: 800 }}>
        {fmtDec(lastPt.value)} {unit}
      </text>
      <text x={PL} y={H - 8} textAnchor="start" style={txt}>{fmtShort(points[0].date)}</text>
      <text x={W - PR} y={H - 8} textAnchor="end" style={txt}>{fmtShort(points[points.length - 1].date)}</text>
    </svg>
  );
}

/* ───────────────────────── App ───────────────────────── */

export default function App() {
  const [data, setData] = useState(loadData);
  const [tab, setTab] = useState("train");
  const [selectedDate, setSelectedDate] = useState(todayStr());
  const [sheet, setSheet] = useState(null);            // "add" | null
  const [progressEx, setProgressEx] = useState(null);
  const [metric, setMetric] = useState("peso");
  const [collapsed, setCollapsed] = useState({});
  const [openHist, setOpenHist] = useState({});
  const [toast, setToast] = useState(null);
  const [typing, setTyping] = useState(false);
  const [theme, setTheme] = useState(() => { try { return localStorage.getItem(THEME_KEY) || "auto"; } catch { return "auto"; } });

  // selector de ejercicios
  const [query, setQuery] = useState("");
  const [filterGroup, setFilterGroup] = useState("Todos");
  const [customName, setCustomName] = useState("");
  const [customGroup, setCustomGroup] = useState("Pecho");

  /* Tema */
  useEffect(() => {
    const r = document.documentElement;
    if (theme === "auto") r.removeAttribute("data-theme"); else r.setAttribute("data-theme", theme);
    try { localStorage.setItem(THEME_KEY, theme); } catch {}
    const dark = theme === "dark" || (theme === "auto" && window.matchMedia("(prefers-color-scheme: dark)").matches);
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", dark ? "#0a0f1e" : "#f3f5fa");
  }, [theme]);

  /* Oculta la barra inferior mientras se escribe (el teclado ocupa mucho en el móvil) */
  useEffect(() => {
    const isField = t => t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA");
    const on = e => isField(e.target) && setTyping(true);
    const off = () => setTimeout(() => !isField(document.activeElement) && setTyping(false), 60);
    document.addEventListener("focusin", on);
    document.addEventListener("focusout", off);
    return () => { document.removeEventListener("focusin", on); document.removeEventListener("focusout", off); };
  }, []);

  function notify(msg) { setToast(msg); setTimeout(() => setToast(null), 1800); }
  function commit(nd) { setData(nd); saveData(nd); }
  const getSession = date => data[date] || { exercises: [], notes: "" };
  const updateSession = (date, s) => commit({ ...data, [date]: s });

  const session = getSession(selectedDate);
  const today = todayStr();

  /* Catálogo: lista base + los ejercicios propios que ya has usado, ordenados por uso */
  const catalog = useMemo(() => {
    const m = new Map();
    ALL_GROUPS.forEach(g => EXERCISES_BY_GROUP[g].forEach(n => m.set(n, { name: n, group: g, count: 0 })));
    Object.values(data).forEach(s => s.exercises?.forEach(e => {
      const x = m.get(e.name);
      if (x) x.count++;
      else m.set(e.name, { name: e.name, group: ALL_GROUPS.includes(e.group) ? e.group : "Core", count: 1 });
    }));
    return [...m.values()].sort((a, b) => b.count - a.count);
  }, [data]);

  /* ── Acciones de la sesión ── */
  function addExercise(name, group) {
    if (session.exercises.some(e => e.name === name)) { notify("Ya está en la sesión"); return; }
    const sets = group === "Cardio" ? [{ minutes: "", km: "" }] : [{ weight: "", reps: "" }];
    updateSession(selectedDate, { ...session, exercises: [...session.exercises, { name, group, sets }] });
    setSheet(null); setQuery(""); setCustomName("");
    notify("Ejercicio añadido");
  }
  function removeExercise(i) {
    const ex = session.exercises[i];
    const hasData = ex.sets.some(s => s.weight || s.reps || s.minutes || s.km);
    if (hasData && !window.confirm(`¿Quitar «${ex.name}» de esta sesión?`)) return;
    updateSession(selectedDate, { ...session, exercises: session.exercises.filter((_, k) => k !== i) });
  }
  function patchSet(exIdx, setIdx, patch) {
    const exercises = session.exercises.map((e, i) => i !== exIdx ? e :
      { ...e, sets: e.sets.map((s, j) => j === setIdx ? { ...s, ...patch } : s) });
    updateSession(selectedDate, { ...session, exercises });
  }
  function addSet(exIdx) {
    const exercises = session.exercises.map((e, i) => {
      if (i !== exIdx) return e;
      return { ...e, sets: [...e.sets, { ...e.sets[e.sets.length - 1], done: false }] };
    });
    updateSession(selectedDate, { ...session, exercises });
  }
  function removeLastSet(exIdx) {
    const exercises = session.exercises.map((e, i) =>
      i !== exIdx || e.sets.length < 2 ? e : { ...e, sets: e.sets.slice(0, -1) });
    updateSession(selectedDate, { ...session, exercises });
  }
  function deleteSession(date) {
    if (!window.confirm(`¿Eliminar la sesión del ${fmtShort(date)}?`)) return;
    const nd = { ...data }; delete nd[date]; commit(nd); notify("Sesión eliminada");
  }

  /* ── Exportar / importar ── */
  function exportData() {
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = `gimnasio-${todayStr()}.json`; a.click();
    URL.revokeObjectURL(url);
    notify("Copia exportada");
  }
  function importData(e) {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = ev => {
      try {
        const imported = JSON.parse(ev.target.result);
        if (!imported || typeof imported !== "object" || Array.isArray(imported)) throw new Error();
        if (!Object.values(imported).every(s => s && Array.isArray(s.exercises))) throw new Error();
        commit({ ...data, ...imported });
        notify(`Importadas ${Object.keys(imported).length} sesiones`);
      } catch { notify("Archivo no válido"); }
    };
    reader.readAsText(file);
    e.target.value = "";
  }

  /* ── Derivados ── */
  const days = weekDays(selectedDate);
  const hasSession = d => (data[d]?.exercises?.length || 0) > 0;
  const vol = sessionVolume(session);
  const sortedDates = Object.keys(data).filter(d => data[d].exercises?.length || data[d].notes).sort((a, b) => b.localeCompare(a));
  const monthsGrouped = sortedDates.reduce((acc, d) => {
    const k = d.slice(0, 7); (acc[k] = acc[k] || []).push(d); return acc;
  }, {});

  const pickerList = catalog.filter(c =>
    (filterGroup === "Todos" || c.group === filterGroup) && norm(c.name).includes(norm(query.trim())));

  const progHistory = progressEx ? getProgressHistory(data, progressEx) : [];
  const chartPoints = progHistory.map(h => ({ date: h.date, value: metric === "peso" ? h.maxWeight : h.volume }));
  const chartUnit = "kg";
  const cVals = chartPoints.map(p => p.value);
  const change = cVals.length > 1 ? cVals[cVals.length - 1] - cVals[0] : 0;

  const headTitle = selectedDate === today ? "Hoy"
    : parseDate(selectedDate).toLocaleDateString("es-ES", { weekday: "long" });
  const headSub = parseDate(selectedDate).toLocaleDateString("es-ES", { day: "numeric", month: "long", year: "numeric" });

  return (
    <div className={"app" + (typing ? " typing" : "")}>

      {/* ═════════ ENTRENO ═════════ */}
      {tab === "train" && (<>
        <header className="top">
          <div>
            <div className="eyebrow">{headSub}</div>
            <h1>{headTitle}</h1>
          </div>
          {selectedDate !== today && <button className="pill-btn" onClick={() => setSelectedDate(today)}>Ir a hoy</button>}
        </header>

        <div className="week">
          <button className="arrow" onClick={() => setSelectedDate(addDays(selectedDate, -7))} aria-label="Semana anterior"><Icon name="chevLeft" /></button>
          <div className="days">
            {days.map((d, i) => (
              <button key={d} className={"day" + (d === selectedDate ? " sel" : "") + (d === today ? " today" : "")}
                onClick={() => setSelectedDate(d)}>
                <span className="dow">{DOW[i]}</span>
                <span className="dnum">{Number(d.slice(8))}</span>
                {hasSession(d) && <span className="dot" />}
              </button>
            ))}
          </div>
          <button className="arrow" onClick={() => setSelectedDate(addDays(selectedDate, 7))} aria-label="Semana siguiente"><Icon name="chevRight" /></button>
        </div>

        {session.exercises.length > 0 && (
          <div className="stats">
            <div className="stat"><b>{session.exercises.length}</b><span>Ejercicios</span></div>
            <div className="stat"><b>{sessionSets(session)}</b><span>Series</span></div>
            <div className="stat"><b>{fmtNum(vol)}</b><span>Volumen kg</span></div>
          </div>
        )}

        {session.exercises.length === 0 ? (
          <div className="empty">
            <div className="ico"><Icon name="dumbbell" size={40} /></div>
            <h2>Sin ejercicios todavía</h2>
            <p>Añade el primero para empezar a registrar tu entreno.</p>
          </div>
        ) : session.exercises.map((ex, i) => (
          <ExerciseCard key={ex.name} ex={ex}
            last={getLastSession(data, ex.name, selectedDate)}
            collapsed={!!collapsed[`${selectedDate}|${ex.name}`]}
            onToggle={() => setCollapsed(c => ({ ...c, [`${selectedDate}|${ex.name}`]: !c[`${selectedDate}|${ex.name}`] }))}
            onRemove={() => removeExercise(i)}
            onProgress={() => setProgressEx(ex.name)}
            onPatch={(si, patch) => patchSet(i, si, patch)}
            onAddSet={() => addSet(i)}
            onRemoveSet={() => removeLastSet(i)} />
        ))}

        <div className="label">Notas del día</div>
        <textarea className="notes" value={session.notes}
          onChange={e => updateSession(selectedDate, { ...session, notes: e.target.value })}
          placeholder="Sensaciones, récords, peso corporal…" />

        <div className="cta">
          <button onClick={() => { setCustomGroup(filterGroup === "Todos" ? "Pecho" : filterGroup); setSheet("add"); }}>
            <Icon name="plus" size={24} /> Añadir ejercicio
          </button>
        </div>
      </>)}

      {/* ═════════ HISTORIAL ═════════ */}
      {tab === "history" && (<>
        <header className="top">
          <div>
            <div className="eyebrow">{sortedDates.length} sesiones</div>
            <h1>Historial</h1>
          </div>
        </header>

        {sortedDates.length === 0 && (
          <div className="empty">
            <div className="ico"><Icon name="calendar" size={40} /></div>
            <h2>Todavía no hay sesiones</h2>
            <p>Cuando registres un entreno aparecerá aquí.</p>
          </div>
        )}

        {Object.keys(monthsGrouped).map(mk => (
          <div key={mk}>
            <div className="month">{parseDate(mk + "-01").toLocaleDateString("es-ES", { month: "long", year: "numeric" })}</div>
            {monthsGrouped[mk].map(date => {
              const s = data[date];
              const open = openHist[date] ?? date === sortedDates[0];
              const groups = [...new Set(s.exercises.map(e => e.group).filter(Boolean))];
              const v = sessionVolume(s);
              const d = parseDate(date);
              return (
                <section className="card" key={date}>
                  <div className="hist-head" onClick={() => setOpenHist(o => ({ ...o, [date]: !open }))}>
                    <div className="datebox">
                      <b>{d.getDate()}</b>
                      <span>{d.toLocaleDateString("es-ES", { weekday: "short" }).replace(".", "")}</span>
                    </div>
                    <div className="hist-sum">
                      <div className="chips">
                        {groups.map(g => <span key={g} className="chip" style={{ "--c": GROUP_COLORS[g] }}>{g}</span>)}
                      </div>
                      <div className="line">
                        {s.exercises.length} ejercicios · {sessionSets(s)} series{v > 0 ? ` · ${fmtNum(v)} kg` : ""}
                      </div>
                    </div>
                    <Icon name="chevDown" size={22} className={"chev" + (open ? " open" : "")} />
                  </div>

                  {open && (
                    <div className="hist-body">
                      {s.exercises.map((ex, i) => (
                        <div className="hex" key={i} style={{ "--c": GROUP_COLORS[ex.group] || "#64748b" }}>
                          <div className="name">
                            <span>{ex.name}</span>
                            <button onClick={() => setProgressEx(ex.name)} aria-label="Ver progreso"><Icon name="chart" size={20} /></button>
                          </div>
                          <div className="pills">
                            {ex.sets.map((set, si) => setText(ex, set) && (
                              <span className="pill" key={si}><i>{si + 1}</i>{setText(ex, set)}</span>
                            ))}
                          </div>
                        </div>
                      ))}
                      {s.notes && <div className="hnote">{s.notes}</div>}
                      <div className="hist-actions">
                        <button className="btn-soft" onClick={() => { setSelectedDate(date); setTab("train"); }}>
                          <Icon name="edit" size={18} /> Editar día
                        </button>
                        <button className="btn-soft btn-danger" onClick={() => deleteSession(date)}>
                          <Icon name="trash" size={18} /> Eliminar
                        </button>
                      </div>
                    </div>
                  )}
                </section>
              );
            })}
          </div>
        ))}
      </>)}

      {/* ═════════ AJUSTES ═════════ */}
      {tab === "settings" && (<>
        <header className="top">
          <div>
            <div className="eyebrow">Preferencias y datos</div>
            <h1>Ajustes</h1>
          </div>
        </header>

        <div className="label">Apariencia</div>
        <section className="card set-theme">
          <div className="seg">
            {[["auto", "Auto"], ["light", "Claro"], ["dark", "Oscuro"]].map(([k, l]) => (
              <button key={k} className={theme === k ? "on" : ""} onClick={() => setTheme(k)}>{l}</button>
            ))}
          </div>
        </section>

        <div className="label">Copia de seguridad</div>
        <section className="card set-card">
          <button className="set-item" onClick={exportData}>
            <span className="ico"><Icon name="download" size={22} /></span>
            <span>Exportar datos<small>Descarga un archivo .json con todo</small></span>
          </button>
          <label className="set-item" style={{ cursor: "pointer" }}>
            <span className="ico"><Icon name="upload" size={22} /></span>
            <span>Importar datos<small>Recupera una copia o cambia de móvil</small></span>
            <input type="file" accept=".json,application/json" onChange={importData} style={{ display: "none" }} />
          </label>
        </section>
        <p style={{ color: "var(--muted)", fontSize: 14, margin: "4px 6px" }}>
          Tus {Object.keys(data).length} sesiones se guardan solo en este dispositivo. Exporta de vez en cuando por seguridad.
        </p>
      </>)}

      {/* ═════════ Barra inferior ═════════ */}
      <nav className="nav">
        <div className="in">
          {[["train", "Entreno", "dumbbell"], ["history", "Historial", "calendar"], ["settings", "Ajustes", "sliders"]].map(([k, l, ic]) => (
            <button key={k} className={tab === k ? "on" : ""} onClick={() => setTab(k)}>
              <Icon name={ic} size={26} />{l}
            </button>
          ))}
        </div>
      </nav>

      {/* ═════════ Hoja: añadir ejercicio ═════════ */}
      {sheet === "add" && (
        <Sheet title="Añadir ejercicio" onClose={() => setSheet(null)}>
          <input className="search" placeholder="Buscar ejercicio…" value={query} onChange={e => setQuery(e.target.value)} />
          <div className="chips-row">
            {["Todos", ...ALL_GROUPS].map(g => (
              <button key={g} className={"gchip" + (filterGroup === g ? " on" : "") + (g === "Todos" ? " all" : "")}
                style={{ "--c": GROUP_COLORS[g] }}
                onClick={() => { setFilterGroup(g); if (g !== "Todos") setCustomGroup(g); }}>{g}</button>
            ))}
          </div>

          {pickerList.map(c => {
            const last = getLastSession(data, c.name, selectedDate);
            const already = session.exercises.some(e => e.name === c.name);
            return (
              <button key={c.name} className={"pick" + (already ? " added" : "")} style={{ "--c": GROUP_COLORS[c.group] }}
                onClick={() => addExercise(c.name, c.group)}>
                <span className="t">
                  <b>{c.name}</b>
                  <span>{c.group}{last?.maxWeight ? ` · última vez ${fmtDec(last.maxWeight)} kg` : ""}</span>
                </span>
                <span className="plus"><Icon name={already ? "check" : "plus"} size={24} /></span>
              </button>
            );
          })}
          {pickerList.length === 0 && <p style={{ color: "var(--muted)", textAlign: "center", padding: 16 }}>Sin resultados. Créalo abajo.</p>}

          <div className="create">
            <h4>¿No está? Crea uno nuevo</h4>
            <input className="search" placeholder="Nombre del ejercicio" value={customName} onChange={e => setCustomName(e.target.value)} />
            <div className="chips-row" style={{ paddingBottom: 8 }}>
              {ALL_GROUPS.map(g => (
                <button key={g} className={"gchip" + (customGroup === g ? " on" : "")} style={{ "--c": GROUP_COLORS[g], boxShadow: "none", background: customGroup === g ? undefined : "var(--card-2)" }}
                  onClick={() => setCustomGroup(g)}>{g}</button>
              ))}
            </div>
            <button className="btn-primary" disabled={!customName.trim()} onClick={() => addExercise(customName.trim(), customGroup)}>
              Crear y añadir
            </button>
          </div>
        </Sheet>
      )}

      {/* ═════════ Hoja: progreso ═════════ */}
      {progressEx && (
        <Sheet title={progressEx} onClose={() => setProgressEx(null)}>
          <div className="seg">
            <button className={metric === "peso" ? "on" : ""} onClick={() => setMetric("peso")}>Peso máximo</button>
            <button className={metric === "volumen" ? "on" : ""} onClick={() => setMetric("volumen")}>Volumen</button>
          </div>
          <div className="chart-card"><ProgressChart points={chartPoints} unit={chartUnit} /></div>
          {chartPoints.length > 1 && (
            <div className="kpis">
              <div className="stat"><b>{fmtNum(Math.max(...cVals))}</b><span>Récord kg</span></div>
              <div className="stat"><b>{chartPoints.length}</b><span>Sesiones</span></div>
              <div className="stat"><b style={{ color: change >= 0 ? "var(--ok)" : "var(--danger)" }}>{change >= 0 ? "+" : ""}{fmtNum(change)}</b><span>Cambio kg</span></div>
            </div>
          )}
        </Sheet>
      )}

      {toast && <div className="toast">{toast}</div>}
    </div>
  );
}
