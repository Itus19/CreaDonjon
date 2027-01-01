import type { ROLES_DE_COMPETENCE, SkillBlockData, SkillCore } from "../schemas/rule-blocks/blocks";
import type { RuleResource } from "../schemas/rule-blocks/playable";
import type { EquipmentCondition } from "../schemas/rule-blocks/primitives";
import type { Ability, Skill } from "./abilities";
import { modsDeLaFiche, weaponAttackAbility } from "./action";
import { crediter, langueDeLaCle, niveauDe, type CompetenceApprise, type PratiqueGardee, type PratiqueSousDons, type SourceDHeures } from "./pratique";

/**
 * V5-20 à V5-22 (`specs/regles-sans-classes.md` §2 et §6, ADR 0221) — les
 * compétences d'un jeu de règles sans classes, lues sur ses fiches, et ce que
 * vaut une entité qui les a pratiquées. Aucune liste n'est dans le code.
 * Module PUR.
 */

export interface CompetenceDuJeu extends SkillBlockData {
  key: string;
  name: string;
  /** V5-30 : les ressources que déclare sa fiche (la réserve de magie de la Canalisation). */
  resources?: readonly RuleResource[];
}
export type CatalogueDeCompetences = readonly CompetenceDuJeu[];

/** Ce que remplace chaque compétence de fond (§2.4) : les six sauvegardes et tests du SRD s'y rabattent. */
export const FOND_DE_LA_CARACTERISTIQUE: Readonly<Record<Ability, SkillCore>> = { str: "power", dex: "reflexes", con: "vigor", int: "will", wis: "will", cha: "will" };

export type RoleDeCompetence = (typeof ROLES_DE_COMPETENCE)[number];

/** Un niveau lu pour un jet : `name`, la compétence qui parle ; `borrowed`, c'est une voisine, à moitié. */
export interface NiveauLu {
  key: string | null;
  name: string;
  level: number;
  borrowed: boolean;
}

export interface LecteurDeCompetences {
  /** Le niveau d'une compétence, ou la moitié de sa meilleure voisine de famille si elle n'a jamais été pratiquée (§2.3). */
  lire(key: string): NiveauLu;
  fond(core: SkillCore): NiveauLu;
  /** La meilleure des compétences qui couvrent ce test du SRD. */
  test(skill: Skill): NiveauLu;
  /** Celle de l'arme ; `null` : à mains nues. */
  arme(weaponKey: string | null): NiveauLu;
  /** V5-50 : la compétence qui apprend cet outil. */
  outil(cle: string): NiveauLu;
  role(role: RoleDeCompetence): NiveauLu;
  /** Le niveau propre de chacune, voisines écartées. */
  propres: Readonly<Record<string, number>>;
}

const RIEN: NiveauLu = { key: null, name: "Aucune compétence", level: 0, borrowed: false };

/** Ce que des dons ou des tares changent à la lecture (V5-25) : le niveau qu'une compétence ne dépasse pas, ce que vaut une voisine. */
export interface LectureSousDons {
  plafonds?: Readonly<Record<string, number>>;
  partDUneVoisine?: number;
}
const PART_D_UNE_VOISINE = 0.5;

