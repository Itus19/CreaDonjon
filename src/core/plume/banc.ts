import type { Lot } from "./grammaire";
import { CASE, PROFONDEUR_MAX } from "./grammaire";
import type { TourDEssai } from "./partieDEssai";

/**
 * Le banc de lecture (V4-312, `specs/plume-du-moteur.md` §12) : combien de
 * phrases différentes la plume sait écrire, et ce qu'on relit au fil des heures.
 * Il dit où écrire (V4-314) et si une cible est tenue. Module PUR.
 *
 * Un « moule » est une phrase sans ses noms ni ses cases : « N G, l'air A. »
 * C'est lui que l'œil fatigue à relire, même quand les noms changent.
 */
export const TOURS_PAR_HEURE = 40;

export const CIBLES = {
  /** Moules par situation. */
  ordinaire: 12,
  frequente: 40,
  /** Une phrase relue au mot près : jamais à moins de tant de tours… */
  toursSansRedite: 20,
  /** …et au plus cette part sur les dix dernières heures. */
  heures: 10,
  relues: 0.05,
  msParTour: 5,
} as const;

/** Ce qui se lit le plus : le reste est une situation ordinaire. Le coup donné et le coup reçu sont les phrases de tout combat (V4-313). */
const FREQUENTS: ReadonlySet<string> = new Set(["arrivee", "geste.avec_air", "geste.sans_air", "pc_frappe", "pc_recoit", "pc_garde", "coup", "coup_garde"]);

export interface Situation {
  /** « moment moment:nuit » : le symbole, et ce qui est vrai. */
  cle: string;
  symbole: string;
  moules: number;
  cible: number;
}

/**
 * Un coup touché ou manqué a toujours sa marge (`situationDuCoup`) : le compter sans elle décrirait un tour qui n'existe pas.
 * On prend sa marge la plus pauvre.
 */
const A_TOUJOURS_SA_MARGE: ReadonlySet<string> = new Set(["pc_frappe", "pc_recoit", "pc_garde", "coup"]);
const margesDe = (lots: readonly Lot<string>[], symbole: string, si: readonly string[]): string[] => {
  if (!A_TOUJOURS_SA_MARGE.has(symbole) || si.some((c) => c.startsWith("marge:"))) return [];
  const issue = si.find((c) => c.startsWith("issue:"));
  if (symbole === "pc_garde" ? issue : issue !== "issue:reussite" && issue !== "issue:echec") return [];
  const marges = lots.filter((l) => l.symbole === symbole && (!issue || l.si?.includes(issue as never))).flatMap((l) => l.si ?? []).filter((c) => c.startsWith("marge:"));
  return [...new Set<string>(marges)];
};

const cleDe = (symbole: string, si: readonly string[]) => [symbole, ...[...si].sort()].join(" ");

/**
 * Une situation par jeu de conditions écrit pour un symbole. On y compte toutes
 * les phrases possibles : les précises, les générales, et chaque emboîtement.
 */
export function compterLesMoules(lots: readonly Lot<string>[]): Situation[] {
  /** Un symbole emboîté dont chaque lot attend une condition (« à cette heure ») : sa situation la plus pauvre. */
  const compteDedans = (symbole: string, vraies: ReadonlySet<string>, profondeur: number): number => {
    const ici = compte(symbole, vraies, profondeur);
    if (ici > 0 || profondeur > PROFONDEUR_MAX) return ici;
    const autres = lots.filter((l) => l.symbole === symbole && l.si?.length).map((l) => compte(symbole, new Set([...vraies, ...l.si!]), profondeur));
    return autres.length > 0 ? Math.min(...autres) : 0;
  };
  const compte = (symbole: string, vraies: ReadonlySet<string>, profondeur: number): number =>
    profondeur > PROFONDEUR_MAX
      ? 0
      : lots
          .filter((l) => l.symbole === symbole && (l.si ?? []).every((c) => vraies.has(c)))
          .flatMap((l) => l.textes)
          .reduce((somme, texte) => somme + [...texte.matchAll(CASE)].filter((m) => m[1] === "#").reduce((n, m) => n * compteDedans(m[2]!, vraies, profondeur + 1), 1), 0);

  const situations = new Map<string, Situation>();
  for (const { symbole, si = [] } of lots) {
    // Une touche sensible tire ses mots d'un champ lexical, que ce compte ne voit pas : `sensible.test.ts` veille sur eux.
    if (symbole === "touche") continue;
    const cle = cleDe(symbole, si);
    if (situations.has(cle)) continue;
    const marges = margesDe(lots, symbole, si);
    const moules = marges.length > 0 ? Math.min(...marges.map((m) => compte(symbole, new Set([...si, m]), 1))) : compte(symbole, new Set(si), 1);
    situations.set(cle, { cle, symbole, moules, cible: FREQUENTS.has(symbole) ? CIBLES.frequente : CIBLES.ordinaire });
  }
  return [...situations.values()];
}

export interface Tranche {
  /** De la première heure (comprise) à la seconde (exclue). */
  de: number;
  a: number;
  phrases: number;
  /** Part des phrases dont le moule, puis le texte exact, a été lu dans les dix heures d'avant. */
  moulesRelus: number;
  textesRelus: number;
}

