import type { StatBlockBlockData } from "../schemas/rule-blocks/blocks";
import { ABILITIES, SKILLS, type Ability, type Skill } from "./abilities";
import type { Modifier } from "./sheet";
import { metresDe, vitessesDe, type SpeedMode } from "./vitessesCreature";
import { npcAttackFromAction, type NpcDamage } from "./npcRolls";
import { actionDeFiche } from "./actionDeCreature";
import type { WeaponData } from "./srdMapping";
import type { CreatureActionPlay } from "../schemas/rule-blocks/creatureBlocks";

/**
 * V4-167 (ADR 0164) — le druide, en fonctions PURES : les paliers de la
 * Forme sauvage, la forme permise, le profil de la bête posé sur la fiche,
 * la durée, et ce qui reste permis sous forme.
 *
 * Le profil passe par des modificateurs de couche 7 (comme tout effet qui
 * dure) : `set` sur la FOR, la DEX, la CON, la CA et les vitesses, `min` sur
 * les sens et sur les compétences et sauvegardes que la bête fait mieux que
 * le druide (règle 2024 : « si le bonus de la bête est plus haut, utilisez
 * le sien »). INT, SAG, CHA, PV, aptitudes et maîtrises restent ceux du
 * druide : rien ne les touche. La fiche n'a donc rien à savoir des formes.
 */

export const FORME_SAUVAGE = "druid-wild-shape";
export const EFFET_FORME_SAUVAGE = "wild-shape-form";
export const SORTS_DE_BETE = "druid-beast-spells";

/** Formes connues, FP maximal, vol permis : la table de la Forme sauvage (règles 2024). */
export interface PaliersDeForme {
  connues: number;
  frMax: number;
  vol: boolean;
}

export function paliersDeFormeSauvage(niveauDruide: number): PaliersDeForme {
  if (niveauDruide >= 8) return { connues: 8, frMax: 1, vol: true };
  if (niveauDruide >= 4) return { connues: 6, frMax: 0.5, vol: false };
  return { connues: 4, frMax: 0.25, vol: false };
}

/** V4-197 : la table, et le FP maximal de la fiche (`wild_shape.cr_max`) quand il est plus haut. */
export function paliersAvecLaFiche(niveauDruide: number, frMax?: number): PaliersDeForme {
  const p = paliersDeFormeSauvage(niveauDruide);
  return frMax !== undefined && frMax > p.frMax ? { ...p, frMax } : p;
}

export interface NatureDeForme {
  creature_type: string;
  challenge_rating: number;
  /** La bête a une vitesse de vol. */
  vole: boolean;
}

export type RefusDeForme = "not_beast" | "cr_too_high" | "no_fly_yet";

/**
 * La forme est-elle permise à ce niveau de Druide ? Une Bête, sous le FP maximal, sans vol avant le niveau 8.
 * V4-197 (Formes du cercle) : `frMax`, un FP maximal posé par la fiche (`wild_shape.cr_max`), s'il est plus haut que la table.
 */
export function formeSauvagePermise(nature: NatureDeForme, niveauDruide: number, frMax?: number): { ok: true } | { ok: false; reason: RefusDeForme } {
  const p = paliersAvecLaFiche(niveauDruide, frMax);
  if (nature.creature_type.trim().toLowerCase() !== "beast" && nature.creature_type.trim().toLowerCase() !== "bête") return { ok: false, reason: "not_beast" };
  if (nature.challenge_rating > p.frMax) return { ok: false, reason: "cr_too_high" };
  if (nature.vole && !p.vol) return { ok: false, reason: "no_fly_yet" };
  return { ok: true };
}

/** Ce que le moteur lit d'une fiche de bête pour la permettre. */
export function natureDeForme(stat: Pick<StatBlockBlockData, "creature_type" | "challenge_rating" | "speed">): NatureDeForme {
  return { creature_type: stat.creature_type, challenge_rating: stat.challenge_rating, vole: metresDe(vitessesDe(stat.speed), "fly") > 0 };
}

/** La durée de la forme, en heures : la moitié du niveau de Druide (arrondie à l'inférieur, une heure au moins). */
export function heuresDeFormeSauvage(niveauDruide: number): number {
  return Math.max(1, Math.floor(niveauDruide / 2));
}

