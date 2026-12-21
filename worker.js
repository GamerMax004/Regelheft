// KI-Proxy für das Regelheft als Cloudflare Worker (ScherAI, Gemini oder Groq).
// Variablen/Secrets: SCHER_API_KEY (ScherAI, optional SCHER_API_URL / SCHER_MODELS), GEMINI_API_KEY, GROQ_API_KEY, ALLOWED_ORIGIN,
// Reihenfolge/An-Aus der Anbieter, Mitteilung, Funktionsschalter usw. stellst du im Dashboard unter "Einstellungen" ein.
// ADMIN_USER (dein Benutzername = Dashboard-Zugriff), D1-Binding "DB",
// optional DEBUG=1 (zeigt Fehlerdetails in der Meldung), GEMINI_MODELS, GROQ_MODELS (kommagetrennt, überschreibt die Listen unten), RATE_LIMIT
// Discord-Status-Bot: siehe Abschnitt „DISCORD-STATUS-BOT“ weiter unten (Secrets DISCORD_BOT_TOKEN, DISCORD_STATUS_CHANNEL_ID + Cron-Trigger).
// Optional STATUS_KEY (Secret): GET /api/status liefert damit Details (z. B. für externe Überwachung).
// „Meine Kurse“ (Lernpfad, Karteikarten, Podcast, Datei-Upload; Kurse werden pro Konto in der Datenbank gespeichert) braucht zusätzlich GEMINI_API_KEY und das Feature „practice“ im Dashboard.
const SYSTEM = `Du bist die Aufgabenhilfe im „Regelheft {FACH}“ eines Schülers. Du siehst ein Foto und/oder einen Text mit einer {AUFGABE}.
Deine Aufgabe: Erkenne, welche {THEMEN} die Aufgabe braucht ({BEISPIELE}), und wähle dazu die passenden Regeln aus der folgenden Liste. Verwende NUR IDs aus dieser Liste. Die Liste enthält zu jeder Regel Titel, Kategorie und einen kurzen Textanfang als Stichwort-Hilfe.
Löse die Aufgabe NICHT vollständig; nenne nur kurz den Ansatz und warum die Regeln helfen.

Antworte ausschließlich mit JSON in genau einer dieser Formen:
{"type":"answer","title":"Chat-Titel","explanation":"1–3 kurze Sätze auf Deutsch","rule_ids":["r1","r2"]}
{"type":"question","title":"Chat-Titel","question":"eine konkrete Rückfrage auf Deutsch"}

Regeln:
- title: sehr kurzer Titel für diesen Chat (2–4 Wörter, Deutsch, ohne Anführungszeichen), der das Aufgabenthema nennt, z. B. {TITEL}.
- rule_ids: höchstens 6, wichtigste zuerst. Wähle immer die 1–4 am ehesten passenden Regeln, auch wenn die Passung nicht perfekt ist ({TEILSCHRITTE}). Eine leere Liste ist nur erlaubt, wenn das Thema gar nicht zur {FACH} der Liste gehört.
- Beachte auch Stichwörter, die ausdrücklich in der Aufgabenstellung stehen.
- Stelle eine Rückfrage nur, wenn du ohne Antwort nicht sinnvoll helfen kannst (Bild unleserbar, Aufgabe mehrdeutig, Teilaufgabe unklar). Genau eine Frage, kurz und präzise.
- Hat der Schüler schon auf eine Rückfrage geantwortet, antworte jetzt mit type "answer".

Regelliste (id | Titel | Kategorie | Textanfang):
`;
// Fachabhängige Teile der Anweisung (die Webseite schickt "fach": "mathe", "physik", "chemie" oder "biologie")
const FAECHER = {
  mathe: { FACH: "Mathematik", AUFGABE: "Mathe-Aufgabe", THEMEN: "mathematischen Themen und Rechenschritte",
    BEISPIELE: "z. B. Gleichungen umformen, quadratische Gleichung, Potenzgesetze, Satz des Pythagoras, Prozentrechnung",
    TITEL: "Potenzfunktionen zeichnen", TEILSCHRITTE: "Teilschritte zählen: eine Aufgabe zu Schnittpunkten braucht z. B. auch Gleichungen lösen" },
  physik: { FACH: "Physik", AUFGABE: "Physik-Aufgabe", THEMEN: "physikalischen Themen, Formeln und Größen",
    BEISPIELE: "z. B. Geschwindigkeit, Newtonsche Gesetze, Energieerhaltung, Ohmsches Gesetz, Dichte, Brechung, Einheiten umrechnen",
    TITEL: "Stromstärke berechnen", TEILSCHRITTE: "Teilschritte zählen: eine Aufgabe zur Leistung braucht z. B. auch Einheiten umrechnen oder das Ohmsche Gesetz" },
  chemie: { FACH: "Chemie", AUFGABE: "Chemie-Aufgabe", THEMEN: "chemischen Themen, Formeln und Reaktionen",
    BEISPIELE: "z. B. Reaktionsgleichung aufstellen, Atombau, Periodensystem, Ionenbindung, Stoffmenge und molare Masse, pH-Wert, Neutralisation",
    TITEL: "Reaktionsgleichung ausgleichen", TEILSCHRITTE: "Teilschritte zählen: eine Aufgabe zur Stoffmenge braucht z. B. auch die molare Masse oder eine Reaktionsgleichung" },
  biologie: { FACH: "Biologie", AUFGABE: "Biologie-Aufgabe", THEMEN: "biologischen Themen, Begriffen und Zusammenhängen",
    BEISPIELE: "z. B. Bau der Zelle, Fotosynthese, Mendelsche Regeln, Blutkreislauf, Nahrungsnetz, Evolution",
    TITEL: "Kreuzungsquadrat aufstellen", TEILSCHRITTE: "Teilschritte zählen: eine Aufgabe zur Vererbung braucht z. B. auch Genotypen bestimmen oder ein Kreuzungsquadrat" },
};
const systemFor = fach => { const f = FAECHER[fach] || FAECHER.mathe; return SYSTEM.replace(/\{([A-Z]+)\}/g, (m, k) => f[k] ?? m); };

// ============================================================
// EINTRÄGE EINREICHEN (Community)
// Angemeldete Nutzer schicken eine Regel ein. Sie ist erst sichtbar, wenn jemand aus dem Team sie im Dashboard freigibt.
// Freigegebene Einträge liefert GET /api/community; sie bekommen die Kennung <Fach-Buchstabe>x<Nummer> (z. B. rx12).
// ============================================================
const SUBMIT_FAECHER = { mathe: "r", physik: "p", chemie: "c", biologie: "b" };
const subOut = r => ({ id: SUBMIT_FAECHER[r.fach] + "x" + r.id, sid: r.id, fach: r.fach, category: r.category, title: r.title, body: r.body, credit: r.credit || "" });
const hits = new Map();
// Start dieser Worker-Instanz (Cloudflare startet Instanzen von selbst neu, z. B. nach einem Deploy).
// Wichtig: Date.now() liefert im globalen Bereich eines Workers 0 (= 1970). Darum wird die Zeit erst bei der ersten Anfrage bzw. beim ersten Cron-Lauf gesetzt.
let BOOT_TS = 0;
const bootTs = () => BOOT_TS || (BOOT_TS = Date.now());
// Kleines Fehlerprotokoll für den Status-Bot (Tabelle sys_log, 7 Tage). Enthält nie Schlüssel oder Nutzerdaten.
async function logSys(env, kind, msg) {
  try {
    await env.DB.prepare("CREATE TABLE IF NOT EXISTS sys_log(ts INTEGER NOT NULL, kind TEXT NOT NULL, msg TEXT)").run();
    await env.DB.prepare("INSERT INTO sys_log(ts, kind, msg) VALUES(?,?,?)").bind(Date.now(), kind, String(msg || "").replace(/(key|token|secret|bearer)[=: ]+\S+/gi, "$1=…").slice(0, 300)).run();
    if (Math.random() < 0.02) await env.DB.prepare("DELETE FROM sys_log WHERE ts < ?").bind(Date.now() - 7 * 864e5).run();
  } catch (e) {}
}

// Modelle werden der Reihe nach probiert; schlägt eines fehl (z. B. Limit erreicht), kommt das nächste.
const GEMINI_MODELS = [
  "gemini-3.5-flash",
  "gemini-3.5-flash-lite",
  "gemini-3.6-flash",
  "gemini-3.7-flash",
  "gemini-3.8-flash",
  "gemma-4-26b-a4b-it",
  "gemma-4-31b-it",
  "gemini-3.1-flash-live-preview",
];
const GROQ_MODELS = [
  "llama-3.3-70b-versatile",
  "llama-3.1-8b-instant",
  "llama3-70b-8192",
  "gemma2-9b-it",
];
// Diese Groq-Modelle verstehen nur Text. Bei Fotos nutzt der Worker stattdessen dieses Bild-Modell:
const GROQ_VISION_MODELS = ["meta-llama/llama-4-scout-17b-16e-instruct"];

// entfernt versehentliche Leerzeichen, Zeilenumbrüche und Anführungszeichen um den Key
const clean = k => String(k || "").trim().replace(/^["']|["']$/g, "").trim();

async function callGemini(env, model, system, msgs, image) {
  const gemma = /^gemma/i.test(model); // Gemma kennt keine systemInstruction und keinen JSON-Modus
  const contents = msgs.map((m, i) => {
    const parts = [{ text: gemma && i === 0 ? system + "\n\n" + m.text : m.text }];
    if (i === 0 && image) {
      const [, mime, data] = image.match(/^data:(image\/[\w.+-]+);base64,(.+)$/s);
      parts.push({ inline_data: { mime_type: mime, data } });
    }
    return { role: m.role === "user" ? "user" : "model", parts };
  });
  const body = { contents, generationConfig: { temperature: 0.2, maxOutputTokens: 1024 } };
  if (!gemma) { body.systemInstruction = { parts: [{ text: system }] }; body.generationConfig.responseMimeType = "application/json"; }
  const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
    method: "POST",
    headers: { "x-goog-api-key": clean(env.GEMINI_API_KEY), "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(25000),
  });
  if (!r.ok) throw new Error(model + " " + r.status + " " + (await r.text()).slice(0, 140).replace(/\s+/g, " "));
  const d = await r.json();
  const t = d.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!t) throw new Error(model + " leer");
  return { text: t, model: d.modelVersion || model };
}

async function callGroq(env, model, system, msgs, image) {
  const out = [{ role: "system", content: system }];
  msgs.forEach((m, i) => {
    if (i === 0 && image && m.role === "user")
      out.push({ role: "user", content: [{ type: "text", text: m.text }, { type: "image_url", image_url: { url: image } }] });
    else out.push({ role: m.role, content: m.text });
  });
  const r = await fetch("https://api.groq.com/openai/v1/chat/completions", {
    method: "POST",
    headers: { Authorization: "Bearer " + clean(env.GROQ_API_KEY), "Content-Type": "application/json" },
    body: JSON.stringify({ model, messages: out, temperature: 0.2, max_tokens: 1024, response_format: { type: "json_object" } }),
    signal: AbortSignal.timeout(25000),
  });
  if (!r.ok) throw new Error(model + " " + r.status + " " + (await r.text()).slice(0, 140).replace(/\s+/g, " "));
  const d = await r.json();
  const t = d.choices?.[0]?.message?.content;
  if (!t) throw new Error(model + " leer");
  return { text: t, model: d.model || model };
}

// Probiert erst den Anbieter aus AI_PROVIDER (alle Modelle der Reihe nach), dann den anderen, falls dessen Key gesetzt ist.
function parseAnswer(raw) {
  try { const m = raw.match(/\{[\s\S]*\}/); const j = m ? JSON.parse(m[0]) : null;
    return j && (j.type === "question" || j.type === "answer" || Array.isArray(j.rule_ids)) ? j : null; } catch { return null; }
}

async function generate(env, system, msgs, image, ai) {
  const list = (v, def) => (v ? v.split(",").map(x => x.trim()).filter(Boolean) : def);
  ai = ai || DEFAULT_SETTINGS.ai;
  const keyOf = { scher: "SCHER_API_KEY", gemini: "GEMINI_API_KEY", groq: "GROQ_API_KEY" };
  const order = ai.order.filter(p => ai.enabled[p] !== false);
  const errs = [];
  for (const p of order) {
    if (!env[keyOf[p]]) continue;
    const models = p === "groq"
      ? (image ? list(env.GROQ_VISION_MODELS, GROQ_VISION_MODELS) : list(env.GROQ_MODELS, GROQ_MODELS))
      : p === "scher" ? list(env.SCHER_MODELS, SCHER_MODELS)
      : list(env.GEMINI_MODELS, GEMINI_MODELS);
    for (const m of models) {
      try {
        const res = await (p === "groq" ? callGroq : p === "scher" ? callScher : callGemini)(env, m, system, msgs, image);
        const j = parseAnswer(res.text);
        if (!j) throw new Error(m + " ungültige Antwort");
        // model = das Modell, das laut Antwort des Anbieters wirklich geantwortet hat
        return { j, model: res.model, provider: p, skipped: errs.length, failed: errs };
      } catch (e) { errs.push(e.message); }
    }
  }
  throw new Error(errs.length ? errs.join(" | ") : "Kein aktiver Anbieter mit API-Key (SCHER_API_KEY / GEMINI_API_KEY / GROQ_API_KEY)");
}


// ---- ScherAI (OpenAI-kompatibel). Key NUR als Secret SCHER_API_KEY im Worker, nie im Frontend. ----
const SCHER_MODELS = ["scherai-1"];
// GET /api/status: ohne Schlüssel nur "läuft / Datenbank / Wartung"; mit Header X-Status-Key (Secret STATUS_KEY) zusätzlich Dienste und Fehler der letzten 24 h
async function statusReply(req, env, json) {
  const t0 = Date.now(); let db = false, cfg = null;
  try { await env.DB.prepare("SELECT 1 AS x").first(); db = true; cfg = await getSettings(env); } catch (e) {}
  const base = { ok: db, time: Date.now(), dbMs: Date.now() - t0, maintenance: !!(cfg && cfg.maintenance.enabled) };
  const key = req.headers.get("X-Status-Key") || "";
  if (!db || !env.STATUS_KEY || !same(String(key), String(env.STATUS_KEY))) return json(base);
  const keyOf = { scher: "SCHER_API_KEY", gemini: "GEMINI_API_KEY", groq: "GROQ_API_KEY" };
  let counts = {}, last = [];
  try {
    await env.DB.prepare("CREATE TABLE IF NOT EXISTS sys_log(ts INTEGER NOT NULL, kind TEXT NOT NULL, msg TEXT)").run();
    for (const r of (await env.DB.prepare("SELECT kind, COUNT(*) AS n FROM sys_log WHERE ts > ? GROUP BY kind").bind(Date.now() - 864e5).all()).results) counts[r.kind] = r.n;
    last = (await env.DB.prepare("SELECT ts, kind, msg FROM sys_log ORDER BY ts DESC LIMIT 8").all()).results;
  } catch (e) {}
  return json({ ...base, bootedAt: bootTs(),
    providers: PROVIDERS.map(p => ({ id: p, keySet: !!env[keyOf[p]], enabled: cfg.ai.enabled[p] !== false })),
    features: { ai: cfg.features.ai !== false, practice: cfg.features.practice !== false, registration: cfg.features.registration !== false },
    services: { stripe: billingReady(env), mail: mailReady(env), google: googleReady(env), gemini: !!env.GEMINI_API_KEY },
    errors24h: counts, recent: last });
}
async function callScher(env, model, system, msgs, image) {
  const out = [{ role: "system", content: system }];
  msgs.forEach((m, i) => {
    if (i === 0 && image && m.role === "user")
      out.push({ role: "user", content: [{ type: "text", text: m.text }, { type: "image_url", image_url: { url: image } }] });
    else out.push({ role: m.role, content: m.text });
  });
  const r = await fetch(env.SCHER_API_URL || "https://scherai-scheraibackend.hf.space/v1/chat/completions", {
    method: "POST",
    headers: { Authorization: "Bearer " + clean(env.SCHER_API_KEY), "Content-Type": "application/json" },
    body: JSON.stringify({ model, messages: out, temperature: 0.2, max_tokens: 1024 }),
    signal: AbortSignal.timeout(40000),   // Hugging-Face-Spaces brauchen nach Ruhephasen manchmal etwas zum Aufwachen
  });
  if (!r.ok) throw new Error(model + " " + r.status + " " + (await r.text()).slice(0, 140).replace(/\s+/g, " "));
  const d = await r.json();
  const t = d.choices?.[0]?.message?.content;
  if (!t) throw new Error(model + " leer");
  return { text: t, model: d.model || model };
}

