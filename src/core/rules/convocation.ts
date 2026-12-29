import { additiveTerms, evaluate, substituteRefs, UnknownReferenceError, type FormulaNode } from "@/src/core/formula";
import { chiffrerLeTexte } from "./compagnonPrimitif";
import type { Rng } from "@/src/core/dice/rng";
import type { CreatureVariant, StatBlockBlockData } from "@/src/core/schemas/rule-blocks";
import type { CreatureActionPlay } from "@/src/core/schemas/rule-blocks/creatureBlocks";
import { figerCavaliers } from "./pouvoirsDuConvoque";
import type { NpcAttack, NpcDamage } from "./npcRolls";
import { zCreatureChoices, type CreatureChoices, type EffectNode } from "./triggers";
import { varianteDansLaPhrase } from "./varianteDansLaPhrase";
import type { ZoneFigee } from "./zones";

/**
 * V4-117 (brique C15) — le profil d'une créature convoquée, calculé au lancer
 * depuis les formules de sa fiche (`stat_block.profile_formulas`) et les
 * nombres du lancer : `slot.level` (le niveau de l'emplacement) et ceux du
 * lanceur (`proficiency`, `spell_attack_bonus`, `spell_save_dc`…).
 *
 * Le profil n'est jamais stocké sur la fiche (règle 16) : le service le pose
 * sur la ligne de combat de la créature, qui disparaît avec elle.
 */
export interface CreatureProfile {
  armor_class: number;
  hit_points: number;
  /** `null` : la formule lit un nombre du lanceur qu'on n'a pas (la carte du sort, hors lancer). */
  proficiency_bonus: number | null;
  attack_bonus: number | null;
  save_dc: number | null;
  /** Le nombre d'attaques de la multiattaque, quand la fiche le fait suivre le niveau. */
  multiattack_count: number | null;
  /** V4-197 (Asservissement) : les PV temporaires que la variante donne à la convocation. */
  temp_hp?: number;
  /** V4-197 (Asservissement) : les dégâts de plus, une fois par tour, contre une créature marquée par le maître. */
  bonus_vs_marked?: { effectPrefix: string; count: number; faces: number; damageType: string };
}

/**
 * Des dés dans un profil comptent leur moyenne : le même profil pour toute la
 * table, sans tirage caché (le SRD donne des PV fixes à chaque convocation).
 */
const SANS_TIRAGE: Rng = { nextInt: () => 0 };

/** `undefined` : pas de formule ; `null` : la formule lit un nombre absent. */
function valeur(node: FormulaNode | undefined, refs: Readonly<Record<string, number>>): number | null | undefined {
  if (!node) return undefined;
  try {
    return Math.floor(evaluate(node, refs, SANS_TIRAGE, "average").value);
  } catch (err) {
    // catch-attendu : un nombre du lanceur manque (carte du sort sans lanceur) ; toute autre erreur remonte.
    if (err instanceof UnknownReferenceError) return null;
    throw err;
  }
}

/** V4-121 — la variante `id` du profil ; `null` : pas de variante de ce nom (ou aucune choisie). */
export function varianteDuProfil(stat: StatBlockBlockData, id: string | null | undefined): CreatureVariant | null {
  if (!id) return null;
  return stat.profile_formulas?.variants?.find((v) => v.id === id) ?? null;
}

/**
 * V4-121 — les traits ou actions de la variante choisie : ceux qu'elle nomme,
 * et ceux qu'aucune variante ne nomme (communs). Sans variante choisie, tout
 * (la carte du sort avant le choix).
 */
export function entreesDeLaVariante<T extends { name: string }>(entrees: readonly T[], stat: StatBlockBlockData, id: string | null | undefined): T[] {
  const variantes = stat.profile_formulas?.variants ?? [];
  const choisie = varianteDuProfil(stat, id);
  if (!choisie) return [...entrees];
  const propres = new Set(variantes.flatMap((v) => [...(v.traits ?? []), ...(v.actions ?? [])]));
  const siennes = new Set([...(choisie.traits ?? []), ...(choisie.actions ?? [])]);
  return entrees.filter((e) => !propres.has(e.name) || siennes.has(e.name));
}

