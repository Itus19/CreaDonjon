import { SeededRng } from "../../../dice/rng";
import { gageDuJour } from "../../../economie/services";
import { RANGS, type Rang } from "../../../rules/rangs";
import { etatDuResume, villeDuResume, type HistorySummary } from "../../../schemas/blocks/historySummary";
import { deriveSeed } from "../../seed";
import { NIVEAUX_DU_GRAND_DONJON, puissanceDuLieu } from "../grandDonjon";
import type { LieuDAventure } from "../lieuxAventure";
import type { Batisseur } from "./batisseurs";
import type { Groupe } from "./ecologie";
import type { Niveau } from "./niveau";

/**
 * V4-357 (`specs/histoire-du-monde.md` §32.6) — ce que l'histoire a laissé dans
 * un lieu profond, où, et ce que cela vaut : tant de journées de travail pour
 * tant de gens, au gage des règles. Le ruleset ne porte pas de table de
 * trésor (vérifié : SRD 5.2.1) ; le total d'un lieu est donc borné par le rang
 * de son niveau le plus dangereux, en primes de guilde. Rien n'est gardé : un
 * écart dit seulement la salle vidée. Module PUR.
 */

export const TRESORS = ["garrison_pay", "tomb_goods", "temple_treasure", "gang_cache", "buried_in_flight", "power_hoard", "unpaid_wages", "lost_company"] as const;
export type SourceDeTresor = (typeof TRESORS)[number];

export interface Tresor {
  id: string;
  source: SourceDeTresor;
  rang: number;
  salle: string;
  valeurCp: number;
  /** Caché : il faut le chercher. */
  cache: boolean;
}

/** Le total d'un lieu ne dépasse pas tant de primes de son rang le plus haut (choix maison). */
const PRIMES_AU_PLUS = 5;
export const plafondDesTresors = (rang: Rang): number => RANGS[rang]!.primePo * PRIMES_AU_PLUS * 100;

/** V4-360 — dans un grand donjon, un trésor tous les tant de niveaux. */
const PALIER_D_UN_GRAND = 5;

/** Où chaque trésor se range d'abord ; à défaut, dans la salle qui récompense le niveau. */
const SALLES: Readonly<Record<Exclude<SourceDeTresor, "lost_company">, readonly Batisseur[]>> = {
  garrison_pay: ["vault", "sanctum"],
  tomb_goods: ["crypt", "vault", "sanctum"],
  temple_treasure: ["sanctum"],
  gang_cache: ["store", "corridor"],
  buried_in_flight: ["store", "vault"],
  power_hoard: ["sanctum", "nest"],
  unpaid_wages: ["sanctum"],
};

/** `gens` : combien de personnes, `jours` : combien de leurs journées ; `rang` : le niveau, `null` au fond. */
interface Laisse {
  source: Exclude<SourceDeTresor, "lost_company">;
  gens: number;
  jours: number;
  rang: number | null;
  cache?: true;
}

/** Ce que l'histoire a laissé ; les parts et les durées sont des choix maison. */
function laisses(lieu: LieuDAventure, resume: HistorySummary, tenuPar: string | null): Laisse[] {
  const v = resume.towns.find((x) => x[0] === (lieu.ruinSiteId ?? lieu.anchorSiteId));
  const gens = v ? villeDuResume(v).peakPopulation : 0;
  const bande = tenuPar === "brigands" ? resume.present?.bands?.find((b) => b[3] === lieu.anchorSiteId || b[6].some(([id]) => id === lieu.anchorSiteId)) : undefined;
  const butin: Laisse[] = bande ? [{ source: "gang_cache", gens: bande[4], jours: 15, rang: 1, cache: true }] : [];
  // V4-360 : la puissance d'un grand donjon a son amas au fond, et ce qu'elle a pris en route dort tous les cinq niveaux.
  const puissance = puissanceDuLieu(lieu);
  if (puissance) {
    const enRoute = Array.from({ length: Math.ceil(NIVEAUX_DU_GRAND_DONJON[puissance] / PALIER_D_UN_GRAND) - 1 }, (_, k): Laisse => ({ source: "power_hoard", gens: gens / 20, jours: 20, rang: (k + 1) * PALIER_D_UN_GRAND }));
    return [...butin, ...enRoute, { source: "power_hoard", gens: gens / 5, jours: 60, rang: null }];
  }
  switch (lieu.genre) {
    case "camp":
    case "village":
    case "lazaret":
      return butin;
    case "forteresse":
      // Une personne sur cinquante sous les armes, et deux mois de gage en retard.
      return [...butin, { source: "garrison_pay", gens: gens / 50, jours: 60, rang: null }];
    case "tombeau": {
      const e = resume.states.find((x) => x[0] === lieu.stateId);
      const villes = Math.max(1, e ? etatDuResume(e).peakTowns : 1);
      return [...butin, { source: "tomb_goods", gens: 50 * villes, jours: 60, rang: null }, { source: "tomb_goods", gens: 50 * villes, jours: 20, rang: 2 }];
    }
    case "temple":
      return [...butin, { source: "temple_treasure", gens: gens / 20, jours: 30, rang: null }];
    case "ville_morte":
      return [...butin, { source: "buried_in_flight", gens: gens / 20, jours: 20, rang: 2, cache: true }, { source: "buried_in_flight", gens: gens / 20, jours: 40, rang: null }];
    case "mine":
      return [...butin, { source: "unpaid_wages", gens: gens / 20, jours: 60, rang: null }];
    case "antre":
      return [...butin, { source: "power_hoard", gens: gens / 5, jours: 60, rang: null }];
  }
}

