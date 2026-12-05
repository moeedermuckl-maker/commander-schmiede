import { STAPLES, SYNERGIES, keywordSection, tribalSection, specificSections, BUILDER_FIELDS } from "./rules.js?v=17";

const API = "https://api.scryfall.com";
const $ = (s) => document.querySelector(s);
const state = { card: null, creatureTypes: [], sections: [] };

// ---------- Scryfall-Zugriff ----------
// Alle Anfragen laufen nacheinander durch eine Warteschlange. Eingaben des Nutzers
// (Suche, Kartenansicht) haben Vorrang vor den Trefferzahlen. Bei 429 (zu viele
// Anfragen) oder Netzfehlern wird mit wachsender Pause erneut versucht.
const queue = { high: [], low: [] };
let busy = false, nextAt = 0;
function sf(path, params = {}, { low = false } = {}) {
  return new Promise((resolve, reject) => {
    (low ? queue.low : queue.high).push({ path, params, low, resolve, reject });
    pump();
  });
}
async function pump() {
  if (busy) return;
  busy = true;
  while (queue.high.length || queue.low.length) {
    const job = queue.high.shift() || queue.low.shift();
    if (job.cancelled) { job.reject(Object.assign(new Error("abgebrochen"), { cancelled: true })); continue; }
    try { job.resolve(await request(job)); } catch (e) { job.reject(e); }
  }
  busy = false;
}
async function request(job) {
  const url = new URL(API + job.path);
  Object.entries(job.params).forEach(([k, v]) => url.searchParams.set(k, v));
  for (let attempt = 0; ; attempt++) {
    const wait = nextAt - Date.now();
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    nextAt = Date.now() + (job.low ? 300 : 120);
    let res;
    try { res = await fetch(url, { headers: { Accept: "application/json" } }); }
    catch (e) { res = null; }
    if (!res || res.status === 429 || res.status >= 500) {
      if (attempt >= 3) { const e = new Error(res ? `Scryfall antwortet nicht (${res.status})` : "Keine Verbindung zu Scryfall"); e.status = res?.status || 0; e.temporary = true; throw e; }
      nextAt = Date.now() + 1500 * 2 ** attempt;   // Pause, dann erneut
      continue;
    }
    const data = await res.json();
    if (!res.ok) { const e = new Error(data.details || res.statusText); e.status = res.status; throw e; }
    return data;
  }
}

async function loadCreatureTypes() {
  const cached = localStorage.getItem("creatureTypes");
  if (cached) state.creatureTypes = JSON.parse(cached);
  try {
    const d = await sf("/catalog/creature-types");
    state.creatureTypes = d.data;
    localStorage.setItem("creatureTypes", JSON.stringify(d.data));
  } catch { /* offline: Cache reicht */ }
}

// ---------- Commander-Suche ----------
const input = $("#search");
const list = $("#suggestions");
let timer, activeIdx = -1, results = [];

input.addEventListener("input", () => {
  clearTimeout(timer);
  const q = input.value.trim();
  if (!q && state.card) { clearCommander(false); return; }
  if (q.length < 2) { list.hidden = true; return; }
  timer = setTimeout(() => suggest(q), 300);
});
input.addEventListener("keydown", (e) => {
  if (e.key === "ArrowDown" || e.key === "ArrowUp") {
    if (!results.length) return;
    e.preventDefault();
    activeIdx = (activeIdx + (e.key === "ArrowDown" ? 1 : -1) + results.length) % results.length;
    [...list.children].forEach((li, i) => li.classList.toggle("active", i === activeIdx));
  } else if (e.key === "Enter") {
    e.preventDefault();
    if (activeIdx >= 0 && results[activeIdx]) pick(results[activeIdx]);
    else if (results[0]) pick(results[0]);
    else fuzzy(input.value.trim());
  } else if (e.key === "Escape") list.hidden = true;
});
document.addEventListener("click", (e) => { if (!e.target.closest(".search-wrap")) list.hidden = true; });

async function suggest(q) {
  try {
    const d = await sf("/cards/search", { q: `is:commander name:"${q.replace(/"/g, "")}"`, order: "edhrec", unique: "cards" });
    results = d.data.slice(0, 12);
  } catch { results = []; }
  if (!results.length) {
    // Rückfall: deutscher Kartenname
    try {
      const d = await sf("/cards/search", { q: `is:commander lang:de name:"${q.replace(/"/g, "")}"`, order: "edhrec", unique: "cards" });
      results = d.data.slice(0, 12);
    } catch { /* nichts gefunden */ }
  }
  activeIdx = -1;
  list.innerHTML = results.length ? "" : `<li class="empty">Kein Commander gefunden</li>`;
  for (const c of results) {
    const li = document.createElement("li");
    li.innerHTML = `<img src="${artCrop(c)}" alt="" loading="lazy"><span><b>${esc(c.printed_name && c.lang !== "en" ? `${c.printed_name} (${c.name})` : c.name)}</b><small>${esc(c.lang !== "en" && c.printed_type_line ? c.printed_type_line : c.type_line)}</small></span>${pips(c.color_identity)}`;
    li.onclick = () => pick(c);
    list.appendChild(li);
  }
  list.hidden = false;
}