export function lecteurDeCompetences(catalogue: CatalogueDeCompetences, heures: Readonly<Record<string, number>>, dons: LectureSousDons = {}): LecteurDeCompetences {
  const auPlus = (key: string, n: number) => Math.min(n, dons.plafonds?.[key] ?? Infinity);
  const propres = Object.fromEntries(
    catalogue.flatMap((c) => {
      const n = auPlus(c.key, niveauDe(heures[c.key] ?? 0));
      return n > 0 ? [[c.key, n]] : [];
    }),
  );
  const niveau = (c: CompetenceDuJeu) => propres[c.key] ?? 0;
  const lue = (c: CompetenceDuJeu): NiveauLu => {
    const propre: NiveauLu = { key: c.key, name: c.name, level: niveau(c), borrowed: false };
    // Une compétence de fond ne s'emprunte pas : chacune se travaille par ce qui la désigne.
    if (propre.level > 0 || c.core) return propre;
    const voisine = catalogue.filter((v) => v.family === c.family && v.key !== c.key && niveau(v) > 0).sort((a, b) => niveau(b) - niveau(a))[0];
    return voisine ? { key: c.key, name: voisine.name, level: auPlus(c.key, Math.floor(niveau(voisine) * (dons.partDUneVoisine ?? PART_D_UNE_VOISINE))), borrowed: true } : propre;
  };
  /** La meilleure ; à égalité, celle qu'on a vraiment pratiquée, puis la première du ruleset. */
  const meilleure = (parmi: CatalogueDeCompetences): NiveauLu => parmi.map(lue).reduce<NiveauLu | null>((m, l) => (m === null || l.level > m.level || (l.level === m.level && m.borrowed && !l.borrowed) ? l : m), null) ?? RIEN;
  const role: LecteurDeCompetences["role"] = (r) => meilleure(catalogue.filter((c) => c.roles?.includes(r)));
  return {
    lire: (key) => meilleure(catalogue.filter((c) => c.key === key)),
    fond: (core) => meilleure(catalogue.filter((c) => c.core === core)),
    test: (skill) => meilleure(catalogue.filter((c) => c.checks?.includes(skill))),
    arme: (cle) => (cle === null ? role("unarmed") : meilleure(catalogue.filter((c) => c.weapons?.includes(cle)))),
    outil: (cle) => meilleure(catalogue.filter((c) => c.tools?.includes(cle))),
    role,
    propres,
  };
}

/** Ce que la pratique lit sur la fiche : la compétence de fond nommée par sa clé dans CE ruleset. */
export function competenceApprise(catalogue: CatalogueDeCompetences, key: string): CompetenceApprise | null {
  const c = catalogue.find((x) => x.key === key);
  // V5-48 : une langue du monde se pratique sans fiche ; elle ne travaille aucun fond.
  if (!c) return langueDeLaCle(key) !== null ? { key } : null;
  const fond = c.trains ? catalogue.find((x) => x.core === c.trains) : undefined;
  return { key: c.key, ...(fond ? { trains: fond.key } : {}), ...(c.book_max !== undefined ? { bookMax: c.book_max } : {}) };
}

/** Un jet fait sur une compétence compte pour une heure d'usage réel *(à régler)* ; huit au plus dans la journée. */
export const HEURES_D_UN_JET = 1;

/** Les heures que gagne qui pratique, dans une partie sans classes ; `null` : rien ne change (un ruleset à classes, une compétence inconnue, une journée pleine). */
export function pratiquer(catalogue: CatalogueDeCompetences | undefined, pratique: PratiqueGardee | undefined, geste: { key: string | null; heures: number; jour: string; sources: readonly SourceDHeures[]; dons?: PratiqueSousDons }): PratiqueGardee | null {
  const competence = catalogue && geste.key ? competenceApprise(catalogue, geste.key) : null;
  if (!competence) return null;
  const r = crediter(pratique ?? { hours: {} }, { competence, heures: geste.heures, jour: geste.jour, sources: geste.sources, ...(geste.dons ? { dons: geste.dons } : {}) });
  return r.credite > 0 ? r.pratique : null;
}

// --- La fiche sans classe (§6, V5-21) ---------------------------------------

/** 2 au niveau 1, puis +1 tous les quatre niveaux (SRD) : le niveau d'une classe, ou celui de la compétence qui donne une technique. */
export const bonusDeMaitriseAuNiveau = (niveau: number): number => 2 + Math.floor((niveau - 1) / 4);

/** Points de vie : `10 + 6 × Vigueur`, tenu au banc de combats (V5-24). */
export const PV_DE_DEPART = 10;
export const PV_PAR_VIGUEUR = 6;
/** Porter une armure sans malus : les paliers de la compétence d'armure. */
export const PALIERS_D_ARMURE = [
  { level: 2, cle: "prof.armor.light" },
  { level: 5, cle: "prof.armor.medium" },
  { level: 8, cle: "prof.armor.heavy" },
] as const;

