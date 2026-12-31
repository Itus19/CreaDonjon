import { etapesDesHeures } from "../worldgen/nouvelles";
import { deriveSeed } from "../worldgen/seed";
import { DEED_GRAVITIES, rangDeGravite, type DeedGravity, type DeedKind } from "./natures";

/**
 * V3.2-167 (ADR 0136, specs/reputation.md §3 et §5) — Ce qui se dit en ville.
 *
 * Une rumeur n'est jamais stockée (règle 16) : sa portée dans une ville ou
 * une faction, sa déformation et la renommée qui en découle se calculent ici
 * depuis le haut fait, l'heure et la distance. Même entrée, même résultat.
 *
 * Module PUR.
 */

/** Ce que le calcul lit d'un haut fait ; la ville est déjà déduite du lieu par l'appelant. */
export interface HautFaitConnu {
  id: string;
  kind: DeedKind;
  gravity: DeedGravity;
  /** La ville du lieu de l'acte ; `null` : hors de toute ville (la rumeur ne part que par la faction). */
  cityId: string | null;
  occurredHour: number;
  /** Témoins à fiche et figurants. */
  witnesses: number;
  factionId: string | null;
  /** La phrase du moteur (« Ash a tué Bram. »). */
  summary: string;
  pcName: string;
  /** Faux pour une rumeur inventée (ADR 0122). */
  isTrue: boolean;
}

/** La part de la ville qui finit par savoir, selon la gravité. */
const PLAFOND: Record<DeedGravity, number> = { mineur: 0.15, notable: 0.4, marquant: 0.8, legendaire: 1 };
/** La demi-vie d'une rumeur, en heures ; une légende ne s'éteint pas. */
const DEMI_VIE: Record<DeedGravity, number | null> = { mineur: 24 * 7, notable: 24 * 30, marquant: 24 * 182, legendaire: null };
/** Jusqu'où elle voyage, en sauts de l'arbre des lieux. */
const SAUTS_MAX: Record<DeedGravity, number> = { mineur: 0, notable: 1, marquant: 3, legendaire: Number.POSITIVE_INFINITY };
/** Un jour et demi par saut ; V4-46 : le délai de la route le remplace quand la carte le donne. */
const HEURES_PAR_SAUT = 36;
/** Une faction l'apprend de ses membres après un jour. */
const DELAI_FACTION = 24;
const PORTEE_FACTION = 0.8;
/** Sous ce seuil, une rumeur ne compte pas : presque personne ne l'a entendue. */
export const PORTEE_MINIMALE = 0.05;

/** Un témoin seul divise par deux ; cinq et plus, plein effet. */
function facteurTemoins(n: number): number {
  if (n <= 0) return 0;
  return Math.min(1, 0.375 + 0.125 * n);
}

/** Le temps de diffusion, en heures : quelques heures dans un hameau, plusieurs jours dans une capitale. */
function tau(population: number): number {
  return Math.min(120, Math.max(4, 6 * Math.sqrt(Math.max(population, 1) / 100)));
}

function extinction(gravity: DeedGravity, heures: number): number {
  const demi = DEMI_VIE[gravity];
  return demi === null ? 1 : Math.pow(0.5, heures / demi);
}

/**
 * La portée d'un haut fait dans une ville, de 0 à 1 : elle monte vite puis
 * plafonne, et s'éteint. `sauts` : distance depuis la ville de l'acte (0 :
 * c'est elle ; `null` : aucun chemin connu, rien n'arrive). Elle arrive plus
 * tard et divisée par deux à chaque saut, jusqu'à la portée de sa gravité.
 */
export function porteeDansLaVille(fait: HautFaitConnu, ville: { population: number; sauts: number | null; /** V4-46 : le délai par les routes, quand la carte le donne. */ heures?: number; hour: number }): number {
  if (ville.sauts === null || ville.sauts > SAUTS_MAX[fait.gravity]) return 0;
  const t = ville.hour - fait.occurredHour - (ville.heures ?? ville.sauts * HEURES_PAR_SAUT);
  if (t <= 0) return 0;
  const monte = PLAFOND[fait.gravity] * facteurTemoins(fait.witnesses) * (1 - Math.exp(-t / tau(ville.population)));
  return monte * Math.pow(0.5, ville.sauts) * extinction(fait.gravity, ville.hour - fait.occurredHour);
}

