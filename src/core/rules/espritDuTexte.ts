import { vitessesDuTexte } from "./vitessesCreature";
import { parseFormula, type FormulaNode } from "@/src/core/formula";
import type { CreatureVariant } from "@/src/core/schemas/rule-blocks";

/**
 * V4-121 — lire la fiche texte d'un esprit convoqué (le tableau de champs
 * d'une fiche saisie en texte : `ac`, `hp`, `speed`, `resistances`…) en bloc
 * `stat_block` avec son profil en formules (brique C15) et ses variantes.
 *
 * Lecture fermée du français des fiches : « 11 + niveau du sort », « 50 + 10
 * par niveau de sort au-delà du 4e », « (terre) » pour une variante. Ce qui
 * ne se lit pas est refusé (`ok: false`), jamais deviné. Le texte des fiches
 * vit en base ; ce fichier ne contient que la grammaire (aucune donnée).
 */

export interface EntreeTexte {
  name: string;
  description: string;
}

export interface ActionLue extends EntreeTexte {
  damage?: { dice: FormulaNode; type?: string }[];
}

export type EspritLu = { ok: true; statBlock: Record<string, unknown>; actions: ActionLue[] } | { ok: false; erreurs: string[] };

const TAILLES: Readonly<Record<string, string>> = { TP: "Tiny", P: "Small", M: "Medium", G: "Large", TG: "Huge", Gig: "Gargantuan" };
const MODES: Readonly<Record<string, string>> = { vol: "fly", nage: "swim", escalade: "climb", fouissement: "burrow" };
const CARACS: Readonly<Record<string, string>> = { for: "str", dex: "dex", con: "con", int: "int", sag: "wis", cha: "cha" };
const DEGATS: Readonly<Record<string, string>> = {
  contondant: "bludgeoning",
  perforant: "piercing",
  tranchant: "slashing",
  force: "force",
  psychique: "psychic",
  radiant: "radiant",
  necrotique: "necrotic",
  feu: "fire",
  froid: "cold",
  foudre: "lightning",
  acide: "acid",
  poison: "poison",
  tonnerre: "thunder",
};

