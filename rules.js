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
    id: "lethal",
    title: "Tödlicher Schaden nach Stärke",
    icon: "🦖",
    test: (c) => /rather than (its|their) toughness|lethal damage/.test(c.text),
    queries: [
      { label: "Glaskanonen (hohe Stärke, niedrige Widerstandskraft)", q: "t:creature pow>=4 tou<=2" },
      { label: "Kreaturen mit Stärke > Widerstandskraft", q: "t:creature pow>tou pow>=4" },
      { label: "Kampf-Effekte (Fight)", q: "o:/fights? (another|target|up to one)/" },
      { label: "Schaden an allen Kreaturen", q: "o:/damage to each (other )?creature/" },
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