/** La portée chez les membres d'une faction : celle de la victime l'apprend d'eux, partout où elle a des membres. */
export function porteeDansLaFaction(fait: HautFaitConnu, faction: { factionId: string; hour: number }): number {
  if (fait.factionId !== faction.factionId || fait.witnesses <= 0) return 0;
  const t = faction.hour - fait.occurredHour;
  if (t < DELAI_FACTION) return 0;
  return PORTEE_FACTION * extinction(fait.gravity, t);
}

export const DEFORMATIONS = ["fidele", "exageree", "attenuee", "mauvais_coupable", "mobile_invente"] as const;
export type Deformation = (typeof DEFORMATIONS)[number];

const MOBILES = ["pour de l'argent", "par vengeance", "sur l'ordre de quelqu'un", "pour le plaisir"] as const;

export interface VersionRacontee {
  kind: Deformation;
  /** Ce qu'on raconte, phrase du moteur. */
  version: string;
  gravityRacontee: DeedGravity;
  /** Faux pour le mauvais coupable : l'auditeur ne relie pas l'acte au personnage. */
  relieAuPersonnage: boolean;
}

const unit = (seed: number): number => seed / 0x100000000;
const sansPoint = (s: string): string => s.replace(/[.\s]+$/, "");

/**
 * La déformation d'une rumeur chez un porteur, à graine fixe (haut fait,
 * porteur). Plus probable loin de la source et quand les témoins sont rares.
 */
export function deformation(fait: HautFaitConnu, holderId: string, sauts: number, seed: number): VersionRacontee {
  const p = Math.min(0.8, 0.15 + 0.15 * Math.max(0, sauts) + (fait.witnesses <= 1 ? 0.2 : 0));
  const tirage = deriveSeed(seed >>> 0, "rumeur", fait.id, holderId);
  if (unit(tirage) >= p) return { kind: "fidele", version: fait.summary, gravityRacontee: fait.gravity, relieAuPersonnage: true };
  const sorte = DEFORMATIONS[1 + (deriveSeed(tirage, "sorte") % 4)]!;
  const base = sansPoint(fait.summary);
  switch (sorte) {
    case "exageree":
      return { kind: sorte, version: `${base}, et pire encore, dit-on.`, gravityRacontee: DEED_GRAVITIES[Math.min(3, rangDeGravite(fait.gravity) + 1)]!, relieAuPersonnage: true };
    case "attenuee":
      return { kind: sorte, version: `${base}, mais l'affaire serait moins grave qu'on le dit.`, gravityRacontee: DEED_GRAVITIES[Math.max(0, rangDeGravite(fait.gravity) - 1)]!, relieAuPersonnage: true };
    case "mauvais_coupable":
      return { kind: sorte, version: `${base.split(fait.pcName).join("Un étranger")}.`, gravityRacontee: fait.gravity, relieAuPersonnage: false };
    default:
      return { kind: "mobile_invente", version: `${base}, ${MOBILES[deriveSeed(tirage, "mobile") % MOBILES.length]}.`, gravityRacontee: fait.gravity, relieAuPersonnage: true };
  }
}

/** V4-347 — ce qu'un pouvoir fait crier de qui l'a servi. */
const FLATTEURS: ReadonlySet<DeedKind> = new Set<DeedKind>(["sauvetage", "guerison", "charite", "protection", "service_rendu", "complot_dejoue", "monstre_vaincu", "victoire"]);
/** La version du crieur : grossie d'un cran, à la gloire de qui gouverne aussi. */
const parLeCrieur = (f: HautFaitConnu): VersionRacontee => ({ kind: "exageree", version: `${sansPoint(f.summary)}, et tout le pays lui en doit merci.`, gravityRacontee: DEED_GRAVITIES[Math.min(3, rangDeGravite(f.gravity) + 1)]!, relieAuPersonnage: true });