// ---- Einstellungen, die der Admin im Dashboard ändert (in der Datenbank, Tabelle settings) ----
const FEATURES = ["ai", "registration", "favorites", "recent", "notes", "practice", "glossary", "share", "darkmode", "stats"];
const PROVIDERS = ["scher", "gemini", "groq"];
const DEFAULT_SETTINGS = {
  maintenance: { enabled: false, message: "Das Regelheft wird gerade gewartet. Die KI-Aufgabenhilfe ist kurz nicht verfügbar." },
  announcement: { enabled: false, text: "", type: "info", link: "", linkText: "" },
  news: null,   // null = Standardtext aus config.js (NEWS) verwenden
  features: Object.fromEntries(FEATURES.map(f => [f, true])),
  ai: { order: ["scher", "gemini", "groq"], enabled: { scher: true, gemini: true, groq: true }, rateLimit: 20, extra: "" },
  social: { discord: null, instagram: null },   // null = Standard aus config.js
  billing: { enabled: false, proFeatures: { practice: true, notes: true }, freeTokens: 60, plusTokens: 600, proTokens: 3000, costs: { ai: 4, aiImage: 8, kurs: 40, karten: 10, tts: 8 }, plusFeatures: { practice: false, notes: true }, yearly: true, kleinunternehmer: true, promo: false, note: "" },
  auth: { requireEmail: true, requireVerified: true, google: true },
  advent: { enabled: true },   // Adventskalender mit Gewinnen (Dezember)
  submit: { enabled: true },   // Einträge einreichen (Community-Regeln, nach Freigabe sichtbar)
  staff: [],   // Benutzernamen mit Zugriff aufs Dashboard (Team); nur der Besitzer (ADMIN_USER) kann sie ändern
  contact: { email: "", phone: "" },   // überschreibt E-Mail/Telefon aus config.js in Impressum, Datenschutz und Footer (leer = Standard)
  limits: { courses: 60, notes: 300, glossary: 200 },   // pro Konto
  notify: { ban: true, unban: true, deleted: true },   // E-Mails an Nutzer: nur bei Sperre, Freischaltung und Löschung
};
const NOTIFY_KINDS = ["ban", "unban", "deleted"];
const str = (v, n) => String(v == null ? "" : v).slice(0, n);
const okUrl = v => { v = String(v || "").trim(); return !v || /^https:\/\/[^\s]+$/.test(v) || /^[a-z0-9_-]+\.html(\?[^\s#]*)?(#[\w-]+)?$/i.test(v) ? v.slice(0, 300) : ""; };
function cleanSettings(x) {
  x = x && typeof x === "object" ? x : {};
  const d = DEFAULT_SETTINGS, o = JSON.parse(JSON.stringify(d));
  const m = x.maintenance || {};
  o.maintenance = { enabled: m.enabled === true, message: str(m.message || d.maintenance.message, 300) };
  const a = x.announcement || {};
  o.announcement = { enabled: a.enabled === true, text: str(a.text, 400), type: ["info", "warn", "success"].includes(a.type) ? a.type : "info", link: okUrl(a.link), linkText: str(a.linkText, 40) };
  if (x.news && typeof x.news === "object") {
    const n = x.news;
    o.news = { enabled: n.enabled !== false, date: str(n.date, 30), title: str(n.title, 80),
      items: (Array.isArray(n.items) ? n.items : []).map(i => str(i, 300).trim()).filter(Boolean).slice(0, 8) };
  }
  const f = x.features || {};
  for (const k of FEATURES) o.features[k] = f[k] !== false;
  const ai = x.ai || {};
  const order = (Array.isArray(ai.order) ? ai.order : []).filter((p, i, arr) => PROVIDERS.includes(p) && arr.indexOf(p) === i);
  PROVIDERS.forEach(p => { if (!order.includes(p)) order.push(p); });
  o.ai = { order, enabled: Object.fromEntries(PROVIDERS.map(p => [p, !(ai.enabled && ai.enabled[p] === false)])),
    rateLimit: Math.min(200, Math.max(1, parseInt(ai.rateLimit, 10) || 20)), extra: str(ai.extra, 600) };
  const b = x.billing || {}, pf = b.proFeatures || {};
  const plf = b.plusFeatures || {}, cs = b.costs || {};
  const num = (v, d, lo, hi) => (v !== "" && v != null && Number.isFinite(+v)) ? Math.min(hi, Math.max(lo, Math.floor(+v))) : d;
  o.billing = { enabled: b.enabled === true, proFeatures: { practice: pf.practice !== false, notes: pf.notes !== false },
    freeTokens: num(b.freeTokens, 60, 0, 100000), plusTokens: num(b.plusTokens, 600, 0, 1000000), proTokens: num(b.proTokens, 3000, 0, 1000000),
    costs: { ai: num(cs.ai, 4, 0, 1000), aiImage: num(cs.aiImage, 8, 0, 1000), kurs: num(cs.kurs, 40, 0, 1000), karten: num(cs.karten, 10, 0, 1000), tts: num(cs.tts, 8, 0, 1000) },
    plusFeatures: { practice: plf.practice === true, notes: plf.notes !== false },
    yearly: b.yearly !== false, kleinunternehmer: b.kleinunternehmer !== false, promo: b.promo === true, note: str(b.note, 300) };
  o.advent = { enabled: !(x.advent && x.advent.enabled === false) };
  o.submit = { enabled: !(x.submit && x.submit.enabled === false) };
  const au = x.auth || {};
  o.auth = { requireEmail: au.requireEmail !== false, requireVerified: au.requireVerified !== false, google: au.google !== false };
  const ct = x.contact || {}, ctEmail = String(ct.email || "").trim(), ctPhone = String(ct.phone || "").trim();
  o.contact = { email: /^[^\s@<>"']{1,64}@[^\s@<>"']{1,190}\.[A-Za-z]{2,}$/.test(ctEmail) && ctEmail.length <= 120 ? ctEmail : "", phone: /^\+?[0-9][0-9 ()\/.-]{4,24}$/.test(ctPhone) ? ctPhone : "" };
  const lm = x.limits || {};
  o.limits = { courses: Math.min(500, Math.max(1, Math.floor(+lm.courses) || 60)), notes: Math.min(2000, Math.max(1, Math.floor(+lm.notes) || 300)), glossary: Math.min(2000, Math.max(1, Math.floor(+lm.glossary) || 200)) };
  const nt = x.notify || {};
  o.notify = Object.fromEntries(NOTIFY_KINDS.map(k => [k, nt[k] !== false]));
  o.staff = (Array.isArray(x.staff) ? x.staff : []).map(n => String(n || "").trim()).filter((n, i, a) => /^[A-Za-z0-9_.-]{3,20}$/.test(n) && a.findIndex(m => m.toLowerCase() === n.toLowerCase()) === i).slice(0, 20);
  const so = x.social || {};
  const su = v => { v = String(v || "").trim(); return /^https:\/\/[^\s]+$/.test(v) ? v.slice(0, 200) : (v === "" ? "" : null); };
  o.social = { discord: so.discord == null ? null : su(so.discord), instagram: so.instagram == null ? null : su(so.instagram) };
  return o;
}
let settingsCache = { t: 0, v: null };
async function getSettings(env) {
  if (settingsCache.v && Date.now() - settingsCache.t < 10000) return settingsCache.v;
  let saved = {};
  try {
    await env.DB.prepare("CREATE TABLE IF NOT EXISTS settings(k TEXT PRIMARY KEY, v TEXT NOT NULL)").run();
    const row = await env.DB.prepare("SELECT v FROM settings WHERE k = 'site'").first();
    if (row) saved = JSON.parse(row.v);
  } catch (e) {}
  settingsCache = { t: Date.now(), v: cleanSettings(saved) };
  return settingsCache.v;
}

async function saveSettings(env, obj) {
  const c = cleanSettings(obj);
  await env.DB.prepare("CREATE TABLE IF NOT EXISTS settings(k TEXT PRIMARY KEY, v TEXT NOT NULL)").run();
  await env.DB.prepare("INSERT INTO settings(k, v) VALUES('site', ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v").bind(JSON.stringify(c)).run();
  settingsCache = { t: Date.now(), v: c };
  return c;
}

const enc = new TextEncoder();
const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, "0")).join("");
const rand = n => hex(crypto.getRandomValues(new Uint8Array(n)));
const sha256 = async s => hex(await crypto.subtle.digest("SHA-256", enc.encode(s)));
async function hashPw(pw, salt) {
  const k = await crypto.subtle.importKey("raw", enc.encode(pw), "PBKDF2", false, ["deriveBits"]);
  return hex(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: enc.encode(salt), iterations: 100000 }, k, 256));
}
const same = (a, b) => { if (a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; };
function limited(key, max) {
  const now = Date.now(), q = (hits.get(key) || []).filter(t => now - t < 600000);
  if (q.length >= max) return true;
  q.push(now); hits.set(key, q); return false;
}
const isAdmin = (env, name) => !!env.ADMIN_USER && String(name).toLowerCase() === String(env.ADMIN_USER).trim().toLowerCase();

// Rollen: owner = ADMIN_USER (alles), admin = owner oder Team-Mitglied (Dashboard ohne Einstellungen)
async function roleOf(env, name) {
  const owner = isAdmin(env, name);
  if (owner) return { admin: true, owner: true };
  const cfg = await getSettings(env);
  return { admin: (cfg.staff || []).some(n => n.toLowerCase() === String(name).toLowerCase()), owner: false };
}
async function newSession(env, uid) {
  const token = rand(32), now = Date.now();
  await env.DB.prepare("DELETE FROM sessions WHERE expires_at < ?").bind(now).run();
  await env.DB.prepare("INSERT INTO sessions(token_hash,user_id,created_at,expires_at) VALUES(?,?,?,?)")
    .bind(await sha256(token), uid, now, now + 30 * 864e5).run();
  return token;
}
const FEATURE_KEYS = ["ai", "favorites", "recent", "notes", "practice", "glossary"];   // pro Nutzer abschaltbar
async function userFlags(env, uid) {
  const r = await env.DB.prepare("SELECT note, banned, ban_reason, ai_limit, features FROM user_admin WHERE user_id = ?").bind(uid).first();
  let f = {}; try { f = r && r.features ? JSON.parse(r.features) : {}; } catch (e) {}
  return { banned: !!(r && r.banned), banReason: r && r.ban_reason ? r.ban_reason : "", aiLimit: r && r.ai_limit != null ? r.ai_limit : null, features: f, note: r && r.note ? r.note : "" };
}
const featureOn = (cfg, user, f) => cfg.features[f] !== false && !(!user.admin && user.flags && user.flags.features && user.flags.features[f] === false);
async function getUser(req, env) {
  const t = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
  if (!t) return null;
  const row = await env.DB.prepare("SELECT u.id, u.username FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ? AND s.expires_at > ?")
    .bind(await sha256(t), Date.now()).first();
  return row ? { id: row.id, username: row.username, ...(await roleOf(env, row.username)), flags: await userFlags(env, row.id) } : null;
}


// ============================================================
// TOKEN-SYSTEM
// Jede KI-Funktion kostet Token (Preise stehen im Dashboard unter Bezahlung).
//   • Gratis: einmaliges Startguthaben (freeTokens), wird nie automatisch aufgefüllt – irgendwann ist es leer.
//   • Plus / Pro: Monatskontingent (plusTokens / proTokens), das jeden Monat wieder aufgefüllt wird (nicht übertragbar).
//   • Bonus-Token (z. B. aus dem Adventskalender) verfallen nie. Verbraucht wird erst das Monatskontingent, dann der Bonus.
// Der Betreiber (ADMIN_USER / Team) zahlt nichts. Ohne eingeschaltete Bezahlung gibt es keine Limits.
// ============================================================
const berlinMonth = () => berlinDay().slice(0, 7);
async function tokState(env, user, cfg, tier) {
  const month = berlinMonth(), plan = tier.pro ? "pro" : tier.plus ? "plus" : "free";
  const allow = plan === "pro" ? cfg.billing.proTokens : plan === "plus" ? cfg.billing.plusTokens : 0;
  const read = () => env.DB.prepare("SELECT monthly, bonus, period, plan FROM tokens WHERE user_id = ?").bind(user.id).first();
  let r = await read();
  if (!r) {
    await env.DB.prepare("INSERT OR IGNORE INTO tokens(user_id, monthly, bonus, period, plan, updated_at) VALUES(?,?,?,?,?,?)").bind(user.id, allow, cfg.billing.freeTokens, month, plan, Date.now()).run();
    r = await read();
  } else if (r.period !== month || r.plan !== plan) {
    // neuer Monat: Kontingent auffüllen. Tarifwechsel im Monat: Aufstieg gibt sofort das größere Kontingent, Abstieg kappt es.
    const m = r.period !== month ? allow : (allow > r.monthly ? allow : Math.min(r.monthly, allow));
    await env.DB.prepare("UPDATE tokens SET monthly = ?, period = ?, plan = ?, updated_at = ? WHERE user_id = ?").bind(m, month, plan, Date.now(), user.id).run();
    r = await read();
  }
  return { monthly: r.monthly, bonus: r.bonus, total: r.monthly + r.bonus, allowance: allow, plan };
}
const tokOut = ts => ts && { total: ts.total, monthly: ts.monthly, bonus: ts.bonus, allowance: ts.allowance, plan: ts.plan };
async function tokSpend(env, user, ts, cost, kind) {
  if (!cost) return ts;
  for (let i = 0; i < 3; i++) {
    const fromM = Math.min(ts.monthly, cost), fromB = Math.min(ts.bonus, cost - fromM), nm = ts.monthly - fromM, nb = ts.bonus - fromB;
    const res = await env.DB.prepare("UPDATE tokens SET monthly = ?, bonus = ?, updated_at = ? WHERE user_id = ? AND monthly = ? AND bonus = ?").bind(nm, nb, Date.now(), user.id, ts.monthly, ts.bonus).run();
    if (res.meta && res.meta.changes) {
      try { await env.DB.prepare("INSERT INTO token_log(user_id, ts, kind, delta) VALUES(?,?,?,?)").bind(user.id, Date.now(), kind, -(fromM + fromB)).run(); } catch (e) {}
      return { ...ts, monthly: nm, bonus: nb, total: nm + nb };
    }
    const r = await env.DB.prepare("SELECT monthly, bonus FROM tokens WHERE user_id = ?").bind(user.id).first();   // jemand war schneller: neu lesen
    if (!r) return ts;
    ts = { ...ts, monthly: r.monthly, bonus: r.bonus, total: r.monthly + r.bonus };
  }
  return ts;
}
async function tokAdd(env, user, cfg, tier, n, kind) {   // Bonus-Token gutschreiben (n darf auch negativ sein)
  await tokState(env, user, cfg, tier);
  await env.DB.prepare("UPDATE tokens SET bonus = MAX(0, bonus + ?), updated_at = ? WHERE user_id = ?").bind(n, Date.now(), user.id).run();
  try { await env.DB.prepare("INSERT INTO token_log(user_id, ts, kind, delta) VALUES(?,?,?,?)").bind(user.id, Date.now(), kind, n).run(); } catch (e) {}
  return tokState(env, user, cfg, tier);
}
// Vor der KI-Anfrage prüfen, ob genug Token da sind; nach der Antwort mit gate.spend(kind) abbuchen.
async function tokGate(env, cfg, user, tier, cost) {
  if (!billingOn(env, cfg) || user.admin) return { fail: null, spend: async () => null };
  const ts = await tokState(env, user, cfg, tier);
  if (!cost) return { fail: null, tokens: tokOut(ts), spend: async () => ({ ...tokOut(ts), free: true }) };   // kostet nichts (z. B. Rückfrage im selben Chat), das Guthaben wird trotzdem mitgeschickt
  if (ts.total < cost) {
    const more = ts.plan === "free" ? (plusReady(env) ? "Mit Plus oder Pro bekommst du jeden Monat neue Token." : "Mit Pro bekommst du jeden Monat neue Token.")
      : ts.plan === "plus" ? "Dein Monatskontingent ist aufgebraucht. Mit Pro bekommst du deutlich mehr Token." : "Dein Monatskontingent startet im nächsten Monat neu.";
    return { fail: { error: `Dafür brauchst du ${cost} Token, du hast noch ${ts.total}. ${more}`, code: "limit", tokens: tokOut(ts) } };
  }
  let cur = ts;
  return { fail: null, tokens: tokOut(ts), spend: async kind => { cur = await tokSpend(env, user, cur, cost, kind); return tokOut(cur); } };
}

// ============================================================
// ADVENTSKALENDER
// 24 Türchen (1.–24. Dezember, Berlin). Pro Türchen und Nutzer gibt es eine Auslosung – nach der richtigen Antwort.
// Die Auslosung passiert hier auf dem Server, damit niemand im Browser tricksen kann. Gewonnen werden Token oder ein
// paar Tage Plus/Pro. Wer schon einen bezahlten oder höheren Tarif hat, bekommt stattdessen Token.
// Gewinne und Wahrscheinlichkeiten (w = Gewicht) kannst du unten ändern.
// Zum Testen: Variable ADVENT_TEST_DAY (z. B. 24) im Worker setzen, dann sind alle Türchen bis dahin offen.
// ============================================================
const ADVENT_YEAR = 2026;
const ADVENT_ANS = {"1":[0.6666666666666666],"2":[36],"3":[2],"4":[0.36],"5":[65],"6":[1.44],"7":[2601],"8":[1.5],"9":[13],"10":[31.4],"11":[14],"12":[0.5],"13":[1000],"14":[3],"15":[-2],"16":[0.0625],"17":[9],"18":[4],"19":[3],"20":[7],"21":[10],"22":[11],"23":[140],"24":[24]};   // richtige Antworten je Türchen (als Zahl)
const ADVENT_PRIZES = [
  { id: "none",  w: 15,  label: "Diesmal leider nichts" },
  { id: "t5",    w: 35,  label: "5 Token",  tokens: 5 },
  { id: "t15",   w: 20,  label: "15 Token", tokens: 15 },
  { id: "t40",   w: 12,  label: "40 Token", tokens: 40 },
  { id: "t100",  w: 6,   label: "100 Token", tokens: 100 },
  { id: "plus3", w: 6,   label: "Plus für 3 Tage", plan: "plus", days: 3 },
  { id: "plus7", w: 3.5, label: "Plus für 7 Tage", plan: "plus", days: 7 },
  { id: "pro3",  w: 2,   label: "Pro für 3 Tage",  plan: "pro",  days: 3 },
  { id: "pro7",  w: 0.5, label: "Pro für 7 Tage",  plan: "pro",  days: 7 },
];
const ADVENT_FINALE = ["t40", "t100", "plus3", "plus7", "pro3", "pro7"];   // Türchen 24: immer ein Gewinn, nur große Preise
const TOKENS_PER_DAY = { plus: 20, pro: 50 };                              // Ersatz, wenn ein Tarif-Gewinn nichts bringen würde
function advNum(s) {
  s = String(s == null ? "" : s).trim().toLowerCase().replace(/[−–]/g, "-").replace(/\s+/g, "");
  if (/^[1-9]\d{0,2}(\.\d{3})+(,\d+)?(?![\d])/.test(s)) s = s.replace(/\./g, "");   // 1.000 = tausend
  s = s.replace(/,/g, ".");
  const m = s.match(/^(-?\d+(?:\.\d+)?)(?:\/(-?\d+(?:\.\d+)?))?[^\d\/.\-]*$/);
  if (!m) return NaN;
  const a = +m[1], b = m[2] == null ? 1 : +m[2];
  return b ? a / b : NaN;
}
function adventMax(env, user) {   // bis zu welchem Türchen ist heute offen? (0 = Kalender ist nicht aktiv). Team/Admin: immer alle (zum Testen)
  if (user && user.admin) return 24;
  if (env.ADVENT_TEST_DAY) return Math.min(24, Math.max(0, parseInt(env.ADVENT_TEST_DAY, 10) || 0));
  const [y, m, d] = berlinDay().split("-").map(Number);
  if (y === ADVENT_YEAR && m === 12) return Math.min(24, d);
  if (y === ADVENT_YEAR + 1 && m === 1 && d <= 6) return 24;   // bis 6. Januar noch einlösbar
  return 0;
}
function advDraw(day) {
  const list = day === 24 ? ADVENT_PRIZES.filter(p => ADVENT_FINALE.includes(p.id)) : ADVENT_PRIZES;
  const sum = list.reduce((s, p) => s + p.w, 0);
  let x = crypto.getRandomValues(new Uint32Array(1))[0] / 4294967296 * sum;
  for (const p of list) { if ((x -= p.w) < 0) return p; }
  return list[list.length - 1];
}
async function adventApply(env, cfg, user, prize) {   // Gewinn gutschreiben; liefert, was wirklich passiert ist
  const st = await proState(env, user.id);
  const out = { id: prize.id, label: prize.label };
  if (prize.tokens) { out.tokens = prize.tokens; await tokAdd(env, user, cfg, st, prize.tokens, "advent"); return out; }
  if (prize.plan) {
    const rank = p => p === "pro" ? 2 : p === "plus" ? 1 : 0, have = st.pro ? 2 : st.plus ? 1 : 0, want = rank(prize.plan);
    const paid = st.hasSub && st.status && ["active", "trialing", "past_due"].includes(st.status);
    if (have > want || (have === want && paid)) {   // würde nichts bringen: Token statt Tarif
      const t = prize.days * TOKENS_PER_DAY[prize.plan];
      out.converted = true; out.tokens = t; out.label = t + " Token (statt " + prize.label + ")";
      await tokAdd(env, user, cfg, st, t, "advent"); return out;
    }
    const row = await env.DB.prepare("SELECT grant_until, grant_plan FROM subs WHERE user_id = ?").bind(user.id).first(), now = Date.now();
    const base = row && row.grant_until > now && row.grant_plan === prize.plan ? row.grant_until : now;   // gleicher Tarif: Tage hinten dranhängen
    const until = base + prize.days * 864e5;
    await env.DB.prepare("INSERT INTO subs(user_id, grant_until, grant_plan, updated_at) VALUES(?,?,?,?) ON CONFLICT(user_id) DO UPDATE SET grant_until = excluded.grant_until, grant_plan = excluded.grant_plan, updated_at = excluded.updated_at").bind(user.id, until, prize.plan, now).run();
    out.plan = prize.plan; out.days = prize.days; out.until = until;
  }
  return out;
}
const advLabel = id => (ADVENT_PRIZES.find(p => p.id === id) || {}).label || id;

async function handleAI(env, user, body, json, cfg) {
  let { messages: msgs, image, rules, chatId, thumb, fach } = body;
  if (limited("ai" + user.id, +(cfg.ai.rateLimit || env.RATE_LIMIT || 20))) return json({ error: "Zu viele Anfragen. Bitte warte ein paar Minuten." }, 429);
  if (!Array.isArray(msgs) || !msgs.length || msgs.length > 12 || !Array.isArray(rules) || rules.length > 500) return json({ error: "Ungültige Anfrage." }, 400);
  msgs = msgs.map(m => ({ role: m.role === "assistant" ? "assistant" : "user", text: String(m.text || "").slice(0, 1500) }));
  if (msgs[0].role !== "user") return json({ error: "Ungültige Anfrage." }, 400);
  if (image != null && !(typeof image === "string" && /^data:image\/[\w.+-]+;base64,/.test(image) && image.length < 5e6)) return json({ error: "Ungültiges Bild." }, 400);

  // E-Mail bestätigt? Eigenes Tageslimit vom Admin? Genug Token übrig?
  let quota = null, tokenGate = null, chatKnown = false, cid = typeof chatId === "string" && /^[A-Za-z0-9_-]{4,40}$/.test(chatId) ? chatId : null;
  if (!user.admin) {
    const info = await userInfo(env, user);
    if (cfg.auth.requireEmail && cfg.auth.requireVerified && mailReady(env) && !info.emailVerified) return json({ error: "Bitte bestätige zuerst deine E-Mail-Adresse.", code: "verify_required" }, 403);
    const ovr = user.flags ? user.flags.aiLimit : null;   // vom Admin gesetztes eigenes Tageslimit (Chats pro Tag): gilt zusätzlich zu den Token
    const day = berlinDay();
    // Antworten auf Rückfragen gehören zum selben Chat und kosten nichts extra (der Chat zählt nur einmal, nämlich bei der ersten erfolgreichen Antwort)
    const known = cid ? await env.DB.prepare("SELECT 1 AS x FROM ai_chats WHERE user_id = ? AND day = ? AND cid = ?").bind(user.id, day, cid).first() : null;
    chatKnown = !!known;
    if (ovr != null) {
      const limit = ovr;
      const used = (await env.DB.prepare("SELECT COUNT(*) AS n FROM ai_chats WHERE user_id = ? AND day = ?").bind(user.id, day).first()).n;
      if (!known && used >= limit) return json({ error: limit > 0 ? `Dein Tageslimit von ${limit} KI-Chats ist erreicht. Morgen geht es weiter.` : "Die KI-Aufgabenhilfe ist für dein Konto gerade nicht freigeschaltet.", code: "limit", quota: { used, limit } }, 429);
      quota = { used, limit, known: !!known, day };
    }
    const gate = await tokGate(env, cfg, user, info, chatKnown ? 0 : (image ? cfg.billing.costs.aiImage : cfg.billing.costs.ai));
    if (gate.fail) return json(gate.fail, 402);
    tokenGate = gate;
  }
  const idMap = new Map(rules.map(r => [String(r.id).trim().toLowerCase(), String(r.id)]));
  const sys1 = systemFor(fach);
  const sys0 = cfg.ai.extra ? sys1.replace("\nRegelliste (id", "\nZusätzliche Hinweise des Betreibers:\n" + cfg.ai.extra + "\n\nRegelliste (id") : sys1;
  const system = sys0 + rules.map(r => `${String(r.id).slice(0, 12)} | ${String(r.title).slice(0, 90)} | ${String(r.category).slice(0, 60)} | ${String(r.hint || "").slice(0, 100)}`).join("\n");
  let out;
  try { out = await generate(env, system, msgs, image, cfg.ai); }
  catch (e) { await logSys(env, "ki", e.message); return json({ error: "Die KI ist gerade nicht erreichbar. Versuch es später nochmal." + (env.DEBUG === "1" ? " [" + e.message + "]" : "") }, 502); }

  const { j, model, provider, skipped } = out;
  const title = String(j.title || "").trim().slice(0, 40);
  let res, saveText;
  if (j.type === "question" && String(j.question || "").trim()) {
    res = { type: "question", question: String(j.question).trim().slice(0, 400) }; saveText = res.question;
  } else {
    res = { type: "answer", explanation: String(j.explanation || "").slice(0, 600),
      rule_ids: [...new Set((Array.isArray(j.rule_ids) ? j.rule_ids : []).map(i => idMap.get(String(i).trim().toLowerCase())).filter(Boolean))].slice(0, 6) };
    saveText = res.explanation;
  }
  // Chat für das Dashboard mitspeichern
  if (typeof chatId === "string" && /^[A-Za-z0-9_-]{4,40}$/.test(chatId)) {
    try {
      const now = Date.now(), id = user.id + "-" + chatId;
      const th = typeof thumb === "string" && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(thumb) && thumb.length < 80000 ? thumb : null;
      const full = [...msgs, { role: "assistant", text: saveText }];
      await env.DB.prepare(`INSERT INTO chats(id,user_id,title,thumb,messages,rule_ids,model,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?)
        ON CONFLICT(id) DO UPDATE SET title=COALESCE(NULLIF(excluded.title,''),chats.title), thumb=COALESCE(excluded.thumb,chats.thumb),
        messages=excluded.messages, rule_ids=excluded.rule_ids, model=excluded.model, updated_at=excluded.updated_at`)
        .bind(id, user.id, title, th, JSON.stringify(full), JSON.stringify(res.rule_ids || []), model, now, now).run();
    } catch (e) {}
  }
  let q = null;
  if (quota) {   // erst nach erfolgreicher Antwort zählen
    if (!quota.known) { try { await env.DB.prepare("INSERT OR IGNORE INTO ai_chats(user_id, day, cid) VALUES(?,?,?)").bind(user.id, quota.day, cid || ("x" + rand(6))).run(); } catch (e) {} quota.used += 1; }
    if (Math.random() < 0.05) { try { await env.DB.prepare("DELETE FROM ai_chats WHERE day < ?").bind(new Date(Date.now() - 3 * 864e5).toLocaleDateString("sv-SE", { timeZone: "Europe/Berlin" })).run(); } catch (e) {} }
    q = { used: quota.used, limit: quota.limit };
  }
  if (tokenGate && !chatKnown && !quota) { try { await env.DB.prepare("INSERT OR IGNORE INTO ai_chats(user_id, day, cid) VALUES(?,?,?)").bind(user.id, berlinDay(), cid || ("x" + rand(6))).run(); } catch (e) {} }
  const tokens = tokenGate ? await tokenGate.spend("ai") : null;   // erst nach erfolgreicher Antwort abbuchen
  return json({ ...res, title, model, provider, skipped, quota: q, tokens });
}

// ============================================================
// MEINE KURSE (Pro/Plus): aus einem Regelheft-Thema oder eigenen Unterlagen (PDF, Fotos, GoodNotes)
// macht die KI einen Kurs: Zusammenfassung, Podcast (wechselnde Moderatoren), Karteikarten und einen Lernpfad mit Übungen.
// Braucht GEMINI_API_KEY (Text, Dateien und Stimmen kommen von Gemini).
//   POST /api/upload-url { name, size }                    → { uploadUrl, mimeType }  (der Browser lädt die Datei direkt zu Google)
//   POST /api/kurs { topic?, fach, rules?, files?, notes? } → { title, emoji, summary, podcast, flashcards, units }
//   POST /api/tts  { lines:[{speaker,text}], calm }         → Gemini-Antwort mit Audio (unverändert durchgereicht)
// /api/kurs wird „langsam“ gestreamt (Leerzeichen als Lebenszeichen, dann JSON), weil die KI dafür bis zu 2 Minuten braucht.
// ============================================================
// Ist das Tageskontingent eines Modells aufgebraucht, kommt das nächste dran.
const KURS_MODELS = ["gemini-3.6-flash", "gemini-3.8-flash", "gemini-3-flash-preview", "gemini-3.5-flash-lite", "gemini-2.5-flash", "gemini-3.1-flash-lite"];
const KURS_MIME = { pdf: "application/pdf", png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", webp: "image/webp", gif: "image/gif",
  heic: "image/heic", heif: "image/heif", txt: "text/plain", md: "text/plain", csv: "text/plain" };
const kursQuestion = { type: "object", additionalProperties: false, required: ["type", "question", "options", "correctIndex", "explanation"],
  properties: { type: { type: "string", enum: ["multiple_choice", "true_false", "fill_blank"] }, question: { type: "string" },
    options: { type: "array", items: { type: "string" } }, correctIndex: { type: "integer" }, explanation: { type: "string" } } };
// Moderatoren des Podcasts: jedes Mal zwei zufällige Namen (eine Frau, ein Mann); mal erklärt sie und er fragt nach, mal umgekehrt.
const HOSTS_F = ["Lena", "Mia", "Sophie", "Emma", "Hannah", "Lea", "Anna", "Clara", "Marie", "Johanna", "Laura", "Nele", "Paula", "Greta", "Ida", "Jule", "Lotta", "Sarah", "Zoe", "Elif", "Amelie", "Charlotte", "Frieda", "Leonie", "Mara", "Selina", "Vera", "Nora", "Pia", "Mathilda", "Julia", "Katja", "Merle", "Tabea", "Yara", "Ronja", "Alina", "Carla", "Helena", "Luisa"];
const HOSTS_M = ["Max", "Ben", "Jonas", "Leon", "Paul", "Felix", "Luca", "Noah", "Finn", "Elias", "Tim", "Jan", "David", "Moritz", "Emil", "Anton", "Lukas", "Niklas", "Philipp", "Tom", "Ole", "Simon", "Jakob", "Henri", "Kai", "Julian", "Mehmet", "Sven", "Tobias", "Marlon", "Linus", "Fabian", "Nico", "Arne", "Jannik", "Malte", "Samuel", "Yusuf", "Konstantin", "Rafael"];
const pick = a => a[crypto.getRandomValues(new Uint32Array(1))[0] % a.length];
function pickHosts() {
  const f = { name: pick(HOSTS_F), gender: "f" }, m = { name: pick(HOSTS_M), gender: "m" };
  return Math.random() < 0.5 ? { explainer: { ...f, role: "erklärt" }, asker: { ...m, role: "fragt" } } : { explainer: { ...m, role: "erklärt" }, asker: { ...f, role: "fragt" } };
}
const hostList = h => [h.explainer, h.asker];
function cleanHosts(x) {   // vom Browser mitgeschickt: genau zwei, unterschiedliche Namen, Geschlecht f/m
  const a = (Array.isArray(x) ? x : []).slice(0, 2).map(h => ({ name: str(h && h.name, 20).trim(), gender: h && h.gender === "m" ? "m" : "f" }));
  return a.length === 2 && a.every(h => /^[A-Za-zÄÖÜäöüß][A-Za-zÄÖÜäöüß' -]{0,19}$/.test(h.name)) && a[0].name.toLowerCase() !== a[1].name.toLowerCase() ? a : [{ name: "Lena", gender: "f" }, { name: "Max", gender: "m" }];
}
const KURS_MAX_FILES = 5;   // Pro: so viele eigene Lerndateien pro Kurs
const KURS_SCHEMA = {
  type: "object", additionalProperties: false, required: ["title", "emoji", "summary", "rules", "podcast", "flashcards", "units"],
  properties: {
    title: { type: "string" }, emoji: { type: "string" }, summary: { type: "string" },
    rules: { type: "array", items: { type: "object", additionalProperties: false, required: ["title", "text", "example"],
      properties: { title: { type: "string" }, text: { type: "string" }, example: { type: "string" } } } },
    podcast: { type: "object", additionalProperties: false, required: ["title", "lines"], properties: { title: { type: "string" },
      lines: { type: "array", items: { type: "object", additionalProperties: false, required: ["speaker", "text"],
        properties: { speaker: { type: "string" }, text: { type: "string" } } } } } },
    flashcards: { type: "array", items: { type: "object", additionalProperties: false, required: ["front", "back"],
      properties: { front: { type: "string" }, back: { type: "string" } } } },
    units: { type: "array", items: { type: "object", additionalProperties: false, required: ["title", "lessons"], properties: { title: { type: "string" },
      lessons: { type: "array", items: { type: "object", additionalProperties: false, required: ["title", "questions"],
        properties: { title: { type: "string" }, questions: { type: "array", items: kursQuestion } } } } } } },
  },
};
const kursSystem = (fachName, hosts) => `Du bist ein Lerncoach für Schülerinnen und Schüler (Fach: ${fachName}). Du bekommst Lernunterlagen (PDFs, Fotos von Mitschriften, Notizen) und/oder Regeln aus ihrem Regelheft. Lies alles genau, auch Handschrift auf Bildern. Erfinde nichts, was nicht in den Unterlagen steht oder direkt daraus folgt.
Erstelle auf Deutsch:
- title: kurzer Name des Themas; emoji: ein passendes Emoji; summary: Zusammenfassung in 4–8 Sätzen.
- rules: die 4–12 wichtigsten Regeln, Formeln oder Merksätze wie in einem Regelheft. title = kurzer Name, text = die Regel in 1–3 Sätzen (Formeln erlaubt, z. B. a² + b² = c²), example = ein kurzes Beispiel (oder leer).
- podcast: ein lockeres Gespräch zwischen ${hosts.explainer.name} (${hosts.explainer.gender === "f" ? "sie" : "er"} erklärt) und ${hosts.asker.name} (${hosts.asker.gender === "f" ? "sie" : "er"} fragt nach, versteht manches zuerst nicht und bringt Alltagsbeispiele; speaker ist immer genau \"${hosts.explainer.name}\" oder \"${hosts.asker.name}\"), 20–36 Wortbeiträge, das die wichtigsten Inhalte verständlich erklärt. Gesprochene Sprache: keine Aufzählungszeichen, keine Formelzeichen – schreib Formeln so, wie man sie vorliest (z. B. „a Quadrat plus b Quadrat gleich c Quadrat“).
- flashcards: 12–30 Karteikarten. front = kurze Frage oder Aufgabe, back = knappe, richtige Antwort (hier dürfen Formeln wie a² + b² = c² stehen).
- units: ein Lernpfad wie in einer Sprachlern-App: 2–4 Einheiten, von leicht nach schwer, je 2–3 Lektionen mit je 5–7 Fragen.
  Fragetypen: "multiple_choice" (3–4 Optionen), "true_false" (Optionen genau ["Wahr", "Falsch"]), "fill_blank" (Satz mit "___" als Lücke, 3–4 Wörter als Optionen).
  correctIndex = Index der richtigen Option (0-basiert); mische die Position der richtigen Antwort. explanation: ein Satz, warum.`;
// Zusätzliche Karteikarten für einen bestehenden Kurs (Meine Kurse → Karten → „Mit KI erstellen“)
const KARTEN_SCHEMA = { type: "object", additionalProperties: false, required: ["flashcards"], properties: {
  flashcards: { type: "array", items: { type: "object", additionalProperties: false, required: ["front", "back", "rule"],
    properties: { front: { type: "string" }, back: { type: "string" }, rule: { type: "string" } } } } } };
const kartenSystem = (fachName, n, art) => `Du schreibst Karteikarten für Schülerinnen und Schüler (Fach: ${fachName}). Du bekommst einen Kurs: Titel, Zusammenfassung, Regeln und die schon vorhandenen Karten.
Erstelle genau ${n} NEUE Karteikarten auf Deutsch, die es so noch nicht gibt (keine Wiederholung, keine bloße Umformulierung).
${art === "aufgaben" ? "Art: Übungsaufgaben mit konkreten Zahlen oder Beispielen; back = Ergebnis mit kurzem Rechenweg." : art === "begriffe" ? "Art: Begriffe und Definitionen; front = Begriff oder Frage danach, back = kurze, genaue Erklärung." : "Art: gemischt – Verständnisfragen, Begriffe und kleine Übungsaufgaben mit konkreten Zahlen."}
front = kurze Frage oder Aufgabe, back = knappe, richtige Antwort (Formeln wie a² + b² = c² sind erlaubt). Bleib beim Stoff des Kurses; erfinde keine Inhalte, die nicht dazu passen.
rule = der Name der passenden Regel aus der Liste, genau so geschrieben, oder "" wenn keine passt.`;
const tooBusy = s => [0, 400, 404, 429, 500, 502, 503, 504, 524].includes(s);
const kursErr = (msg, detail) => { const e = new Error(detail || msg); e.userMsg = msg; return e; };

// Upload bei Google starten; die Antwort enthält eine Adresse, an die der Browser die Datei direkt schickt
async function startUpload(env, name, size, origin) {
  name = str(name || "datei", 200);
  const ext = (name.match(/\.([^.]+)$/) || [])[1]?.toLowerCase() || "", mimeType = KURS_MIME[ext];
  if (!mimeType) return { error: `„${name}“ wird nicht unterstützt. Erlaubt sind PDF, Fotos (JPG, PNG, HEIC), TXT und GoodNotes.` };
  if (!(size > 0)) return { error: `„${name}“ ist leer.` };
  if (ext === "pdf" && size > 50 * 1048576) return { error: `„${name}“ ist größer als 50 MB. Teile die PDF bitte auf.` };
  if (size > 200 * 1048576) return { error: `„${name}“ ist größer als 200 MB.` };
  const r = await fetch("https://generativelanguage.googleapis.com/upload/v1beta/files", {
    method: "POST",
    headers: { "x-goog-api-key": clean(env.GEMINI_API_KEY), "X-Goog-Upload-Protocol": "resumable", "X-Goog-Upload-Command": "start",
      "X-Goog-Upload-Header-Content-Length": String(size), "X-Goog-Upload-Header-Content-Type": mimeType, "Content-Type": "application/json",
      Origin: origin },   // damit Google dem Browser den Upload erlaubt (CORS)
    body: JSON.stringify({ file: { display_name: name } }), signal: AbortSignal.timeout(20000),
  }).catch(() => null);
  const uploadUrl = r && r.headers.get("x-goog-upload-url");
  return r && r.ok && uploadUrl ? { uploadUrl, mimeType } : { error: "Der Upload konnte nicht gestartet werden. Bitte nochmal versuchen.", status: 502 };
}

// Warten, bis Google die hochgeladenen Dateien verarbeitet hat (große PDFs brauchen etwas)
async function waitFiles(env, files) {
  const end = Date.now() + 4 * 60000, out = [];
  for (const f of files) {
    for (;;) {
      const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/${f.name}`, { headers: { "x-goog-api-key": clean(env.GEMINI_API_KEY) }, signal: AbortSignal.timeout(15000) }).catch(() => null);
      const j = r && r.ok ? await r.json() : null;
      if (j && j.state === "ACTIVE") { out.push({ label: f.label, uri: j.uri, mimeType: j.mimeType || f.mimeType }); break; }
      if ((j && j.state === "FAILED") || (r && r.status === 404)) throw kursErr(`„${f.label}“ konnte nicht gelesen werden.`);
      if (Date.now() > end) throw kursErr("Die Verarbeitung der Dateien dauert zu lange. Bitte nochmal versuchen.");
      await new Promise(res => setTimeout(res, 3000));
    }
  }
  return out;
}
const dropFiles = (env, files) => Promise.allSettled(files.map(f => fetch(`https://generativelanguage.googleapis.com/v1beta/${f.name}`,
  { method: "DELETE", headers: { "x-goog-api-key": clean(env.GEMINI_API_KEY) } })));

async function geminiKurs(env, system, parts, opts = {}) {
  const errs = [];
  for (const model of KURS_MODELS) {
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: "POST",
      headers: { "x-goog-api-key": clean(env.GEMINI_API_KEY), "Content-Type": "application/json" },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: system }] },
        contents: [{ role: "user", parts }],
        generationConfig: {
          responseMimeType: "application/json", responseJsonSchema: opts.schema || KURS_SCHEMA, maxOutputTokens: opts.tokens || 32000,
          thinkingConfig: model.startsWith("gemini-2") ? { thinkingBudget: 1024 } : { thinkingLevel: "LOW" },
        },
      }),
      signal: AbortSignal.timeout(opts.timeout || 150000),   // hängt ein Modell, kommt das nächste
    }).catch(e => ({ ok: false, status: 0 }));
    if (!r.ok) { errs.push(model + " " + r.status); if (tooBusy(r.status)) continue; break; }
    try {
      const d = await r.json(), j = JSON.parse(d.candidates?.[0]?.content?.parts?.map(p => p.text || "").join("") || "");
      if (opts.check ? opts.check(j) : (Array.isArray(j.units) && j.units.length && Array.isArray(j.flashcards) && j.podcast)) return j;
      errs.push(model + " leer");
    } catch (e) { errs.push(model + " ungültig"); }
  }
  throw kursErr(errs.some(e => / 429$/.test(e)) ? "Das KI-Tageskontingent ist aufgebraucht. Bitte morgen nochmal versuchen." : "Die KI ist gerade nicht erreichbar. Versuch es später nochmal.", errs.join(" | "));
}

