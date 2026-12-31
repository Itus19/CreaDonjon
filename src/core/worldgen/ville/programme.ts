import type { SettlementBlockData } from "../../schemas/blocks/settlement";
import { CLASSES, type Classe } from "../societe";
import { MORES_AXES } from "../moeurs";
import type { WardKind } from "./quartiers";

/**
 * V5-13 (specs/generation-du-monde.md §12.4) — les quartiers qu'une société
 * demande à sa ville : beaux quartiers et bas quartiers d'après ses classes
 * (V4-39), quartiers de métier d'après ce que donne sa terre, temples d'après
 * ses fois, quartier d'un peuple d'après son accueil (V4-35), friche d'après ce
 * qu'elle a subi (V4-220). Pur : une liste, sans une position ; le modèle la
 * place. Module de CreaDonjon, pas un portage.
 */

/** Ce qui distingue un quartier de ceux de son genre. */
export interface MarquesDuQuartier {
  /** Le métier de la page (`trades`) qui le tient. */
  readonly trade?: string;
  /** Le peuple qui y vit entre soi. */
  readonly people?: string;
  /** Le courant de son temple. */
  readonly faith?: string;
  /** Détruit et pas relevé. */
  readonly ruined?: true;
}
export interface QuartierVoulu extends MarquesDuQuartier {
  readonly kind: WardKind;
}

export type SocieteDeLaVille = Pick<SettlementBlockData, "population" | "zone" | "wealth"> &
  Partial<Pick<SettlementBlockData, "trades" | "peoples" | "history_present" | "townFeatures">>;

/** Les classes d'une ville dont l'histoire ne dit rien, d'après sa seule richesse. */
const CLASSES_SANS_HISTOIRE: Record<SettlementBlockData["wealth"], Record<Classe, number>> = {
  modeste: { owners: 5, workers: 71, clergy: 3, arms: 3, outcasts: 18 },
  correcte: { owners: 8, workers: 76, clergy: 3, arms: 3, outcasts: 10 },
  reputee: { owners: 13, workers: 73, clergy: 4, arms: 4, outcasts: 6 },
};

/** Ces métiers ne font pas un quartier : on les trouve partout, ou aux champs. */
const PARTOUT: ReadonlySet<string> = new Set(["paysan·ne", "éleveur·euse", "artisan·e", "commerçant·e", "journalier·ère"]);
/** En centièmes de ceux qui ont un métier : en dessous, il a une rue, pas un quartier. */
const PART_D_UN_METIER = 5;
/** Un peuple a son quartier à partir d'un dixième de la ville (`savoirsEnVille.ts`). */
const PART_D_UN_PEUPLE = 0.1;
/** La force d'une marque (1 à 10) sous laquelle on a tout relevé. */
const FORCE_D_UNE_FRICHE = 4;
const FORCE_D_UN_GRAND_SAC = 8;

/** Les métiers qui ont leurs quartiers, le plus nombreux d'abord. */
export function metiersAQuartier(s: SocieteDeLaVille): string[] {
  const trades = s.trades ?? [];
  const total = trades.reduce((n, t) => n + t.share, 0);
  return trades
    .filter((t) => !PARTOUT.has(t.key) && (100 * t.share) / total >= PART_D_UN_METIER)
    .sort((a, b) => b.share - a.share || (a.key < b.key ? -1 : 1))
    .map((t) => t.key);
}

/** Les peuples minoritaires à quartier, le plus nombreux d'abord. */
export function peuplesAQuartier(s: SocieteDeLaVille): string[] {
  const peoples = [...(s.peoples ?? [])].sort((a, b) => b.share - a.share || (a.key < b.key ? -1 : 1));
  const total = peoples.reduce((n, p) => n + p.share, 0);
  return peoples.slice(1).filter((p) => p.share / total >= PART_D_UN_PEUPLE).map((p) => p.key);
}

/** Une ville qui n'aime pas les gens d'ailleurs les tient aux bas quartiers. */
export function ferme(s: SocieteDeLaVille): boolean {
  const mores = s.history_present?.mores;
  return mores !== undefined && mores[MORES_AXES.indexOf("openness")]! < 0;
}

/**
 * Les `n` quartiers intérieurs, dans l'ordre où ils se placent : ce qui veut
 * une place précise d'abord, les artisans en dernier.
 */
