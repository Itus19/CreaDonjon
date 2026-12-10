// Lecture d'un bloc de statistiques anglais du SRD 5.2.1 (texte extrait du
// PDF), partagée par extract-monster-statblocks-en.ts (V1-D6),
// apply-monster-statblocks-2024.ts et completer-actions-monstres-2024.ts
// (V4-139, les créatures absentes de srd-2024.json). Fonctions pures : ni
// base, ni fichier.

const SIZE = "(?:Tiny|Small|Medium|Large|Huge|Gargantuan)";
const TYPE = "(?:Aberration|Beast|Celestial|Construct|Dragon|Elemental|Fey|Fiend|Giant|Humanoid|Monstrosity|Ooze|Plant|Undead)";
// Ex. "Large Aberration, Lawful Evil" / "Medium or Small Undead, Neutral Evil"
// / "Medium Swarm of Tiny Beasts, Unaligned".
export const TYPE_LINE_RE = new RegExp(`^(${SIZE}(?: or ${SIZE})?) (?:Swarm of ${SIZE} )?${TYPE}s?(?:\\s*\\([^)]*\\))?,\\s*.+$`);

export function isFooterNoise(line: string): boolean {
  return /^=== page \d+ ===$/.test(line) || /^\d+ System Reference Document 5\.2\.1$/.test(line) || /^System Reference Document 5\.2\.1$/.test(line);
}

export interface ZoneEntry {
  name: string;
  description: string;
}

export interface ParsedMonster {
  entry_key: string;
  name: string;
  index: string;
  size: string;
  type: string;
  alignment: string;
  armor_class: number;
  hit_points: number;
  hit_dice: string;
  speed: Record<string, string>;
  abilities: { str: number; dex: number; con: number; int: number; wis: number; cha: number };
  skills: { name: string; bonus: number }[];
  saving_throws: { ability: string; bonus: number }[];
  senses: Record<string, string>;
  languages: string;
  challenge_rating: number;
  xp: number;
  proficiency_bonus: number;
  traits: ZoneEntry[];
  actions: { name: string; description: string; attack_bonus?: number; damage?: { dice: string; type?: string }[] }[];
}

const ABILITY_NAMES = ["Str", "Dex", "Con", "Int", "Wis", "Cha"] as const;
const ABILITY_KEY: Record<(typeof ABILITY_NAMES)[number], keyof ParsedMonster["abilities"]> = {
  Str: "str",
  Dex: "dex",
  Con: "con",
  Int: "int",
  Wis: "wis",
  Cha: "cha",
};

function parseAbilities(preamble: string): ParsedMonster["abilities"] | null {
  const abilities: Partial<ParsedMonster["abilities"]> = {};
  for (const name of ABILITY_NAMES) {
    // Espace optionnel avant le nombre : coquille d'extraction PDF
    // rencontree sur le Dragon blanc adulte ("Con22" au lieu de "Con 22").
    const m = new RegExp(`\\b${name}\\s*(-?\\d+)\\b`).exec(preamble);
    if (!m) return null;
    abilities[ABILITY_KEY[name]] = Number(m[1]);
  }
  return abilities as ParsedMonster["abilities"];
}

function parseSpeed(preamble: string): Record<string, string> | null {
  const m = /\bSpeed ([^\n]+?)(?=\s*(?:MOD SAVE|Initiative|$))/.exec(preamble);
  if (!m) return null;
  const raw = m[1].trim();
  const speed: Record<string, string> = {};
  const parts = raw.split(",").map((p) => p.trim());
  for (const part of parts) {
    const named = /^(Burrow|Climb|Fly|Swim) (.+)$/.exec(part);
    if (named) speed[named[1].toLowerCase()] = named[2];
    else if (part.length > 0) speed.walk = part;
  }
  return Object.keys(speed).length > 0 ? speed : null;
}