export function creatureProfile(stat: StatBlockBlockData, refs: Readonly<Record<string, number>>, varianteId?: string | null): CreatureProfile {
  const pf = stat.profile_formulas;
  const variante = varianteDuProfil(stat, varianteId);
  const ca = valeur(variante?.armor_class ?? pf?.armor_class, refs);
  const pv = valeur(variante?.hit_points ?? pf?.hit_points, refs);
  const pb = valeur(pf?.proficiency_bonus, refs);
  return {
    // La CA et les PV ne sont jamais inconnus : sans la formule (ou sans ses nombres), la fiche fait foi.
    armor_class: Math.max(1, ca ?? stat.armor_class),
    hit_points: Math.max(1, pv ?? stat.hit_points),
    proficiency_bonus: pb === undefined ? stat.proficiency_bonus : pb,
    attack_bonus: valeur(pf?.attack_bonus, refs) ?? null,
    save_dc: valeur(pf?.save_dc, refs) ?? null,
    multiattack_count: valeur(pf?.multiattack_count, refs) ?? null,
    ...(() => {
      const pvt = valeur(variante?.temp_hp, refs);
      return pvt !== undefined && pvt !== null && pvt > 0 ? { temp_hp: pvt } : {};
    })(),
    ...(() => {
      const b = variante?.bonus_vs_marked;
      return b ? { bonus_vs_marked: { effectPrefix: b.effect_prefix, count: b.dice.count, faces: b.dice.faces, damageType: b.damage_type } } : {};
    })(),
  };
}

const nomPlat = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();

/** Le trait « Repli aérien » (« Flyby »), par son nom. */
export function estVolSansOpportunite(nom: string): boolean {
  return ["flyby", "repli aerien"].includes(nomPlat(nom));
}

/**
 * V4-197 (Repli aérien ; « Flyby » du SRD) — une créature qui vole et porte ce trait (celui de sa forme, pour une
 * convocation) ne provoque pas d'attaque d'opportunité en quittant une allonge. Sur un plan qui ne dit pas le mode du
 * pas, une créature qui a une vitesse de vol est tenue pour voler. Pur.
 */
export function volSansOpportunite(stat: StatBlockBlockData, traits: readonly { name: string }[], libelle: string): boolean {
  const variante = varianteDuProfil(stat, varianteDeLEtiquette(stat, libelle));
  const vole = (variante?.speed?.fly ?? stat.speed.fly) !== undefined;
  if (!vole) return false;
  return entreesDeLaVariante(traits, stat, variante?.id).some((t) => estVolSansOpportunite(t.name));
}

/** V4-197 (Créatures fantasmagoriques) : la moitié des points de vie, arrondie à l'inférieur, jamais sous 1. */
export function moitieDesPv(pv: number): number {
  return Math.max(1, Math.floor(pv / 2));
}

/** Les niveaux d'emplacement du sélecteur de la carte : du niveau de base au 9 ; aucun sans profil en formules. */
export function slotLevelsOfProfile(stat: StatBlockBlockData): number[] {
  const base = stat.profile_formulas?.base_level;
  if (base === undefined) return [];
  return Array.from({ length: 10 - Math.max(1, base) }, (_, i) => Math.max(1, base) + i);
}

/**
 * V4-166 — le niveau d'emplacement d'une créature convoquée, relu dans ses PV maximum : la ligne de combat ne garde
 * pas le niveau du sort, mais le profil (« 5 + 10 × niveau ») n'en donne qu'un pour ces PV-là. `null` quand aucun
 * niveau, ou plusieurs, tombent juste : la formule reste alors à lire à la main plutôt que chiffrée au hasard.
 */
export function niveauDuConvoque(stat: StatBlockBlockData, refs: Readonly<Record<string, number>>, varianteId: string | null, pvMax: number | null): number | null {
  if (pvMax === null) return null;
  const justes = slotLevelsOfProfile(stat).filter((n) => creatureProfile(stat, { ...refs, "slot.level": n }, varianteId).hit_points === pvMax);
  return justes.length === 1 ? justes[0]! : null;
}

function refsDe(node: FormulaNode, out: Set<string>): void {
  if (node.op === "ref") {
    out.add(node.name);
    return;
  }
  if (node.op === "dice") {
    if (typeof node.count !== "number") refsDe(node.count, out);
    if (typeof node.faces !== "number") refsDe(node.faces, out);
    return;
  }
  if ("args" in node) for (const a of node.args) refsDe(a, out);
}

/** Les nombres que lisent les formules du profil, triés : ce que le lancer doit fournir. */
export function profileFormulaRefs(stat: StatBlockBlockData): string[] {
  const out = new Set<string>();
  const pf = stat.profile_formulas;
  if (pf) {
    for (const node of [pf.armor_class, pf.hit_points, pf.proficiency_bonus, pf.attack_bonus, pf.save_dc, pf.multiattack_count]) if (node) refsDe(node, out);
    for (const v of pf.variants ?? []) for (const node of [v.armor_class, v.hit_points]) if (node) refsDe(node, out);
  }
  return [...out].sort();
}