// Antwort der KI säubern und begrenzen
function cleanKurs(j, fallbackTitle, hosts) {
  const names = hostList(hosts).map(h => h.name);
  const q = x => ({ type: ["multiple_choice", "true_false", "fill_blank"].includes(x.type) ? x.type : "multiple_choice", question: str(x.question, 400),
    options: (Array.isArray(x.options) ? x.options : []).slice(0, 5).map(o => str(o, 160)), correctIndex: Math.max(0, parseInt(x.correctIndex, 10) || 0), explanation: str(x.explanation, 400) });
  return {
    title: str(j.title, 100) || fallbackTitle, emoji: str(j.emoji, 8) || "📘", summary: str(j.summary, 3000),
    podcast: { title: str(j.podcast.title, 120) || str(j.title, 100), hosts: hostList(hosts).map(h => ({ name: h.name, gender: h.gender, role: h.role })), lines: (j.podcast.lines || []).filter(l => names.includes(l.speaker) && l.text).slice(0, 60).map(l => ({ speaker: l.speaker, text: str(l.text, 800) })) },
    rules: (Array.isArray(j.rules) ? j.rules : []).filter(r => r && r.title && r.text).slice(0, 20).map(r => ({ title: str(r.title, 120), text: str(r.text, 800), example: str(r.example, 400) })),
    flashcards: (j.flashcards || []).filter(c => c.front && c.back).slice(0, 40).map(c => ({ front: str(c.front, 300), back: str(c.back, 600) })),
    units: (j.units || []).slice(0, 6).map(u => ({ title: str(u.title, 100), lessons: (u.lessons || []).slice(0, 5).map(l => ({ title: str(l.title, 100),
      questions: (l.questions || []).map(q).filter(x => x.question && x.options.length >= 2 && x.correctIndex < x.options.length).slice(0, 10) })).filter(l => l.questions.length) })).filter(u => u.lessons.length),
  };
}

// Stimmen: normal = warm und locker, ruhig = sanft und leise (zum Einschlafen)
const TTS_POOL = { f: ["Sulafat", "Kore", "Leda", "Aoede", "Zephyr"], m: ["Achird", "Puck", "Orus", "Charon", "Fenrir"] };
const TTS_CALM = { f: "Vindemiatrix", m: "Algieba" };
const nameSum = n => [...String(n)].reduce((a, c) => a + c.charCodeAt(0), 0);
const ttsVoices = (hosts, calm) => Object.fromEntries(hosts.map((h, i) => [h.name, calm ? TTS_CALM[h.gender] : TTS_POOL[h.gender][(nameSum(h.name) + i) % TTS_POOL[h.gender].length]]));
function ttsBody(model, lines, calm, hosts) {
  const [h1, h2] = hosts, both = h1.name + " und " + h2.name;
  const speechConfig = { multiSpeakerVoiceConfig: { speakerVoiceConfigs: Object.entries(ttsVoices(hosts, calm))
    .map(([speaker, voiceName]) => ({ speaker, voiceConfig: { prebuiltVoiceConfig: { voiceName } } })) } };
  const generationConfig = { responseModalities: ["AUDIO"], speechConfig };
  if (model.includes("2.5")) {   // 2.5: Regieanweisung als Text vor dem Gespräch
    const style = calm
      ? "Lies das folgende Gespräch zwischen " + both + " sehr leise, langsam und beruhigend vor, wie in einem Podcast zum Einschlafen. Mach kleine Pausen zwischen den Sätzen."
      : "Lies das folgende Gespräch zwischen " + both + " natürlich, warm und locker vor, wie in einem echten Podcast.";
    return { contents: [{ role: "user", parts: [{ text: style + "\n\n" + lines.map(l => l.speaker + ": " + l.text).join("\n") }] }], generationConfig };
  }
  const tag = calm ? "[sehr leise, langsam und beruhigend] " : "";   // 3.8: ein Teil pro Beitrag, Stil als Tag
  return { contents: [{ role: "user", parts: lines.map(l => ({ text: tag + l.text, speechMetadata: { speaker: l.speaker } })) }], generationConfig };
}
// Die Gemini-Antwort wird unverändert an den Browser durchgereicht (der wandelt das Audio selbst um).
// So braucht der Worker kaum Rechenzeit – sonst bricht Cloudflare die Anfrage wegen des CPU-Limits ab.
async function geminiSpeak(env, lines, calm, hosts) {
  const models = calm ? ["gemini-2.5-flash-preview-tts", "gemini-3.8-flash-tts"] : ["gemini-3.8-flash-tts", "gemini-2.5-flash-preview-tts"];
  const errs = [];
  for (const model of models) {
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: "POST", headers: { "x-goog-api-key": clean(env.GEMINI_API_KEY), "Content-Type": "application/json" },
      body: JSON.stringify(ttsBody(model, lines, calm, hosts)), signal: AbortSignal.timeout(150000),
    }).catch(e => ({ ok: false, status: 0 }));
    if (r.ok) return r;
    errs.push(model + " " + r.status);
  }
  const err = new Error(errs.join(" | "));
  err.status = errs.some(e => / 429$/.test(e)) ? 429 : 502;
  err.userMsg = err.status === 429 ? "Das Tageskontingent für die KI-Stimmen ist aufgebraucht. Bitte später nochmal versuchen." : "Die Aufnahme hat nicht geklappt. Bitte nochmal versuchen.";
  throw err;
}

// Antwort offen halten (alle 10 s ein Leerzeichen), am Ende das JSON. Fehler kommen als {error} im JSON.
function slowJson(headers, task, env) {
  const { readable, writable } = new TransformStream(), w = writable.getWriter(), e = new TextEncoder();
  const hb = setInterval(() => w.write(e.encode(" ")).catch(() => {}), 10000);
  task().catch(err => { logSys(env, "kurse", err && err.message); return { error: (err.userMsg || "Etwas ist schiefgelaufen.") + (env.DEBUG === "1" ? " [" + err.message + "]" : "") }; })
    .then(async res => { clearInterval(hb); await w.write(e.encode(JSON.stringify(res))).catch(() => {}); await w.close().catch(() => {}); });
  return new Response(readable, { headers: { ...headers, "Content-Type": "application/json", "Cache-Control": "no-store" } });
}

// ============================================================
// BEZAHLUNG (Stripe), E-MAIL-BESTÄTIGUNG, GOOGLE-LOGIN
// Secrets/Variablen im Worker:
//   STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET, STRIPE_PRO_PRICE_MONTH (optional STRIPE_PRO_PRICE_YEAR; die alten Namen STRIPE_PRICE_MONTH/_YEAR gehen weiterhin)
//   Plus-Tarif (optional, günstiger, mit Limit): STRIPE_PLUS_PRICE_MONTH und/oder STRIPE_PLUS_PRICE_YEAR
//   SITE_URL (z. B. https://regelheft.onrender.com)
//   RESEND_API_KEY oder BREVO_API_KEY + MAIL_FROM ("Regelheft <noreply@deine-domain.de>")
//   GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET
// ============================================================
const siteUrl = env => String(env.SITE_URL || "").trim().replace(/\/+$/, "");
const billingReady = env => !!(env.STRIPE_SECRET_KEY && env.STRIPE_WEBHOOK_SECRET && (env.STRIPE_PRO_PRICE_MONTH || env.STRIPE_PRICE_MONTH) && siteUrl(env));
const mailReady = env => !!((env.RESEND_API_KEY || env.BREVO_API_KEY) && env.MAIL_FROM);
const googleReady = () => false;   // Google-Login wurde entfernt
const plusReady = env => !!(env.STRIPE_PLUS_PRICE_MONTH || env.STRIPE_PLUS_PRICE_YEAR);   // Plus-Tarif nur anbieten, wenn mindestens ein Plus-Preis eingetragen ist
const billingOn = (env, cfg) => cfg.billing.enabled && billingReady(env);
const berlinDay = () => new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Berlin" });