/** Une compétence telle que la fiche la montre : son niveau propre, et celui qu'elle donne à un jet (la moitié d'une voisine à défaut). */
export interface CompetenceDeLaFiche {
  key: string;
  name: string;
  family: string;
  level: number;
  roll: number;
  /** La voisine qui la remplace, quand on ne l'a jamais pratiquée. */
  borrowedFrom?: string;
}
export const fichesDesCompetences = (catalogue: CatalogueDeCompetences, l: LecteurDeCompetences): CompetenceDeLaFiche[] =>
  catalogue.map((c) => {
    const lu = l.lire(c.key);
    return { key: c.key, name: c.name, family: c.family, level: l.propres[c.key] ?? 0, roll: lu.level, ...(lu.borrowed ? { borrowedFrom: lu.name } : {}) };
  });

/** La propriété que porte une arme tenue sans classe : sa compétence. Elle voyage avec l'arme jusqu'aux jets et au compte des attaques. */
const PROPRIETE = "skill:";
export const proprieteDeCompetence = (key: string): string => `${PROPRIETE}${key}`;
export const competenceDeLArme = (properties: readonly string[] | undefined): string | null => properties?.find((p) => p.startsWith(PROPRIETE))?.slice(PROPRIETE.length) ?? null;

interface FicheQuiFrappe {
  abilities: Readonly<Record<Ability, { mod: number }>>;
  proficiencyBonus: number;
  competences?: readonly CompetenceDeLaFiche[] | undefined;
}

/**
 * Les deux nombres d'un jet d'arme. Avec une classe : le modificateur de
 * caractéristique et le bonus de maîtrise. Sans classe, leur somme est le
 * niveau de la compétence de l'arme ; le premier, seul ajouté aux dégâts, est
 * la moitié de la compétence de fond (Puissance ou Réflexes), tenue au banc de
 * combats (V5-24).
 */
export function nombresDeLArme(fiche: FicheQuiFrappe, ability: Ability, properties: readonly string[] | undefined): { abilityMod: number; proficiencyBonus: number } {
  if (!fiche.competences) return { abilityMod: fiche.abilities[ability].mod, proficiencyBonus: fiche.proficiencyBonus };
  const abilityMod = Math.floor(fiche.abilities[ability].mod / 2);
  const cle = competenceDeLArme(properties);
  const niveau = fiche.competences.find((c) => c.key === cle)?.roll ?? 0;
  return { abilityMod, proficiencyBonus: niveau - abilityMod };
}

/** Ceux d'un coup porté avec cette arme, par la caractéristique qu'elle emploie. */
export const nombresDuCoup = (fiche: FicheQuiFrappe, arme: { properties: readonly string[]; isRanged: boolean }): { abilityMod: number; proficiencyBonus: number } =>
  nombresDeLArme(fiche, weaponAttackAbility([...arme.properties], arme.isRanged, fiche.abilities.str.mod, fiche.abilities.dex.mod, fiche.abilities.cha.mod, modsDeLaFiche(fiche.abilities)), arme.properties);

/** Sort sans classe : `8 + niveau de l'élément` au DD, le niveau de l'intention à l'attaque (§6) ; la magie composée (V5-31) les nomme. */
export const nombresDUnSort = (l: Pick<LecteurDeCompetences, "lire">, s: { element: string; intention: string }): { saveDc: number; attackBonus: number } => ({ saveDc: 8 + l.lire(s.element).level, attackBonus: l.lire(s.intention).level });

// --- Les techniques (§2.6, V5-22) -------------------------------------------

/** Au niveau 3 d'une arme, on joue sa botte ; au niveau 10 de toute compétence, le d20 d'un test compte au moins 10 (Talent fiable). */
const NIVEAU_DES_BOTTES = 3;
/** V5-50 : à ce niveau, vraiment pratiqué, on compte comme formé : ce que les règles réservent à une « compétence maîtrisée » s'ouvre *(choix maison)*. */
const NIVEAU_FORME = 3;
export const estForme = (l: Pick<NiveauLu, "level" | "borrowed">): boolean => !l.borrowed && l.level >= NIVEAU_FORME;
const NIVEAU_DU_TALENT_FIABLE = 10;
/** V5-46 : à ce niveau d'un savoir, on reconnaît une créature de son domaine à ses faiblesses (§2.6). Une voisine à moitié n'y suffit pas. */
const NIVEAU_POUR_RECONNAITRE = 5;
export const saitReconnaitre = (l: Pick<NiveauLu, "level" | "borrowed">): boolean => !l.borrowed && l.level >= NIVEAU_POUR_RECONNAITRE;
export const D20_DU_TALENT_FIABLE = 10;
export const talentFiable = (l: NiveauLu): boolean => !l.borrowed && l.level >= NIVEAU_DU_TALENT_FIABLE;
export const botteParLaPratique = (fiche: Pick<FicheQuiFrappe, "competences">, properties: readonly string[] | undefined): boolean =>
  (fiche.competences?.find((c) => c.key === competenceDeLArme(properties))?.level ?? 0) >= NIVEAU_DES_BOTTES;

