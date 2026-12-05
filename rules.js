// Regeln, aus denen die Suchanfragen entstehen.
// Jede Abfrage ist ein Teil einer Scryfall-Suche. Farbidentität, Format und
// globale Filter (Budget, Game Changer, Commander ausschließen) hängt app.js an.

const KEYWORD_GIVERS = [
  "flying", "trample", "deathtouch", "lifelink", "haste", "vigilance", "menace",
  "first strike", "double strike", "indestructible", "hexproof", "reach", "ward",
  "infect", "shroud",
];

// Basis-Kategorien: jedes Deck braucht sie.
export const STAPLES = [
  {
    id: "ramp",
    title: "Ramp",
    icon: "🌱",
    queries: [
      { label: "Ramp allgemein", q: "otag:ramp -t:land" },
      { label: "Günstige Mana-Steine", q: "t:artifact o:/\\{T\\}: Add/ cmc<=2" },
      { label: "Länder suchen (Sorcery/Instant)", q: "(t:sorcery or t:instant) o:/search your library for .*land/", needs: "G" },
      { label: "Mana-Kreaturen", q: "t:creature o:/\\{T\\}: Add/ cmc<=2" },
    ],
  },
  {
    id: "draw",
    title: "Kartenvorteil",
    icon: "📚",
    queries: [
      { label: "Kartenvorteil allgemein", q: "otag:card-advantage -t:land" },
      { label: "Zieh-Motoren (dauerhaft)", q: "-t:instant -t:sorcery o:/whenever .*, (you may )?draw a card/" },
      { label: "Impulsziehen (exilieren & spielen)", q: "o:/exile the top .* you may (play|cast)/" },
    ],
  },
  {
    id: "removal",
    title: "Removal",
    icon: "🎯",
    queries: [
      { label: "Günstiges Removal (MV ≤ 3)", q: "otag:removal cmc<=3" },
      { label: "Removal zur Spontanzeit", q: "otag:removal t:instant" },
      { label: "Flexibles Removal (beliebige bleibende Karte)", q: "o:/(destroy|exile) target (nonland )?permanent/" },
    ],
  },
  {
    id: "wipes",
    title: "Board Wipes",
    icon: "🌋",
    queries: [
      { label: "Board Wipes", q: "o:/(destroy|exile) all (other )?(creatures|nonland permanents|permanents)/" },
      { label: "Schadens- / -X/-X-Wipes", q: "o:/(damage to each creature|all creatures get -)/" },
      { label: "Einseitige Wipes", q: "o:/(destroy|exile) all (creatures|nonland permanents) you don't control/" },
    ],
  },
  {
    id: "interaction",
    title: "Interaktion & Schutz",
    icon: "🛡️",
    queries: [
      { label: "Counterspells", q: "t:instant o:\"counter target\"", needs: "U" },
      { label: "Schutz für eigene Kreaturen", q: "(t:instant or t:artifact) o:/creatures you control gain (hexproof|indestructible|protection)/" },
      { label: "Friedhofsschutz", q: "otag:graveyard-hate" },
    ],
  },
  {
    id: "tutor",
    title: "Tutoren & Rückholung",
    icon: "🔍",
    queries: [
      { label: "Tutoren", q: "o:/search your library for an? (card|creature card|artifact card|enchantment card|instant|sorcery)/ -t:land" },
      { label: "Rückholung aus dem Friedhof", q: "o:/return (target|a) (creature |permanent )?card from your graveyard to (your hand|the battlefield)/" },
    ],
  },
  {
    id: "lands",
    title: "Länder",
    icon: "🏔️",
    queries: [
      { label: "Mehrfarbige Länder", q: "t:land -t:basic o:/add \\{[WUBRG]\\} or \\{[WUBRG]\\}/", minColors: 2 },
      { label: "Utility-Länder", q: "t:land -t:basic -o:/add \\{[WUBRG]\\} or/ o:/\\{T\\}, /" },
    ],
  },
];