async function fuzzy(name) {
  if (!name) return;
  try { pick(await sf("/cards/named", { fuzzy: name })); }
  catch (e) { toast("Nicht gefunden: " + name); }
}

async function pick(card) {
  list.hidden = true;
  if (card.lang && card.lang !== "en") {
    localStorage.setItem("cardLang", "de");   // per deutschem Namen gesucht -> deutsch anzeigen
    try { card = await sf("/cards/named", { exact: card.name }); } catch { /* deutsche Daten reichen */ }
  }
  input.value = card.name;
  state.card = card;
  remember(card);
  render();
  history.replaceState(null, "", "#" + encodeURIComponent(card.name));
}

// ---------- Zuletzt verwendet ----------
function remember(card) {
  const recent = JSON.parse(localStorage.getItem("recent") || "[]").filter((r) => r.name !== card.name);
  recent.unshift({ name: card.name, art: artCrop(card) });
  localStorage.setItem("recent", JSON.stringify(recent.slice(0, 8)));
  renderRecent();
}
function renderRecent() {
  const recent = JSON.parse(localStorage.getItem("recent") || "[]");
  const box = $("#recent");
  box.hidden = !recent.length || !!state.card;
  renderExamples(recent);
  box.querySelector("div").innerHTML = "";
  for (const r of recent) {
    const b = document.createElement("span");
    b.className = "chip";
    b.innerHTML = `<button class="chip-main"><img src="${r.art}" alt="">${esc(r.name)}</button><button class="chip-x" title="Aus der Liste entfernen" aria-label="Entfernen">×</button>`;
    b.querySelector(".chip-main").onclick = () => fuzzy(r.name);
    b.querySelector(".chip-x").onclick = () => { saveRecent(recent.filter((x) => x.name !== r.name)); renderRecent(); };
    box.querySelector("div").appendChild(b);
  }
}
// Beispiel-Commander für den leeren Startbildschirm (ohne bereits verwendete).
const EXAMPLES = ["Zilortha, Strength Incarnate", "Halana and Alena, Partners", "Atraxa, Praetors' Voice", "Edgar Markov", "Krenko, Mob Boss", "The Ur-Dragon", "Muldrotha, the Gravetide", "Prosper, Tome-Bound", "Tergrid, God of Fright", "Kaalia of the Vast"];
function renderExamples(recent) {
  const box = $("#examples"), used = new Set(recent.map((r) => r.name));
  const list = EXAMPLES.filter((n) => !used.has(n)).slice(0, recent.length ? 4 : 8);
  box.hidden = !!state.card || !list.length;
  const div = box.querySelector("div");
  div.innerHTML = "";
  for (const n of list) {
    const b = document.createElement("button");
    b.className = "chip example";
    b.textContent = n.split(",")[0];
    b.title = n;
    b.onclick = () => fuzzy(n);
    div.appendChild(b);
  }
}
function saveRecent(r) { localStorage.setItem("recent", JSON.stringify(r)); }
$("#clearRecent").onclick = () => { saveRecent([]); renderRecent(); };

function clearCommander(focus = true) {
  state.card = null;
  counts(document.createDocumentFragment());
  $("#commander").hidden = true; $("#results").innerHTML = ""; $("#custom").hidden = true; $("#builder").hidden = true;
  if (focus) { input.value = ""; input.focus(); }
  list.hidden = true;
  history.replaceState(null, "", location.pathname);
  renderRecent();
}

// ---------- Aufbereitung des Commanders ----------
function oracle(card) {
  return card.oracle_text ?? (card.card_faces || []).map((f) => f.oracle_text || "").join("\n");
}
function ctxOf(card) {
  const raw = oracle(card);
  const full = card.name.split(" // ")[0];
  const short = full.split(",")[0];
  const text = raw.replaceAll(full, "CARDNAME").replaceAll(short, "CARDNAME").toLowerCase();
  const face = card.card_faces?.[0] || card;
  return { raw, text, pow: parseInt(face.power ?? card.power), tou: parseInt(face.toughness ?? card.toughness) };
}
function identity(card) {
  const ci = card.color_identity || [];
  return ci.length ? ci.join("").toLowerCase() : "c";
}

