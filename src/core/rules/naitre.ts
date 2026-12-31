import type { CompetenceDOrigine, OriginBlockData } from "../schemas/rule-blocks/birthBlocks";
import { especesDeLEnfant, type EspecesDUnePersonne } from "../worldgen/especes";
import type { Parler } from "../worldgen/parlers";
import { refusDeLOrigine, type TerreDeNaissance } from "../worldgen/terreDeNaissance";
import { competenceApprise, type CatalogueDeCompetences, type CompetenceDuJeu } from "./competences";
import { competencesFermees, donsDansCeMonde } from "./reglagesDeNaissance";
import type { CranDeCanalisation } from "../worldgen/canalisation";
import { donsDeLignee, donsDuSort, donsPortes, pratiqueSousDons, refusDesDons, type CatalogueDeDons, type DonPorte } from "./dons";
import type { Foyer } from "./foyers";
import { apprisAvantLeJeu, cleDeLangue, heuresPour, langueDeLaCle, type PratiqueGardee } from "./pratique";

/**
 * V5-25 (`specs/regles-sans-classes.md` §5) — naître : ce qu'une entité sans
 * classe est avant de jouer. L'origine vient de qui l'a élevée, l'espèce et les
 * dons de lignée viennent du sang. Trois temps : l'enfance (l'origine), la
 * jeunesse (un apprentissage choisi), puis des heures libres. Aucune liste
 * n'est dans le code. Module PUR.
 */

export interface OrigineDuJeu extends OriginBlockData {
  key: string;
  name: string;
}
export interface JeuDeNaissance {
  competences: CatalogueDeCompetences;
  dons: CatalogueDeDons;
  origines: readonly OrigineDuJeu[];
}

export interface FoyerVecu {
  home: Foyer;
  /** La clé de l'origine : le métier et le milieu de ce foyer. */
  origin: string;
  /** Les réponses aux compétences que l'origine laisse choisir, dans leur ordre. */
  choices?: readonly string[] | undefined;
  /** Le savoir ancien des grands-parents. */
  lore?: string | undefined;
}

export interface Naissance {
  /** D'où viennent les tirages : la même personne naît toujours pareille. */
  id: string;
  age: number;
  /** L'âge adulte de son espèce. */
  adulte: number;
  sang: { species: string | null; parents?: readonly { species: string | null; gifts?: readonly DonPorte[] | undefined }[] };
  /** Un foyer, ou deux à la suite : chacun compte alors pour la moitié. */
  foyers: readonly FoyerVecu[];
  /** La compétence de l'apprentissage. */
  jeunesse: string | null;
  /** Les heures libres, compétence par compétence. */
  libres: Readonly<Record<string, number>>;
  dons: readonly DonPorte[];
  /** Ceux de l'espèce, hors budget. */
  donsDeLEspece?: readonly string[] | undefined;
  budget?: number | undefined;
  /** Un total fixé par la partie, à la place de ce que dit l'âge. */
  heures?: number | null | undefined;
  /** V5-37 : qui canalise dans ce monde ; absent : qui s'y met. */
  canalisation?: CranDeCanalisation | undefined;
}

export interface Ne extends EspecesDUnePersonne {
  practice: PratiqueGardee;
  gifts: DonPorte[];
  langue: Parler | null;
  literate: boolean;
  lifestyle: OriginBlockData["lifestyle"] | null;
  goods: string[];
  /** Ce qui a frappé la ville dans son enfance, quand ses deux parents ne l'ont pas élevée. */
  pourquoi: readonly [number, string] | null;
}

/** Une personne de vingt ans (l'âge adulte, et deux ans) a environ quatre mille heures derrière elle ; on commence à apprendre vers cinq ans. */
const HEURES_DE_LA_JEUNESSE = 4_000;
const DEBUT = 5 / 18;
const FIN = 20 / 18;
/** Ce qu'une année de vie adulte y ajoute : un métier mène au niveau 15 en dix ans (§2.2). */
const HEURES_PAR_AN = 1_300;

/** Les heures qu'une vie a déjà données, d'après l'âge et l'âge adulte de l'espèce. */
export function heuresDeDepart(age: number, adulte: number): number {
  const [debut, fin] = [adulte * DEBUT, adulte * FIN];
  if (age <= debut) return 0;
  return Math.round(age < fin ? (HEURES_DE_LA_JEUNESSE * (age - debut)) / (fin - debut) : HEURES_DE_LA_JEUNESSE + HEURES_PAR_AN * (age - fin));
}