// Synergie-Regeln: greifen, wenn der Text (oder die Werte) des Commanders passen.
export const SYNERGIES = [
  {
    id: "power",
    title: "Stärke zählt",
    icon: "💪",
    test: (c) => /\bpower\b|greatest power/.test(c.text) || (c.pow ?? 0) >= 6,
    queries: [
      { label: "Große Kreaturen (Stärke ≥ 6)", q: "t:creature pow>=6" },
      { label: "Belohnung für Stärke 4+", q: "o:/power 4 or greater/" },
      { label: "„Größte Stärke“-Effekte", q: "o:\"greatest power\"" },
      { label: "Schaden in Höhe der Stärke (Bite/Fling)", q: "o:/damage equal to (its|that creature's|the sacrificed creature's) power/" },
      { label: "Stärke-Pump für das ganze Team", q: "o:/creatures you control get \\+\\d+\\/\\+\\d+/" },
    ],
  },
  {
    id: "toughness",
    title: "Widerstandskraft zählt",
    icon: "🧱",
    test: (c) => /\btoughness\b/.test(c.text) && !/rather than (its|their) toughness/.test(c.text),
    queries: [
      { label: "Schaden in Höhe der Widerstandskraft", q: "o:/damage equal to (its|their) toughness/" },
      { label: "Hohe Widerstandskraft", q: "t:creature tou>pow tou>=4" },
      { label: "Verteidiger", q: "kw:defender" },
    ],
  },
  {
    id: "counters",
    title: "+1/+1-Marken",
    icon: "➕",
    test: (c) => /\+1\/\+1 counter/.test(c.text),
    queries: [
      { label: "+1/+1-Marken legen", q: "o:\"+1/+1 counter\" -t:land" },
      { label: "Marken verdoppeln", q: "o:/(twice that many|that many plus one|an additional \\+1\\/\\+1 counter)/" },
      { label: "Proliferieren", q: "o:proliferate" },
    ],
  },
  {
    id: "tokens",
    title: "Spielsteine",
    icon: "🪙",
    test: (c) => /create[^.]* token/.test(c.text),
    queries: [
      { label: "Spielsteine erzeugen", q: "o:/create .* creature tokens?/" },
      { label: "Spielstein-Verdoppler", q: "o:\"twice that many\" o:token" },
      { label: "Team-Boni (Anthems)", q: "o:/creatures you control get \\+\\d/" },
    ],
  },
  {
    id: "sacrifice",
    title: "Opfern & Sterben",
    icon: "⚰️",
    test: (c) => /sacrifice|dies\b/.test(c.text),
    queries: [
      { label: "Opfer-Ausgänge", q: "o:/sacrifice (a|another) (creature|permanent|artifact):/" },
      { label: "Belohnung, wenn Kreaturen sterben", q: "o:/whenever (a|another) (nontoken )?creature you control dies/" },
      { label: "Gegner opfern lassen", q: "o:/each opponent sacrifices/" },
    ],
  },
  {
    id: "graveyard",
    title: "Friedhof",
    icon: "🪦",
    test: (c) => /graveyard/.test(c.text),
    queries: [
      { label: "Selbst-Mill", q: "otag:mill-self" },
      { label: "Aus dem Friedhof spielen", q: "o:/(cast|play) .* from your graveyard/" },
      { label: "Reanimation", q: "o:/return target creature card from (a|your) graveyard to the battlefield/" },
    ],
  },
  {
    id: "lifegain",
    title: "Lebensgewinn",
    icon: "❤️",
    test: (c) => /gain[^.]* life|lifelink/.test(c.text),
    queries: [
      { label: "Belohnung für Lebensgewinn", q: "o:\"whenever you gain life\"" },
      { label: "Lebensgewinn-Quellen", q: "o:/you gain \\d+ life/ -t:land" },
      { label: "Lebensverknüpfung verteilen", q: "o:/creatures you control (have|gain) lifelink/" },
    ],
  },
  {
    id: "spells",
    title: "Spontanzauber & Hexereien",
    icon: "⚡",
    test: (c) => /instant or sorcery|noncreature spell|magecraft|prowess/.test(c.text),
    queries: [
      { label: "Günstige Cantrips", q: "(t:instant or t:sorcery) o:\"draw a card\" cmc<=2" },
      { label: "Zauber kopieren", q: "o:/copy (target|that|it|the next) .*(instant|sorcery|spell)/" },
      { label: "Belohnung für Zauber", q: "o:/whenever you cast (an instant or sorcery|a noncreature) spell/" },
    ],
  },
  {
    id: "artifacts",
    title: "Artefakte",
    icon: "⚙️",
    test: (c) => /artifact/.test(c.text),
    queries: [
      { label: "Artefakt-Synergien", q: "o:/whenever (an|another) artifact/" },
      { label: "Günstige Artefakte", q: "t:artifact cmc<=2 -t:equipment" },
      { label: "Artefakt-Spielsteine (Treasure, Clue …)", q: "o:/create .* (treasure|clue|food|map) token/" },
    ],
  },
  {
    id: "enchantments",
    title: "Verzauberungen",
    icon: "✨",
    test: (c) => /enchantment|aura/.test(c.text),
    queries: [
      { label: "Verzauberungs-Synergien", q: "o:/whenever (an|another) enchantment/" },
      { label: "Konstellation", q: "kw:constellation" },
      { label: "Auren", q: "t:aura" },
    ],
  },
  {
    id: "voltron",
    title: "Ausrüstung & Voltron",
    icon: "🗡️",
    test: (c) => /equip|attached|aura/.test(c.text),
    queries: [
      { label: "Ausrüstungen", q: "t:equipment" },
      { label: "Schutz-Auren/-Ausrüstung", q: "(t:aura or t:equipment) o:/(hexproof|indestructible|protection|shroud)/" },
    ],
  },
  {
    id: "landfall",
    title: "Länder & Landfall",
    icon: "🗺️",
    test: (c) => /landfall|land (you control )?enters|lands you control|additional land/.test(c.text),
    queries: [
      { label: "Landfall-Karten", q: "o:/landfall|whenever a land (you control )?enters/" },
      { label: "Zusätzliche Länder spielen", q: "o:\"play an additional land\"" },
      { label: "Fetch-Länder", q: "t:land o:\"search your library\"" },
    ],
  },
  {
    id: "combat",
    title: "Angriff & Kampf",
    icon: "⚔️",
    test: (c) => /attacks|combat damage|attacking/.test(c.text),
    queries: [
      { label: "Zusätzliche Kampfphasen", q: "o:\"additional combat phase\"" },
      { label: "Eile verteilen", q: "o:/creatures you control (have|gain) haste/" },
      { label: "Unblockbar / Ausweichfähigkeit", q: "o:/creatures you control (gain|have) .*(can't be blocked|trample|flying|menace)/" },
    ],
  },
  {
    id: "draw-matters",
    title: "Karten ziehen zählt",
    icon: "🃏",
    test: (c) => /whenever you draw|second card each turn/.test(c.text),
    queries: [
      { label: "„Wenn du ziehst“-Belohnung", q: "o:/whenever you draw/" },
      { label: "Wheels", q: "o:/each player (discards their hand.*)?draws? seven/" },
    ],
  },
  {
    id: "discard",
    title: "Abwerfen",
    icon: "🗑️",
    test: (c) => /discard/.test(c.text),
    queries: [
      { label: "Belohnung fürs Abwerfen", q: "o:/whenever you discard/" },
      { label: "Wahnsinn (Madness)", q: "kw:madness" },
      { label: "Looten / Rummage", q: "o:/draw (a|two) cards?, then discard/" },
    ],
  },
  {
    id: "etb",
    title: "ETB & Blinken",
    icon: "🔁",
    test: (c) => /enters/.test(c.text) && !/land (you control )?enters/.test(c.text),
    queries: [
      { label: "Blink-Effekte", q: "o:/exile .* (then )?return (it|that card|them|those cards) to the battlefield/" },
      { label: "ETB-Trigger verdoppeln", q: "o:\"triggers an additional time\"" },
    ],
  },
  {
    id: "burn",
    title: "Direktschaden",
    icon: "🔥",
    test: (c) => /deals[^.]*damage to (each|any|target) (opponent|player)|damage to each opponent/.test(c.text),
    queries: [
      { label: "Schadensverdoppler", q: "o:/(deals double that damage|that much damage plus|twice that much damage)/" },
      { label: "Schaden an allen Gegnern", q: "o:/damage to each opponent/" },
    ],
  },
  {
    id: "treasure",
    title: "Treasure",
    icon: "💰",
    test: (c) => /treasure/.test(c.text),
    queries: [
      { label: "Treasure erzeugen", q: "o:/create .* treasure/" },
      { label: "Treasure-Synergien", q: "o:/sacrifice (a|an artifact|a treasure)/ o:treasure" },
    ],
  },
  {
    id: "planeswalker",
    title: "Planeswalker",
    icon: "🧙",
    test: (c) => /planeswalker|loyalty/.test(c.text),
    queries: [
      { label: "Planeswalker", q: "t:planeswalker" },
      { label: "Loyalitäts-Synergien", q: "o:/loyalty (counter|abilit)/ -t:planeswalker" },
    ],
  },
  {
    id: "big-mana",
    title: "Teure Zauber",
    icon: "🏛️",
    test: (c) => /mana value [5-9] or greater|cmc|mana value/.test(c.text) || /\{x\}/.test(c.text),
    queries: [
      { label: "X-Zauber", q: "o:/\\{X\\}/ (t:instant or t:sorcery or t:creature)" },
      { label: "Kostenreduktion", q: "o:/spells you cast cost \\{\\d\\} less/" },
    ],
  },
];