/** Mètres (fiche de créature) vers pieds (fiche de personnage) : 1,5 m = 5 pieds. */
function pieds(metres: number): number {
  return Math.round((metres / 1.5) * 5);
}

/** « 60 ft. », « 18 m », « 18 » : la portée d'un sens, en mètres (unité des sens de la fiche). */
export function metresDuSens(texte: string): number | null {
  const m = /(\d+(?:[.,]\d+)?)\s*(ft|feet|pieds?|m\b|mètres?|metres?)?/i.exec(texte);
  if (!m) return null;
  const n = Number(m[1]!.replace(",", "."));
  if (!Number.isFinite(n) || n <= 0) return null;
  const unite = (m[2] ?? "m").toLowerCase();
  return unite.startsWith("f") || unite.startsWith("p") ? Math.round((n / 5) * 1.5 * 10) / 10 : n;
}

const SENS_DE_LA_FICHE = ["darkvision", "blindsight", "tremorsense", "truesight"] as const;
const MODES_SPECIAUX: readonly Exclude<SpeedMode, "walk">[] = ["fly", "swim", "climb", "burrow"];

/** « Skill: Perception », « Perception », « sleight of hand » → la clé de compétence, si elle en est une. */
export function competenceDuNom(nom: string): Skill | null {
  const cle = nom
    .replace(/^skill:\s*/i, "")
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, "_");
  return (SKILLS as readonly string[]).includes(cle) ? (cle as Skill) : null;
}

function caracteristiqueDuNom(nom: string): Ability | null {
  const cle = nom.replace(/^saving-throw-/i, "").trim().toLowerCase().slice(0, 3);
  return (ABILITIES as readonly string[]).includes(cle) ? (cle as Ability) : null;
}

/**
 * Le profil de la bête, en modificateurs de la fiche du druide. `source` et
 * `label` : l'effet qui le porte (une ligne `entity_active_effects`), pour que
 * la fiche montre d'où vient la CA de 13.
 */
export function modificateursDeForme(
  stat: Pick<StatBlockBlockData, "armor_class" | "speed" | "abilities" | "senses" | "skills" | "saving_throws">,
  p: { source: string; label: string },
): Modifier[] {
  const m = (target: string, op: Modifier["op"], value: number): Modifier => ({ target, op, value, source: p.source, label: p.label, layer: 7 });
  const out: Modifier[] = [];
  for (const a of ["str", "dex", "con"] as const) out.push(m(`ability.${a}`, "set", stat.abilities[a]));
  out.push(m("ac", "set", stat.armor_class));
  const vitesses = vitessesDe(stat.speed);
  out.push(m("speed", "set", pieds(metresDe(vitesses, "walk"))));
  for (const mode of MODES_SPECIAUX) {
    const v = metresDe(vitesses, mode);
    if (v > 0) out.push(m(`speed.${mode}`, "set", pieds(v)));
  }
  for (const [nom, texte] of Object.entries(stat.senses ?? {})) {
    const sens = SENS_DE_LA_FICHE.find((s) => s === nom.toLowerCase());
    const portee = sens ? metresDuSens(texte) : null;
    if (sens && portee !== null) out.push(m(`sense.${sens}`, "min", portee));
  }
  for (const s of stat.skills ?? []) {
    const cle = competenceDuNom(s.name);
    if (cle) out.push(m(`skill.${cle}`, "min", s.bonus));
  }
  for (const s of stat.saving_throws ?? []) {
    const a = caracteristiqueDuNom(s.ability);
    if (a) out.push(m(`save.${a}`, "min", s.bonus));
  }
  return out;
}

/**
 * Lancer un sort sous forme : jamais, sauf avec Sorts de bête (niveau 18),
 * et alors sans composante matérielle qui a un coût ou que le sort consomme.
 */
export function sortPermisSousForme(p: { sortsDeBete: boolean; materielCouteux: boolean }): { ok: true } | { ok: false; reason: "wild_shape_no_spell" | "wild_shape_costly_material" } {
  if (!p.sortsDeBete) return { ok: false, reason: "wild_shape_no_spell" };
  if (p.materielCouteux) return { ok: false, reason: "wild_shape_costly_material" };
  return { ok: true };
}