/** Les trois temps : un tiers de la jeunesse pour l'origine, un tiers pour l'apprentissage, et tout le reste, l'âge adulte compris. */
export function partageDesHeures(total: number): { enfance: number; jeunesse: number; libres: number } {
  const tiers = Math.round(Math.min(total, HEURES_DE_LA_JEUNESSE) / 3);
  return { enfance: tiers, jeunesse: tiers, libres: total - 2 * tiers };
}

export const NIVEAU_DE_LA_LANGUE_MATERNELLE = 9;
const NIVEAU_DU_SAVOIR_ANCIEN = 2;

const seChoisit = (c: CompetenceDOrigine): c is Extract<CompetenceDOrigine, { choose: unknown }> => "choose" in c;
/** Les compétences parmi lesquelles une origine laisse choisir, choix par choix. */
export const choixDeLOrigine = (o: Pick<OrigineDuJeu, "skills">, competences: CatalogueDeCompetences): CompetenceDuJeu[][] =>
  o.skills.filter(seChoisit).map((c) => competences.filter((x) => c.choose.families?.includes(x.family) || c.choose.skills?.includes(x.key)));

/** Le savoir ancien de grands-parents : ce que la compétence d'histoire du ruleset couvre, ou une langue. */
export const estUnSavoirAncien = (c: CompetenceDuJeu | undefined, cle: string): boolean => langueDeLaCle(cle) !== null || (c?.checks?.includes("history") ?? false);

/** Une origine résolue : chaque compétence et ce que son niveau coûte d'heures. */
function heuresDeLOrigine(o: OrigineDuJeu, v: FoyerVecu, competences: CatalogueDeCompetences, refus: string[]): [string, number][] {
  const permises = choixDeLOrigine(o, competences);
  const reponses = v.choices ?? [];
  let rang = 0;
  const cles = o.skills.map((c): string | null => {
    if ("skill" in c) return c.skill;
    if (!seChoisit(c)) return null;
    const choisie = reponses[rang];
    const parmi = permises[rang++] ?? [];
    // Un ruleset sans compétence de cette sorte ne demande rien.
    if (parmi.length === 0) return null;
    if (parmi.some((x) => x.key === choisie)) return choisie!;
    refus.push(`L'origine « ${o.name} » laisse choisir une compétence : ${parmi.map((x) => x.name).join(", ")}.`);
    return null;
  });
  return o.skills.flatMap((c, i): [string, number][] => {
    const fond = "core_of" in c ? competences.find((x) => x.core && x.core === competences.find((y) => y.key === cles[c.core_of])?.trains)?.key : null;
    const cle = cles[i] ?? fond;
    return cle && competences.some((x) => x.key === cle) ? [[cle, heuresPour(c.level)]] : [];
  });
}

