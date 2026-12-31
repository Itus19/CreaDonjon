import { sourcesNaturelles } from "../nature/sourcesMagiques";
import type { HistorySummary } from "../schemas/blocks/historySummary";
import { terreMarqueeDuResume } from "../worldgen/history/present";
import type { AbstractWorld } from "../worldgen/world";
import type { CatalogueDeCompetences, LecteurDeCompetences, NiveauLu } from "./competences";
import { ritualRequested } from "./castableSpells";
import { NOMBRES } from "./quantite";

/**
 * V5-36 (`specs/regles-sans-classes.md` §7.4 et §7.7) — ce que le lieu et le
 * nombre changent à la magie : une source naturelle, une terre maudite ou
 * sacrée, lues de la carte et de son histoire ; un rituel, où plusieurs
 * personnes mettent leurs points en commun. Module PUR.
 */

// --- le lieu ------------------------------------------------------------------

export interface LieuDeMagie {
  /** Une source naturelle : elle relève le plafond et refait la réserve au repos court. */
  source: boolean;
  /** La marque que porte la terre ; `null` : aucune. */
  terre: "cursed" | "sacred" | null;
}

/** Ce que cette contrée porte de magie, sur place : une voisine ne compte pas. `null` : rien. */
export function lieuDeMagie(monde: { world: AbstractWorld; history?: HistorySummary }, contree: string): LieuDeMagie | null {
  const source = sourcesNaturelles(monde.world).some((s) => s.siteId === contree);
  const marque = terreMarqueeDuResume(monde.history, contree);
  return source || marque ? { source, terre: marque ? (marque.sacred ? "sacred" : "cursed") : null } : null;
}

export const PLAFOND_SUR_UNE_SOURCE = 2;
/** Ce qu'une terre maudite donne aux éléments qui s'en nourrissent, et au dépassement que lit le contrecoup *(le second est un choix maison)*. */
export const EN_TERRE_MAUDITE = { niveaux: 2, contrecoup: 2 } as const;

export const renfortDuLieu = (lieu: LieuDeMagie | null | undefined): number => (lieu?.source ? PLAFOND_SUR_UNE_SOURCE : 0);
export const contrecoupDuLieu = (lieu: LieuDeMagie | null | undefined): number => (lieu?.terre === "cursed" ? EN_TERRE_MAUDITE.contrecoup : 0);

/** Les mêmes compétences, lues sur cette terre : maudite, elle porte les éléments qui s'en nourrissent (`thrives`). */
export function lecteurSurPlace(catalogue: CatalogueDeCompetences, l: LecteurDeCompetences, lieu: LieuDeMagie | null): LecteurDeCompetences {
  if (lieu?.terre !== "cursed") return l;
  const nourris = new Set(catalogue.filter((c) => c.magic?.kind === "element" && c.magic.thrives === "cursed").map((c) => c.key));
  if (nourris.size === 0) return l;
  const porter = (n: NiveauLu): NiveauLu => ({ ...n, level: n.level + EN_TERRE_MAUDITE.niveaux });
  return {
    ...l,
    lire: (key) => (nourris.has(key) ? porter(l.lire(key)) : l.lire(key)),
    propres: { ...l.propres, ...Object.fromEntries([...nourris].map((key) => [key, (l.propres[key] ?? 0) + EN_TERRE_MAUDITE.niveaux])) },
  };
}

// --- le rituel ----------------------------------------------------------------

/** Au-delà d'une journée, on ne tient plus un rituel *(choix maison)*. */
export const HEURES_DE_RITUEL_AU_PLUS = 24;
/** Le plafond monte de 1 à chaque doublement des personnes, et à chaque doublement des heures ; un doublement entamé ne compte pas. */
export const renfortDuRituel = (personnes: number, heures: number): number => Math.floor(Math.log2(Math.max(1, personnes))) + Math.floor(Math.log2(Math.max(1, heures)));

const HEURES = new RegExp(`(\\d{1,2}|${Object.keys(NOMBRES).sort((a, b) => b.length - a.length).join("|")})\\s*(?:h\\b|heures?\\b)`, "i");
/** « Je lance Boule de feu en rituel pendant quatre heures » ; une heure si la phrase n'en dit rien, `null` : ce n'est pas un rituel. */
export function rituelDemande(texte: string): { heures: number } | null {
  if (!ritualRequested(texte)) return null;
  const lu = HEURES.exec(texte)?.[1]?.toLowerCase();
  const n = lu === undefined ? 1 : /^\d/.test(lu) ? Number(lu) : (NOMBRES[lu] ?? 1);
  return { heures: Math.min(HEURES_DE_RITUEL_AU_PLUS, Math.max(1, n)) };
}

/** Qui paie quoi : des parts égales, et qui a moins laisse le reste aux autres. `null` : à toutes, elles n'ont pas assez. */
export function partagerLesPoints(points: number, reserves: readonly number[]): number[] | null {
  if (reserves.reduce((n, r) => n + r, 0) < points) return null;
  const parts = reserves.map(() => 0);
  for (let reste = points; reste > 0; ) {
    for (let i = 0; i < parts.length && reste > 0; i++) {
      if (parts[i]! >= reserves[i]!) continue;
      parts[i]! += 1;
      reste -= 1;
    }
  }
  return parts;
}