// Erzeugt Synergie-Abfragen für Schlüsselwörter, die der Commander hat.
export function keywordSection(card) {
  const kws = (card.keywords || []).map((k) => k.toLowerCase()).filter((k) => KEYWORD_GIVERS.includes(k));
  if (!kws.length) return null;
  return {
    id: "keywords",
    title: "Schlüsselwörter",
    icon: "🏷️",
    reason: "Der Commander hat " + kws.join(", "),
    queries: kws.flatMap((k) => [
      { label: `${cap(k)} an alle verteilen`, q: `o:/creatures you control (have|gain) [^.]*${k}/` },
      { label: `Belohnung für ${cap(k)}`, q: `o:/(creature|creatures) with ${k}/ -kw:"${k}"` },
    ]),
  };
}

const NON_TRIBAL = new Set(["Human", "Warrior", "Wizard", "Soldier", "Cleric", "Rogue", "Shaman", "Advisor", "Noble", "Peasant", "Citizen", "Scout", "Druid", "Monk", "Artificer", "Knight", "Berserker", "Assassin", "Pilot", "Performer", "Detective", "Archer", "Rebel", "Mercenary", "Minion", "Coward", "Employee", "Bard", "Ranger", "Warlock", "Sorcerer", "Barbarian"]);

const PLURALS = { Elf: "Elves", Dwarf: "Dwarves", Wolf: "Wolves", Werewolf: "Werewolves", Fox: "Foxes", Ox: "Oxen", Mouse: "Mice", Octopus: "Octopuses", Sphinx: "Sphinxes" };

