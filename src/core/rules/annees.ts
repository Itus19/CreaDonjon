import { SeededRng } from "../dice/rng";
import { yearLength } from "../calendar/sortKey";
import type { CalendarConfig } from "../calendar/types";
import { deriveSeed } from "../worldgen/seed";
import type { SceneState } from "./scene";

/**
 * V3.2-158 — Laisser passer des années avant de reprendre (ADR 0135). Le
 * personnage est mort ; avant la relève (ADR 0130), le monde vit sans lui
 * des mois ou des années. Le moteur décide tout, à graine fixe : qui meurt
 * de vieillesse ou de maladie, qui règne ensuite (`history/apres.ts`), ce qui
 * reste des sentiments. L'IA ne fait que raconter ces faits à l'ouverture
 * (règle 8). Les intrigues et les semaines des villes n'ont rien à faire
 * ici : leur rattrapage, borné à six mois, se fait déjà à l'arrivée.
 *
 * Fonctions pures ; le service (`soloAnnees.ts`) les applique.
 */

/** Les durées proposées à l'écran de fin, en mois : six mois, un an, trois ans, dix ans, vingt-cinq ans. */
export const DUREES_D_ABSENCE = [6, 12, 36, 120, 300] as const;
export type DureeDAbsence = (typeof DUREES_D_ABSENCE)[number];

/** Au plus tant de morts écrites par absence : la base est limitée (docs/QUOTAS.md). */
export const MORTS_MAX = 40;

/** Les jours d'une absence : une année du calendrier du monde par douze mois (365 jours pour un calendrier sans mois). */
export function joursDAbsence(mois: number, calendar: CalendarConfig): number {
  const an = yearLength(calendar) || 365;
  return Math.round((mois * an) / 12);
}

const NOMBRES: Record<number, string> = { 1: "un", 3: "trois", 6: "six", 10: "dix", 25: "vingt-cinq" };

/** « six mois », « un an », « dix ans ». */
export function libelleDeDuree(mois: number): string {
  if (mois < 12) return `${NOMBRES[mois] ?? mois} mois`;
  const ans = Math.round(mois / 12);
  return `${NOMBRES[ans] ?? ans} ${ans > 1 ? "ans" : "an"}`;
}

/**
 * Combien de fois plus longtemps qu'une personne humaine vit une espèce :
 * l'âge se ramène à un âge humain avant de lire le risque. Une clé inconnue
 * vaut 1. Repère de jeu, pas de règle officielle : l'elfe vit sept cents ans
 * ou plus, le nain quatre cents, le gnome cinq cents.
 */
const LONGEVITES: readonly (readonly [string, number])[] = [
  ["elf", 8],
  ["elfe", 8],
  ["drow", 8],
  ["gnome", 5],
  ["dwarf", 4],
  ["nain", 4],
  ["naine", 4],
  ["aasimar", 1.6],
  ["halfling", 1.6],
  ["halfelin", 1.6],
  ["tiefling", 1.2],
  ["goliath", 1.2],
];

export function facteurDEspece(cle: string | null): number {
  if (!cle) return 1;
  const mots = cle.toLowerCase().split(/[^a-zà-ÿ]+/);
  for (const [motif, facteur] of LONGEVITES) if (mots.includes(motif)) return facteur;
  return 1;
}

/**
 * La chance de mourir dans l'année (vieillesse, maladie, accident), d'après
 * un âge humain. Sans âge connu : le risque d'une personne adulte de 45 ans,
 * pour que les PNJ sans date de naissance ne soient pas immortels.
 */
export function risqueAnnuel(ageHumain: number | null): number {
  const a = ageHumain ?? 45;
  if (a < 40) return 0.006;
  if (a < 55) return 0.012;
  if (a < 65) return 0.025;
  if (a < 75) return 0.05;
  if (a < 85) return 0.11;
  if (a < 95) return 0.22;
  return 0.4;
}

export interface PersonneDuMonde {
  id: string;
  /** L'âge au début de l'absence, `null` si la fiche n'a pas de naissance. */
  age: number | null;
  /** La clé ou le nom de l'espèce, `null` si inconnue. */
  espece: string | null;
}

/**
 * Qui meurt pendant l'absence, et quel mois. Année après année, l'âge
 * avance et le risque avec. Chaque personne a sa propre graine (la graine de
 * la partie, le jour où l'absence commence, son identifiant) : l'ordre de la
 * liste ne change rien, et deux absences successives ne tirent pas la même
 * chose. Les plus vieilles morts d'abord quand le plafond tranche.
 */
