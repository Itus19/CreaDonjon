import type { StatBlockBlockData } from "../schemas/rule-blocks/blocks";
import { ABILITIES, SKILLS, type Ability, type Skill } from "./abilities";
import type { Modifier } from "./sheet";
import { metresDe, vitessesDe, type SpeedMode } from "./vitessesCreature";

/**
 * V4-157 (ADR 0164) — le druide, en fonctions PURES : les paliers de la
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

export interface NatureDeForme {
  creature_type: string;
  challenge_rating: number;
  /** La bête a une vitesse de vol. */
  vole: boolean;
}

export type RefusDeForme = "not_beast" | "cr_too_high" | "no_fly_yet";

/** La forme est-elle permise à ce niveau de Druide ? Une Bête, sous le FP maximal, sans vol avant le niveau 8. */
export function formeSauvagePermise(nature: NatureDeForme, niveauDruide: number): { ok: true } | { ok: false; reason: RefusDeForme } {
  const p = paliersDeFormeSauvage(niveauDruide);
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