// Kreaturentypen: eigene Typen des Commanders und im Text genannte Typen.
export function tribalSection(card, creatureTypes, rawText) {
  const own = (card.type_line.split("—")[1] || "").split("//")[0].trim().split(/\s+/).filter(Boolean);
  const mentioned = creatureTypes.filter((t) => {
    const plural = PLURALS[t] || t + "s";
    return new RegExp(`\\b(${t}|${plural})\\b`).test(rawText);
  });
  const types = [...new Set([...mentioned, ...own.filter((t) => !NON_TRIBAL.has(t))])].filter((t) => creatureTypes.includes(t));
  if (!types.length) return null;
  return {
    id: "tribal",
    title: "Kreaturentypen",
    icon: "🐾",
    reason: (mentioned.length ? "Im Text genannt: " + mentioned.join(", ") + ". " : "") + "Typ des Commanders: " + (own.join(" ") || "–"),
    queries: types.flatMap((t) => [
      { label: `${t}-Kreaturen`, q: `t:${t.toLowerCase()}` },
      { label: `${t}-Unterstützung (Lords & Belohnungen)`, q: `o:/\\b${t}s?\\b/ -t:${t.toLowerCase()}` },
    ]).concat([{ label: "Gestaltwandler (alle Typen)", q: "kw:changeling" }]),
  };
}

function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1); }