function buildSections(card) {
  const ci = card.color_identity || [];
  const ctx = ctxOf(card);
  const filterQ = (qs) => qs.filter((q) => (!q.needs || ci.includes(q.needs)) && (!q.minColors || ci.length >= q.minColors));
  const synergy = SYNERGIES.filter((s) => s.test(ctx)).map((s) => ({ ...s, queries: filterQ(s.queries), synergy: true }));
  const extra = [keywordSection(card), tribalSection(card, state.creatureTypes, ctx.raw)].filter(Boolean).map((s) => ({ ...s, synergy: true }));
  const staples = STAPLES.map((s) => ({ ...s, queries: filterQ(s.queries) })).filter((s) => s.queries.length);
  const specific = specificSections(card, ctx);
  return [...specific, ...synergy, ...extra, ...staples];
}

// ---------- Optionen ----------
function opts() {
  return {
    budget: parseFloat($("#budget").value) || 0,
    noGC: $("#nogc").checked,
    order: $("#order").value,
    lang: $("#lang").checked,
  };
}
["#budget", "#nogc", "#order", "#lang"].forEach((s) => $(s).addEventListener("change", () => { saveOpts(); if (state.card) { document.querySelectorAll(".query").forEach((r) => r.fill && r.fill()); counts(); } }));
function saveOpts() { localStorage.setItem("opts", JSON.stringify(opts())); }
function loadOpts() {
  const o = JSON.parse(localStorage.getItem("opts") || "{}");
  if (o.budget) $("#budget").value = o.budget;
  $("#nogc").checked = !!o.noGC;
  if (o.order) $("#order").value = o.order;
  $("#lang").checked = !!o.lang;
}

function fullQuery(part) {
  const card = state.card, o = opts();
  const bits = [part, `id<=${identity(card)}`, "f:commander", `-!"${card.name.split(" // ")[0]}"`];
  if (o.budget) bits.push(`eur<=${o.budget}`);
  if (o.noGC) bits.push("-is:gamechanger");
  if (o.lang) bits.push("lang:de");
  return bits.join(" ");
}
function scryfallUrl(q) {
  const o = opts();
  const p = new URLSearchParams({ q, order: o.order, unique: "cards", as: "grid" });
  if (o.order === "usd" || o.order === "eur") p.set("dir", "asc");
  return "https://scryfall.com/search?" + p;
}

// ---------- Darstellung ----------
function render() {
  const card = state.card;
  $("#recent").hidden = true;
  $("#examples").hidden = true;
  $("#commander").hidden = false;
  $("#commander").innerHTML = `
    <img class="card-img" alt="${esc(card.name)}">
    <div class="cmd-info">
      <div class="lang-toggle" hidden><button data-l="de" class="on">Deutsch</button><button data-l="en">English</button></div>
      <h2><span class="cname"></span> ${pips(card.color_identity)}</h2>
      <p class="type"></p>
      <p class="oracle"></p>
      <p class="links">
        <a href="${card.scryfall_uri}" target="_blank" rel="noopener">Auf Scryfall</a> ·
        <a href="https://edhrec.com/commanders/${slug(card.name)}" target="_blank" rel="noopener">EDHREC</a> ·
        <button class="linklike" id="moxfield" title="Kopiert den Commander-Namen und öffnet Moxfield">Neues Deck auf Moxfield ↗</button> ·
        <button class="linklike" id="clear">Anderen Commander wählen</button>
      </p>
    </div>`;
  loadFaces(card);
  $("#clear").onclick = () => clearCommander();
  $("#moxfield").onclick = async () => {
    try { await navigator.clipboard.writeText(card.name); toast("Commander-Name kopiert – bei Moxfield ins Commander-Feld einfügen"); } catch { /* ohne Zwischenablage */ }
    window.open("https://moxfield.com/", "_blank", "noopener");
  };

  $("#custom").hidden = false;
  $("#customQ").value = fullQuery("");
  $("#builder").hidden = false;
  state.updateBuilder();
  state.sections = buildSections(card);

  const out = $("#results");
  out.innerHTML = "";
  const syn = state.sections.filter((s) => s.synergy);
  out.appendChild(edhrecSection(card));
  out.appendChild(comboSection(card));
  if (!syn.length) out.insertAdjacentHTML("beforeend", `<p class="hint">Keine besonderen Synergien im Kartentext erkannt. Hier sind die Grundbausteine für jedes Deck.</p>`);
  const short = esc(card.name.split(",")[0]);
  let group = "";
  for (const s of state.sections) {
    const g = s.specific ? "spec" : s.synergy ? "syn" : "staple";
    if (g !== group) {
      group = g;
      const title = { spec: `Speziell für ${short}`, syn: `Weitere Synergien mit ${short}`, staple: "Grundbausteine" }[g];
      out.insertAdjacentHTML("beforeend", `<h3 class="group">${title}</h3>`);
    }
    const sec = document.createElement("details");
    sec.className = "section";
    sec.open = false;
    sec.innerHTML = `<summary><span class="icon">${s.icon}</span>${esc(s.title)}${s.reason ? `<small>${esc(s.reason)}</small>` : ""}</summary><div class="queries"></div>`;
    const box = sec.querySelector(".queries");
    for (const q of s.queries) box.appendChild(queryRow(q.label, q.q));
    out.appendChild(sec);
  }
  counts();
  window.scrollTo({ top: $("#commander").offsetTop - 10, behavior: "smooth" });
}