function plat(s: string): string {
  return s.normalize("NFD").replace(/\p{M}/gu, "").replace(/[’`]/g, "'").toLowerCase().trim();
}

/** Un type de dégâts français (« contondants », « de foudre ») en clé du SRD ; `null` sinon. */
function typeDeDegats(mot: string): string | null {
  const m = plat(mot).replace(/^(?:de |d')/, "").replace(/s$/, "");
  return DEGATS[m] ?? null;
}

/** Les étiquettes d'une parenthèse : « (terre, eau) » → [terre, eau]. Une mention chiffrée ou d'arrondi n'en est pas. */
function etiquettes(contenu: string): string[] {
  // Ni une mention chiffrée ou d'arrondi, ni le genre d'action (« (réaction) », « (action Bonus) ») : pas une variante.
  if (/\d|arrondi|^\+/.test(contenu) || /^(?:r[ée]action|action(?: bonus)?)$/i.test(contenu.trim())) return [];
  return contenu
    .split(/,|\bet\b|\bou\b/)
    .map((x) => x.trim())
    .filter((x) => x !== "");
}

/** Le texte sans ses parenthèses, et les étiquettes qu'elles portaient. */
function avecEtiquettes(texte: string): { sans: string; tags: string[] } {
  const tags: string[] = [];
  const sans = texte.replace(/\s*\(([^()]*)\)/g, (_m, c: string) => {
    const t = etiquettes(c);
    tags.push(...t);
    return t.length > 0 ? "" : _m;
  });
  return { sans: sans.trim(), tags };
}

function listeJson(v: string | undefined): string[] {
  if (!v) return [];
  try {
    const x: unknown = JSON.parse(v);
    return Array.isArray(x) ? x.filter((e): e is string => typeof e === "string") : [];
  } catch {
    // catch-attendu : un champ de liste écrit en texte simple compte pour une seule entrée.
    return [v];
  }
}

export function espritDuTexte(champs: Readonly<Record<string, string>>, blocs: { traits: readonly EntreeTexte[]; actions: readonly EntreeTexte[] }): EspritLu {
  const erreurs: string[] = [];
  const ordre: string[] = [];
  const noter = (tags: readonly string[]) => {
    for (const t of tags) if (!ordre.some((o) => plat(o) === plat(t))) ordre.push(t);
  };
  type Partiel = Partial<Omit<CreatureVariant, "id" | "label">>;
  const parVariante = new Map<string, Partiel>();
  const sur = (tag: string): Partiel => {
    const cle = plat(tag);
    if (!parVariante.has(cle)) parVariante.set(cle, {});
    return parVariante.get(cle)!;
  };
  const ajouter = (tag: string, champ: "damage_resistances" | "damage_immunities" | "condition_immunities" | "traits" | "actions", valeur: string) => {
    const p = sur(tag);
    p[champ] = [...(p[champ] ?? []), valeur];
  };

  // Les PV : « 20 (air) ou 30 (terre) + 10 par niveau de sort au-delà du 3e ».
  const pv = /^(.*?)\s*\+\s*(\d+)\s+par niveau de sort au-del[aà] du (\d+)/.exec(champs.hp ?? "");
  if (!pv) erreurs.push(`PV illisibles : « ${champs.hp ?? ""} »`);
  const base = pv ? Number(pv[3]) : 0;
  const pas = pv ? Number(pv[2]) : 0;
  const tetes = pv ? [...pv[1]!.matchAll(/(\d+)\s*(?:\(([^)]*)\))?/g)] : [];
  if (pv && tetes.length === 0) erreurs.push(`PV illisibles : « ${champs.hp ?? ""} »`);
  const pvDe = (n: number) => parseFormula(`${n} + ${pas} * ({slot.level} - ${base})`);
  for (const t of tetes) noter(etiquettes(t[2] ?? ""));

  // La CA : « 12 + niveau du sort », et « (+2 pour le défenseur) » pour une variante.
  const ca = /^(\d+)\s*\+\s*niveau du sort/.exec(champs.ac ?? "");
  if (!ca) erreurs.push(`CA illisible : « ${champs.ac ?? ""} »`);
  const caBase = ca ? Number(ca[1]) : 0;
  const caEnPlus = [...(champs.ac ?? "").matchAll(/\(\+(\d+) pour (?:le |la |les |l')?([^)]+)\)/g)];

  // Les vitesses : « 9 m ; vol 12 m stationnaire (air) ».
  const vitesse: Record<string, string> = {};
  for (const morceau of (champs.speed ?? "").split(/[;,]/).map((x) => x.trim()).filter(Boolean)) {
    const { sans, tags } = avecEtiquettes(morceau);
    const m = /^(?:(\p{L}+)\s+)?(\d+(?:[.,]\d+)?\s*m)(\s+stationnaire)?/u.exec(sans);
    if (!m) continue;
    const mode = m[1] ? (MODES[plat(m[1])] ?? plat(m[1])) : "walk";
    const valeur = `${m[2]}${m[3] ? " (stationnaire)" : ""}`;
    noter(tags);
    if (tags.length === 0) vitesse[mode] = valeur;
    for (const t of tags) {
      const p = sur(t);
      p.speed = { ...(p.speed ?? {}), ...vitessesDuTexte({ [mode]: valeur }) };
    }
  }

  // Résistances et immunités : un type de dégâts, sinon un état.
  const communes = { damage_resistances: [] as string[], damage_immunities: [] as string[], condition_immunities: [] as string[] };
  const lireDefenses = (liste: string[], champDegats: "damage_resistances" | "damage_immunities") => {
    for (const entree of liste) {
      const { sans, tags } = avecEtiquettes(entree);
      noter(tags);
      for (const mot of sans.split(/,|\bet\b/).map((x) => x.trim()).filter(Boolean)) {
        const type = typeDeDegats(mot);
        const champ = type ? champDegats : "condition_immunities";
        const valeur = type ?? mot;
        if (tags.length === 0) communes[champ].push(valeur);
        for (const t of tags) ajouter(t, champ, valeur);
      }
    }
  };
  lireDefenses(listeJson(champs.resistances), "damage_resistances");
  lireDefenses(listeJson(champs.immunities), "damage_immunities");

  // Les traits et les actions propres à une variante : leur nom porte l'étiquette.
  for (const t of blocs.traits) {
    const { tags } = avecEtiquettes(t.name);
    noter(tags);
    for (const v of tags) ajouter(v, "traits", t.name);
  }
  let multi: FormulaNode | undefined;
  const actions: ActionLue[] = blocs.actions.map((a) => {
    const { tags } = avecEtiquettes(a.name);
    noter(tags);
    for (const v of tags) ajouter(v, "actions", a.name);
    if (/niveau du sort\s*÷\s*2/.test(a.description) && /attaques multiples/i.test(a.name)) multi = parseFormula("floor({slot.level} / 2)");
    // Une attaque : un bonus d'attaque nommé, puis « XdY + N + niveau du sort » et le type.
    const des = /(\d+)d(\d+)(?:\s*\+\s*(\d+))?\s*\+\s*niveau du sort([^.;]*)/.exec(a.description);
    if (!/bonus\s*(?:=|égal)/i.test(a.description) || !des) return { ...a };
    const dice = parseFormula(`${des[1]}d${des[2]}${des[3] ? ` + ${des[3]}` : ""} + {slot.level}`);
    let commun: string | undefined;
    for (const piece of des[4]!.split(/,|\bou\b/)) {
      const { sans, tags: t } = avecEtiquettes(piece);
      if (sans === "" && t.length === 0) continue;
      const type = typeDeDegats(sans);
      if (!type) break;
      if (t.length === 0) commun ??= type;
      noter(t);
      for (const v of t) {
        sur(v).damage_type = type;
        commun ??= type;
      }
    }
    return { ...a, damage: [{ dice, ...(commun ? { type: commun } : {}) }] };
  });

  if (erreurs.length > 0) return { ok: false, erreurs };

  const variants: CreatureVariant[] = ordre.map((tag) => {
    const p = parVariante.get(plat(tag)) ?? {};
    const tete = tetes.find((t) => etiquettes(t[2] ?? "").some((x) => plat(x) === plat(tag)));
    const plus = caEnPlus.find((m) => plat(m[2]!) === plat(tag));
    return {
      id: plat(tag).replace(/[^a-z0-9]+/g, "-"),
      label: tag.charAt(0).toUpperCase() + tag.slice(1),
      ...(plus ? { armor_class: parseFormula(`${caBase + Number(plus[1])} + {slot.level}`) } : {}),
      ...(tete && tetes.length > 1 ? { hit_points: pvDe(Number(tete[1])) } : {}),
      ...p,
    };
  });
  const abilities = (() => {
    try {
      const x = JSON.parse(champs.abilities ?? "{}") as Record<string, unknown>;
      return Object.fromEntries(Object.entries(CARACS).map(([fr, en]) => [en, typeof x[fr] === "number" ? x[fr] : 10]));
    } catch {
      // catch-attendu : sans caractéristiques lisibles, 10 partout (le profil n'en dépend pas).
      return { str: 10, dex: 10, con: 10, int: 10, wis: 10, cha: 10 };
    }
  })();

  const statBlock: Record<string, unknown> = {
    size: TAILLES[champs.size ?? ""] ?? champs.size ?? "Medium",
    creature_type: champs.type ?? "",
    ...(champs.alignment ? { alignment: champs.alignment } : {}),
    armor_class: caBase + base,
    hit_points: Number(tetes[0]![1]),
    hit_dice: "",
    speed: vitessesDuTexte(vitesse),
    abilities,
    ...(communes.damage_resistances.length > 0 ? { damage_resistances: communes.damage_resistances } : {}),
    ...(communes.damage_immunities.length > 0 ? { damage_immunities: communes.damage_immunities } : {}),
    ...(communes.condition_immunities.length > 0 ? { condition_immunities: communes.condition_immunities } : {}),
    ...(champs.languages ? { languages: champs.languages } : {}),
    challenge_rating: 0,
    proficiency_bonus: 0,
    profile_formulas: {
      base_level: base,
      armor_class: parseFormula(`${caBase} + {slot.level}`),
      hit_points: pvDe(Number(tetes[0]![1])),
      proficiency_bonus: parseFormula("{proficiency}"),
      attack_bonus: parseFormula("{spell_attack_bonus}"),
      save_dc: parseFormula("{spell_save_dc}"),
      ...(multi ? { multiattack_count: multi } : {}),
      ...(variants.length > 0 ? { variants } : {}),
    },
  };
  return { ok: true, statBlock, actions };
}