// Ex. "Skills History +12, Perception +10 Senses Darkvision 120 ft.;
// Passive Perception 20 Languages Deep Speech; telepathy 120 ft. CR 10 (XP
// 5,900, or 7,200 in lair; PB +4)" — un seul bloc de texte, plusieurs
// rubriques introduites par un mot-cle en tete de phrase, jamais de
// separateur fiable entre elles (une virgule separe aussi bien deux
// competences qu'une competence de la rubrique suivante).
function parseTailFields(preamble: string) {
  // Deux ordres coexistent : "CR 10 (XP 5,900...)" pour la plupart des
  // monstres, "CR 3 (700 XP; PB +2)" observe sur les dragons juvéniles
  // (wyrmling) — jamais suppose, les deux motifs sont acceptes.
  const crMatch = /\bCR ([\d/]+) \((?:XP ([\d,]+)|([\d,]+) XP)(?:,[^;)]*)?;? ?PB \+(\d+)\)/.exec(preamble);
  if (!crMatch) return null;
  const crRaw = crMatch[1];
  const challenge_rating = crRaw.includes("/") ? Number(crRaw.split("/")[0]) / Number(crRaw.split("/")[1]) : Number(crRaw);
  const xp = Number((crMatch[2] ?? crMatch[3]).replace(/,/g, ""));
  const proficiency_bonus = Number(crMatch[4]);

  const languagesMatch = /\bLanguages (.+?)(?=\s*CR [\d/]+ \()/.exec(preamble);
  const languages = languagesMatch ? languagesMatch[1].trim().replace(/[.]$/, "") : "";

  const sensesMatch = /\bSenses (.+?)(?=\s*Languages )/.exec(preamble);
  const senses: Record<string, string> = {};
  if (sensesMatch) {
    // « Darkvision 60 ft., Passive Perception 10 » (Mouche géante) : une virgule aussi avant la Perception passive.
    for (const part of sensesMatch[1].split(/;|,(?= Passive Perception)/).map((s) => s.trim())) {
      const pp = /^Passive Perception (\d+)$/.exec(part);
      if (pp) {
        senses.passive_perception = pp[1];
        continue;
      }
      const named = /^(Blindsight|Darkvision|Telepathy|Tremorsense|Truesight) (.+)$/.exec(part);
      if (named) senses[named[1].toLowerCase()] = named[2];
    }
  }

  const skillsMatch = /\bSkills (.+?)(?=\s*(?:Resistances|Vulnerabilities|Immunities|Senses ))/.exec(preamble);
  const skills: { name: string; bonus: number }[] = [];
  if (skillsMatch) {
    for (const part of skillsMatch[1].split(",").map((s) => s.trim())) {
      const sm = /^([A-Za-z ]+?) \+(\d+)$/.exec(part);
      if (sm) skills.push({ name: sm[1].trim(), bonus: Number(sm[2]) });
    }
  }

  return { challenge_rating, xp, proficiency_bonus, languages, senses, skills };
}

// En-tete de trait/action : identique au motif deja etabli et verifie cote
// francais (extract-monster-blocks-fr.ts) — majuscule initiale, phrase
// courte close par un point suivi d'une espace, avant la description.
const HEADER_RE = /^([A-Z][^.!?:]{1,89}?)\.\s+(.*)$/;

// Un vrai nom de trait/action est un groupe nominal court, jamais une
// phrase complete (sujet + verbe) coupee par la mise en page au milieu
// d'un paragraphe — meme motif deja durci cote francais
// (SENTENCE_FRAGMENT_RE), jamais applique ici avant que Cloaker/Stirge/
// Giant Frog/Night Hag ne revelent le trou (V1-D3b, deuxieme passe) :
// "The cloaker can detach itself by spending 5 feet of movement." matchait
// a tort HEADER_RE, gonflant le compte d'actions attendu de 1 en trop.
const SENTENCE_FRAGMENT_RE = /^(The|A|An|If|When|While|This|It|They|She|He|You|Once|After|As|In|On|At|Each|Any|Some|Many|Most|All|Other)\b/;

function extractZoneEntries(lines: string[]): ZoneEntry[] {
  const headers: { index: number; name: string; rest: string }[] = [];
  for (let i = 0; i < lines.length; i++) {
    const m = HEADER_RE.exec(lines[i].trim());
    if (m && !SENTENCE_FRAGMENT_RE.test(m[1].trim())) headers.push({ index: i, name: m[1].trim(), rest: m[2].trim() });
  }
  const entries: ZoneEntry[] = [];
  for (let h = 0; h < headers.length; h++) {
    const cur = headers[h];
    const next = headers[h + 1];
    const bodyStart = cur.index + 1;
    const bodyEnd = next ? next.index : lines.length;
    const bodyLines = lines
      .slice(bodyStart, bodyEnd)
      .map((l) => l.trim())
      .filter((l) => l.length > 0 && !isFooterNoise(l));
    const description = [cur.rest, ...bodyLines].filter((s) => s.length > 0).join(" ");
    if (description.length === 0) continue;
    entries.push({ name: cur.name, description });
  }
  return entries;
}