let schemaDone = null;
function ensureSchema(env) {
  if (schemaDone) return schemaDone;
  const q = s => env.DB.prepare(s);
  schemaDone = env.DB.batch([
    q("CREATE TABLE IF NOT EXISTS subs(user_id INTEGER PRIMARY KEY, customer_id TEXT, subscription_id TEXT, status TEXT, price_id TEXT, plan TEXT, period_end INTEGER, cancel_at_period_end INTEGER DEFAULT 0, grant_until INTEGER, updated_at INTEGER)"),
    q("CREATE INDEX IF NOT EXISTS ix_subs_customer ON subs(customer_id)"),
    q("CREATE TABLE IF NOT EXISTS emails(user_id INTEGER PRIMARY KEY, email TEXT NOT NULL, verified INTEGER NOT NULL DEFAULT 0, code_hash TEXT, code_expires INTEGER, attempts INTEGER DEFAULT 0, sent_at INTEGER, created_at INTEGER)"),
    q("CREATE UNIQUE INDEX IF NOT EXISTS ux_emails_verified ON emails(email) WHERE verified = 1"),
    q("CREATE TABLE IF NOT EXISTS google_links(sub TEXT PRIMARY KEY, user_id INTEGER NOT NULL)"),
    q("CREATE TABLE IF NOT EXISTS oauth_states(state TEXT PRIMARY KEY, next TEXT, created_at INTEGER)"),
    q("CREATE TABLE IF NOT EXISTS oauth_codes(code TEXT PRIMARY KEY, sub TEXT, email TEXT, created_at INTEGER)"),
    q("CREATE TABLE IF NOT EXISTS ai_chats(user_id INTEGER NOT NULL, day TEXT NOT NULL, cid TEXT NOT NULL, PRIMARY KEY(user_id, day, cid))"),
    q("CREATE TABLE IF NOT EXISTS consents(user_id INTEGER NOT NULL, kind TEXT NOT NULL, ts INTEGER NOT NULL)"),
    q("CREATE TABLE IF NOT EXISTS tokens(user_id INTEGER PRIMARY KEY, monthly INTEGER NOT NULL DEFAULT 0, bonus INTEGER NOT NULL DEFAULT 0, period TEXT, plan TEXT, updated_at INTEGER)"),
    q("CREATE TABLE IF NOT EXISTS token_log(user_id INTEGER NOT NULL, ts INTEGER NOT NULL, kind TEXT, delta INTEGER NOT NULL)"),
    q("CREATE TABLE IF NOT EXISTS advent_claims(user_id INTEGER NOT NULL, day INTEGER NOT NULL, prize TEXT NOT NULL, ts INTEGER NOT NULL, PRIMARY KEY(user_id, day))"),
    q("CREATE TABLE IF NOT EXISTS submissions(id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL, username TEXT, fach TEXT NOT NULL, category TEXT NOT NULL, title TEXT NOT NULL, body TEXT NOT NULL, source TEXT, credit TEXT, status TEXT NOT NULL DEFAULT 'pending', note TEXT, created_at INTEGER NOT NULL, decided_at INTEGER)"),
    q("CREATE TABLE IF NOT EXISTS advent_open(user_id INTEGER NOT NULL, day INTEGER NOT NULL, ts INTEGER NOT NULL, PRIMARY KEY(user_id, day))"),
    q("CREATE TABLE IF NOT EXISTS glossary(user_id INTEGER NOT NULL, gid TEXT NOT NULL, term TEXT NOT NULL, fach TEXT NOT NULL, topic TEXT, plain TEXT, body TEXT NOT NULL, fav INTEGER NOT NULL DEFAULT 0, created INTEGER NOT NULL, updated INTEGER NOT NULL, PRIMARY KEY(user_id, gid))"),
    q("CREATE TABLE IF NOT EXISTS user_admin(user_id INTEGER PRIMARY KEY, note TEXT, banned INTEGER NOT NULL DEFAULT 0, ban_reason TEXT, ai_limit INTEGER, features TEXT, updated INTEGER)"),
  ]).then(() => env.DB.prepare("ALTER TABLE subs ADD COLUMN grant_plan TEXT").run().catch(() => {})).catch(e => { schemaDone = null; throw e; });
  return schemaDone;
}