// Kartendarstellung: deutsch, wenn vorhanden, sonst englisch.
function showFace(card, shown) {
  const box = $("#commander");
  const face = shown.card_faces?.[0];
  box.querySelector(".card-img").src = shown.image_uris?.normal || face?.image_uris?.normal || "";
  const de = shown.lang && shown.lang !== "en";
  const name = de ? shown.printed_name || face?.printed_name || card.name : card.name;
  const type = de ? shown.printed_type_line || face?.printed_type_line || card.type_line : card.type_line;
  const text = de ? shown.printed_text ?? (shown.card_faces || []).map((f) => f.printed_text || "").join("\n") : oracle(card);
  box.querySelector(".cname").textContent = name;
  box.querySelector(".type").textContent = type + (de ? ` · englisch: ${card.name}` : "");
  box.querySelector(".oracle").innerHTML = esc(text).replace(/\n/g, "<br>");
}
// Standard-Artwork: normaler Rahmen, kein Borderless/Showcase/Extended Art/Promo.
// Unter den normalen Drucken gewinnt der älteste (Original-Artwork).
function isStandard(c) {
  const fx = c.frame_effects || [];
  return !c.promo && !c.full_art && !c.textless && !c.oversized && c.border_color !== "borderless"
    && !fx.some((f) => ["showcase", "extendedart", "inverted", "etched", "fullart"].includes(f))
    && !["funny", "token", "memorabilia", "promo"].includes(c.set_type)
    && (c.image_uris || c.card_faces?.[0]?.image_uris);
}
async function prints(card, lang) {
  try {
    const d = await sf("/cards/search", { q: `!"${card.name.split(" // ")[0].replace(/"/g, "")}" lang:${lang}`, unique: "prints", order: "released", dir: "asc" });
    return d.data;
  } catch { return []; }
}
async function loadFaces(card) {
  const en = await prints(card, "en");
  if (state.card !== card) return;
  const enStd = en.find(isStandard) || card;
  showFace(card, enStd);
  const de = await prints(card, "de");
  if (state.card !== card || !de.length) return;
  const deStd = de.find((c) => isStandard(c) && c.illustration_id && c.illustration_id === enStd.illustration_id)
    || de.find(isStandard) || de.find((c) => c.image_uris || c.card_faces?.[0]?.image_uris);
  if (!deStd) return;
  const toggle = $("#commander .lang-toggle");
  toggle.hidden = false;
  const use = (l) => {
    localStorage.setItem("cardLang", l);
    toggle.querySelectorAll("button").forEach((b) => b.classList.toggle("on", b.dataset.l === l));
    showFace(card, l === "de" ? deStd : enStd);
  };
  toggle.querySelectorAll("button").forEach((b) => (b.onclick = () => use(b.dataset.l)));
  use(localStorage.getItem("cardLang") || "de");
}

const PARAM_NAMES = { pow: "Stärke", tou: "Widerstandskraft", mv: "Manawert", n: "Anzahl" };
const PARAM_RE = /\{\{(\w+):(\d+)\}\}/g;

// Zeile für eine Anfrage. template darf {{name:standard}}-Platzhalter enthalten,
// die als Zahlenfelder erscheinen und in die Anfrage eingesetzt werden.
function queryRow(label, template, { raw = false, open = false } = {}) {
  const row = document.createElement("details");
  row.className = "query";
  row.open = open;
  const params = [...template.matchAll(PARAM_RE)];
  row.innerHTML = `
    <summary class="q-head"><span class="label">${esc(label)}</span><span class="count" title="Treffer auf Scryfall">…</span></summary>
    ${params.length ? `<div class="params">${params.map((m, i) => `<label>${PARAM_NAMES[m[1]] || m[1]} <input type="number" min="0" max="20" value="${m[2]}" data-i="${i}"></label>`).join("")}</div>` : ""}
    <code contenteditable="true" spellcheck="false"></code>
    <div class="q-actions">
      <a class="btn primary" target="_blank" rel="noopener">In Scryfall öffnen ↗</a>
      <button class="btn copy">Kopieren</button>
    </div>`;
  const code = row.querySelector("code"), a = row.querySelector("a");
  const inputs = [...row.querySelectorAll(".params input")];
  const sync = () => (a.href = scryfallUrl(code.textContent.trim()));
  const fill = () => {
    let i = 0;
    const part = template.replace(PARAM_RE, () => inputs[i++].value || "0");
    code.textContent = raw ? part : fullQuery(part);
    sync();
  };
  fill();
  row.fill = fill;
  inputs.forEach((inp) => inp.addEventListener("change", () => { fill(); countOne(row); }));
  code.addEventListener("input", sync);
  code.addEventListener("blur", () => countOne(row));
  row.querySelector(".copy").onclick = async () => { await navigator.clipboard.writeText(code.textContent.trim()); toast("Kopiert"); };
  return row;
}

