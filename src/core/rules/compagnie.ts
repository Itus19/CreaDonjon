import { z } from "zod";
import type { DeedGravity, DeedKind } from "../reputation/natures";
import { jugementDuHautFait } from "../reputation/rencontre";
import type { WorldviewPoleKey } from "../psyche/keys";
import type { QuestCheck } from "../schemas/blocks/quest";
import { DANS_LE_BESOIN } from "../worldgen/condition";
import { SEUIL_LIEN_FORT } from "./combatCamps";
import { droitsDuRang, rangDeLaCompagnie, type Rang } from "./rangs";

/**
 * V4-354 (`specs/societes.md` §11.7) — la compagnie du personnage, gardée avec
 * la partie (dans la scène, comme les gages : « Annuler ce tour » la rend).
 * Qui en est, ce qui tient, ce qui casse : le moteur décide, sans modèle.
 *
 * Seules la loyauté et les dettes sont gardées ; ce qu'elles font faire se
 * déduit (règle 16). Seuils et pas : choix maison, à régler en partie réelle.
 * Module PUR.
 */
export const PARTAGES = ["equal", "leader_double", "wages", "common_chest"] as const;
export type Partage = (typeof PARTAGES)[number];

/** `with` : à ses côtés, joue son tour ; `following` : à la suite, sans tour ; `in_town` : resté à la ville. */
export const PLACES = ["with", "following", "in_town"] as const;
export type PlaceDuMembre = (typeof PLACES)[number];

/** La compagnie de quatre sur laquelle les dangers des règles sont réglés. */
export const COMPAGNONS_AU_TOUR = 3;
export const MEMBRES_MAX = 11;
export const CANDIDATS_MAX = 3;

const zRang = z.number().int().min(0).max(6).transform((n) => n as Rang);
export const zMembre = z.object({
  entityId: z.string().min(1),
  nom: z.string().min(1).max(120),
  rang: zRang,
  /** De 0 à 1. */
  loyaute: z.number().min(0).max(1),
  /** Ce qu'on lui doit, en cuivre. */
  duCp: z.number().int().min(0),
  place: z.enum(PLACES),
  depuis: z.number().int().min(0),
  /** Le jour où ses gages ont été comptés, au partage `wages`. */
  compteJusqua: z.number().int().min(0),
});
export type Membre = z.infer<typeof zMembre>;

export const zCandidat = z.object({ nom: z.string().min(1).max(120), rang: zRang });
export type Candidat = z.infer<typeof zCandidat>;

export const zCompagnie = z.object({
  nom: z.string().min(1).max(80),
  /** Qui mène ; `null` : le personnage. */
  mene: z.string().min(1).nullable(),
  fondee: z.number().int().min(0),
  partage: z.enum(PARTAGES),
  caisseCp: z.number().int().min(0),
  membres: z.array(zMembre).max(MEMBRES_MAX),
  /** Le jour de la prochaine cotisation. */
  cotisation: z.number().int().min(0),
  /** Une annonce clouée dans une maison, et le jour où l'on y viendra. */
  annonce: z.object({ cityId: z.string().min(1), jour: z.number().int().min(0) }).optional(),
  candidats: z.object({ cityId: z.string().min(1), gens: z.array(zCandidat).max(CANDIDATS_MAX) }).optional(),
  /** Le dernier jour vécu ensemble : les dettes et les départs se comptent depuis. */
  vecue: z.number().int().min(0),
  /** Les hauts faits du personnage déjà jugés, jusqu'à cette heure du monde. */
  jugeJusqua: z.number().int().min(0),
});
export type Compagnie = z.infer<typeof zCompagnie>;

export const MOIS = 30;
export function fonder(p: { nom: string; jour: number; heure: number; mene?: string | null; partage?: Partage }): Compagnie {
  return { nom: p.nom, mene: p.mene ?? null, fondee: p.jour, partage: p.partage ?? "equal", caisseCp: 0, membres: [], cotisation: p.jour + MOIS, vecue: p.jour, jugeJusqua: p.heure };
}

// ——— Qui en est ———