const salleDu = (source: Laisse["source"], niveau: Niveau, prises: ReadonlySet<string>): string => {
  const libres = niveau.salles.filter((s) => !prises.has(s.id) && s.role !== "threshold");
  const voulue = SALLES[source].flatMap((b) => libres.find((s) => s.batisseur === b) ?? [])[0];
  return (voulue ?? libres.find((s) => s.role === "reward") ?? libres[0] ?? niveau.salles[0]!).id;
};

/** Les trésors d'un niveau : ceux que l'histoire y a laissés, le total du lieu tenu sous la borne de `rangMax`. */
export function tresorsDuNiveau(p: { lieu: LieuDAventure; niveau: Niveau; profondeur: number; resume: HistorySummary; /** L'occupant du premier niveau. */ tenuPar: Groupe["occupant"] | null; /** Le rang du niveau le plus dangereux du lieu. */ rangMax: Rang }): Tresor[] {
  // Sans profondeur, le lieu est celui d'hier : ses restes, et rien de plus.
  if (p.profondeur === 1) return [];
  const gage = gageDuJour(null, false);
  const tous = laisses(p.lieu, p.resume, p.tenuPar).map((l) => ({ ...l, niveau: Math.min(l.rang ?? p.profondeur, p.profondeur), valeur: l.gens * l.jours * gage }));
  const total = tous.reduce((s, t) => s + t.valeur, 0);
  const part = Math.min(1, total === 0 ? 1 : plafondDesTresors(p.rangMax) / total);
  const prises = new Set<string>();
  return tous
    .map((t, k) => ({ t, k }))
    .filter(({ t }) => t.niveau === p.niveau.rang && t.valeur > 0)
    .map(({ t, k }) => {
      const salle = salleDu(t.source, p.niveau, prises);
      prises.add(salle);
      return { id: `n${p.niveau.rang}-t${k}`, source: t.source, rang: p.niveau.rang, salle, valeurCp: Math.floor(t.valeur * part), cache: t.cache === true };
    });
}

/** Ce qu'une compagnie perdue portait, là où elle est tombée : la prime de son rang. */
export const tresorDUneCompagnie = (niveau: Niveau, rang: Rang, k: number): Tresor => ({
  id: `n${niveau.rang}-c${k}`,
  source: "lost_company",
  rang: niveau.rang,
  salle: (niveau.salles.find((s) => s.role === "trial") ?? niveau.salles[0]!).id,
  valeurCp: RANGS[rang]!.primePo * 100,
  cache: false,
});

/** Une fiche d'équipement du ruleset, à son prix. */
export interface FicheAuPrix {
  key: string;
  prixCp: number;
}
/** Au plus tant d'objets par trésor ; le reste est en pièces. */
const OBJETS_MAX = 4;

/** Ce qu'il y a dans un trésor : des objets que ce lieu a pu garder, au prix de leur fiche, puis des pièces. Le compte est exact. */
export function composerLeTresor(t: Pick<Tresor, "id" | "valeurCp">, fiches: readonly FicheAuPrix[], graine: number): { objets: string[]; pieces: { gp: number; sp: number; cp: number } } {
  const rng = new SeededRng(deriveSeed(graine, "tresor", t.id));
  const reste = [...fiches].sort((a, b) => (a.key < b.key ? -1 : 1));
  const objets: string[] = [];
  let cp = t.valeurCp;
  // La moitié au plus en objets : un trésor se compte d'abord en pièces.
  let enObjets = Math.floor(cp / 2);
  while (objets.length < OBJETS_MAX) {
    const possibles = reste.filter((f) => f.prixCp > 0 && f.prixCp <= enObjets);
    if (possibles.length === 0) break;
    const pris = possibles[rng.nextInt(possibles.length)]!;
    reste.splice(reste.indexOf(pris), 1);
    objets.push(pris.key);
    cp -= pris.prixCp;
    enObjets -= pris.prixCp;
  }
  return { objets, pieces: { gp: Math.floor(cp / 100), sp: Math.floor((cp % 100) / 10), cp: cp % 10 } };
}