// ---------- EDHREC ----------
// Lädt Themen und Top-Synergiekarten von EDHREC. Klappt das nicht (z. B. offline),
// bleibt ein Link zur EDHREC-Seite.
function edhrecSection(card) {
  const sec = document.createElement("details");
  sec.className = "section edhrec";
  sec.open = false;
  const url = `https://edhrec.com/commanders/${slug(card.name)}`;
  sec.innerHTML = `<summary><span class="icon">📊</span>EDHREC: was andere Spieler mit diesem Commander spielen<small>Daten werden geladen …</small></summary><div class="queries"></div>`;
  const small = sec.querySelector("small"), box = sec.querySelector(".queries");
  loadEdhrec(card).then((d) => {
    if (!d) { small.innerHTML = `Keine EDHREC-Daten abrufbar. <a href="${url}" target="_blank" rel="noopener">Direkt auf EDHREC ansehen ↗</a>`; return; }
    small.innerHTML = `${d.decks ? d.decks.toLocaleString("de-DE") + " Decks · " : ""}<a href="${url}" target="_blank" rel="noopener">Auf EDHREC ansehen ↗</a>`;
    if (d.themes.length) {
      const t = document.createElement("div");
      t.className = "themes";
      t.innerHTML = `<span>Beliebte Themen:</span>` + d.themes.map((th) => `<a class="chip" href="${url}/${th.slug}" target="_blank" rel="noopener">${esc(th.value)}${th.count ? ` <small>${th.count}</small>` : ""}</a>`).join("");
      box.appendChild(t);
    }
    for (const list of d.lists) {
      const names = list.names.slice(0, 40).map((n) => `!"${n.split(" // ")[0].replace(/"/g, "")}"`);
      box.appendChild(queryRow(`${list.header} (${list.names.length} Karten)`, `(${names.join(" or ")})`));
    }
    box.querySelectorAll(".query").forEach((row) => observer.observe(row));
  });
  return sec;
}

async function loadEdhrec(card) {
  try {
    const res = await fetch(`https://json.edhrec.com/pages/commanders/${slug(card.name)}.json`);
    if (!res.ok) return null;
    const j = await res.json();
    const lists = (j.container?.json_dict?.cardlists || [])
      .filter((l) => Array.isArray(l.cardviews) && l.cardviews.length)
      .map((l) => ({ header: l.header || l.tag, tag: l.tag, names: l.cardviews.map((c) => c.name).filter(Boolean) }))
      .filter((l) => !/^(lands|utility ?lands|basic)/i.test(l.header));
    const themes = (j.panels?.taglinks || []).slice(0, 12).map((t) => ({ value: t.value, slug: t.slug, count: t.count }));
    const decks = j.num_decks_avg || j.container?.json_dict?.card?.num_decks || null;
    return lists.length || themes.length ? { lists, themes, decks } : null;
  } catch { return null; }
}