export function quartiersVoulus(s: SocieteDeLaVille, n: number, voies: number): QuartierVoulu[] {
  const f = s.townFeatures ?? {};
  const h = s.history_present;
  const parts = h?.society ? (Object.fromEntries(CLASSES.map((c, k) => [c, h.society!.classes[k]!])) as Record<Classe, number>) : CLASSES_SANS_HISTOIRE[s.wealth];
  const nombre = (part: number, plafond: number) => Math.min(Math.round(plafond * n), Math.round((n * part) / 100));

  const fois = (h?.faiths ?? []).filter((x) => x.status !== "hidden");
  const temples = f.temple === false ? 0 : f.temple || fois.length > 0 || s.population >= 1_000 ? 1 + (n >= 24 && fois.length > 1 && fois[1]!.share >= 2 ? 1 : 0) : 0;
  const commerce = (f.port ? 1 : 0) + (voies >= 4 ? 1 : 0) + (n >= 24 ? 1 : 0);
  const garnison = parts.arms >= 5 || h?.war ? 1 + (n >= 24 && parts.arms >= 10 ? 1 : 0) : f.citadel && n >= 10 ? 1 : 0;

  const out: QuartierVoulu[] = [];
  const ajouter = (combien: number, kind: WardKind, marque: (k: number) => MarquesDuQuartier = () => ({})) => {
    for (let k = 0; k < combien; k++) out.push({ kind, ...marque(k) });
  };
  ajouter(temples, "temple", (k) => (fois[k] ? { faith: fois[k]!.name } : {}));
  ajouter(s.zone === "capitale" || (n >= 10 && s.zone === "ville") ? 1 : 0, "administration");
  ajouter(n >= 24 ? 1 : 0, "market");
  ajouter(n >= 10 ? 1 + commerce : commerce > 0 ? 1 : 0, "merchant");
  // Qui possède a plus de place que son nombre ; qu'on tient à l'écart, moins.
  ajouter(Math.max(n >= 15 || s.wealth === "reputee" ? 1 : 0, nombre(parts.owners * 1.4, 0.25)), "patriciate");
  ajouter(garnison, "military");
  ajouter(n >= 24 && s.wealth !== "modeste" ? 1 : 0, "park");
  ajouter(Math.max(parts.outcasts >= 8 && n >= 10 ? 1 : 0, nombre(parts.outcasts * 0.9, 0.45)), "slum");
  // Une petite ville n'a pas la place de tout : ses artisans d'abord.
  const artisans = Math.max(1, Math.round(n * 0.3));
  while (out.length > Math.max(0, n - artisans)) {
    const deTrop = out.findLastIndex((q) => out.filter((x) => x.kind === q.kind).length > 1);
    out.splice(deTrop === -1 ? out.length - 1 : deTrop, 1);
  }
  const metiers = metiersAQuartier(s);
  const libres = n - out.length;
  ajouter(libres, "craftsmen", (k) => (k < metiers.length && k < Math.max(1, libres - 1) ? { trade: metiers[k]! } : {}));

  // Un peuple prend un quartier sans autre marque ; une friche, celui du peuple visé, ou un quartier de peu.
  const marquer = (kinds: readonly WardKind[], m: MarquesDuQuartier, vrai: (q: QuartierVoulu) => boolean) => {
    for (const kind of kinds) {
      const k = out.findIndex((q) => q.kind === kind && vrai(q));
      if (k !== -1) {
        out[k] = { ...out[k]!, ...m };
        return;
      }
    }
  };
  const nu = (q: QuartierVoulu) => q.trade === undefined && q.people === undefined && !q.ruined;
  if (n >= 10) for (const people of peuplesAQuartier(s).slice(0, Math.max(1, Math.floor(n / 10)))) marquer(ferme(s) ? ["slum", "craftsmen"] : ["craftsmen", "merchant", "slum"], { people }, nu);
  for (const m of (h?.scars ?? []).filter((x) => x.force >= FORCE_D_UNE_FRICHE).slice(0, n >= 15 ? 2 : 1)) {
    const duPeuple = m.people !== null && out.findIndex((q) => q.people === m.people && !q.ruined) !== -1;
    for (let k = 0; k < (m.form === "sack" && m.force >= FORCE_D_UN_GRAND_SAC && n >= 15 ? 2 : 1); k++) {
      if (duPeuple && k === 0) marquer(["slum", "craftsmen", "merchant"], { ruined: true }, (q) => q.people === m.people && !q.ruined);
      else marquer(["craftsmen", "slum", "merchant"], { ruined: true }, nu);
    }
  }
  return out;
}