/** La Forme sauvage tombe quand le druide est Neutralisé (ou un état qui l'implique) ou mort. */
const ETATS_QUI_METTENT_FIN = ["incapacitated", "paralyzed", "petrified", "stunned", "unconscious"];
export function formeSauvageInterrompue(p: { conditions: readonly string[]; mort?: boolean }): boolean {
  return p.mort === true || p.conditions.some((c) => ETATS_QUI_METTENT_FIN.includes(c));
}

/** La clé de choix des formes connues du druide (réponses : des clés de fiches de bête). */
/** V4-167 — les effets du druide qui tombent quand il est Neutralisé (ou sous un état qui l'implique), à 0 PV ou mort : la Forme sauvage, le Sanctuaire de dame Nature. */
export const SANCTUAIRE = "land-natures-sanctuary";
export const EFFET_SANCTUAIRE = "natures-sanctuary";
export const EFFETS_QUI_TOMBENT_SI_NEUTRALISE: readonly { ruleKey: string; effectId: string; fin: string }[] = [
  { ruleKey: FORME_SAUVAGE, effectId: EFFET_FORME_SAUVAGE, fin: "reprend sa forme : la Forme sauvage prend fin" },
  { ruleKey: SANCTUAIRE, effectId: EFFET_SANCTUAIRE, fin: "ne tient plus son Sanctuaire de dame Nature : les végétaux spectraux disparaissent" },
];

export const CHOIX_FORMES_CONNUES = "druid-wild-shape.known-forms";

/**
 * La forme choisie pour la Forme sauvage : chaque `transform` de la liste
 * prend `cle` (déjà vérifiée par `formeSauvagePermise` et les formes connues).
 */
export function avecLaFormeChoisie<T extends { action: string }>(effets: readonly T[], cle: string): T[] {
  return effets.map((e) => (e.action === "transform" ? { ...e, form: cle } : e));
}

/**
 * Les formes connues retenues : au plus le nombre du palier, sans doublon.
 * Une liste vide veut dire « pas encore choisies » : toute Bête permise passe
 * (le moteur vérifie alors seulement le FP et le vol).
 */
export function formeConnue(connues: readonly string[], cle: string, niveauDruide: number): boolean {
  const retenues = [...new Set(connues)].slice(0, paliersDeFormeSauvage(niveauDruide).connues);
  return retenues.length === 0 || retenues.includes(cle);
}

export type RefusDeFormesConnues = RefusDeForme | "already_known" | "too_many" | "swap_after_long_rest" | "unknown_form";

/**
 * V4-167 (esquisse A) — ajouter ou retirer une forme connue depuis la carte de
 * Forme sauvage. Ajouter : une Bête permise au niveau, pas en double, dans la
 * limite du palier. Retirer : seulement quand le repos long a rouvert les
 * formes (« une forme échangée par repos long ») — `retraitPermis`, lu par
 * l'appelant dans les choix rouverts.
 */
export function changerFormesConnues(p: {
  connues: readonly string[];
  niveau: number;
  ajout?: { cle: string; nature: NatureDeForme };
  retrait?: string;
  retraitPermis: boolean;
  /** V4-197 : le FP maximal posé par la fiche (`wild_shape.cr_max`). */
  frMax?: number;
}): { ok: true; connues: string[] } | { ok: false; reason: RefusDeFormesConnues } {
  let connues = [...new Set(p.connues)];
  if (p.retrait !== undefined) {
    if (!connues.includes(p.retrait)) return { ok: false, reason: "unknown_form" };
    if (!p.retraitPermis) return { ok: false, reason: "swap_after_long_rest" };
    connues = connues.filter((k) => k !== p.retrait);
  }
  if (p.ajout) {
    if (connues.includes(p.ajout.cle)) return { ok: false, reason: "already_known" };
    if (connues.length >= paliersDeFormeSauvage(p.niveau).connues) return { ok: false, reason: "too_many" };
    const permise = formeSauvagePermise(p.ajout.nature, p.niveau, p.frMax);
    if (!permise.ok) return permise;
    connues = [...connues, p.ajout.cle];
  }
  return { ok: true, connues };
}