// ---------- Combos (Commander Spellbook) ----------
const CSB = "https://backend.commanderspellbook.com";
const BRACKET_TAGS = {
  R: ["Ruthless", "rücksichtslos"], S: ["Spicy", "scharf"], P: ["Powerful", "stark"],
  O: ["Oddball", "ungewöhnlich"], PA: ["Precon Appropriate", "precon-tauglich"], C: ["Casual", "locker"],
  E: ["Exhibition", "Exhibition"], B: ["Banned", "enthält gebannte Karte"],
};
function comboSection(card) {
  const name = card.name.split(" // ")[0];
  const q = `card:"${name}" legal:commander`;
  const siteUrl = "https://commanderspellbook.com/search/?q=" + encodeURIComponent(q);
  const sec = document.createElement("details");
  sec.className = "section combos";
  sec.open = false;
  sec.innerHTML = `<summary><span class="icon">♾️</span>Combos mit diesem Commander<small>Werden geladen …</small></summary>
    <p class="hint combo-intro">Zum Aufpassen: Combos beeinflussen, in welches Bracket dein Deck gehört. <button class="linklike" data-bracket>Was bedeuten die Brackets?</button></p>
    <div class="combo-list"></div>`;
  sec.querySelector("[data-bracket]").onclick = () => $("#brackets").showModal();
  const small = sec.querySelector("summary small"), listEl = sec.querySelector(".combo-list");
  loadCombos(q).then((combos) => {
    if (state.card !== card) return;
    if (!combos) { small.innerHTML = `Konnte nicht geladen werden. <a href="${siteUrl}" target="_blank" rel="noopener">Auf Commander Spellbook ansehen ↗</a>`; return; }
    if (!combos.length) { small.innerHTML = `Keine bekannten Combos mit diesem Commander. <a href="${siteUrl}" target="_blank" rel="noopener">Commander Spellbook ↗</a>`; return; }
    const two = combos.filter((c) => c.cards.length === 2).length;
    small.innerHTML = `${combos.length} Combo${combos.length > 1 ? "s" : ""}${two ? `, davon <b class="danger">${two} mit nur 2 Karten</b>` : ""} · <a href="${siteUrl}" target="_blank" rel="noopener">Alle auf Commander Spellbook ↗</a>`;
    const show = (n) => {
      listEl.innerHTML = "";
      combos.slice(0, n).forEach((c) => listEl.appendChild(comboRow(c)));
      if (combos.length > n) {
        const more = document.createElement("button");
        more.className = "btn"; more.textContent = `Weitere ${combos.length - n} anzeigen`;
        more.onclick = () => show(combos.length);
        listEl.appendChild(more);
      }
    };
    show(8);
  });
  return sec;
}
async function loadCombos(q) {
  try {
    const url = `${CSB}/variants/?q=${encodeURIComponent(q)}&limit=100&ordering=-popularity`;
    const res = await fetch(url, { headers: { Accept: "application/json" } });
    if (!res.ok) return null;
    const j = await res.json();
    return (j.results || []).map((v) => ({
      id: v.id,
      cards: (v.uses || []).map((u) => u.card?.name).filter(Boolean),
      templates: (v.requires || []).map((r) => r.template?.name).filter(Boolean),
      results: (v.produces || []).map((p) => p.feature?.name).filter(Boolean),
      prereq: [v.easyPrerequisites, v.notablePrerequisites].filter(Boolean).join("\n"),
      steps: v.description || "",
      mana: v.manaNeeded || "",
      tag: v.bracketTag,
      popularity: v.popularity,
    })).sort((a, b) => (a.cards.length + a.templates.length) - (b.cards.length + b.templates.length) || (b.popularity || 0) - (a.popularity || 0));
  } catch { return null; }
}
function comboRow(c) {
  const el = document.createElement("div");
  const isTwo = c.cards.length === 2 && !c.templates.length;
  el.className = "combo" + (isTwo ? " two" : "");
  const tag = BRACKET_TAGS[c.tag];
  const sq = "(" + c.cards.map((n) => `!"${n.split(" // ")[0].replace(/"/g, "")}"`).join(" or ") + ")";
  el.innerHTML = `
    <div class="combo-head">
      ${isTwo ? `<span class="badge danger" title="Laut Bracket-Regeln: in Bracket 1–2 nicht erlaubt, in Bracket 3 nicht früh im Spiel">⚠ 2-Karten-Combo</span>` : `<span class="badge">${c.cards.length + c.templates.length} Teile</span>`}
      ${tag ? `<span class="badge tag-${c.tag}" title="Einstufung von Commander Spellbook">${tag[0]} · ${tag[1]}</span>` : ""}
      ${c.popularity ? `<span class="pop">${c.popularity.toLocaleString("de-DE")} Decks</span>` : ""}
    </div>
    <div class="combo-cards">${c.cards.map(esc).join(" + ")}${c.templates.length ? " + <i>" + c.templates.map(esc).join(" + ") + "</i>" : ""}</div>
    <div class="combo-result">→ ${c.results.slice(0, 4).map(esc).join(", ")}${c.results.length > 4 ? " …" : ""}</div>
    <details class="combo-more"><summary>Ablauf &amp; Voraussetzungen</summary>
      ${c.mana ? `<p><b>Mana:</b> ${esc(c.mana)}</p>` : ""}
      ${c.prereq ? `<p><b>Voraussetzungen:</b><br>${esc(c.prereq).replace(/\n/g, "<br>")}</p>` : ""}
      ${c.steps ? `<p><b>Ablauf:</b><br>${esc(c.steps).replace(/\n/g, "<br>")}</p>` : ""}
      <p class="hint">Texte auf Englisch von Commander Spellbook.</p>
    </details>
    <div class="q-actions">
      <a class="btn primary" href="${scryfallUrl(sq)}" target="_blank" rel="noopener">Karten in Scryfall ↗</a>
      <a class="btn" href="https://commanderspellbook.com/combo/${encodeURIComponent(c.id)}/" target="_blank" rel="noopener">Commander Spellbook ↗</a>
    </div>`;
  return el;
}

