import type { HistorySummary } from "../../schemas/blocks/historySummary";
import type { Livre, LangueEcrite } from "../../rules/etudesEtat";
import { estUneLangueDesRegles, parlerDuPeuple } from "../../rules/languesDesRegles";
import type { AbstractWorld } from "../world";
import { estUneLangueNee } from "../parlers";
import { deriveSeed } from "../seed";
import { deNom, type GenreDeLieu, type LieuDAventure } from "./lieuxAventure";

/**
 * V4-345 (`specs/societes.md` §8.6) — le livre qu'un lieu d'aventure a gardé.
 * Il porte l'une de quatre choses : un sort perdu (V5-38), le savoir de la ville
 * morte, une recette, ou un fait. Rien n'en est écrit avant d'être lu : l'objet dit d'où il vient et
 * dans quelle langue, et le reste se relit de l'histoire (règle 5). Module PUR.
 */

/** La chance, en centièmes, qu'un lieu sans savoir ait gardé un livre, et ce qu'il porte (choix maison). */
const GARDE_UN_LIVRE: Readonly<Partial<Record<GenreDeLieu, { chance: number; porte: readonly ("recipe" | "fact")[] }>>> = {
  ville_morte: { chance: 30, porte: ["fact", "recipe"] },
  temple: { chance: 40, porte: ["fact", "recipe"] },
  tombeau: { chance: 30, porte: ["fact"] },
  lazaret: { chance: 40, porte: ["recipe"] },
  forteresse: { chance: 20, porte: ["fact"] },
};

/** Le peuple dont le lieu garde les inscriptions ; `null` : la carte n'en dit rien. */
export function langueDuLieu(lieu: LieuDAventure, world: AbstractWorld, resume: HistorySummary): LangueEcrite | null {
  const peupleDe = (id: string | null) => (id === null ? null : ((world.freeSites ?? []).find((f) => f.id === id)?.cultureId ?? world.sites.find((s) => s.id === id)?.cultureId ?? null));
  // Une ruine dont la carte ne dit pas le peuple parlait comme la ville la plus proche.
  const cle = peupleDe(lieu.ruinSiteId) ?? peupleDe(lieu.anchorSiteId);
  const peuple = cle === null ? undefined : world.cultures.find((c) => c.id === cle);
  if (world.langues === "rules") return parlerDuPeuple(peuple?.species);
  // V4-381 : la ruine garde ce qu'on y parlait à sa chute, et l'histoire dit si cette langue vit encore.
  const l = resume.present?.languages;
  const rang = l?.ruins?.find(([, villes]) => lieu.ruinSiteId !== null && villes.includes(lieu.ruinSiteId))?.[0];
  const dite = l?.peoples[rang ?? l.peoples.findIndex((p) => p[0] === cle)];
  if (dite) return { key: dite[0], name: dite[1], ...(typeof dite[4] === "number" ? { dead: dite[4] } : {}) };
  return peuple ? { key: peuple.id, name: peuple.name } : null;
}

/** Le livre du lieu, tel qu'on le trouve ; `null` : aucun. */
export function livreDuLieu(lieu: LieuDAventure, world: AbstractWorld, resume: HistorySummary): Livre | null {
  const porte = ceQuePorte(lieu, world, resume);
  const language = porte && langueDuLieu(lieu, world, resume);
  return language ? { from: lieu.id, language } : null;
}

/** La chance, en centièmes, qu'un autre lieu qui a pu garder un livre tienne un sort perdu trouvé avant lui (choix maison). */
const GARDE_UN_SORT_PERDU = 25;

/**
 * Un sort perdu que garde ce lieu ; `null` : il n'en a pas, ou une ville le
 * sait encore. La ruine d'une ville savante d'abord. Les autres lieux ensuite :
 * presque tous les sorts se perdent parce qu'on les oublie, pas parce qu'une
 * ville tombe (sur Anteau à 1 500 ans, 141 perdus, un seul gardé par une ruine).
 */
function sortPerduDuLieu(lieu: LieuDAventure, world: AbstractWorld, resume: HistorySummary): string | null {
  const s = resume.present?.spells;
  if (!s) return null;
  const tenus = new Set(s.towns.flatMap(([, siens]) => siens));
  const graine = deriveSeed(world.seed, "history:livre:sort", lieu.id);
  const un = (perdus: readonly number[]) => (perdus.length === 0 ? null : s.found[perdus[graine % perdus.length]!]![0]);
  const siens = un((s.ruins.find(([id]) => lieu.ruinSiteId !== null && id === lieu.ruinSiteId)?.[1] ?? []).filter((n) => !tenus.has(n) && s.found[n]));
  if (siens !== null || !GARDE_UN_LIVRE[lieu.genre] || deriveSeed(world.seed, "history:livre:oublie", lieu.id) % 100 >= GARDE_UN_SORT_PERDU) return siens;
  return un(s.found.flatMap(([, , , annee], n) => (!tenus.has(n) && annee <= lieu.year ? [n] : [])));
}

/** Ce que porte le livre de ce lieu : le même à chaque lecture. */
export function ceQuePorte(lieu: LieuDAventure, world: AbstractWorld, resume: HistorySummary): NonNullable<Livre["read"]> | null {
  // V5-38 : un sort que plus aucune ville ne sait passe devant tout le reste.
  const sort = sortPerduDuLieu(lieu, world, resume);
  if (sort) return { kind: "spell", spell: sort };
  if (resume.present?.knowledge !== 1) return null;
  const savoir = lieu.ruinSiteId === null ? undefined : resume.ruinLore?.find(([id]) => id === lieu.ruinSiteId)?.[1];
  if (savoir) return { kind: "knowledge", knowledge: savoir };
  const g = GARDE_UN_LIVRE[lieu.genre];
  const graine = deriveSeed(world.seed, "history:livre", lieu.id);
  if (!g || graine % 100 >= g.chance) return null;
  return { kind: g.porte[Math.floor(graine / 100) % g.porte.length]! };
}

/** Ce qu'on en voit sans savoir le lire. */
export const nomDuLivre = (l: Pick<Livre, "language">): string => (estUneLangueDesRegles(l.language.key) ? `Livre ancien, en ${l.language.name.toLowerCase()}` : estUneLangueNee(l.language.key) ? `Livre ancien, dans la langue ${l.language.name}` : `Livre ancien, dans la langue du peuple ${deNom(l.language.name)}`);
