import { SeededRng } from "../../../dice/rng";
import type { Ecart } from "../../../rules/donjonsEtat";
import { JOURS_PAR_SAISON } from "../../../fonctions/fonction";
import type { Rang } from "../../../rules/rangs";
import type { Rivales } from "../../../rules/rivales";
import { niveauDeLaSource, REPOS_DE_L_AFFICHE } from "../../../rules/compagniesRivales";
import type { HistorySummary } from "../../../schemas/blocks/historySummary";
import type { ThreatKind } from "../../../threats/threats";
import { GENRES_DE_BANDE } from "../../bandes";
import { deriveSeed } from "../../seed";
import type { AbstractWorld } from "../../world";
import type { LieuDAventure } from "../lieuxAventure";
import type { Groupe, OccupantVivant } from "./ecologie";
import type { Niveau } from "./niveau";

/**
 * V4-357 (`specs/histoire-du-monde.md` §32.7) — ce que le temps fait d'un lieu
 * d'aventure : un niveau vidé se repeuple, une autre compagnie y est passée,
 * une créature qui a fui attend le personnage ou s'en va. Tout se déduit au
 * retour, à graine fixe : le même jour donne le même lieu. Module PUR.
 */

// ——— Ce qui revient ———

/** Ce qui rôde autour du lieu au jour dit. */
export interface Alentour {
  menaces: readonly ThreatKind[];
  bande: boolean;
}

/** Les bandes qui pillent sur les routes de la ville voisine, et les menaces en vie près d'elle. */
export const alentourDe = (lieu: LieuDAventure, resume: HistorySummary, menaces: readonly ThreatKind[]): Alentour => ({
  menaces,
  bande: resume.present?.bands?.some((b) => ["brigands", "pillards"].includes(GENRES_DE_BANDE[b[1]]!) && (b[3] === lieu.anchorSiteId || b[6].some(([id]) => id === lieu.anchorSiteId))) ?? false,
});

const DE_LA_MENACE: Readonly<Record<ThreatKind, OccupantVivant>> = { risen_dead: "morts", lair: "monstres", spreading_cult: "adeptes", cursed_place: "morts", blight: "vases" };
/** V4-360 — ce que la puissance d'un grand donjon ramène dans un niveau vidé : un mois (choix maison). */
const DELAI_D_UN_GRAND = 30;
const DELAI = { lent: 4 * JOURS_PAR_SAISON, vif: JOURS_PAR_SAISON } as const;

/** Les salles où l'on va sans rien ouvrir ni trouver, l'entrée comprise. */
function sallesOuvertes(niveau: Niveau): Set<number> {
  const vues = new Set([0]);
  for (const k of vues) for (const l of niveau.liens) if (l.acces === "open" && l.salles.includes(k)) vues.add(l.salles[0] === k ? l.salles[1] : l.salles[0]);
  return vues;
}

/**
 * Qui s'est installé dans un niveau vidé, au jour du retour, et depuis quand ; `null` : personne.
 * `niveau` : avec ses écarts. Ce qui est derrière une porte que personne n'a
 * ouverte reste scellé : rien ne s'y installe.
 */
export function repeuplementDuNiveau(p: { niveau: Niveau; groupes: readonly Groupe[]; ecarts: readonly Ecart[]; jour: number; repeuplement: AbstractWorld["repeuplement"]; alentour: Alentour; graine: number; /** V4-360 : qui peuple ce grand donjon ; `vaincue` : plus personne. */ puissance?: OccupantVivant | "vaincue" | null }): { groupe: Groupe; depuis: number } | null {
  const reglage = p.repeuplement ?? "jamais";
  const partis = p.ecarts.filter((e) => e.kind === "occupant");
  // Un niveau où rien ne vivait n'a pas été vidé ; un niveau où il reste quelqu'un non plus.
  if ((reglage === "jamais" && !p.puissance) || p.groupes.length === 0 || !p.groupes.every((g) => partis.some((e) => e.room === g.salle))) return null;
  // V4-360 : la puissance vaincue, plus rien ne revient ; et personne ne prend sa place au fond.
  if (p.puissance === "vaincue" || (p.puissance && p.niveau.fond)) return null;
  const vide = Math.max(...partis.map((e) => e.day));
  const delai = p.puissance ? DELAI_D_UN_GRAND : DELAI[reglage as keyof typeof DELAI];
  const saison = Math.floor((p.jour - vide) / delai);
  if (saison < 1) return null;
  const rng = new SeededRng(deriveSeed(p.graine, "donjon:retour", p.niveau.lieuId, p.niveau.rang, saison));
  const venus: (OccupantVivant | null)[] = [...p.alentour.menaces.map((m) => DE_LA_MENACE[m]), ...(p.alentour.bande ? (["brigands"] as const) : [])];
  // La faune d'alentour, ou personne : à défaut de menace, un niveau sur deux reste vide.
  if (p.puissance) venus.push(p.puissance, p.puissance);
  venus.push("monstres", ...(venus.length === 0 ? [null] : []));
  const occupant = venus[rng.nextInt(venus.length)]!;
  if (occupant === null) return null;
  const ouvertes = [...sallesOuvertes(p.niveau)].filter((k) => k !== 0 || p.niveau.salles.length === 1 || p.niveau.liens.length === 0);
  const salle = p.niveau.salles[ouvertes[rng.nextInt(ouvertes.length)] ?? 0]!;
  return { groupe: { id: `n${p.niveau.rang}-r${saison}`, occupant, salle: salle.id }, depuis: vide + saison * delai };
}