// ---------- Baukasten ----------
function renderBuilder() {
  const box = $("#builderFields");
  box.innerHTML = BUILDER_FIELDS.map((f) => {
    if (f.kind === "select") return `<label>${f.label}<select data-f="${f.id}">${f.options.map((o) => `<option value="${o}">${o || "egal"}</option>`).join("")}</select></label>`;
    if (f.kind === "cmp") return `<label>${f.label}<span class="cmp"><select data-f="${f.id}" data-op><option>&gt;=</option><option>&lt;=</option><option>=</option><option>&gt;</option><option>&lt;</option></select><input type="number" min="0" data-f="${f.id}" placeholder="egal"></span></label>`;
    return `<label>${f.label}<input type="text" data-f="${f.id}" placeholder="${f.placeholder || ""}"></label>`;
  }).join("");
  const out = $("#builderOut");
  const update = () => {
    const parts = BUILDER_FIELDS.map((f) => {
      if (f.kind === "cmp") return f.to(box.querySelector(`select[data-f="${f.id}"]`).value, box.querySelector(`input[data-f="${f.id}"]`).value);
      return f.to(box.querySelector(`[data-f="${f.id}"]`).value);
    }).filter(Boolean);
    out.innerHTML = "";
    if (state.card) out.appendChild(queryRow("Deine Suche", parts.join(" ") || "t:creature", { open: true }));
  };
  box.addEventListener("input", () => { clearTimeout(update.t); update.t = setTimeout(() => { update(); countOne(out.firstChild); }, 400); });
  state.updateBuilder = update;
}

// Trefferzahlen: nur für sichtbare Anfragen laden (schont Scryfall), Ergebnisse merken.
const countCache = new Map();
let countRun = 0;
const observer = new IntersectionObserver((entries) => {
  for (const en of entries) if (en.isIntersecting) { observer.unobserve(en.target); countOne(en.target); }
}, { rootMargin: "200px" });
function counts(root = document) {
  countRun++;
  for (const q of [...queue.low]) q.cancelled = true;
  root.querySelectorAll(".query").forEach((row) => { observer.unobserve(row); observer.observe(row); });
}
async function countOne(row) {
  if (!row) return;
  const el = row.querySelector(".count"), q = row.querySelector("code").textContent.trim();
  const show = (r) => {
    el.className = "count"; el.title = ""; el.onclick = null;
    if (r.n != null) { el.textContent = r.n.toLocaleString("de-DE") + " Karten"; if (!r.n) el.classList.add("zero"); if (r.warn) { el.classList.add("warn"); el.title = r.warn; } }
    else if (r.temporary) { el.textContent = "↻ erneut laden"; el.classList.add("warn"); el.title = r.err; el.onclick = () => countOne(row); }
    else { el.textContent = "⚠ Syntaxfehler"; el.classList.add("warn"); el.title = r.err; }
  };
  if (countCache.has(q)) return show(countCache.get(q));
  el.className = "count"; el.textContent = "…";
  let r;
  try {
    const d = await sf("/cards/search", { q, unique: "cards" }, { low: true });
    r = { n: d.total_cards, warn: d.warnings?.join("\n") };
  } catch (e) {
    if (e.cancelled) { el.textContent = ""; return; }
    r = e.status === 404 ? { n: 0 } : { err: e.message, temporary: !!e.temporary };
  }
  if (!r.temporary) countCache.set(q, r);
  if (row.querySelector("code").textContent.trim() === q) show(r);
}

$("#customOpen").onclick = () => window.open(scryfallUrl($("#customQ").value.trim()), "_blank", "noopener");
$("#customQ").addEventListener("keydown", (e) => { if (e.key === "Enter") $("#customOpen").click(); });

// ---------- Hilfen ----------
function esc(s) { return String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])); }
function artCrop(c) { return c.image_uris?.art_crop || c.card_faces?.[0]?.image_uris?.art_crop || ""; }
function slug(n) { return n.split(" // ")[0].toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""); }
function pips(ci = []) {
  const list = ci.length ? ci : ["C"];
  return `<span class="pips">${list.map((c) => `<img src="https://svgs.scryfall.io/card-symbols/${c}.svg" alt="${c}">`).join("")}</span>`;
}
function toast(msg) {
  const t = $("#toast"); t.textContent = msg; t.hidden = false;
  clearTimeout(toast.t); toast.t = setTimeout(() => (t.hidden = true), 1800);
}