export function tirerLesMorts(p: { personnes: readonly PersonneDuMonde[]; mois: number; graine: number; depuisJour: number; max?: number }): { id: string; moisDeLaMort: number }[] {
  const morts: { id: string; moisDeLaMort: number; age: number }[] = [];
  for (const personne of [...p.personnes].sort((a, b) => a.id.localeCompare(b.id))) {
    const rng = new SeededRng(deriveSeed(p.graine >>> 0, "absence", p.depuisJour, personne.id));
    const facteur = facteurDEspece(personne.espece);
    for (let debut = 0; debut < p.mois; debut += 12) {
      const duree = Math.min(12, p.mois - debut);
      const age = personne.age === null ? null : (personne.age + debut / 12) / facteur;
      const chance = 1 - Math.pow(1 - risqueAnnuel(age), duree / 12);
      if (rng.nextInt(1_000_000) < chance * 1_000_000) {
        morts.push({ id: personne.id, moisDeLaMort: debut + 1 + rng.nextInt(duree), age: personne.age ?? 0 });
        break;
      }
    }
  }
  return morts
    .sort((a, b) => b.age - a.age || a.id.localeCompare(b.id))
    .slice(0, p.max ?? MORTS_MAX)
    .map(({ id, moisDeLaMort }) => ({ id, moisDeLaMort }));
}

/** Un sentiment s'estompe de moitié tous les dix ans, arrondi vers zéro. */
export function estomper(valeur: number, mois: number): number {
  return Math.trunc(valeur * Math.pow(0.5, mois / 120));
}

/**
 * La scène après l'absence : le compteur des jours avance, l'heure reste
 * (l'ouverture mène ensuite au lendemain, à l'heure de l'accroche), et
 * l'absence est notée pour que l'ouverture la raconte puis la retire.
 */
export function sceneApresLAbsence(scene: SceneState, absence: { mois: number; jours: number; faits: string[] }): SceneState {
  return { ...scene, time: { ...scene.time, day: scene.time.day + absence.jours }, absence: { mois: absence.mois, faits: absence.faits.slice(0, FAITS_MAX) } };
}

/** Au plus tant de faits racontés à l'ouverture. */
export const FAITS_MAX = 20;

export interface SuccessionRacontee {
  year: number;
  etat: string;
  /** `null` : le nom du souverain précédent n'est pas connu (règne d'avant la partie). */
  ancien: string | null;
  nouveau: string;
  usurpation: boolean;
  maisonDechue: string | null;
}

/**
 * Les faits de l'absence pour la narration d'ouverture : la durée, les
 * changements de règne (des nouvelles publiques), et le seul nombre des
 * morts : la personne qui reprend découvrira lesquelles en route, sur les
 * pages du wiki.
 */
export function faitsDeLAbsence(p: { mois: number; successions: readonly SuccessionRacontee[]; morts: number }): string[] {
  const duree = libelleDeDuree(p.mois);
  const faits = [`${duree.charAt(0).toUpperCase()}${duree.slice(1)} ${p.mois === 12 ? "a" : "ont"} passé depuis la mort du personnage précédent.`];
  for (const s of p.successions) {
    if (s.usurpation && s.maisonDechue) faits.push(`En ${s.year}, à ${s.etat}, la maison ${s.maisonDechue} a perdu le trône : ${s.nouveau} s'en est emparé·e.`);
    else faits.push(`En ${s.year}, à ${s.etat}, ${s.ancien ?? "le souverain ou la souveraine"} est mort${s.ancien ? "" : "·e"} ; ${s.nouveau} règne désormais.`);
  }
  if (p.morts > 0) faits.push(`${p.morts} ${p.morts > 1 ? "personnes connues du monde sont mortes" : "personne connue du monde est morte"} entre-temps (vieillesse, maladie, accident).`);
  return faits.slice(0, FAITS_MAX);
}

/** Le paragraphe ajouté à la page d'une personne morte pendant l'absence. Tournure épicène ; sans date connue, pas d'année. */
export function phraseDUneMortPendantLAbsence(annee: number | null): string {
  return annee === null ? "Est décédé·e pendant les années qui ont suivi la mort du personnage précédent." : `Est décédé·e en ${annee}.`;
}
