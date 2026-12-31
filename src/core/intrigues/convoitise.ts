import type { InventoryBlockData } from "../schemas/blocks/inventory";
import { artefactDuResume } from "../worldgen/history/artefacts";
import type { HistorySummary } from "../schemas/blocks/historySummary";
import { natureDe, pretendantsDe, RENOMMEE_CONVOITEE, type GenreDePretendant } from "../worldgen/history/natureDesArtefacts";
import type { AbstractWorld } from "../worldgen/world";
import type { CastPerson } from "./casting";
import { wrongId, type Wrong, type WrongsBlockData } from "./wrongs";

/**
 * V4-51 (spec `histoire-du-monde.md` §21.6) — porter un artefact que d'autres
 * réclament. La convoitise ne crée aucune mécanique : c'est un tort de la
 * mémoire des torts (V4-235), une dépossession, dont le personnage est
 * l'auteur. Les réponses ordinaires (V4-236) font le reste : se plaindre,
 * demander réparation, faire chanter, se venger ; l'attitude suit.
 *
 * Elle suit la RENOMMÉE, jamais la magie : une couronne ordinaire se réclame,
 * une lame puissante et oubliée ne se remarque pas. Un objet caché ne se voit
 * pas non plus. Module PUR.
 */

/** Qui parle pour un prétendant dans sa ville. */
const PORTE_PAROLE: Readonly<Record<GenreDePretendant, string>> = { maison: "noble", etat: "noble", clerge: "pretre", collection: "marchand_etabli" };

/** Les artefacts que le personnage porte sans les cacher, par leur identifiant d'histoire. */
export const artefactsPortes = (sac: Pick<InventoryBlockData, "items">): string[] => [...new Set(sac.items.flatMap((i) => (i.artefact && i.concealed !== true && i.qty > 0 ? [i.artefact.id] : [])))];

const causeDe = (artefactId: string, pretendantId: string) => `${artefactId}|${pretendantId}`.slice(0, 200);

/**
 * Les torts que fait naître cette semaine la présence du personnage dans la
 * ville : un par artefact renommé et par prétendant qui a des gens ici, une
 * seule fois (un tort vivant ou éteint suffit à ne plus en créer).
 */
export function tortsDeLaConvoitise(p: {
  portes: readonly string[];
  world: Pick<AbstractWorld, "seed" | "sites" | "states"> & Partial<Pick<AbstractWorld, "religions">>;
  resume: HistorySummary;
  /** La ville sur la carte, et sa page. */
  siteId: string;
  cityId: string;
  week: number;
  playerId: string;
  gens: readonly CastPerson[];
  bloc: WrongsBlockData;
}): Wrong[] {
  const connus = new Set([...p.bloc.live, ...p.bloc.past].map((t) => t.cause.id));
  const out: Wrong[] = [];
  for (const a of (p.resume.artefacts ?? []).map(artefactDuResume)) {
    if (!p.portes.includes(a.id)) continue;
    const nature = natureDe(a, p.world.seed, p.resume);
    if (nature.renommee < RENOMMEE_CONVOITEE) continue;
    for (const pretendant of pretendantsDe(a, nature, p.world, p.resume)) {
      const cause = causeDe(a.id, pretendant.id);
      if (connus.has(cause) || !pretendant.siteIds.includes(p.siteId)) continue;
      // Une personne n'a qu'un tort de cette nature par semaine (son identifiant) : la suivante parle pour l'autre prétendant.
      const victime = p.gens
        .filter((g) => g.siteId === p.cityId && !g.isPlayer && !g.familyOnly && g.archetype === PORTE_PAROLE[pretendant.genre] && !out.some((t) => t.victimId === g.id))
        .sort((x, y) => (x.id < y.id ? -1 : 1))[0];
      if (!victime) continue;
      connus.add(cause);
      out.push({
        id: wrongId(p.week, victime.id, "dispossession"),
        kind: "dispossession",
        gravity: nature.renommee === 4 ? "marquant" : "notable",
        week: p.week,
        siteId: p.cityId,
        victimId: victime.id,
        authorId: p.playerId,
        knownBy: [victime.id],
        cause: { kind: "history", id: cause },
        rank: 0,
        status: "live",
        answers: [],
      });
    }
  }
  return out;
}

/** Ce qui vaut qu'on se retourne : l'objet a survécu à quelqu'un, et ce n'est pas tout ce qu'on en raconte. */
const FAITS_QUI_FONT_PARLER = 2;

/**
 * V4-410 (spec `butin-procedural.md` §11) — un objet assemblé dont l'histoire se raconte et qui a survécu à qui le portait :
 * une personne qui collectionne, dans la première ville où on le voit, estime qu'il devrait être chez elle. Un seul tort par
 * objet, jamais deux.
 */
export function tortsDesObjetsNommes(p: {
  objets: readonly { id: string; faits: number }[];
  cityId: string;
  week: number;
  playerId: string;
  gens: readonly CastPerson[];
  bloc: WrongsBlockData;
  /** Les prétendants déjà pris cette semaine. */
  pris: readonly string[];
}): Wrong[] {
  const connus = new Set([...p.bloc.live, ...p.bloc.past].map((t) => t.cause.id));
  const pris = new Set(p.pris);
  return p.objets.flatMap((o): Wrong[] => {
    const cause = causeDe(o.id, "collection");
    if (o.faits < FAITS_QUI_FONT_PARLER || connus.has(cause)) return [];
    const victime = p.gens.filter((g) => g.siteId === p.cityId && !g.isPlayer && !g.familyOnly && g.archetype === PORTE_PAROLE.collection && !pris.has(g.id)).sort((x, y) => (x.id < y.id ? -1 : 1))[0];
    if (!victime) return [];
    connus.add(cause);
    pris.add(victime.id);
    return [{ id: wrongId(p.week, victime.id, "dispossession"), kind: "dispossession", gravity: "notable", week: p.week, siteId: p.cityId, victimId: victime.id, authorId: p.playerId, knownBy: [victime.id], cause: { kind: "history", id: cause }, rank: 0, status: "live", answers: [] }];
  });
}