/**
 * Les créatures que cite une fiche par ses effets `summon` (activation,
 * charge d'effets, variantes, déclencheurs), dans l'ordre, sans doublon :
 * la fiche de sort en montre la carte (esquisse A de l'auteur, V4-117).
 */
export function summonedCreatureKeys(blocks: readonly { blockType: string; data: unknown }[]): string[] {
  const out: string[] = [];
  const visiter = (v: unknown): void => {
    if (Array.isArray(v)) {
      for (const x of v) visiter(x);
      return;
    }
    if (v === null || typeof v !== "object") return;
    const o = v as Record<string, unknown>;
    // V4-122 : une convocation à formes au choix a sa propre rangée (`formesAuChoix`), pas une carte par défaut.
    if (o.action === "summon" && o.creature_choices === undefined && typeof o.creature === "string" && o.creature !== "" && !out.includes(o.creature)) out.push(o.creature);
    for (const x of Object.values(o)) visiter(x);
  };
  for (const b of blocks) visiter(b.data);
  return out;
}

/** Une action de la fiche d'une créature (bloc `actions`), telle que la lit le moteur. */
export interface ActionDeConvoque {
  name: string;
  description: string;
  attack_bonus?: number;
  damage?: readonly { dice: FormulaNode; type?: string }[];
  play?: CreatureActionPlay;
}

const SAUVEGARDE_DANS_LE_TEXTE = /\b(?:JS|Saving Throw|sauvegarde)\b/i;
const A_DISTANCE = /\b(?:distance|ranged)\b/i;
const AU_CONTACT = /\b(?:corps à corps|melee)\b/i;

/** Un nombre de la formule, évalué sans dé avec les nombres du lancer ; `null` s'il en manque un. */
function nombre(node: number | FormulaNode, refs: Readonly<Record<string, number>>): number | null {
  if (typeof node === "number") return node;
  const v = valeur(node, refs);
  return v === undefined ? null : v;
}

/** `1d6 + 4 + {slot.level}` au niveau 6 → 1d6 + 10 ; `null` si la formule a deux dés ou un nombre absent. */
function degatsDeConvoque(dice: FormulaNode, type: string | undefined, refs: Readonly<Record<string, number>>): NpcDamage | null {
  let count = 0;
  let faces = 0;
  let bonus = 0;
  for (const terme of additiveTerms(dice)) {
    if (terme.op === "dice") {
      if (count > 0 || terme.keep) return null;
      const c = nombre(terme.count, refs);
      const fa = nombre(terme.faces, refs);
      if (c === null || fa === null) return null;
      count = c;
      faces = fa;
    } else {
      const v = nombre(terme, refs);
      if (v === null) return null;
      bonus += v;
    }
  }
  return { count, faces, bonus, type: (type ?? "").toLowerCase() };
}

/**
 * V4-123 — les attaques qu'une créature convoquée joue à son tour, depuis les
 * actions de sa fiche et son profil du lancer : une action qui inflige des
 * dégâts sans jet de sauvegarde est une attaque ; son bonus vient de l'action
 * ou du profil (`attack_bonus`, souvent celui du lanceur). Sans bonus connu,
 * aucune attaque n'est inventée. `parTour` : la multiattaque du profil, sinon 1.
 * Une action à sauvegarde (le Souffle) n'est pas jouée ici.
 */
export function attaquesDuConvoque(
  actions: readonly ActionDeConvoque[],
  profil: CreatureProfile,
  refs: Readonly<Record<string, number>>,
  /** V4-121 : la variante choisie impose son type de dégâts (les actions se filtrent avant, `entreesDeLaVariante`). */
  variante: CreatureVariant | null = null,
): { attaques: NpcAttack[]; parTour: number } {
  const attaques: NpcAttack[] = [];
  for (const action of actions) {
    if (!action.damage || action.damage.length === 0) continue;
    if (SAUVEGARDE_DANS_LE_TEXTE.test(action.description)) continue;
    const attackBonus = action.attack_bonus ?? profil.attack_bonus;
    if (attackBonus === null) continue;
    const damage = action.damage.map((d) => degatsDeConvoque(d.dice, variante?.damage_type ?? d.type, refs));
    if (damage.some((d) => d === null)) continue;
    const ranged = A_DISTANCE.test(action.description);
    const melee = AU_CONTACT.test(action.description) || !ranged;
    // V4-258 : ce que la touche fait en plus (un état, des PV temporaires, une téléportation).
    const cavaliers = figerCavaliers(action.play?.riders, refs);
    attaques.push({ name: action.name, melee, ranged, attackBonus, damage: damage as NpcDamage[], ...(cavaliers.length > 0 ? { cavaliers } : {}) });
  }
  return { attaques, parTour: Math.max(1, profil.multiattack_count ?? 1) };
}