export interface RumeurDuPorteur extends VersionRacontee {
  deedId: string;
  deedKind: DeedKind;
  portee: number;
  /** La distance parcourue, en sauts (0 : l'acte a eu lieu ici, ou la faction le sait). */
  sauts: number;
  /** Le haut fait est-il vrai ? Pour le MJ seulement, jamais vers l'écran (règle 5). */
  isTrue: boolean;
}

/**
 * Les rumeurs qu'un porteur (une ville) connaît à cette heure : par la ville
 * (distance depuis la ville de chaque acte) et par sa faction quand elle en
 * est une. Seules celles au-dessus du seuil comptent.
 */
export function rumeursDuPorteur(
  faits: readonly HautFaitConnu[],
  porteur: { holderId: string; population: number; sautsDepuis: (cityId: string) => number | null; /** V4-46 : le délai par les routes depuis cette ville ; `null` : rien n'en vient ; `undefined` : la carte ne le dit pas. */ heuresDepuis?: (cityId: string) => number | null | undefined; factionId: string | null; hour: number; seed: number; /** V4-347 : ce que le pouvoir d'ici fait de son nom : `retard`, en fois le délai des routes ; `criee`, il le crie. */ pouvoir?: { retard: number; criee: boolean } }
): RumeurDuPorteur[] {
  const out: RumeurDuPorteur[] = [];
  for (const f of faits) {
    const heures = f.cityId === null || f.cityId === porteur.holderId ? undefined : porteur.heuresDepuis?.(f.cityId);
    const sauts = f.cityId === null || heures === null ? null : f.cityId === porteur.holderId ? 0 : heures !== undefined ? etapesDesHeures(heures) : porteur.sautsDepuis(f.cityId);
    const parVille = porteeDansLaVille(f, { population: porteur.population, sauts, ...(typeof heures === "number" || porteur.pouvoir ? { heures: (heures ?? (sauts ?? 0) * HEURES_PAR_SAUT) * (porteur.pouvoir?.retard ?? 1) } : {}), hour: porteur.hour });
    const parFaction = porteur.factionId ? porteeDansLaFaction(f, { factionId: porteur.factionId, hour: porteur.hour }) : 0;
    const portee = Math.max(parVille, parFaction);
    if (portee < PORTEE_MINIMALE) continue;
    const distance = parVille >= parFaction ? (sauts ?? 0) : 0;
    const dite = porteur.pouvoir?.criee && parVille >= parFaction && FLATTEURS.has(f.kind) ? parLeCrieur(f) : deformation(f, porteur.holderId, distance, porteur.seed);
    out.push({ deedId: f.id, deedKind: f.kind, portee, sauts: distance, isTrue: f.isTrue, ...dite });
  }
  return out;
}

const POIDS: Record<DeedGravity, number> = { mineur: 0.3, notable: 0.6, marquant: 0.9, legendaire: 1 };

/** La renommée d'un porteur : la chance qu'un habitant ait entendu parler du personnage, toutes rumeurs confondues. */
export function renommee(rumeurs: readonly { portee: number; gravityRacontee: DeedGravity; relieAuPersonnage: boolean }[]): number {
  return 1 - rumeurs.filter((r) => r.relieAuPersonnage).reduce((reste, r) => reste * (1 - r.portee * POIDS[r.gravityRacontee]), 1);
}

export const BANDES_DE_RENOMMEE = ["inconnu", "on_en_parle", "connu", "celebre", "legendaire"] as const;
export type BandeDeRenommee = (typeof BANDES_DE_RENOMMEE)[number];

export function bandeDeRenommee(r: number): BandeDeRenommee {
  if (r < 0.1) return "inconnu";
  if (r < 0.3) return "on_en_parle";
  if (r < 0.6) return "connu";
  if (r < 0.85) return "celebre";
  return "legendaire";
}

/** La facette de savoir qui dit qu'un PNJ a entendu telle rumeur (même grammaire que `facets.ts`). */
export const facetteDeRumeur = (deedId: string): string => `rumour:${deedId}`;
