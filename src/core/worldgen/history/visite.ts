import type { AbstractWorld } from "../world";
import { depuisInstantane, type SimSnapshot } from "./sim/instantane";
import { SAISONS, type ChangementsDuRattrapage } from "./rattrapage";
import type { VisiteDeVille } from "./visiteDeVille";

export { zVisiteDeVille, type VisiteDeVille } from "./visiteDeVille";

/**
 * V3.2-201 (spec §8, lignes directrices, règles 5 et 11, ADR 0117) — ce qui a
 * changé dans une ville depuis la dernière visite du personnage.
 *
 * La visite garde ce que le personnage a vu en partant : la population, le
 * maître, la famine, la maladie, les murailles, et les fléaux déjà connus
 * (clés `année|genre` de la mémoire de la ville). À la visite suivante, on
 * compare : ce qui se voit en arrivant (population en hausse ou en baisse de
 * plus de 15 %, famine, épidémie, incendie, crue, tempête, sauterelles,
 * séisme, éruption, murailles abattues, autre bannière) devient une nouvelle
 * de la scène, que l'IA raconte comme fait établi ; les chiffres et la cause
 * lointaine (d'où vient la maladie, pourquoi la famine) ne vont qu'au MJ.
 * Première visite : rien à comparer.
 *
 * Les réfugiés ne sont pas dits à part : le pas annuel les verse à la
 * population, dont la hausse se voit. Pur.
 */

/** La part de population en plus ou en moins qui se voit en arrivant. */
export const ECART_VISIBLE = 0.15;


export type ChangementVisible =
  | { genre: "population"; sens: "hausse" | "baisse" }
  | { genre: "fleau"; fleau: string; annee: number; saison: (typeof SAISONS)[number] | null }
  | { genre: "famine"; etat: "commence" | "finie" }
  | { genre: "epidemie"; etat: "commence" | "finie" }
  | { genre: "murailles" }
  | { genre: "maitre"; vers: string | null };

/** Les fléaux qui se voient en arrivant (la famine et la maladie se disent à part, la ruine n'en est pas un). */
const FLEAUX_VISIBLES = new Set(["flood", "fire", "locusts", "storm", "earthquake", "eruption", "land_ruined"]);

export interface LaVisite {
  visite: VisiteDeVille;
  /** Vide à la première visite. */
  visibles: ChangementVisible[];
  /** Ce que seul le MJ sait : les chiffres et les causes lointaines ; `null` s'il n'y a rien. */
  secret: string | null;
}