// ---------- Commander-spezifische Analyse ----------
// Liest, was der Commander anderen Kreaturen GIBT oder VERLANGT, und sucht Karten,
// die genau davon profitieren. Werte in {{name:standard}} sind in der App einstellbar.
export function specificSections(card, ctx) {
  const t = ctx.text, out = [];
  const add = (title, icon, reason, queries) => out.push({ id: "spec-" + out.length, title, icon, reason, queries, specific: true });

  // Gibt anderen Kreaturen Eile -> Angriffs- und Kampfschaden-Trigger lohnen sich sofort.
  if (/(gains?|have|has) [^.]*haste/.test(t)) {
    add("Profitiert von Eile", "💨", "Dein Commander gibt anderen Kreaturen Eile: Angriffs- und Kampfschaden-Auslöser greifen sofort.", [
      { label: "Kreaturen mit Angriffs-Auslöser", q: "t:creature o:/whenever [^.]*attacks/" },
      { label: "Kreaturen mit Kampfschaden-Auslöser", q: "t:creature o:/deals combat damage to (a player|an opponent)/" },
      { label: "Teure Kreaturen ohne eigene Eile", q: "t:creature cmc>={{mv:5}} -kw:haste" },
      { label: "„Wenn sie ins Spiel kommt, greift an“-Wert (ETB+Angriff)", q: "t:creature o:/whenever [^.]*enters or attacks/" },
    ]);
  }

  // Legt +1/+1-Marken auf andere Kreaturen.
  if (/(put|puts) [^.]*\+1\/\+1 counters? on (another|target|each other|each creature)/.test(t)) {
    add("Marken-Empfänger", "🎯", "Dein Commander verteilt +1/+1-Marken: Kreaturen, die Marken belohnen oder weitergeben, holen am meisten heraus.", [
      { label: "Belohnung, wenn Marken gelegt werden", q: "o:/whenever one or more \\+1\\/\\+1 counters? (are|is) put on/" },
      { label: "Kreaturen „mit einer +1/+1-Marke“", q: "t:creature o:/with (a|one or more) \\+1\\/\\+1 counters? on/" },
      { label: "Marken verschieben / weitergeben", q: "o:/(move|moves) [^.]*counters?/" },
      { label: "Trample oder Ausweichen für die gestärkte Kreatur", q: "(t:instant or t:aura or t:equipment) o:/(gains?|has|have) (trample|flying|menace|can't be blocked)/" },
    ]);
  }

  // Effekte, die von der eigenen Stärke des Commanders abhängen.
  if (/where x is cardname's power|equal to cardname's power|cardname's power/.test(t)) {
    add("Stärke des Commanders pushen", "📈", "Ein Effekt hängt von der Stärke deines Commanders ab: Je stärker er ist, desto größer der Effekt.", [
      { label: "Ausrüstung mit hohem Stärkebonus", q: "t:equipment o:/equipped creature gets \\+[3-9]/" },
      { label: "Auren mit Stärkebonus", q: "t:aura o:/enchanted creature gets \\+[3-9]/" },
      { label: "Stärke verdoppeln", q: "o:/double (target creature's|its|that creature's) power/" },
      { label: "Dauerhafte Marken auf den Commander", q: "o:/put (a|two|three|x) \\+1\\/\\+1 counters? on target creature/ (t:instant or t:sorcery)" },
    ]);
  }

  // Zilortha-Stil: tödlicher Schaden nach Stärke -> Stärke > Widerstand ist ein Vorteil.
  if (/rather than (its|their) toughness/.test(t)) {
    add("Stärke größer als Widerstandskraft", "⚖️", "Tödlicher Schaden richtet sich nach der Stärke: Kreaturen mit Stärke > Widerstandskraft halten so viel mehr aus.", [
      { label: "Stärke > Widerstandskraft", q: "t:creature pow>tou" },
      { label: "Deutlich stärker als widerstandsfähig", q: "t:creature pow>={{pow:5}} tou<={{tou:2}}" },
      { label: "Stärke/Widerstand = * (variabel)", q: "t:creature o:/power (and toughness )?(is|are each) equal to/" },
      { label: "Pump mit Widerstands-Abzug (+X/-X)", q: "o:/gets? \\+\\d+\\/-\\d+/" },
      { label: "Kreaturen mit -1/-1-Nachteil", q: "t:creature o:/(gets?|enters with) [^.]*-1\\/-1/" },
      { label: "Kampf- und Beiß-Effekte", q: "o:/(fights?|deals damage equal to its power to)/ (t:instant or t:sorcery)" },
    ]);
  }

  // Gibt anderen Kreaturen Ausweichfähigkeiten -> Kampfschaden-Trigger.
  if (/creatures you control (have|gain|get [^.]*and gain) [^.]*(flying|trample|menace|can't be blocked|shadow|fear|intimidate)/.test(t) || /target creature [^.]*can't be blocked/.test(t)) {
    add("Kampfschaden lohnt sich", "🗡️", "Dein Commander macht Kreaturen schwer blockbar: Kampfschaden-Auslöser treffen zuverlässig.", [
      { label: "Kampfschaden-Auslöser", q: "t:creature o:/deals combat damage to (a player|an opponent)/" },
      { label: "Auslöser für das ganze Team", q: "o:/whenever (a|one or more) creatures? you control deals? combat damage to a player/" },
    ]);
  }

  // Zahlen aus dem Kartentext: "power 4 or greater", "mana value 5 or greater", "toughness ..."
  const num = (re) => { const m = t.match(re); return m ? m[1] : null; };
  const p = num(/power (\d+) or greater/), tg = num(/toughness (\d+) or greater/), mv = num(/mana value (\d+) or greater/), pl = num(/power (\d+) or less/);
  const nq = [];
  if (p) nq.push({ label: `Kreaturen mit Stärke ≥ ${p}`, q: `t:creature pow>={{pow:${p}}}` });
  if (pl) nq.push({ label: `Kreaturen mit Stärke ≤ ${pl}`, q: `t:creature pow<={{pow:${pl}}}` });
  if (tg) nq.push({ label: `Kreaturen mit Widerstandskraft ≥ ${tg}`, q: `t:creature tou>={{tou:${tg}}}` });
  if (mv) nq.push({ label: `Karten mit Manawert ≥ ${mv}`, q: `cmc>={{mv:${mv}}} -t:land` });
  if (nq.length) add("Schwellenwerte aus dem Kartentext", "🔢", "Dein Commander nennt konkrete Werte. Du kannst sie unten anpassen.", nq);

  // Partner mit einer bestimmten Karte.
  const pw = (ctx.raw.match(/Partner with ([^\n(]+)/) || [])[1];
  if (pw) add("Partner", "🤝", "Dein Commander hat einen festen Partner.", [{ label: pw.trim(), q: `!"${pw.trim()}"` }]);

  // Wenn der Commander selbst angreifen will.
  if (/whenever cardname attacks|whenever cardname deals combat damage/.test(t)) {
    add("Commander soll angreifen", "🏹", "Dein Commander hat einen Angriffs- oder Kampfschaden-Auslöser.", [
      { label: "Ausweichfähigkeit für den Commander", q: "(t:equipment or t:aura) o:/(flying|trample|menace|can't be blocked|shadow)/" },
      { label: "Zusätzliche Kampfphasen", q: "o:\"additional combat phase\"" },
      { label: "Schutz vor Removal", q: "(t:equipment or t:aura or t:instant) o:/(hexproof|indestructible|protection from|shroud)/" },
    ]);
  }
  return out;
}

// ---------- Baukasten (eigene Werte) ----------
export const BUILDER_FIELDS = [
  { id: "type", label: "Kartentyp", kind: "select", options: ["", "creature", "instant", "sorcery", "artifact", "enchantment", "planeswalker", "land", "equipment", "aura"], to: (v) => v && `t:${v}` },
  { id: "sub", label: "Kreaturentyp / Untertyp", kind: "text", placeholder: "z. B. dinosaur", to: (v) => v && `t:${v.trim().toLowerCase()}` },
  { id: "pow", label: "Stärke", kind: "cmp", to: (op, v) => v !== "" && `pow${op}${v}` },
  { id: "tou", label: "Widerstandskraft", kind: "cmp", to: (op, v) => v !== "" && `tou${op}${v}` },
  { id: "pt", label: "Stärke vs. Widerstandskraft", kind: "select", options: ["", "pow>tou", "pow<tou", "pow=tou"], to: (v) => v },
  { id: "cmc", label: "Manawert", kind: "cmp", to: (op, v) => v !== "" && `cmc${op}${v}` },
  { id: "kw", label: "Schlüsselwort", kind: "text", placeholder: "z. B. trample", to: (v) => v && `kw:"${v.trim()}"` },
  { id: "o", label: "Text enthält", kind: "text", placeholder: "z. B. whenever attacks", to: (v) => v && `o:"${v.trim().replace(/"/g, "")}"` },
  { id: "tag", label: "Funktion (Scryfall-Tag)", kind: "select", options: ["", "ramp", "card-advantage", "removal", "mill-self", "pp-counters-matter"], to: (v) => v && `otag:${v}` },
];