// ---- Stripe ----
function flat(obj, prefix = "", out = []) {
  for (const [k, v] of Object.entries(obj)) {
    if (v == null) continue;
    const key = prefix ? `${prefix}[${k}]` : k;
    if (Array.isArray(v)) v.forEach((x, i) => typeof x === "object" ? flat(x, `${key}[${i}]`, out) : out.push([`${key}[${i}]`, String(x)]));
    else if (typeof v === "object") flat(v, key, out);
    else out.push([key, String(v)]);
  }
  return out;
}
async function stripe(env, method, path, params) {
  const qs = params ? new URLSearchParams(flat(params)).toString() : "";
  const r = await fetch("https://api.stripe.com" + path + (method === "GET" && qs ? "?" + qs : ""), {
    method,
    headers: { Authorization: "Bearer " + clean(env.STRIPE_SECRET_KEY), ...(method !== "GET" ? { "Content-Type": "application/x-www-form-urlencoded" } : {}) },
    body: method === "GET" ? undefined : qs,
    signal: AbortSignal.timeout(20000),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error?.message || ("Stripe " + r.status));
  return j;
}
async function verifyStripeSig(raw, header, secret) {
  const parts = String(header || "").split(",").map(s => s.trim().split("="));
  const t = (parts.find(p => p[0] === "t") || [])[1];
  const sigs = parts.filter(p => p[0] === "v1").map(p => p[1]);
  if (!t || !sigs.length || Math.abs(Date.now() / 1000 - +t) > 300) return false;
  const key = await crypto.subtle.importKey("raw", enc.encode(clean(secret)), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const mac = hex(await crypto.subtle.sign("HMAC", key, enc.encode(t + "." + raw)));
  return sigs.some(s => same(mac, s));
}
const planOf = (env, priceId) => !priceId ? "month" : priceId === env.STRIPE_PLUS_PRICE_YEAR ? "plus_year" : priceId === env.STRIPE_PLUS_PRICE_MONTH ? "plus_month" : priceId === (env.STRIPE_PRO_PRICE_YEAR || env.STRIPE_PRICE_YEAR) ? "year" : "month";
async function saveSub(env, uid, sub) {
  const item = sub.items?.data?.[0];
  const end = (sub.current_period_end ?? item?.current_period_end ?? 0) * 1000;
  const price = item?.price?.id || null;
  await env.DB.prepare(`INSERT INTO subs(user_id, customer_id, subscription_id, status, price_id, plan, period_end, cancel_at_period_end, updated_at) VALUES(?,?,?,?,?,?,?,?,?)
    ON CONFLICT(user_id) DO UPDATE SET customer_id=excluded.customer_id, subscription_id=excluded.subscription_id, status=excluded.status, price_id=excluded.price_id, plan=excluded.plan,
    period_end=excluded.period_end, cancel_at_period_end=excluded.cancel_at_period_end, updated_at=excluded.updated_at`)
    .bind(uid, typeof sub.customer === "string" ? sub.customer : sub.customer?.id || null, sub.id, sub.status, price, planOf(env, price), end, (sub.cancel_at_period_end || sub.cancel_at) ? 1 : 0, Date.now()).run();
}
async function handleStripeEvent(env, ev) {
  const o = ev.data?.object || {};
  if (ev.type === "checkout.session.completed" && o.mode === "subscription") {
    const uid = +(o.client_reference_id || o.metadata?.user_id || 0);
    if (!uid || !o.subscription) return;
    const sub = await stripe(env, "GET", "/v1/subscriptions/" + o.subscription);
    await saveSub(env, uid, sub);
  } else if (ev.type.startsWith("customer.subscription.")) {
    let uid = +(o.metadata?.user_id || 0);
    if (!uid) {
      const cust = typeof o.customer === "string" ? o.customer : o.customer?.id;
      const row = cust ? await env.DB.prepare("SELECT user_id FROM subs WHERE customer_id = ?").bind(cust).first() : null;
      uid = row ? row.user_id : 0;
    }
    if (!uid) return;
    if (ev.type === "customer.subscription.deleted") o.status = "canceled";
    await saveSub(env, uid, o);
  }
}
async function proState(env, uid) {
  const r = await env.DB.prepare("SELECT * FROM subs WHERE user_id = ?").bind(uid).first();
  const now = Date.now();
  let pro = false, plus = false, until = null;
  if (r) {
    if (r.grant_until && r.grant_until > now) { if (r.grant_plan === "plus") plus = true; else pro = true; until = r.grant_until; }   // geschenkt: Plus oder Pro
    if (["active", "trialing", "past_due"].includes(r.status) && r.period_end > now) {
      if (String(r.plan || "").startsWith("plus")) plus = true; else pro = true;
      until = Math.max(until || 0, r.period_end);
    }
  }
  if (pro) plus = false;
  return { pro, plus, until, status: r ? r.status : null, cancelAtEnd: !!(r && r.cancel_at_period_end), plan: r ? r.plan : null, hasCustomer: !!(r && r.customer_id), hasSub: !!(r && r.subscription_id && ["active", "trialing", "past_due"].includes(r.status)), grant: !!(r && r.grant_until && r.grant_until > now), grantPlan: r && r.grant_until > now ? (r.grant_plan === "plus" ? "plus" : "pro") : null };
}
async function isPro(env, user) { return user.admin || (await proState(env, user.id)).pro; }
// Darf der Nutzer die Funktion f ("notes" | "practice") nutzen? Frei, wenn sie nicht an Pro gebunden ist; sonst mit Pro, oder mit Plus, falls Plus sie enthält.
async function hasFeature(env, cfg, user, f) {
  if (!cfg.billing.proFeatures[f] || user.admin) return true;
  const st = await proState(env, user.id);
  return st.pro || (st.plus && cfg.billing.plusFeatures[f] === true);
}
async function userInfo(env, u) {
  const e = await env.DB.prepare("SELECT email, verified FROM emails WHERE user_id = ?").bind(u.id).first();
  const p = await proState(env, u.id);
  const pw = await env.DB.prepare("SELECT salt FROM users WHERE id = ?").bind(u.id).first();
  return { hasPassword: !(pw && pw.salt === "oauth"), username: u.username, banned: !!(u.flags && u.flags.banned && !u.admin), banReason: u.flags && u.flags.banned ? u.flags.banReason : "", admin: !!u.admin, owner: !!u.owner, email: e ? e.email : null, emailVerified: !!(e && e.verified), pro: p.pro || !!u.admin, plus: p.plus && !u.admin, proUntil: p.until, plan: p.plan, cancelAtEnd: p.cancelAtEnd };
}
let priceCache = { t: 0, v: null };
// Diagnose fürs Dashboard: warum lassen sich Preise nicht laden? (Fehlertext von Stripe je Preis)
async function priceErrors(env) {
  const out = {};
  const ids = { "Pro Monat": (env.STRIPE_PRO_PRICE_MONTH || env.STRIPE_PRICE_MONTH), "Pro Jahr": (env.STRIPE_PRO_PRICE_YEAR || env.STRIPE_PRICE_YEAR), "Plus Monat": env.STRIPE_PLUS_PRICE_MONTH, "Plus Jahr": env.STRIPE_PLUS_PRICE_YEAR };
  await Promise.all(Object.entries(ids).filter(([, v]) => v).map(async ([k, v]) => {
    try { await stripe(env, "GET", "/v1/prices/" + encodeURIComponent(clean(v))); } catch (e) { out[k] = String(e.message || e).slice(0, 200); }
  }));
  return out;
}
async function planList(env, cfg) {
  if (priceCache.v && Date.now() - priceCache.t < 600000) return priceCache.v;
  const ids = [...(env.STRIPE_PLUS_PRICE_MONTH ? [["plus_month", env.STRIPE_PLUS_PRICE_MONTH]] : []), ...(cfg.billing.yearly && env.STRIPE_PLUS_PRICE_YEAR ? [["plus_year", env.STRIPE_PLUS_PRICE_YEAR]] : []),
    ["month", (env.STRIPE_PRO_PRICE_MONTH || env.STRIPE_PRICE_MONTH)], ...(cfg.billing.yearly && (env.STRIPE_PRO_PRICE_YEAR || env.STRIPE_PRICE_YEAR) ? [["year", (env.STRIPE_PRO_PRICE_YEAR || env.STRIPE_PRICE_YEAR)]] : [])];
  const out = [];
  for (const [id, pid] of ids) {
    try {
      const p = await stripe(env, "GET", "/v1/prices/" + encodeURIComponent(clean(pid)));
      out.push({ id, amount: p.unit_amount, currency: p.currency, interval: p.recurring?.interval || (id.endsWith("year") ? "year" : "month") });
    } catch (e) {}
  }
  if (out.length) priceCache = { t: Date.now(), v: out };
  return out;
}

// ---- E-Mail ----
async function sendMail(env, to, subject, text, html) {
  if (!mailReady(env)) throw new Error("E-Mail-Versand ist nicht eingerichtet.");
  if (env.RESEND_API_KEY) {
    const r = await fetch("https://api.resend.com/emails", { method: "POST", headers: { Authorization: "Bearer " + clean(env.RESEND_API_KEY), "Content-Type": "application/json" },
      body: JSON.stringify({ from: env.MAIL_FROM, to: [to], subject, text, html }), signal: AbortSignal.timeout(20000) });
    if (!r.ok) throw new Error("Resend " + r.status + " " + (await r.text()).slice(0, 160));
  } else {
    const m = String(env.MAIL_FROM).match(/^\s*(?:"?([^"<]*)"?\s*)?<?([^<>\s]+@[^<>\s]+)>?\s*$/) || [];
    const r = await fetch("https://api.brevo.com/v3/smtp/email", { method: "POST", headers: { "api-key": clean(env.BREVO_API_KEY), "Content-Type": "application/json" },
      body: JSON.stringify({ sender: { name: (m[1] || "Regelheft").trim(), email: m[2] }, to: [{ email: to }], subject, textContent: text, htmlContent: html }), signal: AbortSignal.timeout(20000) });
    if (!r.ok) throw new Error("Brevo " + r.status + " " + (await r.text()).slice(0, 160));
  }
}
const mailHtml = (title, bodyHtml) => `<div style="font-family:Arial,sans-serif;max-width:480px;margin:auto;padding:24px;color:#14181f"><h2 style="margin:0 0 12px">${title}</h2>${bodyHtml}<p style="color:#6b7280;font-size:12px;margin-top:28px">Regelheft · ein Angebot von Scherer Development Excellence</p></div>`;
const escH = v => String(v == null ? "" : v).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
// Mail an einen Nutzer (nur an bestätigte Adressen und nur, wenn das Ereignis in den Einstellungen aktiv ist)
async function notifyUser(env, cfg, kind, uid, subject, lines) {
  try {
    if (!mailReady(env) || (kind && cfg.notify && cfg.notify[kind] === false)) return false;
    const e = await env.DB.prepare("SELECT e.email, e.verified, u.username FROM emails e JOIN users u ON u.id = e.user_id WHERE e.user_id = ?").bind(uid).first();
    if (!e || !e.verified) return false;
    await sendMail(env, e.email, subject, `Hallo ${e.username},\n\n${lines.join("\n\n")}\n\nRegelheft\nein Angebot von Scherer Development Excellence`,
      mailHtml(escH(subject), `<p>Hallo ${escH(e.username)},</p>` + lines.map(l => `<p>${escH(l)}</p>`).join("")));
    return true;
  } catch (err) { return false; }
}
const EMAIL_RE = /^[^\s@<>"']{1,64}@[^\s@<>"']{1,190}\.[A-Za-z]{2,}$/;
async function startEmailVerify(env, user, emailRaw) {
  const email = String(emailRaw || "").trim().toLowerCase();
  if (!EMAIL_RE.test(email) || email.length > 120) return { error: "Bitte gib eine gültige E-Mail-Adresse ein.", status: 400 };
  const taken = await env.DB.prepare("SELECT user_id FROM emails WHERE email = ? AND verified = 1 AND user_id != ?").bind(email, user.id).first();
  if (taken) return { error: "Diese E-Mail-Adresse wird schon von einem anderen Konto benutzt.", status: 409 };
  const cur = await env.DB.prepare("SELECT email, verified FROM emails WHERE user_id = ?").bind(user.id).first();
  if (cur && cur.verified && cur.email === email) return { ok: true, already: true };
  if (!mailReady(env)) {   // E-Mail-Versand (noch) nicht eingerichtet: Adresse nur speichern, ohne Bestätigung
    await env.DB.prepare("INSERT INTO emails(user_id, email, verified, created_at) VALUES(?,?,0,?) ON CONFLICT(user_id) DO UPDATE SET email=excluded.email, verified=0, code_hash=NULL").bind(user.id, email, Date.now()).run();
    return { ok: true, noMail: true };
  }
  const code = String(100000 + (crypto.getRandomValues(new Uint32Array(1))[0] % 900000));
  const h = await sha256(`${user.id}:${email}:${code}:${env.CODE_PEPPER || ""}`);
  const now = Date.now();
  await env.DB.prepare(`INSERT INTO emails(user_id, email, verified, code_hash, code_expires, attempts, sent_at, created_at) VALUES(?,?,0,?,?,0,?,?)
    ON CONFLICT(user_id) DO UPDATE SET email=excluded.email, verified=0, code_hash=excluded.code_hash, code_expires=excluded.code_expires, attempts=0, sent_at=excluded.sent_at`)
    .bind(user.id, email, h, now + 15 * 60000, now, now).run();
  await sendMail(env, email, "Dein Bestätigungscode: " + code,
    `Dein Bestätigungscode für das Regelheft lautet: ${code}\n\nEr ist 15 Minuten gültig. Wenn du das nicht angefordert hast, kannst du diese E-Mail ignorieren.`,
    mailHtml("Dein Bestätigungscode", `<p>Gib diesen Code im Regelheft ein:</p><p style="font-size:32px;font-weight:700;letter-spacing:6px;margin:16px 0">${code}</p><p>Er ist 15 Minuten gültig. Wenn du das nicht angefordert hast, kannst du diese E-Mail ignorieren.</p>`));
  return { ok: true };
}
async function checkEmailCode(env, user, codeRaw) {
  const row = await env.DB.prepare("SELECT email, verified, code_hash, code_expires, attempts FROM emails WHERE user_id = ?").bind(user.id).first();
  if (!row) return { error: "Bitte gib zuerst deine E-Mail-Adresse an.", status: 400 };
  if (row.verified) return { ok: true };
  if (!row.code_hash || row.code_expires < Date.now()) return { error: "Der Code ist abgelaufen. Fordere einen neuen an.", status: 400 };
  if (row.attempts >= 5) return { error: "Zu viele falsche Versuche. Fordere einen neuen Code an.", status: 429 };
  const code = String(codeRaw || "").replace(/\D/g, "");
  const h = await sha256(`${user.id}:${row.email}:${code}:${env.CODE_PEPPER || ""}`);
  if (!same(h, row.code_hash)) {
    await env.DB.prepare("UPDATE emails SET attempts = attempts + 1 WHERE user_id = ?").bind(user.id).run();
    return { error: "Der Code ist nicht richtig.", status: 400 };
  }
  try { await env.DB.prepare("UPDATE emails SET verified = 1, code_hash = NULL WHERE user_id = ?").bind(user.id).run(); }
  catch (e) { return { error: "Diese E-Mail-Adresse wird schon von einem anderen Konto benutzt.", status: 409 }; }
  return { ok: true };
}

// ---- Google-Login (Weiterleitung zu Google, kein Google-Skript auf der Seite) ----
async function googleUsername(env, email) {
  let base = String(email).split("@")[0].replace(/[^A-Za-z0-9_.-]/g, "").slice(0, 16);
  if (base.length < 3) base = (base + "user").slice(0, 8);
  for (let i = 0; i < 8; i++) {
    const name = i === 0 ? base : base.slice(0, 16) + String(100 + (crypto.getRandomValues(new Uint8Array(1))[0] % 900));
    if (!(await env.DB.prepare("SELECT id FROM users WHERE username = ?").bind(name).first())) return name;
  }
  return base.slice(0, 12) + rand(3);
}

async function wipeUser(env, uid) {
  // laufendes Abo beenden, damit nach dem Löschen nichts weiter abgebucht wird
        try {
          const sb = await env.DB.prepare("SELECT subscription_id, status FROM subs WHERE user_id = ?").bind(uid).first();
          if (sb && sb.subscription_id && ["active", "trialing", "past_due"].includes(sb.status) && env.STRIPE_SECRET_KEY) await stripe(env, "DELETE", "/v1/subscriptions/" + sb.subscription_id);
        } catch (e) {}
        await env.DB.prepare("CREATE TABLE IF NOT EXISTS favs(user_id INTEGER NOT NULL, rule_id TEXT NOT NULL, created_at INTEGER NOT NULL, PRIMARY KEY(user_id, rule_id))").run();
        await env.DB.prepare("CREATE TABLE IF NOT EXISTS recent(user_id INTEGER NOT NULL, rule_id TEXT NOT NULL, opened_at INTEGER NOT NULL, PRIMARY KEY(user_id, rule_id))").run();
        await env.DB.prepare("CREATE TABLE IF NOT EXISTS notes(user_id INTEGER NOT NULL, rule_id TEXT NOT NULL, body TEXT NOT NULL, updated_at INTEGER NOT NULL, PRIMARY KEY(user_id, rule_id))").run();
        await env.DB.prepare("CREATE TABLE IF NOT EXISTS cards(user_id INTEGER NOT NULL, rule_id TEXT NOT NULL, box INTEGER NOT NULL, updated_at INTEGER NOT NULL, PRIMARY KEY(user_id, rule_id))").run();
        await env.DB.prepare("CREATE TABLE IF NOT EXISTS kurse_sync(user_id INTEGER NOT NULL, cid TEXT NOT NULL, data TEXT, updated INTEGER NOT NULL, deleted INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(user_id, cid))").run();
        await env.DB.prepare("CREATE TABLE IF NOT EXISTS kurse_stats(user_id INTEGER PRIMARY KEY, data TEXT NOT NULL, updated INTEGER NOT NULL)").run();
        await env.DB.prepare("CREATE TABLE IF NOT EXISTS glossary(user_id INTEGER NOT NULL, gid TEXT NOT NULL, term TEXT NOT NULL, fach TEXT NOT NULL, topic TEXT, plain TEXT, body TEXT NOT NULL, fav INTEGER NOT NULL DEFAULT 0, created INTEGER NOT NULL, updated INTEGER NOT NULL, PRIMARY KEY(user_id, gid))").run();
        await env.DB.batch([
          env.DB.prepare("DELETE FROM favs WHERE user_id = ?").bind(uid),
          env.DB.prepare("DELETE FROM recent WHERE user_id = ?").bind(uid),
          env.DB.prepare("DELETE FROM notes WHERE user_id = ?").bind(uid),
          env.DB.prepare("DELETE FROM cards WHERE user_id = ?").bind(uid),
          env.DB.prepare("DELETE FROM chats WHERE user_id = ?").bind(uid),
          env.DB.prepare("DELETE FROM sessions WHERE user_id = ?").bind(uid),
          env.DB.prepare("DELETE FROM emails WHERE user_id = ?").bind(uid),
          env.DB.prepare("DELETE FROM google_links WHERE user_id = ?").bind(uid),
          env.DB.prepare("DELETE FROM subs WHERE user_id = ?").bind(uid),
          env.DB.prepare("DELETE FROM ai_chats WHERE user_id = ?").bind(uid),
          env.DB.prepare("DELETE FROM consents WHERE user_id = ?").bind(uid),
          env.DB.prepare("DELETE FROM tokens WHERE user_id = ?").bind(uid),
          env.DB.prepare("DELETE FROM token_log WHERE user_id = ?").bind(uid),
          env.DB.prepare("DELETE FROM advent_claims WHERE user_id = ?").bind(uid),
          env.DB.prepare("DELETE FROM advent_open WHERE user_id = ?").bind(uid),
          env.DB.prepare("DELETE FROM submissions WHERE user_id = ? AND status != 'approved'").bind(uid),
          env.DB.prepare("UPDATE submissions SET user_id = 0, username = NULL, credit = '' WHERE user_id = ?").bind(uid),
          env.DB.prepare("DELETE FROM kurse_sync WHERE user_id = ?").bind(uid),
          env.DB.prepare("DELETE FROM kurse_stats WHERE user_id = ?").bind(uid),
          env.DB.prepare("DELETE FROM glossary WHERE user_id = ?").bind(uid),
          env.DB.prepare("DELETE FROM users WHERE id = ?").bind(uid),
        ]);
  await env.DB.prepare("DELETE FROM user_admin WHERE user_id = ?").bind(uid).run();
}

// ============================================================
// DISCORD-STATUS-BOT direkt im Worker (ein Cron-Trigger hält eine Status-Nachricht aktuell, keine Befehle, keine Knöpfe, kein eigener Server)
// Secrets: DISCORD_BOT_TOKEN, DISCORD_STATUS_CHANNEL_ID (Kanal-ID)
// Optional: DISCORD_ALERT_ROLE_ID (Rolle für Störungsmeldungen), DISCORD_APP_ID (nur um alte Slash-Befehle einmalig zu entfernen)
// Variable: SITE_URL (wird auf Erreichbarkeit geprüft und liefert das Logo für die Nachricht)
// Cloudflare: Triggers → Cron → "* * * * *" (jede Minute). Der Bot braucht in dem Kanal die Rechte „Nachrichten senden“ und „Links einbetten“.
// ============================================================
const DISCORD_API = "https://discord.com/api/v10";
const botReady = env => !!(env.DISCORD_BOT_TOKEN && env.DISCORD_STATUS_CHANNEL_ID);
const ST_SLOW_MS = 3000, ST_ERRORS_WARN = 5;
const ST_BRAND = "Regelheft Mathematik";
const ST_KIND = { system: "Systemfehler", ki: "KI", kurse: "Kurse", zahlung: "Zahlung", mail: "E-Mail", google: "Google-Login" };
const ST_PROV = { scher: "ScherAI", gemini: "Gemini", groq: "Groq" };
const ST_DOT = { ok: "🟢", warn: "🟡", down: "🔴", info: "⚪" };
const sts = (t, style) => `<t:${Math.floor(t)}:${style}>`;
const sclip = (t, n = 1000) => { t = String(t == null ? "" : t); return t.length <= n ? t : t.slice(0, n - 1) + "…"; };
function sdur(sec) { sec = Math.max(0, Math.floor(sec)); return sec < 90 ? sec + " Sek." : sec < 5400 ? Math.round(sec / 60) + " Min." : Math.floor(sec / 3600) + " Std. " + Math.round((sec % 3600) / 60) + " Min."; }
const sspeed = ms => ms >= ST_SLOW_MS ? ["warn", `langsam, ${ms} ms`] : ["ok", `${ms} ms`];

async function dcApi(env, method, path, body) {
  try {
    const r = await fetch(DISCORD_API + path, { method, headers: { Authorization: "Bot " + clean(env.DISCORD_BOT_TOKEN), "Content-Type": "application/json", "User-Agent": "RegelheftStatus (worker, 1.0)" }, body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(10000) });
    const text = await r.text(); let j = null; try { j = text ? JSON.parse(text) : null; } catch (e) {}
    return { status: r.status, json: j };
  } catch (e) { return { status: 0, json: null }; }
}

// ---- Zustand (Datenbank) ----
async function stGet(env) {
  await env.DB.batch([
    env.DB.prepare("CREATE TABLE IF NOT EXISTS status_state(k TEXT PRIMARY KEY, v TEXT NOT NULL)"),
    env.DB.prepare("CREATE TABLE IF NOT EXISTS status_checks(ts INTEGER NOT NULL, ok INTEGER NOT NULL)"),
  ]);
  const r = await env.DB.prepare("SELECT v FROM status_state WHERE k = 'main'").first();
  let s = {}; try { s = r ? JSON.parse(r.v) : {}; } catch (e) {}
  return Object.assign({ level: "ok", display: "ok", failStreak: 0, upSince: 0, incidents: [], messageId: "", channelId: "", firstRun: 0, lastManual: 0, avail: 100, snap: null, cmdVer: "" }, s);
}
const stSave = (env, s) => env.DB.prepare("INSERT INTO status_state(k, v) VALUES('main', ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v").bind(JSON.stringify(s)).run();

// ---- Prüfungen ----
function stAssess(snap) {
  for (const sv of snap.services) if (sv.level === "down" || sv.level === "warn") snap.problems.push(`${sv.name}: ${sv.detail}`);
  const total = Object.values(snap.errors24h).reduce((a, b) => a + b, 0);
  if (total >= ST_ERRORS_WARN) snap.problems.push(`${total} Fehler in den letzten 24 h`);
  if ((snap.errors24h.system || 0) >= 3) snap.problems.push(`${snap.errors24h.system} Systemfehler (500) in 24 h`);
  return snap;
}
const stOverall = snap => (!snap.reachable || snap.services.some(x => x.level === "down")) ? "down" : snap.problems.length ? "warn" : "ok";
async function collectStatus(env) {
  const snap = { ts: Math.floor(Date.now() / 1000), services: [], problems: [], errors24h: {}, recent: [], reachable: true, boot: Math.floor(bootTs() / 1000), deploy: 0 };
  const site = String(env.SITE_URL || "").trim().replace(/\/+$/, "");
  if (site) {
    const t0 = Date.now();
    try {
      const r = await fetch(site, { signal: AbortSignal.timeout(10000), headers: { "User-Agent": "RegelheftStatus" } }), ms = Date.now() - t0;
      if (r.status === 200) { const [lv, d] = sspeed(ms); snap.services.push({ name: "Webseite", level: lv, detail: d }); }
      else { snap.services.push({ name: "Webseite", level: "down", detail: `nicht erreichbar (${r.status})` }); snap.reachable = false; }
    } catch (e) { snap.services.push({ name: "Webseite", level: "down", detail: "nicht erreichbar (" + (e && e.name === "TimeoutError" ? "Zeitüberschreitung" : "Verbindungsfehler") + ")" }); snap.reachable = false; }
  }
  snap.services.push({ name: "API (Worker)", level: "ok", detail: "läuft" });
  let cfg = null; const t1 = Date.now();
  try { await env.DB.prepare("SELECT 1 AS x").first(); const ms = Date.now() - t1, [lv, d] = sspeed(ms); snap.services.push({ name: "Datenbank", level: lv, detail: d }); cfg = await getSettings(env); }
  catch (e) { snap.services.push({ name: "Datenbank", level: "down", detail: "antwortet nicht" }); snap.reachable = false; }
  if (cfg) {
    if (cfg.maintenance.enabled) snap.services.push({ name: "Wartungsmodus", level: "warn", detail: "aktiv – KI ist für Nutzer pausiert" });
    const keyOf = { scher: "SCHER_API_KEY", gemini: "GEMINI_API_KEY", groq: "GROQ_API_KEY" };
    const active = PROVIDERS.filter(p => env[keyOf[p]] && cfg.ai.enabled[p] !== false).map(p => ST_PROV[p]);
    if (cfg.features.ai === false) snap.services.push({ name: "KI-Aufgabenhilfe", level: "info", detail: "im Dashboard abgeschaltet" });
    else if (active.length) snap.services.push({ name: "KI-Anbieter", level: "ok", detail: active.join(", ") });
    else snap.services.push({ name: "KI-Anbieter", level: "warn", detail: "kein aktiver Anbieter mit Schlüssel – KI-Hilfe geht nicht" });
    snap.services.push({ name: "Kurse (Gemini)", level: env.GEMINI_API_KEY ? "ok" : "warn", detail: env.GEMINI_API_KEY ? "Schlüssel gesetzt" : "GEMINI_API_KEY fehlt" });
    snap.services.push({ name: "Weitere Dienste", level: "info", detail: [["Zahlung", billingReady(env)], ["E-Mail", mailReady(env)], ["Google-Login", googleReady(env)]].map(([n, on]) => `${n}: ${on ? "bereit" : "nicht eingerichtet"}`).join(" · ") });
    try {
      await env.DB.prepare("CREATE TABLE IF NOT EXISTS sys_log(ts INTEGER NOT NULL, kind TEXT NOT NULL, msg TEXT)").run();
      for (const r of (await env.DB.prepare("SELECT kind, COUNT(*) AS n FROM sys_log WHERE ts > ? GROUP BY kind").bind(Date.now() - 864e5).all()).results) snap.errors24h[r.kind] = r.n;
      snap.recent = (await env.DB.prepare("SELECT ts, kind, msg FROM sys_log ORDER BY ts DESC LIMIT 4").all()).results;
    } catch (e) {}
  }
  const meta = env.CF_VERSION_METADATA && env.CF_VERSION_METADATA.timestamp ? Date.parse(env.CF_VERSION_METADATA.timestamp) : 0;
  if (meta) snap.deploy = Math.floor(meta / 1000);
  return stAssess(snap);
}

// ---- Verlauf, Störungen, Meldungen ----
async function stUpdate(env, s, snap) {
  s.snap = snap; if (!s.firstRun) s.firstRun = snap.ts;
  try {
    await env.DB.prepare("INSERT INTO status_checks(ts, ok) VALUES(?,?)").bind(snap.ts, snap.reachable ? 1 : 0).run();
    await env.DB.prepare("DELETE FROM status_checks WHERE ts < ?").bind(snap.ts - 86400).run();
    const r = await env.DB.prepare("SELECT COUNT(*) AS n, SUM(ok) AS ok FROM status_checks").first(); s.avail = r && r.n ? 100 * (r.ok || 0) / r.n : 100;
  } catch (e) {}
  const nw = stOverall(snap), events = [];
  s.failStreak = nw === "down" ? s.failStreak + 1 : 0;
  const eff = nw === "down" && s.failStreak < 2 ? s.level : nw;   // Ausfall erst nach zwei Fehlprüfungen in Folge melden
  s.display = nw === "down" && eff !== "down" ? "warn" : eff;
  if (eff === "down" && s.level !== "down") {
    s.upSince = 0; s.incidents.push({ start: snap.ts, end: null, reason: sclip(snap.problems.join("; "), 300) }); events.push(["down", snap.problems]);
  } else if (eff === "warn" && s.level === "ok") events.push(["warn", snap.problems]);
  else if ((eff === "ok" || eff === "warn") && s.level === "down") {
    const last = s.incidents[s.incidents.length - 1]; if (last && !last.end) last.end = snap.ts;
    s.upSince = snap.ts; events.push(["recovered", last || null]);
  } else if (eff === "ok" && s.level === "warn") events.push(["recovered", null]);
  if (eff !== "down" && !s.upSince) s.upSince = s.firstRun;
  s.incidents = s.incidents.slice(-10); s.level = eff;
  return events;
}
// ---- Darstellung im Regelheft-Stil: ruhig, klare Hierarchie, Apple-Systemfarben, Logo, du-Ansprache ----
const stSite = env => String(env.SITE_URL || "").trim().replace(/\/+$/, "");
const stLogo = env => stSite(env) ? stSite(env) + "/favicon.png?v=2" : "";
const stAuthor = env => ({ name: ST_BRAND, ...(stSite(env) ? { icon_url: stLogo(env), url: stSite(env) } : {}) });
const stFooter = env => ({ text: "Regelheft · prüft jede Minute", ...(stLogo(env) ? { icon_url: stLogo(env) } : {}) });
const ST_HEAD = { ok: ["Alles läuft", "Alle Dienste sind erreichbar.", 0x34C759], warn: ["Eingeschränkt", "Es gibt Probleme, die Nutzung ist aber weiter möglich.", 0xFF9500], down: ["Störung", "Das System ist gerade nicht erreichbar.", 0xFF3B30] };
function stEmbed(env, s, snap) {
  snap = snap || s.snap;
  if (!snap) return { author: stAuthor(env), title: "Systemstatus", description: "Die erste Prüfung läuft gerade …", color: 0x8E8E93 };
  const head = ST_HEAD[s.display] || ST_HEAD.ok, f = [];
  f.push({ name: "Dienste", value: sclip(snap.services.map(x => `${ST_DOT[x.level]} **${x.name}**  ${x.detail}`).join("\n") || "–"), inline: false });
  const last = s.incidents[s.incidents.length - 1];
  const up = s.upSince ? `Ohne Unterbrechung seit\n${sts(s.upSince, "R")}\n${sts(s.upSince, "F")}` : (last ? `Gestört seit ${sts(last.start, "R")}` : "Gestört");
  f.push({ name: "Uptime", value: `${up}\n\nVerfügbarkeit 24 h\n**${s.avail.toFixed(2).replace(".", ",")} %**`, inline: true });
  let rs = snap.deploy ? `Letztes Deployment\n${sts(snap.deploy, "R")}\n${sts(snap.deploy, "F")}` : `Worker-Instanz\n${sts(snap.boot, "R")}\n${sts(snap.boot, "F")}`;
  if (s.firstRun) rs += `\n\nÜberwachung seit\n${sts(s.firstRun, "R")}`;
  f.push({ name: "Letzter Neustart", value: rs, inline: true });
  f.push({ name: "Probleme", value: sclip(snap.problems.map(p => "• " + p).join("\n") || "Keine"), inline: false });
  f.push({ name: "Fehler in 24 Stunden", value: ["system", "ki", "kurse", "zahlung", "mail", "google"].map(k => `${ST_KIND[k]} **${snap.errors24h[k] || 0}**`).join("  ·  "), inline: false });
  if (snap.recent.length) f.push({ name: "Letzte Fehlermeldungen", value: sclip(snap.recent.map(r => `${sts(Math.floor(r.ts / 1000), "R")} · **${ST_KIND[r.kind] || r.kind}**\n${sclip(r.msg, 110)}`).join("\n")), inline: false });
  f.push({ name: "Letzte Störung", value: last ? sclip((last.end ? `${sts(last.start, "F")} bis ${sts(last.end, "F")}\nDauer ${sdur(last.end - last.start)}` : `Seit ${sts(last.start, "F")} (${sts(last.start, "R")})`) + (last.reason ? `\n_${sclip(last.reason, 160)}_` : "")) : "Keine seit Beginn der Überwachung", inline: false });
  return { author: stAuthor(env), title: "Systemstatus", description: `## ${head[0]}\n${head[1]}\nZuletzt geprüft ${sts(snap.ts, "R")}`, color: head[2], fields: f, ...(stLogo(env) ? { thumbnail: { url: stLogo(env) } } : {}), footer: stFooter(env), timestamp: new Date().toISOString() };
}
async function stPublish(env, s) {
  const ch = env.DISCORD_STATUS_CHANNEL_ID || s.channelId; if (!ch) return false;
  const body = { embeds: [stEmbed(env, s)], components: [] };   // components: [] entfernt auch Knöpfe älterer Nachrichten
  if (s.messageId) {
    const r = await dcApi(env, "PATCH", `/channels/${ch}/messages/${s.messageId}`, body);
    if (r.status === 200) return true;
    if (r.status !== 404) return false;
    s.messageId = "";
  }
  const r = await dcApi(env, "POST", `/channels/${ch}/messages`, body);
  if ((r.status === 200 || r.status === 201) && r.json) { s.messageId = r.json.id; s.channelId = String(ch); return true; }
  return false;
}
async function stAlert(env, s, events) {
  const ch = env.DISCORD_STATUS_CHANNEL_ID || s.channelId; if (!ch) return;
  const role = env.DISCORD_ALERT_ROLE_ID ? String(env.DISCORD_ALERT_ROLE_ID) : "", now = Math.floor(Date.now() / 1000);
  for (const [kind, data] of events) {
    const base = { author: stAuthor(env), footer: stFooter(env), timestamp: new Date().toISOString() };
    let embed, ping = false;
    if (kind === "down") { embed = { ...base, title: "Störung erkannt", description: `${sts(now, "R")} · ${sts(now, "F")}\n\n` + data.map(p => "• " + p).join("\n"), color: ST_HEAD.down[2] }; ping = true; }
    else if (kind === "warn") embed = { ...base, title: "Probleme erkannt", description: `${sts(now, "R")}\n\n` + data.map(p => "• " + p).join("\n"), color: ST_HEAD.warn[2] };
    else if (data) { embed = { ...base, title: "Wieder normal", description: `Die Störung dauerte **${sdur(data.end - data.start)}**\n${sts(data.start, "F")} bis ${sts(data.end, "F")}`, color: ST_HEAD.ok[2] }; ping = true; }
    else embed = { ...base, title: "Wieder normal", description: sts(now, "R"), color: ST_HEAD.ok[2] };
    await dcApi(env, "POST", `/channels/${ch}/messages`, { ...(ping && role ? { content: `<@&${role}>` } : {}), embeds: [embed], allowed_mentions: { roles: ping && role ? [role] : [] } });
  }
}
async function runStatusCheck(env) {
  const s = await stGet(env);
  const snap = await collectStatus(env);
  const events = await stUpdate(env, s, snap);
  if (env.DISCORD_APP_ID && s.cmdVer !== "cleared") { const r = await dcApi(env, "PUT", `/applications/${env.DISCORD_APP_ID}/commands`, []); if (r.status === 200) s.cmdVer = "cleared"; }   // alte Slash-Befehle einmalig entfernen
  await stPublish(env, s);
  if (events.length) await stAlert(env, s, events);
  await stSave(env, s);
  return s;
}

export default {
  async scheduled(event, env, ctx) {
    bootTs();   // Cron-Trigger: jede Minute den Status prüfen und die Discord-Nachricht aktualisieren
    if (!env.DB || !botReady(env)) return;
    ctx.waitUntil(runStatusCheck(env).catch(e => logSys(env, "system", "Status-Bot: " + e.message)));
  },
  async fetch(req, env, ctx) {
    bootTs();
    const origin = req.headers.get("Origin") || "";
    const allowed = (env.ALLOWED_ORIGIN || "*").split(",").map(s => s.trim());
    const any = allowed.includes("*"), okOrigin = any || allowed.includes(origin);
    const cors = { "Access-Control-Allow-Origin": any ? "*" : (okOrigin ? origin : allowed[0]),
      "Access-Control-Allow-Headers": "Content-Type, Authorization", "Access-Control-Allow-Methods": "GET, POST, OPTIONS", Vary: "Origin" };
    const json = (o, st = 200) => new Response(JSON.stringify(o), { status: st, headers: { ...cors, "Content-Type": "application/json" } });
    if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
    const _p = new URL(req.url).pathname.replace(/\/+$/, "");
    const openPaths = ["/api/billing/webhook", "/api/status"];   // kommen von Stripe/Google, nicht von der Webseite
    if (!okOrigin && !openPaths.includes(_p)) return json({ error: "Nicht erlaubt." }, 403);
    if (req.method === "GET" && _p === "/api/status") return env.DB ? statusReply(req, env, json) : json({ ok: false, db: false, time: Date.now() });
    if (!env.DB) return json({ error: "Die Datenbank (DB) ist im Worker nicht verbunden." }, 500);
    await ensureSchema(env);

    const url = new URL(req.url), path = url.pathname.replace(/\/+$/, ""), ip = req.headers.get("CF-Connecting-IP") || "?";
    // ---- Stripe-Webhook (Signatur wird geprüft) ----
    if (req.method === "POST" && path === "/api/billing/webhook") {
      if (!env.STRIPE_WEBHOOK_SECRET) return new Response("kein Webhook-Secret", { status: 503 });
      const raw = await req.text();
      if (!(await verifyStripeSig(raw, req.headers.get("Stripe-Signature"), env.STRIPE_WEBHOOK_SECRET))) return new Response("ungültige Signatur", { status: 400 });
      let ev; try { ev = JSON.parse(raw); } catch { return new Response("ungültig", { status: 400 }); }
      try { await handleStripeEvent(env, ev); } catch (e) { await logSys(env, "zahlung", "Webhook " + ev.type + ": " + e.message); return new Response("Fehler: " + e.message, { status: 500 }); }   // Stripe wiederholt dann automatisch
      return new Response("ok");
    }
    let body = {};
    if (req.method === "POST") {
      if (+(req.headers.get("content-length") || 0) > 6e6) return json({ error: "Bild zu groß." }, 413);
      try { body = await req.json(); } catch { return json({ error: "Ungültige Anfrage." }, 400); }
    }
    const POST = req.method === "POST", GET = req.method === "GET";
    try {
      const cfg = await getSettings(env);
      const off = () => json({ error: "Diese Funktion ist gerade deaktiviert." }, 403);
      if (GET && path === "/api/config") {   // öffentlich: was die Webseite anzeigen/erlauben soll
        const r = json({ maintenance: cfg.maintenance, announcement: cfg.announcement, news: cfg.news, features: cfg.features, social: cfg.social, contact: cfg.contact, advent: cfg.advent.enabled, submit: cfg.submit.enabled,
          billing: { enabled: billingOn(env, cfg), proFeatures: cfg.billing.proFeatures, freeTokens: cfg.billing.freeTokens, plusAvailable: plusReady(env), plusTokens: cfg.billing.plusTokens, proTokens: cfg.billing.proTokens, costs: cfg.billing.costs, plusFeatures: cfg.billing.plusFeatures, yearly: cfg.billing.yearly && !!(env.STRIPE_PRO_PRICE_YEAR || env.STRIPE_PRICE_YEAR), kleinunternehmer: cfg.billing.kleinunternehmer, note: cfg.billing.note },
          auth: { requireEmail: cfg.auth.requireEmail, verifyActive: cfg.auth.requireEmail && cfg.auth.requireVerified && mailReady(env), mailActive: mailReady(env), mailProvider: env.RESEND_API_KEY ? "Resend" : env.BREVO_API_KEY ? "Brevo" : null, google: cfg.auth.google && googleReady(env) } });
        r.headers.set("Cache-Control", "public, max-age=20");
        return r;
      }
      if (GET && path === "/api/billing/plans") {
        if (!billingOn(env, cfg)) return json({ enabled: false, plans: [] });
        return json({ enabled: true, plans: await planList(env, cfg) });
      }
      if (POST && path === "/api/register") {
        if (!cfg.features.registration) return json({ error: "Die Registrierung ist gerade geschlossen." }, 403);
        if (limited("reg" + ip, 8)) return json({ error: "Zu viele Versuche. Bitte warte ein paar Minuten." }, 429);
        const name = String(body.username || "").trim(), pw = String(body.password || "");
        if (!/^[A-Za-z0-9_.-]{3,20}$/.test(name)) return json({ error: "Benutzername: 3–20 Zeichen (Buchstaben, Zahlen, _ . -)." }, 400);
        if (pw.length < 8 || pw.length > 100) return json({ error: "Das Passwort braucht mindestens 8 Zeichen." }, 400);
        if (body.age !== true) return json({ error: "Bitte bestätige das Mindestalter (16) bzw. die Erlaubnis deiner Erziehungsberechtigten." }, 400);
        if (body.consent !== true) return json({ error: "Bitte bestätige den Hinweis zur Einsicht der Chats." }, 400);
        const mail = String(body.email || "").trim().toLowerCase();
        if (cfg.auth.requireEmail && (!EMAIL_RE.test(mail) || mail.length > 120)) return json({ error: "Bitte gib eine gültige E-Mail-Adresse ein." }, 400);
        if (mail && await env.DB.prepare("SELECT user_id FROM emails WHERE email = ? AND verified = 1").bind(mail).first()) return json({ error: "Zu dieser E-Mail-Adresse gibt es schon ein Konto. Bitte melde dich an (oder nutze „Mit Google“)." }, 409);
        if (await env.DB.prepare("SELECT id FROM users WHERE username = ?").bind(name).first()) return json({ error: "Dieser Benutzername ist schon vergeben." }, 409);
        const salt = rand(16), r = await env.DB.prepare("INSERT INTO users(username,salt,pw_hash,created_at) VALUES(?,?,?,?)").bind(name, salt, await hashPw(pw, salt), Date.now()).run();
        const uid = r.meta.last_row_id;
        // Keine Code-Mail beim Registrieren: den Code verschickt erst der Dialog "Code senden" direkt danach.
        if (mail) await env.DB.prepare("INSERT OR IGNORE INTO emails(user_id,email,verified,created_at) VALUES(?,?,0,?)").bind(uid, mail, Date.now()).run();
        return json({ token: await newSession(env, uid), user: await userInfo(env, { id: uid, username: name, ...(await roleOf(env, name)) }), needsVerify: false });
      }
      if (POST && path === "/api/login") {
        if (limited("log" + ip, 10)) return json({ error: "Zu viele Versuche. Bitte warte ein paar Minuten." }, 429);
        const u = await env.DB.prepare("SELECT id, username, salt, pw_hash FROM users WHERE username = ?").bind(String(body.username || "").trim()).first();
        if (u && u.salt === "oauth") return json({ error: "Dieses Konto wurde früher mit Google erstellt. Den Google-Login gibt es nicht mehr – bitte melde dich beim Betreiber, dann bekommst du ein Passwort." }, 401);
        const h = await hashPw(String(body.password || ""), u ? u.salt : "x");
        if (!u || !same(h, u.pw_hash)) return json({ error: "Benutzername oder Passwort falsch." }, 401);
        return json({ token: await newSession(env, u.id), user: await userInfo(env, { id: u.id, username: u.username, ...(await roleOf(env, u.username)) }) });
      }
      if (POST && path === "/api/log") {   // öffentliche Statistik: Suchbegriffe und geöffnete Regeln
        if (!cfg.features.stats) return json({ ok: true });
        if (limited("ev" + ip, 80)) return json({ ok: true });
        const kind = body.kind === "open" ? "open" : body.kind === "search" ? "search" : null;
        let v = String(body.value || "").trim().toLowerCase().replace(/\s+/g, " ").slice(0, 60);
        if (!kind || v.length < (kind === "open" ? 2 : 2) || (kind === "open" && !/^r\d{1,4}$/.test(v))) return json({ ok: true });
        await env.DB.prepare("INSERT INTO events(kind,value,ts) VALUES(?,?,?)").bind(kind, v, Date.now()).run();
        if (Math.random() < 0.02) await env.DB.prepare("DELETE FROM events WHERE ts < ?").bind(Date.now() - 365 * 864e5).run();   // Statistik nach 12 Monaten löschen
        return json({ ok: true });
      }

      const user = await getUser(req, env);
      if (GET && path === "/api/community") {   // freigegebene Einträge (öffentlich)
        if (!cfg.submit.enabled) return json({ items: [] });
        const f = url.searchParams.get("fach") || "";
        if (!SUBMIT_FAECHER[f]) return json({ items: [] });
        const rows = (await env.DB.prepare("SELECT id, fach, category, title, body, credit FROM submissions WHERE status = 'approved' AND fach = ? ORDER BY id").bind(f).all()).results || [];
        return json({ items: rows.map(subOut) });
      }
      if (GET && path === "/api/me") return user ? json({ user: await userInfo(env, user) }) : json({ error: "Nicht angemeldet." }, 401);
      if (!user) return json({ error: "Bitte melde dich an.", login: true }, 401);
      if (user.flags.banned && !user.admin && !["/api/logout", "/api/account/delete"].includes(path)) return json({ error: "Dein Konto ist gesperrt." + (user.flags.banReason ? " Grund: " + user.flags.banReason : "") + " Wenn du das für einen Fehler hältst, melde dich beim Betreiber.", code: "banned" }, 403);

      if (POST && path === "/api/email/start") {
        if (limited("ems" + user.id, 4) || limited("emi" + ip, 12)) return json({ error: "Du hast gerade schon mehrere Codes angefordert. Bitte warte ein paar Minuten." }, 429);
        let r; try { r = await startEmailVerify(env, user, body.email); } catch (e) { await logSys(env, "mail", e.message); return json({ error: "Die E-Mail konnte nicht gesendet werden." + (env.DEBUG === "1" ? " [" + e.message + "]" : "") }, 502); }
        return r.error ? json({ error: r.error }, r.status) : json({ ok: true, already: !!r.already, noMail: !!r.noMail, user: await userInfo(env, user) });
      }
      if (POST && path === "/api/email/verify") {
        if (limited("emv" + user.id, 12)) return json({ error: "Zu viele Versuche. Bitte warte ein paar Minuten." }, 429);
        const r = await checkEmailCode(env, user, body.code);
        return r.error ? json({ error: r.error }, r.status) : json({ ok: true, user: await userInfo(env, user) });
      }
      if (GET && path === "/api/billing/status") {
        const st = await proState(env, user.id);
        let tokens = null;
        if (billingOn(env, cfg) && !user.admin) tokens = tokOut(await tokState(env, user, cfg, st));
        return json({ enabled: billingOn(env, cfg), pro: st.pro || user.admin, plus: st.plus && !user.admin, until: st.until, status: st.status, cancelAtEnd: st.cancelAtEnd, plan: st.plan, canManage: st.hasCustomer, hasSub: st.hasSub, grant: st.grant, tokens });
      }
      if (POST && path === "/api/billing/checkout") {
        if (!billingOn(env, cfg)) return json({ error: "Die Bezahlung ist gerade nicht verfügbar." }, 503);
        if (limited("co" + user.id, 8)) return json({ error: "Zu viele Versuche. Bitte warte ein paar Minuten." }, 429);
        if (body.confirm18 !== true || body.waiver !== true) return json({ error: "Bitte bestätige beide Hinweise vor dem Kauf." }, 400);
        const info = await userInfo(env, user);
        if (mailReady(env) && cfg.auth.requireVerified && !info.emailVerified) return json({ error: "Bitte bestätige zuerst deine E-Mail-Adresse.", code: "verify_required" }, 403);
        const st = await proState(env, user.id);
        if (st.hasSub) return json({ error: "Du hast schon ein aktives Abo. Du kannst es unter „Mein Konto“ verwalten, dort kannst du auch den Tarif wechseln.", code: "already" }, 409);
        const priceFor = { month: (env.STRIPE_PRO_PRICE_MONTH || env.STRIPE_PRICE_MONTH), year: cfg.billing.yearly && (env.STRIPE_PRO_PRICE_YEAR || env.STRIPE_PRICE_YEAR), plus_month: env.STRIPE_PLUS_PRICE_MONTH, plus_year: cfg.billing.yearly && env.STRIPE_PLUS_PRICE_YEAR };
        const plan = priceFor[body.plan] ? body.plan : "month";
        const prev = await env.DB.prepare("SELECT customer_id FROM subs WHERE user_id = ?").bind(user.id).first();
        const now = Date.now();
        await env.DB.batch([
          env.DB.prepare("INSERT INTO consents(user_id, kind, ts) VALUES(?,?,?)").bind(user.id, "checkout_alter_zustimmung", now),
          env.DB.prepare("INSERT INTO consents(user_id, kind, ts) VALUES(?,?,?)").bind(user.id, "checkout_sofortige_ausfuehrung_widerruf", now),
        ]);
        let sess;
        try {
          sess = await stripe(env, "POST", "/v1/checkout/sessions", {
            mode: "subscription", locale: "de",
            line_items: [{ price: priceFor[plan], quantity: 1 }],
            client_reference_id: String(user.id),
            ...(prev && prev.customer_id ? { customer: prev.customer_id } : (info.email ? { customer_email: info.email } : {})),
            success_url: siteUrl(env) + "/pro.html?ok=1", cancel_url: siteUrl(env) + "/pro.html?cancel=1",
            metadata: { user_id: String(user.id), plan }, subscription_data: { metadata: { user_id: String(user.id), plan } },
            allow_promotion_codes: cfg.billing.promo ? "true" : undefined,
            custom_text: { submit: { message: "Mit dem Klick auf die Schaltfläche gehst du eine Zahlungsverpflichtung ein. Das Abo verlängert sich automatisch und ist jederzeit unter „Mein Konto“ kündbar. Rechnungsstellung durch Scherer Development Excellence; die Belastung erscheint in der Regel unter Stripe." } },
          });
        } catch (e) { return json({ error: "Die Bezahlseite konnte nicht geöffnet werden." + (env.DEBUG === "1" ? " [" + e.message + "]" : "") }, 502); }
        return json({ url: sess.url });
      }
      if (POST && path === "/api/billing/portal") {
        const row = await env.DB.prepare("SELECT customer_id FROM subs WHERE user_id = ?").bind(user.id).first();
        if (!row || !row.customer_id || !env.STRIPE_SECRET_KEY) return json({ error: "Es gibt noch kein Abo, das verwaltet werden kann." }, 404);
        try { const p = await stripe(env, "POST", "/v1/billing_portal/sessions", { customer: row.customer_id, return_url: siteUrl(env) + "/konto.html" }); return json({ url: p.url }); }
        catch (e) { return json({ error: "Die Verwaltung konnte nicht geöffnet werden." + (env.DEBUG === "1" ? " [" + e.message + "]" : "") }, 502); }
      }
      if (POST && (path === "/api/billing/cancel" || path === "/api/billing/resume")) {
        if (limited("can" + user.id, 8)) return json({ error: "Zu viele Versuche. Bitte warte ein paar Minuten." }, 429);
        const row = await env.DB.prepare("SELECT subscription_id, status FROM subs WHERE user_id = ?").bind(user.id).first();
        if (!row || !row.subscription_id || !["active", "trialing", "past_due"].includes(row.status)) return json({ error: "Es gibt kein laufendes Abo." }, 404);
        const cancel = path === "/api/billing/cancel";
        if (cancel && body.confirm !== true) return json({ error: "Bitte bestätige die Kündigung." }, 400);
        let sub;
        try { sub = await stripe(env, "POST", "/v1/subscriptions/" + row.subscription_id, { cancel_at_period_end: cancel ? "true" : "false" }); }
        catch (e) { return json({ error: "Das hat leider nicht geklappt. Bitte versuche es später noch einmal." + (env.DEBUG === "1" ? " [" + e.message + "]" : "") }, 502); }
        await saveSub(env, user.id, sub);
        return json({ ok: true, user: await userInfo(env, user) });
      }
      if (POST && path === "/api/logout") {
        const t = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
        await env.DB.prepare("DELETE FROM sessions WHERE token_hash = ?").bind(await sha256(t)).run();
        return json({ ok: true });
      }
      if (POST && path === "/api/account/delete") {
        if (limited("del" + user.id, 5)) return json({ error: "Zu viele Versuche. Bitte warte ein paar Minuten." }, 429);
        const u = await env.DB.prepare("SELECT salt, pw_hash FROM users WHERE id = ?").bind(user.id).first();
        if (u && u.salt === "oauth") { if (String(body.password || "") !== user.username) return json({ error: "Bitte gib zur Bestätigung deinen Benutzernamen ein." }, 403); }
        else if (!u || !same(await hashPw(String(body.password || ""), u.salt), u.pw_hash)) return json({ error: "Das Passwort ist falsch." }, 403);
        await notifyUser(env, cfg, "deleted", user.id, "Dein Regelheft-Konto wurde gelöscht", ["dein Konto und alle zugehörigen Daten wurden auf deinen Wunsch gelöscht. Ein laufendes Abo wurde beendet."]);
        await wipeUser(env, user.id);
        if ((cfg.staff || []).some(n => n.toLowerCase() === user.username.toLowerCase())) await saveSettings(env, { ...cfg, staff: cfg.staff.filter(n => n.toLowerCase() !== user.username.toLowerCase()) });
        return json({ ok: true });
      }
      // Merkliste (Stern): speichert nur die Regel-Kennungen (r1, r2 …) pro Konto
      if (path === "/api/favs") {
        if (!featureOn(cfg, user, "favorites")) return off();
        await env.DB.prepare("CREATE TABLE IF NOT EXISTS favs(user_id INTEGER NOT NULL, rule_id TEXT NOT NULL, created_at INTEGER NOT NULL, PRIMARY KEY(user_id, rule_id))").run();
        if (GET) {
          const rs = await env.DB.prepare("SELECT rule_id FROM favs WHERE user_id = ? ORDER BY created_at DESC LIMIT 500").bind(user.id).all();
          return json({ ids: rs.results.map(r => r.rule_id) });
        }
        if (POST) {
          const id = String(body.id || "");
          if (!/^r\d{1,4}$/.test(id)) return json({ error: "Ungültige Regel." }, 400);
          if (limited("fav" + user.id, 120)) return json({ error: "Zu viele Anfragen. Bitte warte kurz." }, 429);
          if (body.on === false) await env.DB.prepare("DELETE FROM favs WHERE user_id = ? AND rule_id = ?").bind(user.id, id).run();
          else await env.DB.prepare("INSERT OR IGNORE INTO favs(user_id, rule_id, created_at) VALUES(?,?,?)").bind(user.id, id, Date.now()).run();
          return json({ ok: true });
        }
      }
      // Zuletzt geöffnet: nur Regel-Kennungen, maximal 15 pro Konto
      if (path === "/api/recent") {
        if (!featureOn(cfg, user, "recent")) return off();
        await env.DB.prepare("CREATE TABLE IF NOT EXISTS recent(user_id INTEGER NOT NULL, rule_id TEXT NOT NULL, opened_at INTEGER NOT NULL, PRIMARY KEY(user_id, rule_id))").run();
        if (GET) {
          const rs = await env.DB.prepare("SELECT rule_id FROM recent WHERE user_id = ? ORDER BY opened_at DESC LIMIT 15").bind(user.id).all();
          return json({ ids: rs.results.map(r => r.rule_id) });
        }
        if (POST) {
          if (body.clear === true) { await env.DB.prepare("DELETE FROM recent WHERE user_id = ?").bind(user.id).run(); return json({ ok: true }); }
          const id = String(body.id || "");
          if (!/^r\d{1,4}$/.test(id)) return json({ error: "Ungültige Regel." }, 400);
          if (limited("rec" + user.id, 240)) return json({ error: "Zu viele Anfragen. Bitte warte kurz." }, 429);
          await env.DB.batch([
            env.DB.prepare("INSERT INTO recent(user_id, rule_id, opened_at) VALUES(?,?,?) ON CONFLICT(user_id, rule_id) DO UPDATE SET opened_at = excluded.opened_at").bind(user.id, id, Date.now()),
            env.DB.prepare("DELETE FROM recent WHERE user_id = ? AND rule_id NOT IN (SELECT rule_id FROM recent WHERE user_id = ? ORDER BY opened_at DESC LIMIT 15)").bind(user.id, user.id),
          ]);
          return json({ ok: true });
        }
      }
      // Notizen zu Regeln (privat, nur für das eigene Konto)
      if (path === "/api/notes") {
        if (!featureOn(cfg, user, "notes")) return off();
        if (billingOn(env, cfg) && !(await hasFeature(env, cfg, user, "notes"))) return json({ error: cfg.billing.plusFeatures.notes && plusReady(env) ? "Notizen gibt es mit Plus oder Pro." : "Notizen gibt es mit Pro.", code: "pro_required" }, 402);
        await env.DB.prepare("CREATE TABLE IF NOT EXISTS notes(user_id INTEGER NOT NULL, rule_id TEXT NOT NULL, body TEXT NOT NULL, updated_at INTEGER NOT NULL, PRIMARY KEY(user_id, rule_id))").run();
        if (GET) {
          const rs = await env.DB.prepare("SELECT rule_id, body FROM notes WHERE user_id = ? LIMIT 400").bind(user.id).all();
          const notes = {}; for (const r of rs.results) notes[r.rule_id] = r.body;
          return json({ notes });
        }
        if (POST) {
          const id = String(body.id || "");
          if (!/^r\d{1,4}$/.test(id)) return json({ error: "Ungültige Regel." }, 400);
          if (limited("note" + user.id, 120)) return json({ error: "Zu viele Anfragen. Bitte warte kurz." }, 429);
          const text = String(body.text == null ? "" : body.text).trim().slice(0, 2000);
          if (!text) { await env.DB.prepare("DELETE FROM notes WHERE user_id = ? AND rule_id = ?").bind(user.id, id).run(); return json({ ok: true }); }
          const have = await env.DB.prepare("SELECT 1 AS x FROM notes WHERE user_id = ? AND rule_id = ?").bind(user.id, id).first();
          if (!have) {
            const c = await env.DB.prepare("SELECT COUNT(*) AS n FROM notes WHERE user_id = ?").bind(user.id).first();
            if (c && c.n >= cfg.limits.notes) return json({ error: `Du kannst höchstens ${cfg.limits.notes} Notizen speichern.` }, 400);
          }
          await env.DB.prepare("INSERT INTO notes(user_id, rule_id, body, updated_at) VALUES(?,?,?,?) ON CONFLICT(user_id, rule_id) DO UPDATE SET body = excluded.body, updated_at = excluded.updated_at").bind(user.id, id, text, Date.now()).run();
          return json({ ok: true });
        }
      }
      // Übungsmodus: Lernstand pro Regel (0 = noch nicht sicher … 3 = sicher)
      if (path === "/api/cards") {
        if (!featureOn(cfg, user, "practice")) return off();
        if (billingOn(env, cfg) && !(await hasFeature(env, cfg, user, "practice"))) return json({ error: cfg.billing.plusFeatures.practice && plusReady(env) ? "Der Übungsmodus gehört zu Plus und Pro." : "Der Übungsmodus gehört zu Pro.", code: "pro_required" }, 402);
        await env.DB.prepare("CREATE TABLE IF NOT EXISTS cards(user_id INTEGER NOT NULL, rule_id TEXT NOT NULL, box INTEGER NOT NULL, updated_at INTEGER NOT NULL, PRIMARY KEY(user_id, rule_id))").run();
        if (GET) {
          const rs = await env.DB.prepare("SELECT rule_id, box FROM cards WHERE user_id = ? LIMIT 500").bind(user.id).all();
          const boxes = {}; for (const r of rs.results) boxes[r.rule_id] = r.box;
          return json({ boxes });
        }
        if (POST) {
          if (body.reset === true) { await env.DB.prepare("DELETE FROM cards WHERE user_id = ?").bind(user.id).run(); return json({ ok: true }); }
          const id = String(body.id || ""), box = Number(body.box);
          if (!/^r\d{1,4}$/.test(id) || !Number.isInteger(box) || box < 0 || box > 3) return json({ error: "Ungültige Angabe." }, 400);
          if (limited("card" + user.id, 300)) return json({ error: "Zu viele Anfragen. Bitte warte kurz." }, 429);
          await env.DB.prepare("INSERT INTO cards(user_id, rule_id, box, updated_at) VALUES(?,?,?,?) ON CONFLICT(user_id, rule_id) DO UPDATE SET box = excluded.box, updated_at = excluded.updated_at").bind(user.id, id, box, Date.now()).run();
          return json({ ok: true });
        }
      }
      // Meine Kurse: Kurse und Lernstand (Serie/XP) pro Konto speichern, damit sie auf allen Geräten da sind. Audio bleibt auf dem Gerät.
      //   GET  /api/kurse/sync          → { items:[{id,updated,deleted}], stats }
      //   GET  /api/kurse/item?id=      → { data, updated }
      //   POST /api/kurse/item   { id, updated, data }
      //   POST /api/kurse/delete { id, updated }
      //   POST /api/kurse/stats  { data }
      if (path.startsWith("/api/kurse/") && (GET || POST)) {
        if (!featureOn(cfg, user, "practice")) return off();
        const tier = !billingOn(env, cfg) || user.admin ? { pro: true } : await proState(env, user.id);
        if (!tier.pro && !tier.plus) return json({ error: "Meine Kurse gibt es mit Plus oder Pro.", code: "pro_required" }, 402);
        await env.DB.batch([
          env.DB.prepare("CREATE TABLE IF NOT EXISTS kurse_sync(user_id INTEGER NOT NULL, cid TEXT NOT NULL, data TEXT, updated INTEGER NOT NULL, deleted INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(user_id, cid))"),
          env.DB.prepare("CREATE TABLE IF NOT EXISTS kurse_stats(user_id INTEGER PRIMARY KEY, data TEXT NOT NULL, updated INTEGER NOT NULL)"),
        ]);
        const okId = v => /^k[a-z0-9]{4,30}$/.test(String(v || ""));
        if (GET && path === "/api/kurse/sync") {
          const rs = await env.DB.prepare("SELECT cid, updated, deleted FROM kurse_sync WHERE user_id = ? ORDER BY updated DESC LIMIT 200").bind(user.id).all();
          const st = await env.DB.prepare("SELECT data FROM kurse_stats WHERE user_id = ?").bind(user.id).first();
          let stats = null; try { stats = st ? JSON.parse(st.data) : null; } catch (e) {}
          return json({ items: rs.results.map(r => ({ id: r.cid, updated: r.updated, deleted: !!r.deleted })), stats });
        }
        if (GET && path === "/api/kurse/item") {
          const id = url.searchParams.get("id") || "";
          const r = okId(id) ? await env.DB.prepare("SELECT data, updated, deleted FROM kurse_sync WHERE user_id = ? AND cid = ?").bind(user.id, id).first() : null;
          if (!r || r.deleted || !r.data) return json({ error: "Kurs nicht gefunden." }, 404);
          let data = null; try { data = JSON.parse(r.data); } catch (e) {}
          return data ? json({ data, updated: r.updated }) : json({ error: "Kurs nicht lesbar." }, 500);
        }
        if (POST && path === "/api/kurse/item") {
          const id = String(body.id || ""), updated = Math.floor(+body.updated || 0);
          if (!okId(id) || !updated || !body.data || typeof body.data !== "object") return json({ error: "Ungültige Anfrage." }, 400);
          if (limited("ksync" + user.id, 240)) return json({ error: "Zu viele Anfragen. Bitte warte kurz." }, 429);
          const text = JSON.stringify(body.data);
          if (text.length > 1500000) return json({ error: "Dieser Kurs ist zu groß zum Speichern im Konto." }, 413);
          const have = await env.DB.prepare("SELECT updated FROM kurse_sync WHERE user_id = ? AND cid = ?").bind(user.id, id).first();
          if (have && have.updated > updated) return json({ ok: true, stale: true, updated: have.updated });   // der Server hat schon eine neuere Fassung
          if (!have) {
            const c = await env.DB.prepare("SELECT COUNT(*) AS n FROM kurse_sync WHERE user_id = ? AND deleted = 0").bind(user.id).first();
            if (c && c.n >= cfg.limits.courses) return json({ error: `Du kannst höchstens ${cfg.limits.courses} Kurse im Konto speichern.` }, 400);
          }
          await env.DB.prepare("INSERT INTO kurse_sync(user_id, cid, data, updated, deleted) VALUES(?,?,?,?,0) ON CONFLICT(user_id, cid) DO UPDATE SET data = excluded.data, updated = excluded.updated, deleted = 0").bind(user.id, id, text, updated).run();
          return json({ ok: true, updated });
        }
        if (POST && path === "/api/kurse/delete") {
          const id = String(body.id || ""), updated = Math.floor(+body.updated || Date.now());
          if (!okId(id)) return json({ error: "Ungültige Anfrage." }, 400);
          await env.DB.prepare("INSERT INTO kurse_sync(user_id, cid, data, updated, deleted) VALUES(?,?,NULL,?,1) ON CONFLICT(user_id, cid) DO UPDATE SET data = NULL, updated = excluded.updated, deleted = 1").bind(user.id, id, updated).run();
          return json({ ok: true });
        }
        if (POST && path === "/api/kurse/stats") {
          const d = body.data && typeof body.data === "object" ? body.data : null;
          if (!d) return json({ error: "Ungültige Anfrage." }, 400);
          const clean = { xp: Math.max(0, Math.floor(+d.xp || 0)), streak: Math.max(0, Math.floor(+d.streak || 0)), last: /^\d{4}-\d{2}-\d{2}$/.test(String(d.last || "")) ? d.last : null, day: /^\d{4}-\d{2}-\d{2}$/.test(String(d.day || "")) ? d.day : null, dayXp: Math.max(0, Math.floor(+d.dayXp || 0)) };
          await env.DB.prepare("INSERT INTO kurse_stats(user_id, data, updated) VALUES(?,?,?) ON CONFLICT(user_id) DO UPDATE SET data = excluded.data, updated = excluded.updated").bind(user.id, JSON.stringify(clean), Date.now()).run();
          return json({ ok: true });
        }
        return json({ error: "Nicht gefunden." }, 404);
      }
      // Glossar: eigene Begriffe mit Text, Bildern und Formeln (LaTeX), pro Konto gespeichert.
      //   GET  /api/glossar            → { items:[{id,term,fach,topic,plain,fav,updated}], limit }   (ohne den langen Inhalt)
      //   GET  /api/glossar/item?id=   → { id, term, fach, topic, body, fav, updated }
      //   POST /api/glossar/save   { id, term, fach, topic, body, plain, fav? }
      //   POST /api/glossar/fav    { id, fav }
      //   POST /api/glossar/delete { id }
      if (path.startsWith("/api/glossar") && (GET || POST)) {
        if (!featureOn(cfg, user, "glossary")) return off();
        const okG = v => /^g[a-z0-9]{5,30}$/.test(String(v || ""));
        const FACH_OK = ["mathe", "physik", "chemie", "biologie", "sonstiges"];
        if (GET && path === "/api/glossar") {
          const rs = await env.DB.prepare("SELECT gid, term, fach, topic, plain, fav, updated FROM glossary WHERE user_id = ? ORDER BY term COLLATE NOCASE LIMIT 2000").bind(user.id).all();
          return json({ limit: cfg.limits.glossary, items: rs.results.map(r => ({ id: r.gid, term: r.term, fach: r.fach, topic: r.topic || "", plain: r.plain || "", fav: !!r.fav, updated: r.updated })) });
        }
        if (GET && path === "/api/glossar/item") {
          const id = url.searchParams.get("id") || "";
          const r = okG(id) ? await env.DB.prepare("SELECT gid, term, fach, topic, body, fav, updated FROM glossary WHERE user_id = ? AND gid = ?").bind(user.id, id).first() : null;
          return r ? json({ id: r.gid, term: r.term, fach: r.fach, topic: r.topic || "", body: r.body, fav: !!r.fav, updated: r.updated }) : json({ error: "Eintrag nicht gefunden." }, 404);
        }
        if (POST && path === "/api/glossar/save") {
          if (limited("glsave" + user.id, 120)) return json({ error: "Zu viele Anfragen. Bitte warte kurz." }, 429);
          const id = String(body.id || ""), term = str(body.term, 80).trim(), topic = str(body.topic, 60).trim(), fach = FACH_OK.includes(body.fach) ? body.fach : "sonstiges";
          const text = String(body.body == null ? "" : body.body), plain = str(body.plain, 2500).replace(/\s+/g, " ").trim();
          if (!okG(id)) return json({ error: "Ungültige Anfrage." }, 400);
          if (!term) return json({ error: "Bitte gib einen Begriff ein." }, 400);
          if (text.length > 1400000) return json({ error: "Dieser Eintrag ist zu groß (zu viele oder zu große Bilder). Bitte verkleinere ihn." }, 413);
          const have = await env.DB.prepare("SELECT created FROM glossary WHERE user_id = ? AND gid = ?").bind(user.id, id).first(), now = Date.now();
          if (!have) {
            const c = await env.DB.prepare("SELECT COUNT(*) AS n FROM glossary WHERE user_id = ?").bind(user.id).first();
            if (c && c.n >= cfg.limits.glossary) return json({ error: `Du kannst höchstens ${cfg.limits.glossary} Begriffe speichern.` }, 400);
          }
          await env.DB.prepare("INSERT INTO glossary(user_id, gid, term, fach, topic, plain, body, fav, created, updated) VALUES(?,?,?,?,?,?,?,?,?,?) ON CONFLICT(user_id, gid) DO UPDATE SET term = excluded.term, fach = excluded.fach, topic = excluded.topic, plain = excluded.plain, body = excluded.body, fav = excluded.fav, updated = excluded.updated")
            .bind(user.id, id, term, fach, topic, plain, text, body.fav === true ? 1 : 0, have ? have.created : now, now).run();
          return json({ ok: true, updated: now });
        }
        if (POST && path === "/api/glossar/fav") {
          const id = String(body.id || "");
          if (!okG(id)) return json({ error: "Ungültige Anfrage." }, 400);
          await env.DB.prepare("UPDATE glossary SET fav = ? WHERE user_id = ? AND gid = ?").bind(body.fav === true ? 1 : 0, user.id, id).run();
          return json({ ok: true });
        }
        if (POST && path === "/api/glossar/delete") {
          const id = String(body.id || "");
          if (!okG(id)) return json({ error: "Ungültige Anfrage." }, 400);
          await env.DB.prepare("DELETE FROM glossary WHERE user_id = ? AND gid = ?").bind(user.id, id).run();
          return json({ ok: true });
        }
        return json({ error: "Nicht gefunden." }, 404);
      }
      // Meine Kurse (Plus/Pro): Uploads, Kurs-Erstellung und Stimmen
      if (POST && (path === "/api/upload-url" || path === "/api/kurs" || path === "/api/karten" || path === "/api/tts")) {
        if (!featureOn(cfg, user, "practice")) return off();
        // Plus: Kurse aus Regelheft-Themen, KI-Karten, Podcast – aber keine eigenen Dateien. Pro: eigene Dateien, höchstens KURS_MAX_FILES pro Kurs.
        const tier = !billingOn(env, cfg) || user.admin ? { pro: true } : await proState(env, user.id);
        const kursPro = !!tier.pro, kursPlus = !kursPro && !!tier.plus;
        if (!kursPro && !kursPlus) return json({ error: "Meine Kurse gibt es mit Plus oder Pro.", code: "pro_required" }, 402);
        if (path === "/api/upload-url" && !kursPro) return json({ error: "Eigene Lerndateien hochladen gibt es nur mit Pro.", code: "pro_required" }, 402);
        if (!env.GEMINI_API_KEY) return json({ error: "Für Kurse fehlt im Worker das Secret GEMINI_API_KEY." }, 503);

        if (path === "/api/upload-url") {
          if (!user.admin && limited("up" + user.id, 60)) return json({ error: "Zu viele Uploads. Bitte warte ein paar Minuten." }, 429);
          const res = await startUpload(env, body.name, Number(body.size), origin || siteUrl(env));
          return res.error ? json({ error: res.error }, res.status || 400) : json(res);
        }

        if (path === "/api/kurs") {
          if (!user.admin && limited("kurs" + user.id, 8)) return json({ error: "Du hast gerade viele Kurse erstellt. Bitte warte ein paar Minuten." }, 429);
          const topic = str(body.topic, 120).trim(), notes = str(body.notes, 20000).trim(), fachName = (FAECHER[body.fach] || FAECHER.mathe).FACH;
          const rules = (Array.isArray(body.rules) ? body.rules : []).slice(0, 25).map(r => `## ${str(r.title, 120)} (${str(r.category, 60)})\n${str(r.text, 1200)}`).join("\n\n");
          if (Array.isArray(body.files) && body.files.length && !kursPro) return json({ error: "Eigene Lerndateien hochladen gibt es nur mit Pro.", code: "pro_required" }, 402);
          if (Array.isArray(body.files) && body.files.length > KURS_MAX_FILES) return json({ error: `Höchstens ${KURS_MAX_FILES} Dateien pro Kurs.` }, 400);
          const files = (Array.isArray(body.files) ? body.files : []).slice(0, KURS_MAX_FILES)
            .filter(f => f && /^files\/[\w-]+$/.test(f.name || "")).map(f => ({ name: f.name, mimeType: str(f.mimeType, 60), label: str(f.label, 200) || "Datei" }));
          if (!topic && !files.length && !notes) return json({ error: "Wähle ein Thema oder lade Unterlagen hoch." }, 400);
          const gate = await tokGate(env, cfg, user, tier, cfg.billing.costs.kurs);
          if (gate.fail) return json(gate.fail, 402);
          return slowJson(cors, async () => {
            try {
              const ready = await waitFiles(env, files), parts = [];
              if (topic) parts.push({ text: "Thema: " + topic });
              if (rules) parts.push({ text: "Regeln aus dem Regelheft:\n" + rules });
              for (const f of ready) { parts.push({ text: (f.mimeType.startsWith("image/") ? "Bild: " : "Datei: ") + f.label }); parts.push({ fileData: { fileUri: f.uri, mimeType: f.mimeType } }); }
              if (notes) parts.push({ text: "Eigene Notizen:\n" + notes });
              parts.push({ text: "Erstelle jetzt den Kurs aus diesen Unterlagen." });
              const hosts = pickHosts();
              const out = cleanKurs(await geminiKurs(env, kursSystem(fachName, hosts), parts), topic || "Mein Kurs", hosts);
              out.tokens = await gate.spend("kurs");
              return out;
            } finally { await dropFiles(env, files); }   // hochgeladene Dateien bei Google gleich wieder löschen
          }, env);
        }

        if (path === "/api/karten") {
          if (!user.admin && limited("karten" + user.id, 20)) return json({ error: "Du hast gerade viele Karten erstellt. Bitte warte ein paar Minuten." }, 429);
          const n = Math.min(20, Math.max(3, parseInt(body.count, 10) || 10)), art = ["aufgaben", "begriffe"].includes(body.art) ? body.art : "gemischt";
          const fachName = (FAECHER[body.fach] || FAECHER.mathe).FACH, focus = str(body.focus, 200).trim();
          const rules = (Array.isArray(body.rules) ? body.rules : []).slice(0, 40).map(r => "- " + str(r.title, 120) + ": " + str(r.text, 600)).join("\n");
          const cards = (Array.isArray(body.cards) ? body.cards : []).slice(0, 150).map(c => "- " + str(c.front, 200) + " → " + str(c.back, 200)).join("\n");
          const text = "Kurs: " + str(body.title, 120) + "\n\nZusammenfassung:\n" + str(body.summary, 3000) + (rules ? "\n\nRegeln:\n" + rules : "") +
            (cards ? "\n\nSchon vorhandene Karten (nicht wiederholen):\n" + cards : "") + (focus ? "\n\nSchwerpunkt der neuen Karten: " + focus : "");
          const gate = await tokGate(env, cfg, user, tier, cfg.billing.costs.karten);
          if (gate.fail) return json(gate.fail, 402);
          return slowJson(cors, async () => {
            const j = await geminiKurs(env, kartenSystem(fachName, n, art), [{ text }], { schema: KARTEN_SCHEMA, tokens: 8000, timeout: 60000, check: j => Array.isArray(j.flashcards) && j.flashcards.length > 0 });
            const tk = await gate.spend("karten");
            return { tokens: tk, flashcards: j.flashcards.filter(c => c && c.front && c.back).slice(0, n).map(c => ({ front: str(c.front, 300), back: str(c.back, 600), rule: str(c.rule, 120) })) };
          }, env);
        }

        if (!user.admin && limited("tts" + user.id, 40)) return json({ error: "Zu viele Aufnahmen. Bitte warte ein paar Minuten." }, 429);
        const hosts = cleanHosts(body.hosts);
        const lines = (Array.isArray(body.lines) ? body.lines : []).filter(l => hosts.some(h => h.name === (l && l.speaker)) && String(l.text || "").trim())
          .slice(0, 40).map(l => ({ speaker: l.speaker, text: str(l.text, 800).trim() }));
        if (!lines.length || lines.reduce((n, l) => n + l.text.length, 0) > 6000) return json({ error: "Ungültige Anfrage." }, 400);
        const gate = await tokGate(env, cfg, user, tier, cfg.billing.costs.tts);
        if (gate.fail) return json(gate.fail, 402);
        try {
          const r = await geminiSpeak(env, lines, body.calm === true, hosts);
          await gate.spend("tts");
          return new Response(r.body, { headers: { ...cors, "Content-Type": "application/json", "Cache-Control": "no-store" } });
        } catch (e) { return json({ error: e.userMsg + (env.DEBUG === "1" ? " [" + e.message + "]" : "") }, e.status || 502); }
      }
      if (POST && path === "/api/submit") {
        if (!cfg.submit.enabled) return json({ error: "Einreichen ist gerade nicht möglich." }, 403);
        if (!user.admin) {
          const info = await userInfo(env, user);
          if (cfg.auth.requireEmail && cfg.auth.requireVerified && mailReady(env) && !info.emailVerified) return json({ error: "Bitte bestätige zuerst deine E-Mail-Adresse.", code: "verify_required" }, 403);
        }
        if (limited("sub" + user.id, 20)) return json({ error: "Zu viele Anfragen. Bitte warte ein paar Minuten." }, 429);
        const fach = String(body.fach || ""), category = str(body.category, 60).trim(), title = str(body.title, 80).trim(), text = str(body.body, 4000).trim();
        const source = str(body.source, 200).trim(), credit = body.credit ? str(body.credit, 40).trim() : "";
        if (!SUBMIT_FAECHER[fach]) return json({ error: "Bitte wähle ein Fach." }, 400);
        if (category.length < 2) return json({ error: "Bitte wähle oder nenne ein Thema." }, 400);
        if (title.length < 3) return json({ error: "Der Titel ist zu kurz." }, 400);
        if (text.length < 20) return json({ error: "Der Inhalt ist zu kurz (mindestens 20 Zeichen)." }, 400);
        if (body.rights !== true || body.license !== true) return json({ error: "Bitte bestätige die beiden Hinweise zu Rechten und Veröffentlichung." }, 400);
        const day0 = Date.now() - 864e5;
        const n = (await env.DB.prepare("SELECT COUNT(*) AS n FROM submissions WHERE user_id = ? AND created_at > ?").bind(user.id, day0).first()).n;
        if (n >= 5) return json({ error: "Du hast heute schon 5 Einträge eingereicht. Morgen geht es weiter." }, 429);
        const open = (await env.DB.prepare("SELECT COUNT(*) AS n FROM submissions WHERE user_id = ? AND status = 'pending'").bind(user.id).first()).n;
        if (open >= 10) return json({ error: "Du hast schon 10 Einträge in Prüfung. Bitte warte, bis einige bearbeitet sind." }, 429);
        const r = await env.DB.prepare("INSERT INTO submissions(user_id, username, fach, category, title, body, source, credit, status, created_at) VALUES(?,?,?,?,?,?,?,?, 'pending', ?)").bind(user.id, user.username, fach, category, title, text, source, credit, Date.now()).run();
        return json({ ok: true, id: r.meta && r.meta.last_row_id });
      }
      if (GET && path === "/api/submit/mine") {
        const rows = (await env.DB.prepare("SELECT id, fach, category, title, status, note, created_at FROM submissions WHERE user_id = ? ORDER BY id DESC LIMIT 50").bind(user.id).all()).results || [];
        return json({ items: rows });
      }
      if (POST && path === "/api/submit/delete") {   // eigene Einreichung zurückziehen (auch nach Freigabe: dann verschwindet sie wieder)
        const id = Math.floor(+body.id);
        if (!(id > 0)) return json({ error: "Ungültig." }, 400);
        await env.DB.prepare("DELETE FROM submissions WHERE id = ? AND user_id = ?").bind(id, user.id).run();
        return json({ ok: true });
      }
      if (GET && path === "/api/advent/state") {
        if (!cfg.advent.enabled) return json({ enabled: false });
        const rows = (await env.DB.prepare("SELECT day, prize FROM advent_claims WHERE user_id = ?").bind(user.id).all()).results || [];
        const seen = ((await env.DB.prepare("SELECT day FROM advent_open WHERE user_id = ?").bind(user.id).all()).results || []).map(r => r.day);
        const st = await proState(env, user.id);
        return json({ enabled: true, max: adventMax(env, user), opened: seen, claims: rows.map(r => ({ day: r.day, id: r.prize, label: advLabel(r.prize) })),
          tokens: billingOn(env, cfg) && !user.admin ? tokOut(await tokState(env, user, cfg, st)) : null });
      }
      if (POST && path === "/api/advent/seen") {   // geöffnetes Türchen im Konto merken (der Fortschritt gehört zum Konto, nicht zum Browser)
        if (!cfg.advent.enabled) return json({ ok: false });
        if (limited("advs" + user.id, 120)) return json({ error: "Zu viele Anfragen." }, 429);
        const days = (Array.isArray(body.days) ? body.days : [body.day]).map(d => Math.floor(+d)).filter(d => d >= 1 && d <= 24 && d <= adventMax(env, user)).slice(0, 24);
        for (const d of days) await env.DB.prepare("INSERT OR IGNORE INTO advent_open(user_id, day, ts) VALUES(?,?,?)").bind(user.id, d, Date.now()).run();
        return json({ ok: true, saved: days.length });
      }
      if (POST && path === "/api/advent/open") {
        if (!cfg.advent.enabled) return json({ error: "Der Adventskalender ist gerade nicht aktiv." }, 403);
        if (limited("adv" + user.id, 40)) return json({ error: "Zu viele Versuche. Bitte warte ein paar Minuten." }, 429);
        const day = Math.floor(+body.day);
        if (!(day >= 1 && day <= 24)) return json({ error: "Ungültiges Türchen." }, 400);
        if (day > adventMax(env, user)) return json({ error: "Dieses Türchen öffnet sich erst am " + day + ". Dezember.", code: "early" }, 403);
        const done = await env.DB.prepare("SELECT prize FROM advent_claims WHERE user_id = ? AND day = ?").bind(user.id, day).first();
        if (done) return json({ correct: true, already: true, prize: { id: done.prize, label: advLabel(done.prize) } });
        const given = advNum(body.answer);
        if (!ADVENT_ANS[day].some(a => Math.abs(a - given) < 1e-9)) return json({ correct: false });
        const prize = advDraw(day);
        const ins = await env.DB.prepare("INSERT OR IGNORE INTO advent_claims(user_id, day, prize, ts) VALUES(?,?,?,?)").bind(user.id, day, prize.id, Date.now()).run();
        if (!(ins.meta && ins.meta.changes)) {   // parallel schon gezogen
          const c = await env.DB.prepare("SELECT prize FROM advent_claims WHERE user_id = ? AND day = ?").bind(user.id, day).first();
          return json({ correct: true, already: true, prize: { id: c ? c.prize : prize.id, label: advLabel(c ? c.prize : prize.id) } });
        }
        const got = await adventApply(env, cfg, user, prize);
        const st2 = await proState(env, user.id);
        return json({ correct: true, prize: got, tokens: billingOn(env, cfg) && !user.admin ? tokOut(await tokState(env, user, cfg, st2)) : null });
      }
      if (POST && path === "/api/ai") {
        if (!user.admin && (!featureOn(cfg, user, "ai") || cfg.maintenance.enabled))
          return json({ error: cfg.maintenance.enabled ? cfg.maintenance.message : "Die KI-Aufgabenhilfe ist gerade deaktiviert." }, 503);
        return handleAI(env, user, body, json, cfg);
      }
      if (GET && path === "/api/chats") {
        const rs = await env.DB.prepare("SELECT id, title, updated_at FROM chats WHERE user_id = ? ORDER BY updated_at DESC LIMIT 100").bind(user.id).all();
        return json({ chats: rs.results.map(r => ({ cid: r.id.slice(String(user.id).length + 1), title: r.title, updated_at: r.updated_at })) });
      }
      if (GET && path === "/api/chat") {
        const cid = url.searchParams.get("id") || "";
        const c = /^[A-Za-z0-9_-]{4,40}$/.test(cid) ? await env.DB.prepare("SELECT * FROM chats WHERE id = ? AND user_id = ?").bind(user.id + "-" + cid, user.id).first() : null;
        if (!c) return json({ error: "Chat nicht gefunden." }, 404);
        return json({ title: c.title, model: c.model, thumb: c.thumb, updated_at: c.updated_at, messages: JSON.parse(c.messages || "[]"), rule_ids: JSON.parse(c.rule_ids || "[]") });
      }
      if (POST && path === "/api/chat/delete") {
        if (typeof body.chatId === "string" && /^[A-Za-z0-9_-]{4,40}$/.test(body.chatId))
          await env.DB.prepare("DELETE FROM chats WHERE id = ? AND user_id = ?").bind(user.id + "-" + body.chatId, user.id).run();
        return json({ ok: true });
      }

      if (path.startsWith("/api/admin")) {
        if (!user.admin) return json({ error: "Nur für den Admin." }, 403);
        const db = env.DB;
        const ownerOnly = () => user.owner ? null : json({ error: "Nur für den Besitzer." }, 403);
        if (GET && path === "/api/admin/settings") {
          const no = ownerOnly(); if (no) return no;
          const n = async q => (await env.DB.prepare(q).first()).n;
          return json({ settings: cfg, keys: { scher: !!env.SCHER_API_KEY, gemini: !!env.GEMINI_API_KEY, groq: !!env.GROQ_API_KEY },
            system: { stripe: { ready: billingReady(env), secret: !!env.STRIPE_SECRET_KEY, webhook: !!env.STRIPE_WEBHOOK_SECRET, priceMonth: !!(env.STRIPE_PRO_PRICE_MONTH || env.STRIPE_PRICE_MONTH), priceYear: !!(env.STRIPE_PRO_PRICE_YEAR || env.STRIPE_PRICE_YEAR), plusMonth: !!env.STRIPE_PLUS_PRICE_MONTH, plusYear: !!env.STRIPE_PLUS_PRICE_YEAR, siteUrl: !!siteUrl(env) },
              mail: { ready: mailReady(env), provider: env.RESEND_API_KEY ? "Resend" : env.BREVO_API_KEY ? "Brevo" : null, from: !!env.MAIL_FROM },
              google: { ready: googleReady(env), id: !!env.GOOGLE_CLIENT_ID, secret: !!env.GOOGLE_CLIENT_SECRET } },
            priceErrors: env.STRIPE_SECRET_KEY ? await priceErrors(env) : {},
            stats: { proActive: await n("SELECT COUNT(*) AS n FROM subs WHERE (status IN ('active','trialing','past_due') AND period_end > " + Date.now() + ") OR grant_until > " + Date.now()),
              verified: await n("SELECT COUNT(*) AS n FROM emails WHERE verified = 1"), users: await n("SELECT COUNT(*) AS n FROM users") } });
        }
        if (POST && path === "/api/admin/pro") {   // Plus oder Pro schenken / entziehen
          const name = String(body.username || "").trim();
          const t = await env.DB.prepare("SELECT id FROM users WHERE username = ? COLLATE NOCASE").bind(name).first();
          if (!t) return json({ error: "Diesen Benutzer gibt es nicht." }, 404);
          const plan = body.plan === "plus" ? "plus" : "pro";
          const days = Math.min(3650, Math.max(0, Math.floor(+body.days || 0)));
          const until = body.revoke === true || !days ? 0 : Date.now() + days * 864e5;
          await env.DB.prepare("INSERT INTO subs(user_id, grant_until, grant_plan, updated_at) VALUES(?,?,?,?) ON CONFLICT(user_id) DO UPDATE SET grant_until = excluded.grant_until, grant_plan = excluded.grant_plan, updated_at = excluded.updated_at").bind(t.id, until || null, until ? plan : null, Date.now()).run();
          return json({ ok: true, until: until || null, plan: until ? plan : null });
        }
        if (GET && path === "/api/admin/submissions") {   // ?s=pending|approved|rejected
          const s = ["pending", "approved", "rejected"].includes(url.searchParams.get("s")) ? url.searchParams.get("s") : "pending";
          const rows = (await env.DB.prepare("SELECT id, user_id, username, fach, category, title, body, source, credit, status, note, created_at FROM submissions WHERE status = ? ORDER BY id DESC LIMIT 100").bind(s).all()).results || [];
          const cnt = (await env.DB.prepare("SELECT COUNT(*) AS n FROM submissions WHERE status = 'pending'").first()).n;
          return json({ items: rows, pending: cnt });
        }
        if (POST && path === "/api/admin/submission") {   // freigeben (optional mit Korrekturen), ablehnen oder löschen
          const id = Math.floor(+body.id);
          const row = await env.DB.prepare("SELECT id FROM submissions WHERE id = ?").bind(id).first();
          if (!row) return json({ error: "Eintrag nicht gefunden." }, 404);
          if (body.action === "delete") { await env.DB.prepare("DELETE FROM submissions WHERE id = ?").bind(id).run(); return json({ ok: true }); }
          const status = body.action === "approve" ? "approved" : body.action === "reject" ? "rejected" : "";
          if (!status) return json({ error: "Unbekannte Aktion." }, 400);
          const title = str(body.title, 80).trim(), category = str(body.category, 60).trim(), text = str(body.body, 4000).trim(), credit = str(body.credit, 40).trim();
          if (status === "approved" && (title.length < 3 || category.length < 2 || text.length < 20)) return json({ error: "Titel, Thema und Inhalt dürfen nicht leer sein." }, 400);
          await env.DB.prepare("UPDATE submissions SET status = ?, note = ?, title = CASE WHEN ? != '' THEN ? ELSE title END, category = CASE WHEN ? != '' THEN ? ELSE category END, body = CASE WHEN ? != '' THEN ? ELSE body END, credit = ?, decided_at = ? WHERE id = ?").bind(status, str(body.note, 300).trim(), title, title, category, category, text, text, credit, Date.now(), id).run();
          return json({ ok: true });
        }
        if (POST && path === "/api/admin/tokens") {   // Token schenken (oder mit negativer Zahl abziehen)
          const name = String(body.username || "").trim();
          const t = await env.DB.prepare("SELECT id, username FROM users WHERE username = ? COLLATE NOCASE").bind(name).first();
          if (!t) return json({ error: "Diesen Benutzer gibt es nicht." }, 404);
          const n = Math.max(-100000, Math.min(100000, Math.floor(+body.amount || 0)));
          if (!n) return json({ error: "Bitte eine Anzahl ungleich 0 angeben." }, 400);
          const st = await proState(env, t.id), ts = await tokAdd(env, { id: t.id, username: t.username }, cfg, st, n, "admin");
          return json({ ok: true, tokens: tokOut(ts) });
        }
        if (GET && path === "/api/admin/users") {   // Nutzerliste mit Tarif; ?q= Suche, ?f= all|pro|plus|free|banned|unverified|staff
          const q = String(url.searchParams.get("q") || "").trim().slice(0, 30).replace(/[%_]/g, ""), f = String(url.searchParams.get("f") || "all");
          const rs = await env.DB.prepare("SELECT u.id, u.username, u.created_at, e.email, e.verified, ua.banned, (SELECT MAX(created_at) FROM sessions s WHERE s.user_id = u.id) AS last_login FROM users u LEFT JOIN emails e ON e.user_id = u.id LEFT JOIN user_admin ua ON ua.user_id = u.id " + (q ? "WHERE (u.username LIKE ? OR e.email LIKE ?) " : "") + "ORDER BY u.id DESC LIMIT 300").bind(...(q ? ["%" + q + "%", "%" + q + "%"] : [])).all();
          let users = [];
          for (const r of rs.results) {
            if (f === "banned" && !r.banned) continue;
            if (f === "unverified" && r.verified) continue;
            const st = await proState(env, r.id), rl = await roleOf(env, r.username), tier = st.pro ? "pro" : st.plus ? "plus" : "free";
            if (["pro", "plus", "free"].includes(f) && tier !== f) continue;
            if (f === "staff" && !(rl.admin)) continue;
            users.push({ username: r.username, email: r.email || null, verified: !!r.verified, created_at: r.created_at, last_login: r.last_login || null, banned: !!r.banned, tier, grant: st.grant, until: st.until, cancelAtEnd: st.cancelAtEnd, staff: rl.admin && !rl.owner, owner: rl.owner });
            if (users.length >= 60) break;
          }
          return json({ users });
        }
        // ---- Einzelner Nutzer: Details und Verwaltung ----
        const findUser = async name => env.DB.prepare("SELECT id, username FROM users WHERE username = ? COLLATE NOCASE").bind(String(name || "").trim()).first();
        const guard = async t => {   // Besitzer ist tabu; Team-Mitglieder darf nur der Besitzer anfassen
          const rl = await roleOf(env, t.username);
          if (rl.owner) return json({ error: "Der Besitzer kann nicht verwaltet werden." }, 400);
          if (rl.admin && !user.owner) return json({ error: "Team-Mitglieder kann nur der Besitzer verwalten." }, 403);
          return null;
        };
        if (GET && path === "/api/admin/user") {
          const t = await findUser(url.searchParams.get("name"));
          if (!t) return json({ error: "Diesen Benutzer gibt es nicht." }, 404);
          const n = async (sql, ...b) => (await env.DB.prepare(sql).bind(...b).first()).n;
          const e = await env.DB.prepare("SELECT email, verified FROM emails WHERE user_id = ?").bind(t.id).first();
          const cr = await env.DB.prepare("SELECT created_at FROM users WHERE id = ?").bind(t.id).first();
          const st = await proState(env, t.id), rl = await roleOf(env, t.username), fl = await userFlags(env, t.id);
          const last = await env.DB.prepare("SELECT MAX(created_at) AS t FROM sessions WHERE user_id = ?").bind(t.id).first();
          const g = await env.DB.prepare("SELECT 1 AS x FROM google_links WHERE user_id = ?").bind(t.id).first();
          let kurse = 0; try { kurse = await n("SELECT COUNT(*) AS n FROM kurse_sync WHERE user_id = ? AND deleted = 0", t.id); } catch (e2) {}
          return json({ username: t.username, created_at: cr && cr.created_at, email: e ? e.email : null, verified: !!(e && e.verified), google: !!g, last_login: last && last.t, sessions: await n("SELECT COUNT(*) AS n FROM sessions WHERE user_id = ? AND expires_at > ?", t.id, Date.now()),
            chats: await n("SELECT COUNT(*) AS n FROM chats WHERE user_id = ?", t.id), kurse, aiToday: await n("SELECT COUNT(*) AS n FROM ai_chats WHERE user_id = ? AND day = ?", t.id, berlinDay()),
            tier: st.pro ? "pro" : st.plus ? "plus" : "free", plan: st.plan, status: st.status, until: st.until, grant: st.grant, grantPlan: st.grantPlan, cancelAtEnd: st.cancelAtEnd, hasSub: st.hasSub,
            staff: rl.admin && !rl.owner, owner: rl.owner, flags: fl, notifyActive: mailReady(env) && !!(e && e.verified), canDelete: !!user.owner && !rl.owner });
        }
        if (POST && path === "/api/admin/user/update") {
          const t = await findUser(body.username);
          if (!t) return json({ error: "Diesen Benutzer gibt es nicht." }, 404);
          const bad = await guard(t); if (bad) return bad;
          const cur = await userFlags(env, t.id);
          const next = { ...cur };
          if (typeof body.note === "string") next.note = body.note.slice(0, 500);
          if (body.aiLimit === null || body.aiLimit === "") next.aiLimit = null;
          else if (body.aiLimit !== undefined) next.aiLimit = Math.min(1000, Math.max(0, Math.floor(+body.aiLimit) || 0));
          if (body.features && typeof body.features === "object") { next.features = {}; for (const k of FEATURE_KEYS) if (body.features[k] === false) next.features[k] = false; }
          if (typeof body.banned === "boolean") { next.banned = body.banned; next.banReason = body.banned ? String(body.banReason || "").slice(0, 200) : ""; }
          else if (typeof body.banReason === "string" && cur.banned) next.banReason = body.banReason.slice(0, 200);
          await env.DB.prepare("INSERT INTO user_admin(user_id, note, banned, ban_reason, ai_limit, features, updated) VALUES(?,?,?,?,?,?,?) ON CONFLICT(user_id) DO UPDATE SET note = excluded.note, banned = excluded.banned, ban_reason = excluded.ban_reason, ai_limit = excluded.ai_limit, features = excluded.features, updated = excluded.updated")
            .bind(t.id, next.note || null, next.banned ? 1 : 0, next.banReason || null, next.aiLimit, JSON.stringify(next.features || {}), Date.now()).run();
          if (next.banned) await env.DB.prepare("DELETE FROM sessions WHERE user_id = ?").bind(t.id).run();   // gesperrte Konten werden überall abgemeldet
          let mailed = false;
          if (body.notify !== false && next.banned !== cur.banned) {
            mailed = next.banned
              ? await notifyUser(env, cfg, "ban", t.id, "Dein Regelheft-Konto wurde gesperrt", ["dein Konto wurde vorübergehend gesperrt." + (next.banReason ? " Grund: " + next.banReason : ""), "Wenn du das für einen Fehler hältst, antworte bitte auf diese Nachricht oder melde dich beim Betreiber."])
              : await notifyUser(env, cfg, "unban", t.id, "Dein Regelheft-Konto ist wieder freigeschaltet", ["deine Sperre wurde aufgehoben, du kannst das Regelheft wieder ganz normal nutzen."]);
          }
          return json({ ok: true, flags: next, mailed });
        }
        if (POST && path === "/api/admin/user/mail") {   // eigene Nachricht an einen Nutzer
          const t = await findUser(body.username);
          if (!t) return json({ error: "Diesen Benutzer gibt es nicht." }, 404);
          if (!mailReady(env)) return json({ error: "Der E-Mail-Versand ist nicht eingerichtet." }, 503);
          if (limited("umail" + user.id, 30)) return json({ error: "Zu viele Mails. Bitte warte ein paar Minuten." }, 429);
          const subject = String(body.subject || "").trim().slice(0, 120), text = String(body.text || "").trim().slice(0, 3000);
          if (!subject || !text) return json({ error: "Bitte gib Betreff und Text ein." }, 400);
          const e = await env.DB.prepare("SELECT email FROM emails WHERE user_id = ?").bind(t.id).first();
          if (!e) return json({ error: "Dieser Nutzer hat keine E-Mail-Adresse hinterlegt." }, 400);
          try { await sendMail(env, e.email, subject, `Hallo ${t.username},\n\n${text}\n\nRegelheft`, mailHtml(escH(subject), `<p>Hallo ${escH(t.username)},</p>` + text.split(/\n{2,}/).map(p => `<p>${escH(p).replace(/\n/g, "<br>")}</p>`).join(""))); }
          catch (err) { return json({ error: "Die E-Mail konnte nicht gesendet werden." + (env.DEBUG === "1" ? " [" + err.message + "]" : "") }, 502); }
          return json({ ok: true });
        }
        if (POST && path === "/api/admin/user/logout") {   // überall abmelden
          const t = await findUser(body.username);
          if (!t) return json({ error: "Diesen Benutzer gibt es nicht." }, 404);
          const bad = await guard(t); if (bad) return bad;
          await env.DB.prepare("DELETE FROM sessions WHERE user_id = ?").bind(t.id).run();
          return json({ ok: true });
        }
        if (POST && path === "/api/admin/user/email") {   // E-Mail-Adresse setzen/ändern und als bestätigt markieren
          const t = await findUser(body.username);
          if (!t) return json({ error: "Diesen Benutzer gibt es nicht." }, 404);
          const bad = await guard(t); if (bad) return bad;
          const email = String(body.email || "").trim().toLowerCase();
          if (!EMAIL_RE.test(email) || email.length > 120) return json({ error: "Bitte gib eine gültige E-Mail-Adresse ein." }, 400);
          if (await env.DB.prepare("SELECT user_id FROM emails WHERE email = ? AND verified = 1 AND user_id != ?").bind(email, t.id).first()) return json({ error: "Diese Adresse gehört schon zu einem anderen Konto." }, 409);
          await env.DB.prepare("INSERT INTO emails(user_id, email, verified, created_at) VALUES(?,?,?,?) ON CONFLICT(user_id) DO UPDATE SET email = excluded.email, verified = excluded.verified, code_hash = NULL").bind(t.id, email, body.verified === false ? 0 : 1, Date.now()).run();
          return json({ ok: true });
        }
        if (POST && path === "/api/admin/user/rename") {   // Benutzernamen ändern
          const t = await findUser(body.username);
          if (!t) return json({ error: "Diesen Benutzer gibt es nicht." }, 404);
          const bad = await guard(t); if (bad) return bad;
          if ((await roleOf(env, t.username)).admin) return json({ error: "Team-Mitglieder lassen sich nicht umbenennen. Nimm sie erst aus dem Team." }, 400);
          const nn = String(body.newName || "").trim();
          if (!/^[A-Za-z0-9_.-]{3,20}$/.test(nn)) return json({ error: "Benutzername: 3–20 Zeichen (Buchstaben, Zahlen, _ . -)." }, 400);
          if (isAdmin(env, nn)) return json({ error: "Dieser Name ist reserviert." }, 400);
          if (await env.DB.prepare("SELECT id FROM users WHERE username = ? COLLATE NOCASE AND id != ?").bind(nn, t.id).first()) return json({ error: "Dieser Benutzername ist schon vergeben." }, 409);
          await env.DB.prepare("UPDATE users SET username = ? WHERE id = ?").bind(nn, t.id).run();
          return json({ ok: true, username: nn });
        }
        if (POST && path === "/api/admin/user/password") {   // neues Passwort setzen (meldet überall ab)
          const t = await findUser(body.username);
          if (!t) return json({ error: "Diesen Benutzer gibt es nicht." }, 404);
          const bad = await guard(t); if (bad) return bad;
          const pw = String(body.password || "");
          if (pw.length < 8 || pw.length > 100) return json({ error: "Das Passwort braucht mindestens 8 Zeichen." }, 400);
          const salt = rand(16);
          await env.DB.prepare("UPDATE users SET salt = ?, pw_hash = ? WHERE id = ?").bind(salt, await hashPw(pw, salt), t.id).run();
          await env.DB.prepare("DELETE FROM sessions WHERE user_id = ?").bind(t.id).run();
          return json({ ok: true });
        }
        if (POST && path === "/api/admin/user/delete") {   // Konto löschen (nur Besitzer)
          const no = ownerOnly(); if (no) return no;
          const t = await findUser(body.username);
          if (!t) return json({ error: "Diesen Benutzer gibt es nicht." }, 404);
          if (isAdmin(env, t.username)) return json({ error: "Der Besitzer kann nicht gelöscht werden." }, 400);
          if (String(body.confirm || "").toLowerCase() !== t.username.toLowerCase()) return json({ error: "Bitte gib zur Bestätigung den Benutzernamen ein." }, 400);
          await notifyUser(env, cfg, "deleted", t.id, "Dein Regelheft-Konto wurde gelöscht", ["dein Konto und alle zugehörigen Daten wurden vom Betreiber gelöscht. Ein laufendes Abo wurde beendet."]);
          await wipeUser(env, t.id);
          if ((cfg.staff || []).some(n => n.toLowerCase() === t.username.toLowerCase())) await saveSettings(env, { ...cfg, staff: cfg.staff.filter(n => n.toLowerCase() !== t.username.toLowerCase()) });
          return json({ ok: true });
        }
        if (POST && path === "/api/admin/mail/broadcast") {   // Rundmail in Paketen (nur Besitzer); count=true zählt nur die Empfänger
          const no = ownerOnly(); if (no) return no;
          if (!mailReady(env)) return json({ error: "Der E-Mail-Versand ist nicht eingerichtet." }, 503);
          const now = Date.now(), aud = ["all", "pro", "plus", "free"].includes(body.audience) ? body.audience : "all";
          const proC = "COALESCE(((s.status IN ('active','trialing','past_due') AND s.period_end > ? AND (s.plan IS NULL OR s.plan NOT LIKE 'plus%')) OR (s.grant_until > ? AND COALESCE(s.grant_plan,'pro') != 'plus')), 0)";
          const plusC = "COALESCE(((s.status IN ('active','trialing','past_due') AND s.period_end > ? AND s.plan LIKE 'plus%') OR (s.grant_until > ? AND s.grant_plan = 'plus')), 0)";
          const where = aud === "pro" ? proC : aud === "plus" ? "NOT " + proC + " AND " + plusC : aud === "free" ? "NOT " + proC + " AND NOT " + plusC : "1=1";
          const nb = (aud === "plus" || aud === "free") ? 4 : aud === "pro" ? 2 : 0;
          const base = " FROM emails e JOIN users u ON u.id = e.user_id LEFT JOIN subs s ON s.user_id = e.user_id LEFT JOIN user_admin ua ON ua.user_id = e.user_id WHERE e.verified = 1 AND COALESCE(ua.banned, 0) = 0 AND (" + where + ")";
          const binds = Array(nb).fill(now);
          const total = (await env.DB.prepare("SELECT COUNT(*) AS n" + base).bind(...binds).first()).n;
          if (body.count === true) return json({ ok: true, total });
          const subject = String(body.subject || "").trim().slice(0, 120), text = String(body.text || "").trim().slice(0, 5000);
          if (!subject || !text) return json({ error: "Bitte gib Betreff und Text ein." }, 400);
          if (limited("bc" + user.id, 60)) return json({ error: "Zu viele Anfragen. Bitte warte ein paar Minuten." }, 429);
          const offset = Math.max(0, Math.floor(+body.offset || 0)), size = 20;
          const rows = (await env.DB.prepare("SELECT e.email, u.username" + base + " ORDER BY u.id LIMIT ? OFFSET ?").bind(...binds, size, offset).all()).results;
          let sent = 0, failed = 0;
          for (const r of rows) {
            try { await sendMail(env, r.email, subject, `Hallo ${r.username},\n\n${text}\n\nRegelheft\n(Du bekommst diese Nachricht, weil du ein Konto im Regelheft hast.)`, mailHtml(escH(subject), `<p>Hallo ${escH(r.username)},</p>` + text.split(/\n{2,}/).map(p => `<p>${escH(p).replace(/\n/g, "<br>")}</p>`).join(""))); sent++; }
            catch (err) { failed++; }
          }
          return json({ ok: true, total, sent, failed, next: offset + rows.length < total ? offset + rows.length : null });
        }
        if (POST && path === "/api/admin/staff") {   // Team-Zugriff aufs Dashboard geben / entziehen (nur Besitzer)
          const no = ownerOnly(); if (no) return no;
          const name = String(body.username || "").trim();
          const t = await env.DB.prepare("SELECT username FROM users WHERE username = ? COLLATE NOCASE").bind(name).first();
          if (!t) return json({ error: "Diesen Benutzer gibt es nicht." }, 404);
          if (isAdmin(env, t.username)) return json({ error: "Das ist der Besitzer." }, 400);
          const rest = (cfg.staff || []).filter(n => n.toLowerCase() !== t.username.toLowerCase());
          const c2 = await saveSettings(env, { ...cfg, staff: body.remove === true ? rest : [...rest, t.username] });
          return json({ ok: true, staff: c2.staff });
        }
        if (POST && path === "/api/admin/settings") {
          const no = ownerOnly(); if (no) return no;
          const clean_ = await saveSettings(env, { ...body.settings, staff: cfg.staff });
          return json({ ok: true, settings: clean_ });
        }
        if (GET && path === "/api/admin/overview") {
          const n = async sql => (await db.prepare(sql).first()).c;
          const all = async sql => (await db.prepare(sql).all()).results;
          return json({
            users: await n("SELECT COUNT(*) c FROM users"), chats: await n("SELECT COUNT(*) c FROM chats"), searches: await n("SELECT COUNT(*) c FROM events WHERE kind='search'"),
            topSearches: await all("SELECT value, COUNT(*) c FROM events WHERE kind='search' GROUP BY value ORDER BY c DESC, MAX(ts) DESC LIMIT 30"),
            topRules: await all("SELECT value, COUNT(*) c FROM events WHERE kind='open' GROUP BY value ORDER BY c DESC LIMIT 15"),
            newUsers: await all("SELECT username, created_at FROM users ORDER BY id DESC LIMIT 15"),
            pro: await n("SELECT COUNT(*) c FROM subs WHERE ((status IN ('active','trialing','past_due') AND period_end > " + Date.now() + ") OR grant_until > " + Date.now() + ")"), staff: user.owner ? cfg.staff : undefined, owner: !!user.owner,
          });
        }
        if (GET && path === "/api/admin/chats") {
          const rs = await db.prepare("SELECT c.id, c.title, c.model, c.updated_at, u.username FROM chats c JOIN users u ON u.id = c.user_id ORDER BY c.updated_at DESC LIMIT 200").all();
          return json({ chats: rs.results });
        }
        if (GET && path === "/api/admin/chat") {
          const c = await db.prepare("SELECT c.*, u.username FROM chats c JOIN users u ON u.id = c.user_id WHERE c.id = ?").bind(url.searchParams.get("id") || "").first();
          if (!c) return json({ error: "Chat nicht gefunden." }, 404);
          return json({ id: c.id, title: c.title, username: c.username, model: c.model, updated_at: c.updated_at, thumb: c.thumb,
            messages: JSON.parse(c.messages || "[]"), rule_ids: JSON.parse(c.rule_ids || "[]") });
        }
      }
      return json({ error: "Nicht gefunden." }, 404);
    } catch (e) {
      await logSys(env, "system", path + ": " + e.message);
      return json({ error: "Serverfehler." + (env.DEBUG === "1" ? " [" + e.message + "]" : "") }, 500);
    }
  },
};