/** Les membres qui marchent avec le personnage, à ses côtés ou à la suite. */
export const enRoute = (c: Compagnie | undefined | null): Membre[] => (c?.membres ?? []).filter((m) => m.place !== "in_town");
export const auxCotes = (c: Compagnie | undefined | null): Membre[] => (c?.membres ?? []).filter((m) => m.place === "with");
/** Le rang et la taille que le comptoir lit : ceux et celles qui partent, le personnage compris. */
export const pourLeComptoir = (c: Compagnie | undefined | null, rangDuPj: Rang): { compagnie: Rang; taille: number } => ({
  compagnie: rangDeLaCompagnie([rangDuPj, ...enRoute(c).map((m) => m.rang)]),
  taille: 1 + auxCotes(c).length,
});

/** La place d'une personne qui arrive, ou qui revient : aux côtés tant qu'on n'est pas quatre. */
const placeLibre = (c: Compagnie): PlaceDuMembre => (auxCotes(c).length < COMPAGNONS_AU_TOUR ? "with" : "following");

export function placer(c: Compagnie, entityId: string, ou: "en_route" | "in_town"): Compagnie {
  const m = c.membres.find((x) => x.entityId === entityId);
  if (!m || (ou === "in_town") === (m.place === "in_town")) return c;
  const place = ou === "in_town" ? "in_town" : placeLibre(c);
  return avancerLaSuite({ ...c, membres: c.membres.map((x) => (x.entityId === entityId ? { ...x, place } : x)) });
}
/** Une place se libère aux côtés du personnage : la première personne à la suite la prend. */
function avancerLaSuite(c: Compagnie): Compagnie {
  if (auxCotes(c).length >= COMPAGNONS_AU_TOUR) return c;
  const suivante = c.membres.find((m) => m.place === "following");
  return suivante ? avancerLaSuite({ ...c, membres: c.membres.map((m) => (m === suivante ? { ...m, place: "with" as const } : m)) }) : c;
}

const ECART_DE_RANG = 2;
export type RefusDEnEtre = "complet" | "deja" | "ailleurs" | "rang" | "lien";
export type AccordDEnEtre = { ok: true; par: "lien" | "besoin" } | { ok: false; raison: RefusDEnEtre };

/**
 * Une personne invitée accepte-t-elle ? Libre, d'un rang voisin, et liée au
 * personnage (amitié et confiance au seuil des liens forts), ou poussée par le
 * besoin tant qu'elle ne se méfie pas de lui.
 */
export function accordDEnEtre(p: { compagnie: Compagnie; entityId: string; amitie: number; confiance: number; pression: number; rangDuPj: Rang; rang: Rang; /** Elle sert ailleurs : une charge, une autre compagnie. */ prise: boolean }): AccordDEnEtre {
  if (p.compagnie.membres.some((m) => m.entityId === p.entityId)) return { ok: false, raison: "deja" };
  if (p.compagnie.membres.length >= MEMBRES_MAX) return { ok: false, raison: "complet" };
  if (p.prise) return { ok: false, raison: "ailleurs" };
  if (Math.abs(p.rangDuPj - p.rang) > ECART_DE_RANG) return { ok: false, raison: "rang" };
  if (p.amitie >= SEUIL_LIEN_FORT && p.confiance >= SEUIL_LIEN_FORT) return { ok: true, par: "lien" };
  if (p.pression >= DANS_LE_BESOIN && p.amitie > -SEUIL_LIEN_FORT && p.confiance > -SEUIL_LIEN_FORT) return { ok: true, par: "besoin" };
  return { ok: false, raison: "lien" };
}

const LOYAUTE_DE_DEPART = 0.45;
const borner = (n: number) => Math.round(Math.min(1, Math.max(0, n)) * 1000) / 1000;

export function accueillir(c: Compagnie, p: { entityId: string; nom: string; rang: Rang; jour: number; amitie: number }): Compagnie {
  const membre: Membre = { entityId: p.entityId, nom: p.nom, rang: p.rang, loyaute: borner(LOYAUTE_DE_DEPART + p.amitie / 400), duCp: 0, place: placeLibre(c), depuis: p.jour, compteJusqua: p.jour };
  return { ...c, membres: [...c.membres, membre] };
}

export function retirer(c: Compagnie, entityId: string): Compagnie {
  return avancerLaSuite({ ...c, membres: c.membres.filter((m) => m.entityId !== entityId), ...(c.mene === entityId ? { mene: null } : {}) });
}