// ——— Les autres compagnies ———

/** Le passage d'une compagnie dans le lieu, lu sur ce que la scène garde d'elles (V4-354). */
export interface Passage {
  nom: string;
  rang: Rang;
  jour: number;
  /** Elle n'est pas rentrée : qui la menait est encore là, en vie. */
  perdue: { id: string; nom: string } | null;
}

/** Les passages gardés, par la page du lieu : une affiche honorée se lit une saison, une compagnie perdue jusqu'à ce qu'on la retrouve. */
export function passagesDesCompagnies(r: Rivales | undefined, page: string): Passage[] {
  if (!r) return [];
  return [
    ...r.faites.flatMap((f) => ((niveauDeLaSource(f.source)?.page ?? f.source) === page && f.par ? [{ nom: f.par.nom, rang: f.par.rang, jour: f.jusqua - REPOS_DE_L_AFFICHE, perdue: null }] : [])),
    ...r.perdues.flatMap((x) => (x.ou === page ? [{ nom: x.nom, rang: x.rang, jour: x.depuis, perdue: x.membre }] : [])),
  ];
}

export interface TraceDeCompagnie {
  nom: string;
  rang: Rang;
  /** Les portes de ce niveau, forcées. */
  portes: boolean;
  /** Leurs morts, avec leurs plaques, et qui en reste. */
  perdue: Passage["perdue"];
}

/** Ce qu'une compagnie laisse à ce niveau. Elle descend tant que le danger est à son rang ; perdue, c'est au niveau suivant. */
export function tracesDesCompagnies(passages: readonly Passage[], rang: number, indices: readonly Rang[]): TraceDeCompagnie[] {
  return passages.flatMap((x) => {
    let atteint = 1;
    while (atteint < indices.length && indices[atteint]! <= x.rang) atteint++;
    const chute = x.perdue ? Math.min(atteint + (indices[atteint - 1]! <= x.rang ? 1 : 0), indices.length) : null;
    const dernier = chute ?? atteint;
    if (rang > dernier) return [];
    return [{ nom: x.nom, rang: x.rang, portes: rang !== chute, perdue: rang === chute ? x.perdue : null }];
  });
}

// ——— Ce qui a fui ———

/** Une créature qui pense quitte le lieu une fois sur trois. */
const S_EN_VA = 3;

/** La salle par où il faut passer pour arriver là, et qui a le moins d'issues ; à défaut, la salle elle-même. */
export function passageEtroit(niveau: Niveau, but: string): string {
  const cible = niveau.salles.findIndex((s) => s.id === but);
  const issues = (k: number) => niveau.liens.filter((l) => l.salles.includes(k)).length;
  const evitable = (k: number): boolean => {
    const vues = new Set([0]);
    for (const x of vues) for (const l of niveau.liens) if (l.salles.includes(x)) { const y = l.salles[0] === x ? l.salles[1] : l.salles[0]; if (y !== k) vues.add(y); }
    return vues.has(cible);
  };
  const cles = niveau.salles.map((_, k) => k).filter((k) => k !== 0 && k !== cible && !evitable(k));
  const choisie = cles.sort((a, b) => issues(a) - issues(b) || a - b)[0];
  return choisie === undefined ? but : niveau.salles[choisie]!.id;
}

/** Ce que devient un groupe qui a fui devant le personnage : il l'attend ailleurs, ou il est parti, avec ce qu'il gardait. */
export function apresLaFuite(p: { niveau: Niveau; groupe: Groupe; pense: boolean; jour: number; ecarts: readonly Ecart[]; graine: number }): { etat: "calm" | "ambush"; salle: string } | { etat: "gone" } {
  const fuite = p.ecarts.find((e) => e.kind === "alerted" && e.room === p.groupe.salle);
  if (!fuite) return { etat: "calm", salle: p.groupe.salle };
  // Le jour même, personne n'a eu le temps de plier bagage.
  if (p.pense && p.jour > fuite.day && new SeededRng(deriveSeed(p.graine, "donjon:fuite", p.niveau.lieuId, p.groupe.id, fuite.day)).nextInt(S_EN_VA) === 0) return { etat: "gone" };
  return { etat: "ambush", salle: passageEtroit(p.niveau, p.groupe.salle) };
}