/** Bâtir une entité d'après sa naissance, ou dire en mots tout ce qui ne va pas. `terre` : ce que le monde sait du lieu ; sans lieu, la table décide. */
export function naitre(n: Naissance, jeu: JeuDeNaissance, terre: TerreDeNaissance | null): { refus: string[] } | { ne: Ne } {
  const refus: string[] = [];
  const parents = n.sang.parents ?? [];
  const lignee = donsDeLignee(jeu.dons, n.id, parents.map((p) => p.gifts ?? []));
  const recus: DonPorte[] = [...(n.donsDeLEspece ?? []).map((key) => ({ key })), ...lignee, ...donsDuSort(jeu.dons, jeu.competences, n.id, n.jeunesse ?? undefined)];
  refus.push(...refusDesDons(jeu.dons, jeu.competences, { choisis: n.dons, budget: n.budget, recus, parents: parents.every((p) => p.gifts !== undefined) ? parents.map((p) => p.gifts!) : [] }));
  const gifts = [...new Map([...recus, ...n.dons].map((d) => [d.key, d.of === undefined ? { key: d.key } : { key: d.key, of: d.of }])).values()];

  if (n.foyers.length < 1 || n.foyers.length > 2) refus.push("Une enfance compte un foyer, ou deux à la suite.");
  const vecus = n.foyers.flatMap((v) => {
    const origine = jeu.origines.find((o) => o.key === v.origin);
    if (!origine) {
      refus.push("Cette origine n'existe pas dans ces règles.");
      return [];
    }
    const ici = refusDeLOrigine(origine, terre);
    if (ici) refus.push(`« ${origine.name} » : ${ici}`);
    if (v.home === "none" && !origine.raised_by?.includes("none")) refus.push(`« ${origine.name} » suppose que quelqu'un vous élève.`);
    if (v.home === "institution" && !origine.raised_by?.includes("institution")) refus.push(`Aucune institution n'élève dans l'origine « ${origine.name} ».`);
    if (v.lore !== undefined && (v.home !== "grandparents" || !estUnSavoirAncien(jeu.competences.find((c) => c.key === v.lore), v.lore))) refus.push("Seuls des grands-parents transmettent un savoir ancien : l'histoire, ou une langue.");
    return [{ v, origine, parts: heuresDeLOrigine(origine, v, jeu.competences, refus) }];
  });

  const apprentissage = n.jeunesse === null ? null : jeu.competences.find((c) => c.key === n.jeunesse);
  if (n.jeunesse !== null && (!apprentissage || apprentissage.core)) refus.push("L'apprentissage de la jeunesse porte sur une compétence, hors de celles de fond.");
  const temps = partageDesHeures(n.heures ?? heuresDeDepart(n.age, n.adulte));
  // Sans apprentissage, sa part se répartit librement.
  if (n.jeunesse === null) temps.libres += temps.jeunesse;
  const libres = Object.entries(n.libres);
  // V5-37 : ce que le monde ferme ne s'apprend pas, et une tare qui le ferme déjà ne rend rien.
  const cran = n.canalisation ?? "learned";
  const fermees = new Set(competencesFermees(jeu.competences, donsPortes(jeu.dons, gifts), cran));
  if (fermees.size > 0) {
    if ([n.jeunesse, ...libres.filter(([, h]) => h > 0).map(([cle]) => cle)].some((cle) => cle !== null && fermees.has(cle))) refus.push(cran === "none" ? "Personne ne canalise dans ce monde." : "Dans ce monde, canaliser demande un don.");
    for (const d of n.dons) {
      const don = jeu.dons.find((x) => x.key === d.key);
      if (don?.kind === "flaw" && don.cost > 0 && don.caps?.some((c) => c.level === 0 && fermees.has(c.skill))) refus.push(`« ${don.name} » ne rend rien ici : le monde ferme déjà la magie à cette personne.`);
    }
  }
  if (libres.some(([cle, h]) => !(h >= 0) || !jeu.competences.some((c) => c.key === cle))) refus.push("Les heures libres vont à des compétences de ces règles.");
  const placees = libres.reduce((s, [, h]) => s + Math.max(0, h), 0);
  if (placees > temps.libres) refus.push(`${placees} heures libres placées, pour ${temps.libres} à répartir.`);
  if (refus.length > 0) return { refus };

  const portes = donsDansCeMonde(jeu.competences, donsPortes(jeu.dons, gifts), cran);
  let practice: PratiqueGardee = { hours: {} };
  const apprendre = (cle: string, heures: number) => {
    const c = jeu.competences.find((x) => x.key === cle);
    const apprise = competenceApprise(jeu.competences, cle);
    if (c && apprise) practice = apprisAvantLeJeu(practice, apprise, heures, pratiqueSousDons(portes, c));
  };
  for (const { v, parts } of vecus) {
    const total = parts.reduce((s, [, h]) => s + h, 0);
    for (const [cle, h] of parts) apprendre(cle, (temps.enfance / vecus.length) * (h / total));
    if (v.lore && langueDeLaCle(v.lore) === null) apprendre(v.lore, heuresPour(NIVEAU_DU_SAVOIR_ANCIEN));
  }
  if (apprentissage) apprendre(apprentissage.key, temps.jeunesse);
  for (const [cle, h] of libres) apprendre(cle, h);

  // La langue de la maison se parle sans avoir été étudiée ; celle de grands-parents, à peine.
  const langue = terre?.langue ?? null;
  const parlees: [string, number][] = [
    ...vecus.flatMap(({ v }): [string, number][] => (v.lore && langueDeLaCle(v.lore) !== null ? [[v.lore, heuresPour(NIVEAU_DU_SAVOIR_ANCIEN)]] : [])),
    ...(langue ? [[cleDeLangue(langue.key), heuresPour(NIVEAU_DE_LA_LANGUE_MATERNELLE)] as [string, number]] : []),
  ];
  practice = { ...practice, hours: { ...practice.hours, ...Object.fromEntries(parlees) } };

  const dernier = vecus[vecus.length - 1]!;
  const lit = (o: OrigineDuJeu) => o.literate === "yes" || (o.literate === "sometimes" && (terre?.lettres === "trades" || terre?.lettres === "many"));
  return {
    ne: {
      ...especesDeLEnfant(n.id, { species: n.sang.species, ancestries: [] }, parents.map((p) => p.species)),
      practice,
      gifts,
      langue,
      literate: vecus.some(({ origine }) => lit(origine)),
      // On part avec ce que le dernier foyer a donné ; qui n'a eu personne n'a aucun bien.
      lifestyle: dernier.origine.lifestyle ?? null,
      goods: dernier.v.home === "none" ? [] : [...(dernier.origine.goods ?? [])],
      pourquoi: vecus.some(({ v }) => v.home !== "two_parents") ? (terre?.malheurs[0] ?? null) : null,
    },
  };
}