/** V4-167 — la bête vole-t-elle ? Lu dans les données d'import (`speed.fly`, « 60 ft. ») ou dans un bloc saisi. */
export function voleSelonLaFiche(sourceRaw: unknown, statBlock: unknown): boolean {
  const vitesse = (v: unknown) => (v && typeof v === "object" && !Array.isArray(v) ? (v as { speed?: unknown }).speed : undefined);
  return [vitesse(sourceRaw), vitesse(statBlock)].some((s) => s !== undefined && metresDe(vitessesDe(s), "fly") > 0);
}

/** Le préfixe des « armes » de la forme : `forme:<action>` ne désigne jamais un objet du sac. */
export const PREFIXE_ARME_DE_FORME = "forme:";

/**
 * V4-167 — une attaque de la bête, vue comme une arme de la fiche du druide :
 * ses dés (la première part de dégâts), son type, corps à corps ou distance.
 * L'attaque se calcule ensuite comme toute arme (FOR ou DEX de la bête, la
 * meilleure ; la maîtrise du druide ; ses bonus) ; les parts de dégâts
 * suivantes (le poison de la morsure d'araignée) deviennent des dés en plus,
 * dans leur type, « avec cette arme ».
 */
export interface ArmeDeForme {
  id: string;
  label: string;
  weapon: WeaponData;
  desEnPlus: NpcDamage[];
}

function desEnTexte(d: NpcDamage): string {
  return d.faces > 0 ? `${Math.max(1, d.count)}d${d.faces}` : `${Math.max(1, d.bonus)}d1`;
}