export interface Lecture {
  tours: number;
  muets: number;
  phrases: number;
  moules: number;
  /** Phrases relues au mot près à moins de vingt tours. */
  reditesProches: number;
  textesRelus: number;
  moulesRelus: number;
  tranches: Tranche[];
  /** Combien de fois chaque situation a été lue. */
  lectures: ReadonlyMap<string, number>;
}

const BORNES = [0, 1, 10, 50, 100, 200, 300, Infinity];

export function lireLaPartie(partie: Iterable<TourDEssai>, lots: readonly Lot<string>[]): Lecture {
  const situationDuLot = new Map(lots.map((l) => [l.lot, cleDe(l.symbole, l.si ?? [])]));
  const lectures = new Map<string, number>();
  const textes = new Map<string, number>();
  const moules = new Map<string, number>();
  const tranches = BORNES.slice(0, -1).map((de, i) => ({ de, a: BORNES[i + 1]!, phrases: 0, moulesRelus: 0, textesRelus: 0 }));
  const recent = CIBLES.heures * TOURS_PAR_HEURE;
  let tours = 0;
  let muets = 0;
  let reditesProches = 0;

  for (const t of partie) {
    const lues = [...t.phrases, ...(t.replique ? [{ texte: t.replique.texte, moule: t.replique.tournure }] : [])];
    if (lues.length === 0) muets++;
    const tranche = tranches.find((x) => tours / TOURS_PAR_HEURE < x.a)!;
    for (const { texte, moule } of lues) {
      const ecart = tours - (textes.get(texte) ?? -Infinity);
      tranche.phrases++;
      if (ecart <= recent) tranche.textesRelus++;
      if (ecart < CIBLES.toursSansRedite) reditesProches++;
      textes.set(texte, tours);
      if (!moule) continue;
      if (tours - (moules.get(moule) ?? -Infinity) <= recent) tranche.moulesRelus++;
      moules.set(moule, tours);
      for (const id of moule.split("+")) {
        const cle = situationDuLot.get(id.slice(0, id.lastIndexOf(":")));
        if (cle) lectures.set(cle, (lectures.get(cle) ?? 0) + 1);
      }
    }
    tours++;
  }

  const phrases = tranches.reduce((s, x) => s + x.phrases, 0);
  const part = (n: number, sur: number) => (sur === 0 ? 0 : n / sur);
  return {
    tours, muets, phrases, moules: moules.size, reditesProches, lectures,
    textesRelus: part(tranches.reduce((s, x) => s + x.textesRelus, 0), phrases),
    moulesRelus: part(tranches.reduce((s, x) => s + x.moulesRelus, 0), phrases),
    tranches: tranches.filter((x) => x.phrases > 0).map((x) => ({ ...x, textesRelus: part(x.textesRelus, x.phrases), moulesRelus: part(x.moulesRelus, x.phrases) })),
  };
}

/** Les plus pauvres d'abord : celles dont chaque phrase est relue le plus souvent. C'est la commande d'écriture de V4-314. */
export function lesPlusPauvres(situations: readonly Situation[], lectures: ReadonlyMap<string, number>): (Situation & { lectures: number })[] {
  return situations
    .filter((s) => s.moules < s.cible)
    .map((s) => ({ ...s, lectures: lectures.get(s.cle) ?? 0 }))
    .sort((a, b) => b.lectures / Math.max(1, b.moules) - a.lectures / Math.max(1, a.moules) || a.moules - b.moules || a.cle.localeCompare(b.cle));
}

export interface Verdict {
  mesure: string;
  cible: string;
  mesuree: string;
  tenue: boolean;
}

export const pourCent = (x: number) => `${(100 * x).toFixed(1).replace(".", ",")} %`;

export function jugerLesCibles(situations: readonly Situation[], l: Lecture, msParTour: number): Verdict[] {
  const moindre = (cible: number) => situations.filter((s) => s.cible === cible).reduce((m, s) => Math.min(m, s.moules), Infinity);
  const [ordinaire, frequente] = [moindre(CIBLES.ordinaire), moindre(CIBLES.frequente)];
  return [
    { mesure: "Moules par situation ordinaire", cible: `${CIBLES.ordinaire} au moins`, mesuree: `${ordinaire} dans la plus pauvre`, tenue: ordinaire >= CIBLES.ordinaire },
    { mesure: "Moules par situation fréquente", cible: `${CIBLES.frequente} au moins`, mesuree: `${frequente} dans la plus pauvre`, tenue: frequente >= CIBLES.frequente },
    { mesure: `Phrase relue à moins de ${CIBLES.toursSansRedite} tours`, cible: "jamais", mesuree: `${l.reditesProches} sur ${l.phrases}`, tenue: l.reditesProches === 0 },
    { mesure: `Phrase relue au mot près en ${CIBLES.heures} heures`, cible: `moins de ${pourCent(CIBLES.relues)}`, mesuree: pourCent(l.textesRelus), tenue: l.textesRelus < CIBLES.relues },
    { mesure: "Temps d'un tour", cible: `moins de ${CIBLES.msParTour} ms`, mesuree: `${msParTour.toFixed(2).replace(".", ",")} ms`, tenue: msParTour < CIBLES.msParTour },
  ];
}