function parseActionDamage(description: string): { attack_bonus?: number; damage?: { dice: string; type?: string }[] } {
  const attackMatch = /Attack Roll: \+(\d+)/.exec(description);
  const attack_bonus = attackMatch ? Number(attackMatch[1]) : undefined;
  const damage: { dice: string; type?: string }[] = [];
  const dmgRe = /\((\d+d\d+(?: ?[+-] ?\d+)?)\) (\w+) damage/g;
  let m: RegExpExecArray | null;
  while ((m = dmgRe.exec(description))) {
    damage.push({ dice: m[1].replace(/\s+/g, ""), type: m[2] });
  }
  return { attack_bonus, damage: damage.length > 0 ? damage : undefined };
}

export function parseMonster(entry_key: string, name: string, zoneLines: string[]): { monster?: ParsedMonster; error?: string } {
  const typeLineIdx = zoneLines.findIndex((l) => TYPE_LINE_RE.test(l.trim()));
  if (typeLineIdx === -1) return { error: "ligne de type introuvable (taille/type/alignement)" };
  const typeLine = zoneLines[typeLineIdx].trim();
  const typeMatch = TYPE_LINE_RE.exec(typeLine)!;
  const size = typeMatch[1];
  const rest = typeLine.slice(size.length).trim();
  const [typeAndMaybeSwarm, alignment] = rest.split(/,\s*/, 2);
  const type = typeAndMaybeSwarm.replace(/s$/, "").trim();

  const traitsIdx = zoneLines.findIndex((l) => l.trim() === "Traits");
  const actionsIdx = zoneLines.findIndex((l) => l.trim() === "Actions");
  const preambleEnd = traitsIdx !== -1 ? traitsIdx : actionsIdx !== -1 ? actionsIdx : zoneLines.length;
  const preamble = zoneLines
    .slice(typeLineIdx + 1, preambleEnd)
    .filter((l) => !isFooterNoise(l.trim()))
    .join(" ");

  const acMatch = /\bAC (\d+)\b/.exec(preamble);
  const hpMatch = /\bHP (\d+) \((\d+d\d+)/.exec(preamble);
  if (!acMatch) return { error: "CA introuvable" };
  if (!hpMatch) return { error: "PV introuvables" };

  const abilities = parseAbilities(preamble);
  if (!abilities) return { error: "caracteristiques incompletes" };

  const speed = parseSpeed(preamble);
  if (!speed) return { error: "vitesse introuvable" };

  const tail = parseTailFields(preamble);
  if (!tail) return { error: "FP/PX/PB introuvables" };

  let traitsZone: string[] = [];
  let actionsZone: string[] = [];
  if (traitsIdx !== -1) {
    const end = actionsIdx !== -1 ? actionsIdx : zoneLines.length;
    traitsZone = zoneLines.slice(traitsIdx + 1, end);
  }
  if (actionsIdx !== -1) {
    // Le bloc `actions` du schema (comme pour la SRD 2014 deja importee,
    // cf. ingest-srd.ts actionsBlock) ne couvre que la section "Actions" —
    // jamais Bonus Actions/Reactions/Legendary Actions, qui suivent sans
    // separateur fiable sinon (verifie sur le Tarrasque).
    const rest = zoneLines.slice(actionsIdx + 1);
    const stopIdx = rest.findIndex((l) => /^(Bonus Actions|Reactions|Legendary Actions|Lair Actions)$/.test(l.trim()));
    actionsZone = stopIdx === -1 ? rest : rest.slice(0, stopIdx);
  }

  // Garde-fou contre la fuite d'un monstre voisin NON localise (donc jamais
  // une borne de zone) qui s'intercalerait avant le prochain monstre
  // localise : sa propre ligne de type ("Taille Type, Alignement") le
  // trahit meme sans connaitre son nom. Verifie sur le Tarrasque, dont les
  // Legendary Actions laissaient filer la zone jusque dans "Tough" (non
  // localise) puis au-dela.
  const traitsLeakIdx = traitsZone.findIndex((l) => TYPE_LINE_RE.test(l.trim()));
  if (traitsLeakIdx !== -1) traitsZone = traitsZone.slice(0, traitsLeakIdx);
  const actionsLeakIdx = actionsZone.findIndex((l) => TYPE_LINE_RE.test(l.trim()));
  if (actionsLeakIdx !== -1) actionsZone = actionsZone.slice(0, actionsLeakIdx);

  const traits = extractZoneEntries(traitsZone);
  const actionsRaw = extractZoneEntries(actionsZone);
  const actions = actionsRaw.map((a) => ({ name: a.name, description: a.description, ...parseActionDamage(a.description) }));

  return {
    monster: {
      entry_key,
      name,
      index: entry_key,
      size,
      type,
      alignment: (alignment ?? "").trim(),
      armor_class: Number(acMatch[1]),
      hit_points: Number(hpMatch[1]),
      hit_dice: hpMatch[2],
      speed,
      abilities,
      skills: tail.skills,
      saving_throws: [],
      senses: tail.senses,
      languages: tail.languages,
      challenge_rating: tail.challenge_rating,
      xp: tail.xp,
      proficiency_bonus: tail.proficiency_bonus,
      traits,
      actions,
    },
  };
}

/** La forme brute de `data/srd/srd-2024.json` (celle de l'API SRD), lue par ingest-srd.ts. */
function slug(name: string): string {
  return name.toLowerCase().replace(/\s+/g, "-");
}

export function toRawMonster(m: ParsedMonster, index: string): Record<string, unknown> {
  const proficiencies: Record<string, unknown>[] = [];
  for (const st of m.saving_throws) {
    proficiencies.push({ value: st.bonus, proficiency: { index: `saving-throw-${st.ability.toLowerCase()}`, name: `Saving Throw: ${st.ability.toUpperCase()}` } });
  }
  for (const sk of m.skills) {
    proficiencies.push({ value: sk.bonus, proficiency: { index: `skill-${slug(sk.name)}`, name: `Skill: ${sk.name}` } });
  }

  return {
    index,
    name: m.name,
    size: m.size,
    type: m.type,
    alignment: m.alignment,
    armor_class: [{ type: "natural", value: m.armor_class }],
    hit_points: m.hit_points,
    hit_dice: m.hit_dice,
    speed: m.speed,
    strength: m.abilities.str,
    dexterity: m.abilities.dex,
    constitution: m.abilities.con,
    intelligence: m.abilities.int,
    wisdom: m.abilities.wis,
    charisma: m.abilities.cha,
    proficiencies,
    senses: m.senses,
    languages: m.languages,
    challenge_rating: m.challenge_rating,
    xp: m.xp,
    proficiency_bonus: m.proficiency_bonus,
    special_abilities: m.traits.map((t) => ({ name: t.name, desc: t.description })),
    actions: m.actions.map((a) => ({
      name: a.name,
      desc: a.description,
      attack_bonus: a.attack_bonus,
      damage: (a.damage ?? []).map((d) => ({ damage_dice: d.dice, damage_type: d.type ? { name: d.type } : undefined })),
    })),
    // Marque explicitement une reconstruction manuelle depuis le PDF
    // officiel anglais (V1-D6), pas une source /2014/ ni une extraction
    // automatique 5e-bits — future execution de ce script ou de
    // extract-monster-statblocks-en.ts doit pouvoir distinguer "deja
    // corrige" de "encore en 2014".
    url: `/api/2024/monsters/${index}`,
  };
}

// Deja authentiquement sourcees 2024 (url /api/2024/... des l'origine,
// avant meme V1-D6 — Aboleth, Dragon noir/bleu adultes) : leur JSON
// d'origine porte une structure plus riche que ce que reconstruit
// extract-monster-statblocks-en.ts (sous-options de Multiattack, objets DC
// avec type/valeur, recharge...). Les reecrire avec la forme simplifiee de
// ce script serait une regression, pas une correction — jamais touchees
// ici, y compris quand --force-all les fait apparaitre dans la sortie du
// parseur pour verification.
