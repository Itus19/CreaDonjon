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
  /** V4-110 : pétrifiée (état Pétrifié) : elle ne vieillit pas, ne meurt pas de l'âge et n'a pas d'enfant. */
  petrifie?: boolean;
  /** V4-167 (Archidruide) : le corps ne vieillit que d'un an par décennie. */
  vieillitLentement?: boolean;
}

/**
 * L'âge du corps après `mois` d'absence : un an par an, ou un an par
 * décennie pour l'Archidruide (« votre corps ne vieillit que d'un an par
 * décennie », SRD 5.2.1). L'âge au calendrier, lui, suit la date de naissance.
 */
export function ageDuCorps(age: number, mois: number, lent = false): number {
  return age + mois / 12 / (lent ? 10 : 1);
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
    if (personne.petrifie) continue;
    const rng = new SeededRng(deriveSeed(p.graine >>> 0, "absence", p.depuisJour, personne.id));
    const facteur = facteurDEspece(personne.espece);
    for (let debut = 0; debut < p.mois; debut += 12) {
      const duree = Math.min(12, p.mois - debut);
      const age = personne.age === null ? null : ageDuCorps(personne.age, debut, personne.vieillitLentement) / facteur;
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

/** Une guerre racontée : son nom, ses années, ses vainqueurs (déjà nommés). */
export interface GuerreRacontee {
  nom: string;
  debut: number;
  /** `null` : toujours en cours au retour (V3.2-196). */
  fin: number | null;
  vainqueurs: string | null;
}

/** Une ville dont la population a changé d'au moins un cinquième. */
export interface VilleRacontee {
  nom: string;
  avant: number;
  apres: number;
}

/** À partir de quel changement (en part de la population) une ville se raconte. */
export const CHANGEMENT_NOTABLE = 0.2;

/**
 * Les faits de l'absence pour la narration d'ouverture : la durée, les
 * guerres et les villes prises, les changements de règne, les villes qui ont
 * beaucoup grandi ou décliné (des nouvelles publiques), et le seul nombre
 * des morts et des naissances : la personne qui reprend découvrira
 * lesquelles en route, sur les pages du wiki.
 */
export function faitsDeLAbsence(p: {
  mois: number;
  successions: readonly SuccessionRacontee[];
  morts: number;
  guerres?: readonly GuerreRacontee[];
  conquetes?: readonly { year: number; ville: string; de: string; vers: string }[];
  villes?: readonly VilleRacontee[];
  naissances?: number;
}): string[] {
  const duree = libelleDeDuree(p.mois);
  const faits = [`${duree.charAt(0).toUpperCase()}${duree.slice(1)} ${p.mois === 12 ? "a" : "ont"} passé depuis la mort du personnage précédent.`];
  for (const g of p.guerres ?? []) {
    const annees = g.fin === null ? `depuis ${g.debut}, toujours en cours` : g.fin === g.debut ? `en ${g.debut}` : `de ${g.debut} à ${g.fin}`;
    faits.push(`${g.nom}, ${annees}${g.vainqueurs ? ` : victoire de ${g.vainqueurs}` : ""}.`);
  }
  for (const c of p.conquetes ?? []) faits.push(`En ${c.year}, ${c.vers} a pris ${c.ville} à ${c.de}.`);
  for (const s of p.successions) {
    if (s.usurpation && s.maisonDechue) faits.push(`En ${s.year}, à ${s.etat}, la maison ${s.maisonDechue} a perdu le trône : ${s.nouveau} s'en est emparé·e.`);
    else faits.push(`En ${s.year}, à ${s.etat}, ${s.ancien ?? "le souverain ou la souveraine"} est mort${s.ancien ? "" : "·e"} ; ${s.nouveau} règne désormais.`);
  }
  for (const v of p.villes ?? []) faits.push(`${v.nom} a ${v.apres > v.avant ? "grandi" : "décliné"} : environ ${arrondir(v.apres)} habitants, contre ${arrondir(v.avant)} avant.`);
  if (p.morts > 0) faits.push(`${p.morts} ${p.morts > 1 ? "personnes connues du monde sont mortes" : "personne connue du monde est morte"} entre-temps (vieillesse, maladie, accident).`);
  const n = p.naissances ?? 0;
  if (n > 0) faits.push(`${n} ${n > 1 ? "enfants sont nés" : "enfant est né"} dans des familles connues du monde.`);
  return faits.slice(0, FAITS_MAX);
}

/** Un nombre d'habitants arrondi pour un récit : « 4 800 », « 52 000 ». */
function arrondir(n: number): string {
  const pas = n >= 10_000 ? 1000 : n >= 1000 ? 100 : 10;
  return (Math.round(n / pas) * pas).toLocaleString("fr-FR").replace(/\u202f/g, " ");
}

/** Les villes dont la population a changé d'au moins un cinquième. */
export function villesQuiOntChange(populations: readonly { nom: string; avant: number; apres: number }[]): VilleRacontee[] {
  return populations.filter((v) => v.avant > 0 && Math.abs(v.apres - v.avant) / v.avant >= CHANGEMENT_NOTABLE);
}

/** Le paragraphe ajouté à la page d'une personne morte pendant l'absence. Tournure épicène ; sans date connue, pas d'année. */
export function phraseDUneMortPendantLAbsence(annee: number | null): string {
  return annee === null ? "Est décédé·e pendant les années qui ont suivi la mort du personnage précédent." : `Est décédé·e en ${annee}.`;
}

/** Au plus tant de naissances écrites par absence (chacune crée une page). */
export const NAISSANCES_MAX = 20;

export interface Couple {
  a: PersonneDuMonde;
  b: PersonneDuMonde;
}

/**
 * Les enfants nés pendant l'absence, des couples du wiki (mariés ou en
 * couple, vivants). Il faut connaître les deux âges : un couple sans dates
 * n'a pas d'enfant tiré au hasard. Le plus jeune des deux, ramené à un âge
 * humain, doit avoir de 18 à 42 ans ; une chance sur cinq par an, deux ans
 * au moins entre deux enfants, deux enfants au plus par absence. Un parent
 * mort pendant l'absence (`morts`, le mois de sa mort) n'a plus d'enfant
 * ensuite. Graine propre à chaque couple ; le prénom aussi.
 */
export function tirerLesNaissances(p: {
  couples: readonly Couple[];
  mois: number;
  graine: number;
  depuisJour: number;
  morts: ReadonlyMap<string, number>;
  prenom: (rng: SeededRng) => string;
  max?: number;
}): { parents: [string, string]; moisDeNaissance: number; prenom: string }[] {
  const naissances: { parents: [string, string]; moisDeNaissance: number; prenom: string }[] = [];
  const tries = [...p.couples].map((c) => (c.a.id < c.b.id ? c : { a: c.b, b: c.a })).sort((x, y) => `${x.a.id}|${x.b.id}`.localeCompare(`${y.a.id}|${y.b.id}`));
  for (const { a, b } of tries) {
    if (a.age === null || b.age === null || a.petrifie || b.petrifie) continue;
    const rng = new SeededRng(deriveSeed(p.graine >>> 0, "absence-naissances", p.depuisJour, a.id, b.id));
    const fin = Math.min(p.mois, p.morts.get(a.id) ?? Infinity, p.morts.get(b.id) ?? Infinity);
    let enfants = 0;
    let libreDes = 0;
    for (let debut = 0; debut < fin && enfants < 2; debut += 12) {
      const duree = Math.min(12, fin - debut);
      const plusJeune = Math.min(ageDuCorps(a.age, debut, a.vieillitLentement) / facteurDEspece(a.espece), ageDuCorps(b.age, debut, b.vieillitLentement) / facteurDEspece(b.espece));
      if (plusJeune < 18 || plusJeune > 42 || debut < libreDes) continue;
      if (rng.nextInt(1_000_000) >= (duree / 12 / 5) * 1_000_000) continue;
      const mois = debut + 1 + rng.nextInt(duree);
      naissances.push({ parents: [a.id, b.id], moisDeNaissance: mois, prenom: p.prenom(rng) });
      enfants += 1;
      libreDes = mois + 24;
    }
  }
  return naissances.sort((x, y) => x.moisDeNaissance - y.moisDeNaissance || x.parents.join().localeCompare(y.parents.join())).slice(0, p.max ?? NAISSANCES_MAX);
}

/** Le paragraphe de la page d'un enfant né pendant l'absence. */
export function phraseDUneNaissance(p: { annee: number | null; parents: [string, string] }): string {
  return `Né·e${p.annee === null ? " pendant les années qui ont suivi la mort du personnage précédent" : ` en ${p.annee}`}, enfant de ${p.parents[0]} et de ${p.parents[1]}.`;
}