/** Qui mène une compagnie qui recrute prend-il le personnage ? Un rang d'écart au plus vers le bas, compensé par le renom, et des valeurs qui ne se heurtent pas. */
export function accordPourPostuler(p: { rangDuPj: Rang; rangDeLaCompagnie: Rang; /** De 0 à 1. */ renom: number; /** De −1 à 1. */ entente: number; place: boolean }): "ok" | "complet" | "rang" | "valeurs" {
  if (!p.place) return "complet";
  if (p.rangDuPj + (p.renom >= 0.5 ? 2 : 1) < p.rangDeLaCompagnie) return "rang";
  return p.entente <= -0.4 ? "valeurs" : "ok";
}

// ——— La loyauté ———

export type Marche = "suit" | "discute" | "part";
const SUIT = 0.6;
const DISCUTE = 0.3;
const TRAHIT = 0.15;
export const marcheDeLaLoyaute = (loyaute: number): Marche => (loyaute > SUIT ? "suit" : loyaute >= DISCUTE ? "discute" : "part");

export const PAS_DE_LOYAUTE = { part_payee: 0.05, part_due: -0.1, quete_reussie: 0.05, quete_echouee: -0.05, sauvetage: 0.2, laisse_derriere: -0.15, jour_de_dette: -0.01 } as const;
export type CeQuiPeseSurLaLoyaute = keyof typeof PAS_DE_LOYAUTE;

export const changerLaLoyaute = (m: Membre, pas: number): Membre => ({ ...m, loyaute: borner(m.loyaute + pas) });
export const pourTous = (c: Compagnie, quoi: CeQuiPeseSurLaLoyaute, saufId?: string): Compagnie => ({ ...c, membres: c.membres.map((m) => (m.entityId === saufId || m.place === "in_town" ? m : changerLaLoyaute(m, PAS_DE_LOYAUTE[quoi]))) });

type Valeurs = Partial<Record<WorldviewPoleKey, number>>;
const POIDS_DU_GESTE: Record<DeedGravity, number> = { mineur: 0.03, notable: 0.08, marquant: 0.15, legendaire: 0.25 };

/** Un geste de la compagnie, jugé par chaque membre d'après ses valeurs. */
export function jugerUnGeste(c: Compagnie, geste: { kind: DeedKind; gravite: DeedGravity }, valeursDe: ReadonlyMap<string, Valeurs>): Compagnie {
  return { ...c, membres: c.membres.map((m) => (m.place === "in_town" ? m : changerLaLoyaute(m, jugementDuHautFait(geste.kind, valeursDe.get(m.entityId) ?? {}) * POIDS_DU_GESTE[geste.gravite]))) };
}

/** Ce qu'une quête demande de faire, comme un haut fait : le même jugement sert aux deux. `null` : un travail ordinaire, que personne ne juge. */
export function natureDeLaQuete(checks: readonly (QuestCheck | undefined)[]): DeedKind | null {
  const sortes = new Set(checks.flatMap((c) => (c ? [c.kind] : [])));
  if (sortes.has("npc_dead")) return "meurtre";
  if (sortes.has("threat_destroyed")) return "monstre_vaincu";
  if (sortes.has("intrigue_foiled")) return "complot_dejoue";
  if (sortes.has("band_broken")) return "victoire";
  return null;
}

/** En dessous, la quête heurte ses valeurs. */
const INDIGNE = -0.35;
export const HEURT = 0.1;

export interface AvisDUnMembre {
  entityId: string;
  nom: string;
  /** `refuse` : reste à la ville ; `desapprouve` : vient, et le dit. */
  avis: "refuse" | "desapprouve";
}
/** Une quête prise : qui la juge indigne le dit, et n'y va que si sa loyauté est haute. */
export function jugerLaQuete(c: Compagnie, nature: DeedKind, valeursDe: ReadonlyMap<string, Valeurs>): { compagnie: Compagnie; avis: AvisDUnMembre[] } {
  const avis: AvisDUnMembre[] = [];
  let suite: Compagnie = {
    ...c,
    membres: c.membres.map((m) => {
      if (m.place === "in_town" || jugementDuHautFait(nature, valeursDe.get(m.entityId) ?? {}) > INDIGNE) return m;
      avis.push({ entityId: m.entityId, nom: m.nom, avis: marcheDeLaLoyaute(m.loyaute) === "suit" ? "desapprouve" : "refuse" });
      return changerLaLoyaute(m, -HEURT);
    }),
  };
  for (const a of avis) if (a.avis === "refuse") suite = placer(suite, a.entityId, "in_town");
  return { compagnie: suite, avis };
}

