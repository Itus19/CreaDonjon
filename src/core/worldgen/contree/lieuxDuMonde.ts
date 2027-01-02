import { sourcesNaturelles } from "../../nature/sourcesMagiques";
import { terresPerdues, type GenreDeTerrePerdue } from "../../nature/terresPerdues";
import type { Relais } from "../../voyage/relais";
import { lieuxDuResume } from "../history/pagesDesLieux";
import type { HistorySummary } from "../../schemas/blocks/historySummary";
import { deriveSeed } from "../seed";
import type { AbstractWorld } from "../world";
import type { LieuConnu } from "./lieux";

/**
 * V5-11 — ce que chaque couche de la simulation dit de ses lieux, traduit en
 * une seule liste pour le bâtisseur des lieux connus (`lieux.ts`).
 */
const NOM_DE_TERRE_PERDUE: Readonly<Record<GenreDeTerrePerdue, string>> = { island: "Terre perdue, sur l'île", closed_valley: "Vallée perdue", plateau: "Plateau perdu" };
/** Une source ou une vallée perdue est à une demi-journée de marche de la ville, une journée au plus. */
const kmTire = (graine: number, id: string, min: number, max: number) => min + (deriveSeed(graine, "contree", "distance", id) % (max - min + 1));

/** Ce qui se lit de la carte seule : les sources de magie et les terres perdues. */
export function lieuxDuMondeSansHistoire(world: Pick<AbstractWorld, "seed" | "sites" | "links" | "possibleLinks" | "volcanoes">): LieuConnu[] {
  return [
    ...sourcesNaturelles(world).map((s): LieuConnu => {
      const id = `source:${s.siteId}`;
      return { id, genre: "source", nom: "Source de magie", ancre: { siteId: s.siteId, km: kmTire(world.seed, id, 5, 16) } };
    }),
    ...terresPerdues(world).map((t): LieuConnu => {
      const id = `terre-perdue:${t.siteId}`;
      return { id, genre: "terre_perdue", nom: NOM_DE_TERRE_PERDUE[t.genre], ancre: { siteId: t.siteId, km: kmTire(world.seed, id, 10, 25) } };
    }),
  ];
}

/** Les lieux d'aventure de l'histoire (V4-43), à la distance que leur récit donne déjà. */
export const lieuxDAventureDuMonde = (resume: HistorySummary | undefined): LieuConnu[] =>
  lieuxDuResume(resume).map((l) => ({ id: l.id, genre: "aventure", nom: l.name, ancre: { siteId: l.anchorSiteId, km: l.km }, ...(l.genre === "mine" ? { veut: "pente" as const } : {}) }));

/** Le camp d'une bande (V4-216), près de sa ville d'origine. */
export function campDeLaBande(graine: number, b: { id: string; villeId: string; repaire: string }): LieuConnu {
  const id = `camp:${b.id}`;
  return { id, genre: "camp", nom: b.repaire, ancre: { siteId: b.villeId, km: kmTire(graine, id, 4, 15) } };
}

/** Les relais d'un lien (V4-214), à leur kilomètre. `Relais.km` se compte depuis le premier bout dans l'ordre alphabétique. */
export function relaisDuTrace(p: { a: string; b: string; km: number; relais: readonly Relais[] }): LieuConnu[] {
  const [a, b] = p.a < p.b ? [p.a, p.b] : [p.b, p.a];
  return p.relais.map((r) => ({ id: `relais:${a}|${b}|${r.rang}`, genre: "relais", nom: r.nom, ancre: { a, b, km: r.km, surKm: p.km } }));
}