// ---------- Installation ----------
let installEvt = null;
const standalone = matchMedia("(display-mode: standalone)").matches || navigator.standalone;
if (standalone) $("#howtoBtn").hidden = true;
window.addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); installEvt = e; $("#installBtn").hidden = false; });
$("#installBtn").onclick = async () => {
  if (!installEvt) return $("#howto").showModal();
  installEvt.prompt();
  await installEvt.userChoice;
  installEvt = null; $("#installBtn").hidden = true;
};
window.addEventListener("appinstalled", () => { $("#installBtn").hidden = true; toast("App installiert"); });
$("#howtoBtn").onclick = () => $("#howto").showModal();
document.querySelectorAll("[data-open-brackets]").forEach((b) => (b.onclick = (e) => { e.preventDefault(); $("#brackets").showModal(); }));
document.querySelectorAll("dialog").forEach((d) => d.addEventListener("click", (e) => { if (e.target === d) d.close(); }));
$("#howto").addEventListener("click", (e) => { if (e.target.id === "howto") e.target.close(); });

// ---------- Start ----------
loadOpts();
renderBuilder();
renderRecent();
loadCreatureTypes().then(() => {
  const h = decodeURIComponent(location.hash.slice(1));
  if (h) fuzzy(h);
});
// ---------- Aktualisieren ----------
// Bei jeder neuen Version: APP_BUILD hier UND "build" in version.json erhöhen.
const APP_BUILD = 17;

async function hardRefresh() {
  toast("Aktualisiere …");
  try {
    if ("caches" in window) for (const k of await caches.keys()) await caches.delete(k);
    if ("serviceWorker" in navigator) for (const r of await navigator.serviceWorker.getRegistrations()) await r.unregister();
  } catch { /* trotzdem neu laden */ }
  localStorage.removeItem("creatureTypes");   // wird neu geladen; Verlauf & Filter bleiben
  // Browser-Cache der App-Dateien gezielt erneuern
  await Promise.all(["./", "index.html", "app.js", "rules.js", "style.css", "manifest.webmanifest", "sw.js"]
    .map((f) => fetch(f, { cache: "reload" }).catch(() => {})));
  location.replace(location.pathname + "?v=" + Date.now() + location.hash);
}
$("#refreshBtn").onclick = hardRefresh;
$("#refreshInfo").onclick = () => ($("#refreshHint").hidden = !$("#refreshHint").hidden);
$("#updateNow").onclick = hardRefresh;
if (location.search.includes("v=")) history.replaceState(null, "", location.pathname + location.hash);

// Prüft version.json (immer frisch vom Server). Gibt es eine neuere Version,
// wird automatisch der Cache geleert und neu geladen; danach erscheint „Was ist neu“.
async function checkForUpdate() {
  let info;
  try { info = await (await fetch("version.json?t=" + Date.now(), { cache: "no-store" })).json(); } catch { return; }
  if (info.build > APP_BUILD) {
    // Schutz vor Endlosschleife, falls der Server noch die alte Datei ausliefert
    if (sessionStorage.getItem("autoUpdateTried") === String(info.build)) { $("#updateBanner").hidden = false; return; }
    sessionStorage.setItem("autoUpdateTried", String(info.build));
    return hardRefresh();
  }
  const seen = parseInt(localStorage.getItem("seenBuild") || "0");
  localStorage.setItem("seenBuild", String(APP_BUILD));
  if (!seen) return;                       // erster Besuch: kein Update-Log
  const news = (info.changes || []).filter((c) => c.build > seen && c.build <= APP_BUILD);
  if (!news.length) return;
  $("#changelogList").innerHTML = news.map((c) => `<li><b>${esc(c.date)}</b><ul>${c.notes.map((n) => `<li>${esc(n)}</li>`).join("")}</ul></li>`).join("");
  $("#changelog").showModal();
}
checkForUpdate();
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") checkForUpdate(); });
setInterval(checkForUpdate, 30 * 60 * 1000);

if ("serviceWorker" in navigator) {
  // updateViaCache "none": sw.js nie aus dem Browser-Cache
  navigator.serviceWorker.register("./sw.js", { updateViaCache: "none" }).then((reg) => {
    reg.update();
    setInterval(() => reg.update(), 30 * 60 * 1000);
    reg.addEventListener("updatefound", () => {
      const nw = reg.installing;
      nw?.addEventListener("statechange", () => {
        // Neue Version installiert, während schon eine alte lief -> Hinweis zeigen
        if (nw.state === "installed" && navigator.serviceWorker.controller) $("#updateBanner").hidden = false;
      });
    });
  });
}