// ——— L'argent ———

export interface PartageFait {
  compagnie: Compagnie;
  auPersonnageCp: number;
  aLaCaisseCp: number;
  /** Ce que chaque membre reçoit, sa dette comprise. */
  parts: { entityId: string; nom: string; cp: number }[];
}

/**
 * Une prime se partage (la part de la guilde en est déjà ôtée). Les dettes
 * d'abord, puis le mode choisi ; ce qui ne tombe pas juste va à qui mène, ou
 * au personnage. `gageCp` : le gage d'une journée, au partage `wages`.
 */
export function partagerLaPrime(c: Compagnie, p: { sommeCp: number; jour: number; gageCp: number }): PartageFait {
  const recus = new Map<string, number>();
  const donner = (id: string, cp: number) => recus.set(id, (recus.get(id) ?? 0) + cp);
  const presents = enRoute(c);
  let reste = p.sommeCp;
  let caisse = 0;
  const du = new Map(c.membres.map((m) => [m.entityId, m.duCp]));
  const payerLeDu = () => {
    for (const m of c.membres) {
      const cp = Math.min(reste, du.get(m.entityId)!);
      if (cp === 0) continue;
      reste -= cp;
      du.set(m.entityId, du.get(m.entityId)! - cp);
      donner(m.entityId, cp);
    }
  };
  let compteJusqua: number | null = null;
  let auPersonnage = 0;
  if (c.partage === "wages") {
    // Les gages échus deviennent des dettes, payées dans l'ordre ; le reste à qui mène.
    for (const m of c.membres) if (m.entityId !== c.mene) du.set(m.entityId, du.get(m.entityId)! + Math.max(0, p.jour - m.compteJusqua) * p.gageCp);
    compteJusqua = p.jour;
    payerLeDu();
    if (c.mene === null) auPersonnage = reste;
    else {
      auPersonnage = Math.min(reste, p.gageCp);
      donner(c.mene, reste - auPersonnage);
    }
  } else {
    payerLeDu();
    if (c.partage === "common_chest") caisse = reste;
    else {
      const double = c.partage === "leader_double" ? 1 : 0;
      const parts = 1 + presents.length + double;
      const une = Math.floor(reste / parts);
      for (const m of presents) donner(m.entityId, une * (m.entityId === c.mene ? 1 + double : 1));
      auPersonnage = une * (c.mene === null ? 1 + double : 1) + (reste - une * parts);
    }
  }
  const membres = c.membres.map((m) => {
    const encoreDu = du.get(m.entityId)!;
    const paye = (recus.get(m.entityId) ?? 0) > 0 || (c.partage === "common_chest" && caisse > 0 && m.place !== "in_town");
    const pas = encoreDu > 0 ? PAS_DE_LOYAUTE.part_due : paye ? PAS_DE_LOYAUTE.part_payee : 0;
    return { ...changerLaLoyaute(m, pas), duCp: encoreDu, ...(compteJusqua !== null ? { compteJusqua } : {}) };
  });
  return {
    compagnie: { ...c, caisseCp: c.caisseCp + caisse, membres },
    auPersonnageCp: auPersonnage,
    aLaCaisseCp: caisse,
    parts: c.membres.flatMap((m) => ((recus.get(m.entityId) ?? 0) > 0 ? [{ entityId: m.entityId, nom: m.nom, cp: recus.get(m.entityId)! }] : [])),
  };
}

/** La part d'une personne qui s'en va ou qui meurt : son dû, et sa part de la caisse. */
export function partDUnDepart(c: Compagnie, entityId: string): number {
  const m = c.membres.find((x) => x.entityId === entityId);
  return m ? Math.min(c.caisseCp, m.duCp + Math.floor(Math.max(0, c.caisseCp - m.duCp) / (c.membres.length + 1))) : 0;
}

/** Une valeur d'appât : elle tient au profit bien plus qu'à l'honneur (`wealth_honor` négatif). */
const APPAT = -40;
export function trahirait(m: Membre, p: { valeurs: Valeurs; detteLourde: boolean; caisseCp: number; anDeVieCp: number }): boolean {
  return m.loyaute < TRAHIT && (p.detteLourde || (p.valeurs.wealth_honor ?? 0) <= APPAT) && p.caisseCp > p.anDeVieCp;
}