/** Une technique atteinte : l'aptitude citée, sa compétence, et le niveau de classe que ses formules lisent. */
export interface TechniqueAtteinte {
  feature: string;
  skill: string;
  classLevel: number;
  columns?: Record<string, number>;
  /** Elle ne sert qu'avec une arme de sa compétence, ou qu'avec un bouclier. */
  avec?: "arme" | "bouclier";
}

/** Les techniques des niveaux vraiment atteints ; une voisine à moitié n'en donne aucune. */
export function techniquesAtteintes(catalogue: CatalogueDeCompetences, l: Pick<LecteurDeCompetences, "propres">): TechniqueAtteinte[] {
  return catalogue.flatMap((c) => {
    const avec = c.weapons?.length || c.roles?.includes("unarmed") ? ({ avec: "arme" } as const) : c.roles?.includes("shield") ? ({ avec: "bouclier" } as const) : {};
    return (c.techniques ?? []).flatMap((t): TechniqueAtteinte[] => {
      const palier = t.tiers.filter((x) => x.level <= (l.propres[c.key] ?? 0)).sort((a, b) => b.level - a.level)[0];
      return palier ? [{ feature: t.feature, skill: c.key, classLevel: palier.class_level, ...(palier.columns ? { columns: palier.columns } : {}), ...avec }] : [];
    });
  });
}

/** La source d'une aptitude donnée par une compétence : `skill:<clé>@<niveau de classe>`, lue comme `class:<clé>` par les formules. */
export const sourceDeTechnique = (t: Pick<TechniqueAtteinte, "skill" | "classLevel">): string => `${PROPRIETE}${t.skill}@${t.classLevel}`;
export function niveauDeLaTechnique(source: string | undefined): number | null {
  const m = /^skill:.+@(\d+)$/.exec(source ?? "");
  return m ? Number(m[1]) : null;
}

/** La condition d'équipement d'une technique, ajoutée à celle que portait déjà sa règle : l'arme de l'une de ses compétences, ou le bouclier. */
export function conditionDeTechnique(when: EquipmentCondition | undefined, techniques: readonly Pick<TechniqueAtteinte, "skill" | "avec">[]): EquipmentCondition | undefined {
  if (techniques.some((t) => t.avec === undefined)) return when;
  if (techniques.some((t) => t.avec === "bouclier")) return { ...when, shield: true };
  const armes = techniques.map((t) => proprieteDeCompetence(t.skill));
  const deja = when?.wielding === undefined ? null : [when.wielding].flat();
  return { ...when, wielding: deja ? deja.flatMap((d) => armes.map((a) => `${d}+${a}`)) : armes.length === 1 ? armes[0]! : armes };
}
/** Les compétences d'arme que demande une condition ; vide : aucune. */
export const competencesDemandees = (when: EquipmentCondition | undefined): string[] =>
  [when?.wielding ?? []].flat().flatMap((w) => w.split("+")).flatMap((x) => (x.startsWith(PROPRIETE) ? [x.slice(PROPRIETE.length)] : []));

/** Le plus haut plancher du d20 qui vaut pour ce test : celui de sa caractéristique (V4-197), celui de sa compétence (Talent fiable). */
export const plancherDuD20DuTest = (fiche: { planchersDuD20?: Readonly<Record<string, number>> | undefined }, ability: string, skill?: string): number =>
  Math.max(fiche.planchersDuD20?.[`check.${ability}`] ?? 0, skill ? (fiche.planchersDuD20?.[`skill.${skill}`] ?? 0) : 0);