function cleDAction(a: { id?: string; name: string }): string {
  return (a.id ?? a.name)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

export function armesDeLaForme(actions: readonly { name: string; description?: string; id?: string; play?: CreatureActionPlay }[]): ArmeDeForme[] {
  const out: ArmeDeForme[] = [];
  for (const a of actions) {
    const attaque = npcAttackFromAction(actionDeFiche(a));
    const premiere = attaque?.damage[0];
    if (!attaque || !premiere) continue;
    out.push({
      id: `${PREFIXE_ARME_DE_FORME}${cleDAction(a)}`,
      label: a.name,
      weapon: {
        damageDice: desEnTexte(premiere),
        damageType: premiere.type || null,
        versatileDamageDice: null,
        properties: attaque.ranged && !attaque.melee ? [] : ["finesse"],
        isRanged: attaque.ranged && !attaque.melee,
        masteryKey: null,
      },
      desEnPlus: attaque.damage.slice(1).filter((d) => d.faces > 0 && d.count > 0),
    });
  }
  return out;
}

/** V4-197 (Radiance lunaire) : le suffixe de l'attaque jumelle qui inflige des dégâts radiants. */
export const SUFFIXE_RADIANT = ":radiant";

/**
 * V4-197 (Radiance lunaire, cible `wild_shape.radiant`) : chaque attaque de la forme peut infliger des dégâts
 * radiants au lieu de son type. Le choix se fait à l'attaque, par une jumelle radiante de chaque attaque ; ses
 * parts en plus (le poison d'une morsure) restent les siennes. Une attaque déjà radiante n'a pas de jumelle.
 */
export function avecLesJumellesRadiantes(armes: readonly ArmeDeForme[], suffixeDuNom: string): ArmeDeForme[] {
  const jumelles = armes
    .filter((a) => a.weapon.damageType !== "radiant" && !a.id.endsWith(SUFFIXE_RADIANT))
    .map((a) => ({ ...a, id: `${a.id}${SUFFIXE_RADIANT}`, label: `${a.label} ${suffixeDuNom}`, weapon: { ...a.weapon, damageType: "radiant" } }));
  return [...armes, ...jumelles];
}

/**
 * V4-167 — les mots par lesquels la phrase du solo désigne une attaque de
 * bête : « je mords le garde » pour Morsure / Bite, « je griffe » pour
 * Griffes / Claw… Le nom lui-même est ajouté par l'appelant.
 */
const MOTS_DES_ATTAQUES: readonly [RegExp, readonly string[]][] = [
  [/bite|morsure/i, ["mords", "mordre", "mord", "morsure", "crocs"]],
  [/claw|griffe/i, ["griffe", "griffer", "griffes", "lacère"]],
  [/hooves?|sabot/i, ["sabots", "rue", "piétine"]],
  [/beak|bec/i, ["bec", "picore", "pique"]],
  [/talons?|serres?/i, ["serres", "agrippe"]],
  [/tusk|défense|gore|corne|horns?|ram/i, ["charge", "encorne", "défenses", "cornes"]],
  [/sting|dard|aiguillon/i, ["pique", "dard", "aiguillon"]],
  [/slam|coup|tentacle|tentacule|constrict/i, ["frappe", "cogne", "enserre"]],
];

export function termesDAttaqueDeBete(nom: string): string[] {
  return MOTS_DES_ATTAQUES.filter(([motif]) => motif.test(nom)).flatMap(([, mots]) => mots);
}

// --- la phrase du solo ---------------------------------------------------------

function plat(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[’']/g, " ");
}

const TRANSFORMATION = /\b(forme sauvage|me (trans)?forme en|me change en|me metamorphose en|prends? la forme d(e|u|es)|deviens? (un|une)\b|wild shape)/;
const RETOUR = /\b(reprends? (ma|sa) forme|redevien[st]? (moi|moi-meme|humain|humaine|normal|lui|elle|iel)|quitte (la|ma) forme|retrouve (ma|sa) forme|fin de (la|ma) forme|reprends? forme humaine)/;

/**
 * « je prends la forme du loup », « forme sauvage : araignée » → la clé de la
 * forme nommée parmi `formes` (ses noms, en français ou en anglais) ; `""` si
 * la phrase demande la Forme sauvage sans nommer de forme connue ; `null` si
 * elle ne la demande pas.
 */
export function formeDemandee(texte: string, formes: readonly { key: string; noms: readonly string[] }[]): string | null {
  const t = plat(texte);
  if (RETOUR.test(t) || !TRANSFORMATION.test(t)) return null;
  const mots = new Set(t.split(/[^a-z0-9-]+/).filter(Boolean));
  for (const f of formes) {
    for (const n of [...f.noms, f.key]) {
      const nom = plat(n).replace(/-/g, " ").trim();
      if (nom.length < 3) continue;
      if (t.includes(nom) || nom.split(" ").every((m) => mots.has(m) || mots.has(`${m}s`))) return f.key;
    }
  }
  return "";
}

/** « je reprends ma forme », « je redeviens moi-même » : finir la Forme sauvage (action Bonus). */
export function retourDemande(texte: string): boolean {
  return RETOUR.test(plat(texte));
}

/**
 * Regain sauvage (Druide 5) par la phrase : `slot_to_use` (« je dépense un
 * emplacement pour regagner une Forme sauvage »), `use_to_slot` (« je
 * convertis une Forme sauvage en emplacement »). `null` sinon.
 */
export function regainDemande(texte: string): "slot_to_use" | "use_to_slot" | null {
  const t = plat(texte);
  if (!/forme sauvage|regain sauvage|wild resurgence/.test(t) || !/emplacement/.test(t)) return null;
  if (/(forme sauvage|utilisation)s? (en|contre|pour) (un )?emplacement|convertis.*forme sauvage|gagne.*emplacement/.test(t)) return "use_to_slot";
  return "slot_to_use";
}

/**
 * V4-167 (Fureur élémentaire améliorée, Druide 15) — « la portée de vos sorts
 * mineurs qui ont une portée d'au moins 3 m augmente de 90 m ». `bonus` : la
 * somme des modificateurs `spell_range.cantrip` de la fiche. Une portée de
 * contact ou personnelle ne change pas.
 */
export function porteeDuSortMineur(base: number, bonus: number): number {
  return base >= 3 ? base + bonus : base;
}

/** V4-167 (Archidruide, Druide 20) : un druide de niveau 20, dont le corps ne vieillit que d'un an par décennie. */
export function archidruide(classes: readonly { class: { kind: string; key?: string }; level: number }[]): boolean {
  return classes.some((c) => c.class.kind === "rule" && c.class.key === "druid" && c.level >= 20);
}