export type Depart = { entityId: string; nom: string; comment: "part" | "trahit"; cp: number };
/**
 * Les jours passés depuis le dernier tour : les dettes pèsent, et l'on part. On
 * trahit où que l'on soit ; on ne quitte la compagnie qu'en ville, en le disant.
 */
export function vivreEnCompagnie(c: Compagnie, p: { jours: number; enVille: boolean; anDeVieCp: number; psyches: ReadonlyMap<string, { valeurs: Valeurs; detteLourde: boolean }> }): { compagnie: Compagnie; departs: Depart[] } {
  let suite: Compagnie = { ...c, membres: c.membres.map((m) => (m.duCp > 0 ? changerLaLoyaute(m, PAS_DE_LOYAUTE.jour_de_dette * p.jours) : m)) };
  const departs: Depart[] = [];
  for (const m of suite.membres) {
    const psy = p.psyches.get(m.entityId) ?? { valeurs: {}, detteLourde: false };
    const trahit = trahirait(m, { ...psy, caisseCp: suite.caisseCp, anDeVieCp: p.anDeVieCp });
    if (!trahit && !(p.enVille && marcheDeLaLoyaute(m.loyaute) === "part")) continue;
    const cp = trahit ? suite.caisseCp : partDUnDepart(suite, m.entityId);
    departs.push({ entityId: m.entityId, nom: m.nom, comment: trahit ? "trahit" : "part", cp });
    suite = retirer({ ...suite, caisseCp: suite.caisseCp - cp }, m.entityId);
  }
  return { compagnie: suite, departs };
}

/** La cotisation du mois : une journée de vie modeste par personne inscrite, sauf au rang S et au-dessus (`no_dues`), le personnage compris. */
export function cotisationDue(c: Compagnie, jour: number, journeeModesteCp: number, rangDuPj: Rang = 0): number {
  if (jour < c.cotisation) return 0;
  const doivent = [rangDuPj, ...c.membres.map((m) => m.rang)].filter((r) => !droitsDuRang(r, "tolerated").includes("no_dues")).length;
  return (Math.floor((jour - c.cotisation) / MOIS) + 1) * doivent * journeeModesteCp;
}
export const apresLaCotisation = (c: Compagnie, jour: number): Compagnie => (jour < c.cotisation ? c : { ...c, cotisation: c.cotisation + (Math.floor((jour - c.cotisation) / MOIS) + 1) * MOIS });

// ——— La mort ———

/** Des membres tombés : leur part sort de la caisse pour qui hérite. */
export function perdreDesMembres(c: Compagnie, morts: ReadonlySet<string>): { compagnie: Compagnie; perdus: { entityId: string; nom: string; cp: number }[] } {
  const perdus = c.membres.filter((m) => morts.has(m.entityId)).map((m) => ({ entityId: m.entityId, nom: m.nom, cp: partDUnDepart(c, m.entityId) }));
  let suite = c;
  for (const x of perdus) suite = retirer({ ...suite, caisseCp: Math.max(0, suite.caisseCp - x.cp) }, x.entityId);
  return { compagnie: suite, perdus };
}

/** Le personnage est mort et l'un des siens reprend : la compagnie continue, et change de main si c'est lui qui menait. */
export function compagnieDeLaReleve(c: Compagnie, compagnonId: string): Compagnie {
  const elle = c.mene === compagnonId ? { ...c, mene: null } : c;
  return retirer(elle, compagnonId);
}

/** Ce que le récit reçoit dans l'état du personnage : sa compagnie, qui la mène, et qui en est là. */
export function phraseDeLaCompagnie(c: Compagnie | undefined, presents: ReadonlySet<string>): string | null {
  if (!c) return null;
  const la = c.membres.filter((m) => presents.has(m.entityId) && m.entityId !== c.mene).map((m) => m.nom);
  const meneur = c.membres.find((m) => m.entityId === c.mene)?.nom;
  return `${meneur ? `suit ${meneur}, qui mène la compagnie « ${c.nom} »` : `mène la compagnie « ${c.nom} »`}${la.length > 0 ? `, avec ${la.join(", ")}` : ""}`;
}