/** Minuscules sans accents ni apostrophe courbe, pour comparer des noms. */
function plat(s: string): string {
  return s.normalize("NFD").replace(/\p{M}/gu, "").replace(/[’`]/g, "'").toLowerCase();
}

function echappe(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** La première position d’un des noms dans le texte, en mot entier ; `null` sinon. */
function positionDuNom(texte: string, noms: readonly string[]): { index: number; fin: number } | null {
  let meilleur: { index: number; fin: number } | null = null;
  for (const nom of noms) {
    const n = plat(nom).trim();
    if (!n) continue;
    const m = new RegExp(`(?<![\\p{L}\\d])${echappe(n)}(?![\\p{L}\\d])`, "u").exec(texte);
    if (m && (!meilleur || m.index < meilleur.index)) meilleur = { index: m.index, fin: m.index + m[0].length };
  }
  return meilleur;
}

const DETERMINANT = "(?:(?:le|la|les|mon|ma|mes|notre|l')\\s*)?";
const ORDONNER = "(?:j'|je\\s+)?(?:ordonne|commande|demande|crie|dis)\\s+(?:a|au|aux)\\s+";

/**
 * V4-123 — la phrase donne-t-elle un ordre à une créature convoquée ? Le
 * convoqué est le sujet (« Le dragon attaque le garde », « Dragon, frappe ! »)
 * ou celui à qui l'on ordonne (« J'ordonne à l'esprit de frapper… »), et un
 * verbe suit son nom. La cible est le premier adversaire nommé après lui ;
 * sans cible, le convoqué se protège (il esquive). Une phrase du personnage
 * qui nomme le convoqué en complément (« Je soigne le dragon ») n'est pas un
 * ordre. Le moteur lit, l'IA n'interprète rien (règle 8).
 */
export function ordreAuConvoque(
  text: string,
  convoques: readonly { id: string; noms: readonly string[] }[],
  cibles: readonly { id: string; noms: readonly string[] }[],
): { convoqueId: string; cibleId: string | null } | null {
  const texte = plat(text).trim();
  for (const convoque of convoques) {
    const pos = positionDuNom(texte, convoque.noms);
    if (!pos) continue;
    const avant = texte.slice(0, pos.index);
    const enSujet = new RegExp(`^${DETERMINANT}$`).test(avant);
    const enDestinataire = new RegExp(`^${ORDONNER}${DETERMINANT}$`).test(avant);
    if (!enSujet && !enDestinataire) continue;
    const reste = texte.slice(pos.fin);
    if (!/\p{L}/u.test(reste)) continue;
    let cible: { id: string; index: number } | null = null;
    for (const c of cibles) {
      const p = positionDuNom(reste, c.noms);
      if (p && (!cible || p.index < cible.index)) cible = { id: c.id, index: p.index };
    }
    return { convoqueId: convoque.id, cibleId: cible?.id ?? null };
  }
  return null;
}

type EffetLu = { action: string; creature?: string; count?: FormulaNode; variant?: string };

/**
 * V4-123 — les créatures qu'une activation de sort convoque, avec leur nombre
 * évalué au lancer (`count` peut suivre le niveau). V4-121 : quand l'activation
 * a des variantes (air, terre…), celle que nomme la phrase, sinon la première
 * (`varianteParDefaut` le dit, pour que le fait l'annonce).
 */
export function convocationsDeLActivation(
  activations: readonly { effects: readonly EffetLu[]; variants?: readonly { id: string; label: Readonly<Record<string, string>>; effects: readonly EffetLu[] }[] | null }[],
  refs: Readonly<Record<string, number>>,
  texte = "",
  durables: readonly { id: string; label: { fr?: string; en?: string } }[] = [],
): { creature: string; count: number; variant?: string; varianteParDefaut?: boolean }[] {
  const premiere = activations[0];
  if (!premiere) return [];
  const lire = (effets: readonly EffetLu[]) =>
    effets.flatMap((e) => {
      if (e.action !== "summon" || !e.creature) return [];
      const n = e.count ? valeur(e.count, refs) : 1;
      return [{ creature: e.creature, count: Math.max(1, n ?? 1), ...(e.variant ? { variant: e.variant } : {}) }];
    });
  const communes = lire(premiere.effects);
  const variantes = premiere.variants ?? [];
  if (variantes.length === 0) return communes;
  const phrase = plat(texte);
  // V4-197 (Asservissement) : la variante qui a le plus de mots dans la phrase (« slaad sans concentration » : la
  // jumelle sans concentration, pas le slaad) ; sinon la première nommée en entier.
  const parSesMots = varianteDansLaPhrase({ variants: variantes, durable_effects: durables }, texte);
  const nommee = variantes.find((v) => v.id === parSesMots) ?? variantes.find((v) => [v.id, ...Object.values(v.label)].some((n) => positionDuNom(phrase, [n]) !== null));
  const choisie = nommee ?? variantes[0]!;
  return [...communes, ...lire(choisie.effects).map((c) => ({ ...c, varianteParDefaut: nommee === undefined }))];
}

const MOTS_VIDES = new Set(["convocation", "appel", "invocation", "esprit"]);

/**
 * V4-123 — les noms par lesquels la phrase désigne une créature convoquée :
 * le sien (« Esprit draconique »), ses mots (« esprit », « draconique »), et
 * ceux du sort qui la nomment (« dragon » de « Convocation de dragon »).
 */
export function nomsDuConvoque(label: string, sort: string): string[] {
  const mots = (s: string, vides: boolean) =>
    s
      .split(/[\s'’\-,]+/)
      .map((m) => m.trim())
      .filter((m) => m.length >= 4 && !(vides && MOTS_VIDES.has(plat(m))));
  return [...new Set([label, ...mots(label, false), ...mots(sort, true)])];
}

/**
 * V4-122 — les formes au choix des convocations d'une fiche (Appel de
 * familier : chauve-souris, chat… ou une autre bête de FP 0), dans l'ordre,
 * sans doublon : la fiche du sort en montre la rangée de formes (esquisse A).
 */
export function formesAuChoix(blocks: readonly { blockType: string; data: unknown }[]): CreatureChoices[] {
  const out: CreatureChoices[] = [];
  const vues = new Set<string>();
  const visiter = (v: unknown): void => {
    if (Array.isArray(v)) {
      for (const x of v) visiter(x);
      return;
    }
    if (v === null || typeof v !== "object") return;
    const o = v as Record<string, unknown>;
    if (o.action === "summon") {
      const lu = zCreatureChoices.safeParse(o.creature_choices);
      if (lu.success && !vues.has(JSON.stringify(lu.data))) {
        vues.add(JSON.stringify(lu.data));
        out.push(lu.data);
      }
    }
    for (const x of Object.values(o)) visiter(x);
  };
  for (const b of blocks) visiter(b.data);
  return out;
}

/** Ce que le moteur lit d'une fiche de créature pour admettre « une autre bête de FP 0 ». */
export interface NatureDeCreature {
  creature_type: string;
  challenge_rating: number;
}

/**
 * V4-122 — la forme choisie est-elle permise ? Une des formes listées, ou,
 * si la convocation l'admet, une créature du bon type et de FP au plus
 * `cr_max` (sa fiche le dit ; sans fiche lue, non).
 */
export function creatureAdmise(choix: CreatureChoices, cle: string, nature: NatureDeCreature | null): boolean {
  if (choix.keys.includes(cle)) return true;
  if (!choix.other || !nature) return false;
  return nature.creature_type.toLowerCase() === choix.other.creature_type.toLowerCase() && nature.challenge_rating <= choix.other.cr_max;
}

/** V4-122 — les formes au choix d'une liste d'effets (la première convocation qui en porte), pour vérifier le choix. */
export function choixDesEffets(effets: readonly EffectNode[]): CreatureChoices | null {
  for (const e of effets) if (e.action === "summon" && e.creature_choices) return e.creature_choices;
  return null;
}

/**
 * V4-122 — la liste d'effets avec la forme choisie : chaque convocation à
 * formes au choix convoque `cle` (déjà vérifiée par `creatureAdmise`).
 */
export function avecLaCreatureChoisie(effets: readonly EffectNode[], cle: string): EffectNode[] {
  return effets.map((e) => {
    if (e.action !== "summon" || !e.creature_choices) return e;
    const choisie: EffectNode = { ...e, creature: cle };
    delete choisie.creature_choices;
    return choisie;
  });
}

// ---------------------------------------------------------------------------
// V4-184 — les actions bonus de la monture d'outre-monde (Appel de destrier)
// ---------------------------------------------------------------------------

/** Ce que la monture d'outre-monde est, choisi au lancer (« Celestial, Fey, or Fiend (Your Choice) »). */
export type GenreDeMonture = "celestial" | "fey" | "fiend";

const GENRES_DANS_LA_PHRASE: readonly [GenreDeMonture, RegExp][] = [
  ["fiend", /\b(?:fielon(?:ne)?s?|fiend|infernale?s?|demoniaques?)\b/],
  ["fey", /\b(?:fee|feerique|fey)\b/],
  ["celestial", /\b(?:celestes?|celestial)\b/],
];

/**
 * V4-184 — le genre de monture que nomme la phrase du lancer (« j'appelle une monture fiélonne ») ; aucun nommé : céleste
 * (choix d'auteur, la monture du paladin la plus courante). Le moteur lit, il n'interprète rien.
 */
export function genreDeMonture(texte: string): { genre: GenreDeMonture; nomme: boolean } {
  const phrase = plat(texte);
  for (const [genre, motif] of GENRES_DANS_LA_PHRASE) if (motif.test(phrase)) return { genre, nomme: true };
  return { genre: "celestial", nomme: false };
}

/** Une action bonus de créature convoquée que le tour solo sait jouer, chiffrée au lancer. */
export type ActionBonusDeConvoque =
  | { kind: "regard"; nom: string; cle: string; ability: "wis"; dc: number; portee: number; etat: "frightened" }
  | { kind: "soin"; nom: string; cle: string; count: number; faces: number; bonus: number; portee: number; action?: true }
  /** V4-197 (Convocation de fée) : la Foulée féerique, à chaque tour, puis ce que fait son humeur. */
  | { kind: "foulee"; nom: string; cle: string; portee: number; humeur: HumeurDeFoulee | null; dc: number | null };

export const HUMEURS_DE_FOULEE = ["furibonde", "rieuse", "espiegle"] as const;
export type HumeurDeFoulee = (typeof HUMEURS_DE_FOULEE)[number];
const HUMEUR_EN: Readonly<Record<string, HumeurDeFoulee>> = { fuming: "furibonde", mirthful: "rieuse", tricksy: "espiegle" };
const FOULEE = /^(?:foulee feerique|fey step)\b/;
const PORTEE_DE_FOULEE = /(?:jusqu'a ([\d,]+) m|up to (\d+) feet)/;

/**
 * V4-197 (Convocation de fée) — la Foulée féerique de l'esprit féerique, lue de ses actions (« Foulée féerique (action
 * Bonus) ») : sa portée de téléportation (9 m par défaut), l'humeur de sa forme (furibonde : l'avantage à sa prochaine
 * attaque du tour ; rieuse : une créature à 3 m charmée sur une sauvegarde de Sagesse ratée ; espiègle : un cube de
 * ténèbres magiques) et le DD des sorts de son maître. Sans limite d'usage : elle revient à chaque tour. `null` : pas
 * de Foulée.
 */
export function fouleeDeLEsprit(actions: readonly { name: string; description: string }[], varianteId: string | null | undefined, dc: number | null): Extract<ActionBonusDeConvoque, { kind: "foulee" }> | null {
  const a = actions.find((x) => FOULEE.test(plat(x.name)));
  if (!a) return null;
  const m = PORTEE_DE_FOULEE.exec(plat(a.description));
  const portee = m ? metresDe(m[2], m[1]) : 9;
  const v = varianteId ? plat(varianteId) : null;
  const humeur = v === null ? null : ((HUMEURS_DE_FOULEE as readonly string[]).includes(v) ? (v as HumeurDeFoulee) : (HUMEUR_EN[v] ?? null));
  return { kind: "foulee", nom: a.name.replace(/\s*\(.*$/, "").trim(), cle: "foulee-feerique", portee, humeur, dc };
}

/** V4-197 (Foulée féerique, humeur espiègle) — le cube de 3 m de ténèbres magiques, posé sur son objet (un point du plan). */
export function zoneDeTenebresDeFoulee(): ZoneFigee {
  return { area: { shape: "cube", size: 3, origin: "point" }, anchor: "spell_object", affects: "all", scene: { darkness: "magical" } };
}

const SEULEMENT: readonly [GenreDeMonture, RegExp][] = [
  ["fiend", /\b(?:fiend only|fielon uniquement)\b/],
  ["fey", /\b(?:fey only|fee uniquement)\b/],
  ["celestial", /\b(?:celestial only|celeste uniquement)\b/],
];
const REGARD_EFFRAYANT = /(?:wisdom saving throw: dc equals your spell save dc|js sagesse : votre dd de sauvegarde des sorts).*?(?:within (\d+) feet|dans un rayon de ([\d,]+) m).*?(?:frightened condition until the end of your next turn|etat effraye jusqu'a la fin de votre tour suivant)/;
const SOIN_AU_CONTACT = /(?:within (\d+) feet of the steed regains a number of hit points equal to|dans un rayon de ([\d,]+) m de la monture recupere un nombre de points de vie egal a) (\d+)d(\d+) (?:plus the spell's level|\+ le niveau du sort)/;

const metresDe = (pieds: string | undefined, metres: string | undefined): number => (pieds ? Number(pieds) * 0.3 : Number((metres ?? "0").replace(",", ".")));

/**
 * V4-184 — le genre qu'une action réserve (« Fiend Only », « Fiélon uniquement ») et ce qu'elle fait, si le tour solo
 * sait le jouer : le Regard fiélon (Effrayé jusqu'à la fin du prochain tour du maître) et le Contact guérisseur
 * (2d8 + le niveau du sort au contact). `null` : une autre action. La clé (`cle`) porte son usage (« recharge après
 * un Repos long »), décompté sur la ligne de la monture.
 */
export function actionBonusDeMonture(
  action: { name: string; description: string },
  refs: Readonly<Record<string, number>>,
  dc: number | null,
): { genre: GenreDeMonture; action: ActionBonusDeConvoque | null } | null {
  const nom = plat(action.name);
  const genre = SEULEMENT.find(([, m]) => m.test(nom))?.[0];
  if (!genre) return null;
  const texte = plat(action.description).replace(/\s+/g, " ");
  const court = action.name.replace(/\s*\(.*$/, "").trim();
  const cle = `monture:${plat(court).replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}`;
  const regard = REGARD_EFFRAYANT.exec(texte);
  if (regard && dc !== null) return { genre, action: { kind: "regard", nom: court, cle, ability: "wis", dc, portee: metresDe(regard[1], regard[2]), etat: "frightened" } };
  const soin = SOIN_AU_CONTACT.exec(texte);
  const niveau = refs["slot.level"];
  if (soin && niveau !== undefined) return { genre, action: { kind: "soin", nom: court, cle, count: Number(soin[3]), faces: Number(soin[4]), bonus: niveau, portee: metresDe(soin[1], soin[2]) } };
  return { genre, action: null };
}

/** V4-184 — les actions bonus que la monture de ce genre joue en solo (celles des autres genres ne sont pas à elle). */
export function actionsBonusDeMonture(actions: readonly { name: string; description: string }[], genre: GenreDeMonture, refs: Readonly<Record<string, number>>, dc: number | null): ActionBonusDeConvoque[] {
  return actions.flatMap((a) => {
    const lu = actionBonusDeMonture(a, refs, dc);
    return lu && lu.genre === genre && lu.action ? [lu.action] : [];
  });
}

const MOT_DU_GENRE: Readonly<Record<GenreDeMonture, string>> = { celestial: "(?:celestial|celeste)", fey: "(?:fey|fee)", fiend: "(?:fiend|fielon)" };
const TYPES_FR: Readonly<Record<string, string>> = { radiants: "radiant", psychiques: "psychic", necrotiques: "necrotic", tranchants: "slashing", perforants: "piercing", contondants: "bludgeoning" };

/**
 * V4-184 — le type de dégâts que l'action donne à ce genre (« Radiant (Celestial), Psychic (Fey), or Necrotic
 * (Fiend) damage », « dégâts radiants (Céleste), psychiques (Fée) ou nécrotiques (Fiélon) ») ; `null` : l'action ne
 * le fait pas suivre le genre.
 */
export function typeDeDegatsDuGenre(description: string, genre: GenreDeMonture): string | null {
  const m = new RegExp(`([a-z]+) \\(${MOT_DU_GENRE[genre]}\\)`).exec(plat(description));
  if (!m) return null;
  const mot = m[1]!;
  return TYPES_FR[mot] ?? (/^(acid|bludgeoning|cold|fire|force|lightning|necrotic|piercing|poison|psychic|radiant|slashing|thunder)$/.test(mot) ? mot : null);
}

/**
 * V4-197 (Compagnon primitif, à la table) — les actions d'une créature convoquée chiffrées avec les nombres de son
 * maître, telles que la table les joue : le bonus d'attaque du profil (« bonus égal à votre modificateur d'attaque des
 * sorts ») quand l'action n'en écrit pas, les dés de dégâts sans référence, le type de dégâts de la variante, et le
 * texte chiffré. Un nombre absent (le niveau d'un sort que la ligne ne garde pas) laisse la formule telle quelle.
 * Sans profil en formules, rien ne change.
 */
export function actionsChiffrees<T extends { name: string; description?: string; attack_bonus?: number; damage?: { dice: FormulaNode; type?: string }[] }>(
  actions: readonly T[],
  stat: StatBlockBlockData | null,
  refs: Readonly<Record<string, number>>,
  varianteId: string | null,
): T[] {
  if (!stat?.profile_formulas) return [...actions];
  const profil = creatureProfile(stat, refs, varianteId);
  const variante = varianteDuProfil(stat, varianteId);
  const sansRef = (n: FormulaNode): FormulaNode => {
    try {
      return substituteRefs(n, refs);
    } catch (err) {
      // catch-attendu : un nombre du maître manque (le niveau d'un sort) ; la formule reste à lire à la main.
      if (err instanceof Error && err.message.startsWith("référence inconnue")) return n;
      throw err;
    }
  };
  return entreesDeLaVariante(actions, stat, varianteId).map((a) => {
    const attaque = a.attack_bonus === undefined && (a.damage?.length ?? 0) > 0 && profil.attack_bonus !== null && !SAUVEGARDE_DANS_LE_TEXTE.test(a.description ?? "");
    return {
      ...a,
      ...(a.description !== undefined ? { description: chiffrerLeTexte(a.description, refs) } : {}),
      ...(attaque ? { attack_bonus: profil.attack_bonus! } : {}),
      ...(a.damage ? { damage: a.damage.map((d) => ({ ...d, dice: sansRef(d.dice), ...((variante?.damage_type ?? d.type) ? { type: variante?.damage_type ?? d.type } : {}) })) } : {}),
    };
  });
}

/** La variante qu'une étiquette de ligne nomme entre parenthèses (« Bête des terres (perforante) ») ; `null` : aucune. */
export function varianteDeLEtiquette(stat: StatBlockBlockData | null, label: string): string | null {
  const dans = plat(label);
  return stat?.profile_formulas?.variants?.find((v) => dans.includes(`(${plat(v.label)})`))?.id ?? null;
}

/**
 * V4-197 (Asservissement, à la table) — les dés de plus de la variante d'une créature convoquée contre une créature
 * marquée par son maître, lus de son étiquette (« Esprit (Slaad, asservi) ») ; `null` si sa variante n'en donne pas.
 */
export function contreMarqueDeLEtiquette(stat: StatBlockBlockData | null, label: string): { effectPrefix: string; count: number; faces: number; damageType: string } | null {
  const id = varianteDeLEtiquette(stat, label);
  const b = id ? stat?.profile_formulas?.variants?.find((v) => v.id === id)?.bonus_vs_marked : undefined;
  return b ? { effectPrefix: b.effect_prefix, count: b.dice.count, faces: b.dice.faces, damageType: b.damage_type } : null;
}

/** V4-197 (Convocation d'aberration) — une aura qui frappe au début du tour de la créature convoquée. */
export interface AuraDeDebutDeTour {
  nom: string;
  metres: number;
  ability: "str" | "dex" | "con" | "int" | "wis" | "cha";
  count: number;
  faces: number;
  type: string;
}

const CARAC_FR: Readonly<Record<string, AuraDeDebutDeTour["ability"]>> = { force: "str", dexterite: "dex", constitution: "con", intelligence: "int", sagesse: "wis", charisme: "cha" };
const TYPE_DE_DEGATS_FR: Readonly<Record<string, string>> = { psychiques: "psychic", necrotiques: "necrotic", radiants: "radiant", "de feu": "fire", "de froid": "cold", "de foudre": "lightning", "de tonnerre": "thunder", "d'acide": "acid", "de poison": "poison", "de force": "force" };

/**
 * L'Aura des murmures du flagelleur mental, lue dans le texte français de ses traits : « au début de son tour, […]
 * chaque créature autre que le lanceur à 1,50 m de lui fait un JS de Sagesse contre le DD des sorts du lanceur ou subit
 * 2d6 dégâts psychiques ». Le DD est celui du profil. `null` : aucun trait de cette forme.
 */
export function auraDeDebutDeTour(traits: readonly { name: string; text: string }[]): AuraDeDebutDeTour | null {
  for (const t of traits) {
    const x = t.text.normalize("NFD").replace(/\p{M}/gu, "").replace(/\s+/g, " ").toLowerCase();
    const m = /au debut de son tour.*?chaque creature autre que (?:le lanceur|vous) a (\d+(?:,\d+)?) m.*?js de (force|dexterite|constitution|intelligence|sagesse|charisme).*?subit (\d+)d(\d+) degats (psychiques|necrotiques|radiants|de feu|de froid|de foudre|de tonnerre|d'acide|de poison|de force)/.exec(x);
    if (!m) continue;
    return { nom: t.name.trim(), metres: Number(m[1]!.replace(",", ".")), ability: CARAC_FR[m[2]!]!, count: Number(m[3]), faces: Number(m[4]), type: TYPE_DE_DEGATS_FR[m[5]!]! };
  }
  return null;
}