export function laVisite(p: {
  instantane: SimSnapshot;
  world: AbstractWorld;
  siteId: string;
  /** La saison absolue de l'arrivée. */
  quand: number;
  avant: VisiteDeVille | null;
  /** Ce que le rattrapage vient de faire vivre à la ville (la saison de chaque fléau), s'il a tourné. */
  rattrapage: ChangementsDuRattrapage | null;
}): LaVisite | null {
  const state = depuisInstantane(p.instantane);
  const i = state.sites.findIndex((s) => s.id === p.siteId);
  if (i < 0 || !state.sites[i]!.founded) return null;
  const k = state.catastrophes;
  const maitreIdx = state.politique.maitre[i]!;
  const nomDEtat = (idx: number) => state.states[idx]?.name ?? null;
  const memoire = state.fleaux[i]!.filter(([, genre]) => FLEAUX_VISIBLES.has(genre));
  const visite: VisiteDeVille = {
    quand: p.quand,
    population: Math.round(state.population.pop[i]!),
    maitre: maitreIdx >= 0 ? (state.states[maitreIdx]?.id ?? null) : null,
    famine: state.recoltes.famineDebut[i] !== null,
    malade: k.maladeJusqua[i] !== null,
    murailles: (k.muraillesAbattuesJusqua[i] ?? -Infinity) >= state.year,
    fleaux: memoire.map(([annee, genre]) => `${annee}|${genre}`).slice(0, 16),
  };
  const avant = p.avant;
  if (!avant) return { visite, visibles: [], secret: null };

  const visibles: ChangementVisible[] = [];
  const secret: string[] = [];
  const nomDeVille = (j: number) => p.world.sites.find((s) => s.id === state.sites[j]?.id)?.name ?? state.sites[j]?.id ?? "?";

  const ecart = avant.population > 0 ? visite.population / avant.population - 1 : 0;
  if (Math.abs(ecart) > ECART_VISIBLE) visibles.push({ genre: "population", sens: ecart > 0 ? "hausse" : "baisse" });
  if (visite.population !== avant.population) secret.push(`population ${avant.population} → ${visite.population}`);

  const vus = new Set(avant.fleaux);
  const saisonDe = (annee: number, genre: string) => p.rattrapage?.fleaux.find((f) => f.annee === annee && f.genre === genre)?.saison ?? null;
  for (const [annee, genre, force] of memoire) {
    if (vus.has(`${annee}|${genre}`)) continue;
    visibles.push({ genre: "fleau", fleau: genre, annee, saison: saisonDe(annee, genre) });
    secret.push(`${genre} en ${annee} (force ${Math.round(force * 100) / 100})`);
  }

  if (visite.famine !== avant.famine) {
    visibles.push({ genre: "famine", etat: visite.famine ? "commence" : "finie" });
    if (visite.famine) secret.push(`famine depuis ${state.recoltes.famineDebut[i]} (manque ${Math.round(state.recoltes.famineForce[i]! * 100)} %)`);
  }
  if (visite.malade !== avant.malade) {
    visibles.push({ genre: "epidemie", etat: visite.malade ? "commence" : "finie" });
    const epidemie = visite.malade ? k.epidemies[k.epidemieDe[i]!] : undefined;
    if (epidemie) secret.push(epidemie.origine === i ? `épidémie née ici en ${epidemie.debut} (${epidemie.cause})` : `épidémie venue de ${nomDeVille(epidemie.origine)}, née en ${epidemie.debut} (${epidemie.cause})`);
  }
  if (visite.murailles && !avant.murailles) visibles.push({ genre: "murailles" });
  if (visite.maitre !== avant.maitre) {
    const vers = maitreIdx >= 0 ? nomDEtat(maitreIdx) : null;
    visibles.push({ genre: "maitre", vers });
  }
  return { visite, visibles, secret: secret.length > 0 ? `Depuis la dernière visite : ${secret.join(" ; ")}.` : null };
}

const NOM_DU_FLEAU: Record<string, string> = {
  flood: "une crue",
  fire: "un incendie",
  locusts: "des sauterelles",
  storm: "une tempête",
  earthquake: "un séisme",
  eruption: "une éruption",
  land_ruined: "la perte des champs",
};
const NOM_DE_SAISON: Record<(typeof SAISONS)[number], string> = { printemps: "au printemps", ete: "l'été", automne: "à l'automne", hiver: "l'hiver" };

/** La phrase d'un changement, telle que le personnage la voit ou l'entend en arrivant (300 caractères au plus). */
export function phraseDuChangement(c: ChangementVisible, ville: string): string {
  switch (c.genre) {
    case "population":
      return c.sens === "hausse" ? `${ville} est bien plus peuplée qu'à la dernière visite : les rues débordent de monde.` : `${ville} s'est vidée depuis la dernière visite : des maisons sont closes, les rues plus calmes.`;
    case "fleau": {
      const quand = c.saison ? `${NOM_DE_SAISON[c.saison]} ${c.annee}` : `en ${c.annee}`;
      return `Depuis la dernière visite, ${NOM_DU_FLEAU[c.fleau] ?? "un fléau"} a frappé ${ville} (${quand}) ; on en voit encore les traces et on en parle.`;
    }
    case "famine":
      return c.etat === "commence" ? `La faim règne à ${ville} : les étals sont maigres et le pain hors de prix.` : `La famine qui frappait ${ville} est finie : les marchés sont de nouveau garnis.`;
    case "epidemie":
      return c.etat === "commence" ? `Une maladie court à ${ville} : des malades, des portes marquées, on évite de se toucher.` : `La maladie qui frappait ${ville} est passée ; on enterre encore les derniers morts.`;
    case "murailles":
      return `Les murailles de ${ville} sont abattues par endroits depuis la dernière visite.`;
    case "maitre":
      return c.vers ? `D'autres bannières flottent sur ${ville} : elle obéit désormais à ${c.vers}.` : `${ville} n'obéit plus à personne : les bannières d'avant ont disparu.`;
  }
}
