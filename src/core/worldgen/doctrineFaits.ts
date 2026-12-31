import { z } from "zod";
import { CLES_D_ECARTS, MOTIFS_DE_COURANT } from "./courants";
import { NB_VALEURS } from "./valeurs";

/**
 * V4-384 (`specs/histoire-du-monde.md` §25.7) — ce que le présent garde d'une
 * foi, à part pour rester léger : les schémas du résumé et du bloc « Ville »
 * l'importent. Ce qu'on en déduit est dans `doctrine.ts`. Module PUR.
 */

/** Les formes d'une foi, celles d'Azgaar. L'ordre est celui des données gardées : on ajoute à la fin. */
export const FORMES_DE_FOI = ["polytheism", "animism", "nature", "shamanism", "ancestors", "monotheism", "dualism", "pantheism", "deism", "syncretism", "philosophy", "dark_cult"] as const;
export type FormeDeFoi = (typeof FORMES_DE_FOI)[number];

/** Ce sur quoi un dieu, un esprit ou un ancêtre règne. L'ordre est stable : on ajoute à la fin. */
export const DOMAINES = [
  "sun", "moon", "stars", "storm", "sea", "river", "harvest", "wild", "forge", "war", "dead", "hearth",
  "love", "word", "magic", "trade", "roads", "law", "fate", "winter", "healing", "beasts", "secrets", "feast",
] as const;
export type Domaine = (typeof DOMAINES)[number];

export const DIEUX_MAX = 6;

const zRang = (liste: readonly unknown[]) => z.number().int().min(0).max(liste.length - 1);
const zDixieme = z.number().int().min(-10).max(10);

/** Ce que le présent garde d'une foi pour en déduire la doctrine : des rangs, des noms et des dixièmes. */
export const zFaitsDeFoi = z.object({
  /** La graine du monde : les formes d'un peuple s'en tirent. */
  seed: z.number().int().min(0).max(0xffffffff),
  /** Sa religion mère (elle-même, si c'en est une) : les dieux en viennent. */
  root: z.string().min(1).max(200),
  form: zRang(FORMES_DE_FOI),
  /** `[nom, rang du domaine]`, le premier d'abord. */
  gods: z.array(z.tuple([z.string().min(1).max(80), zRang(DOMAINES)])).max(DIEUX_MAX),
  /** Le peuple où elle est née, et le climat de son pays. */
  people: z.tuple([z.string().min(1).max(200), z.number().int().min(-100).max(100).nullable()]).nullable(),
  /** Un courant : `[rang du motif, année]` ; `null` pour une religion d'avant l'histoire. */
  born: z.tuple([zRang(MOTIFS_DE_COURANT), z.number().int()]).nullable(),
  /** Les écarts qu'il tient de sa mère et qu'il n'a pas reniés. */
  inherited: z.array(zRang(CLES_D_ECARTS)).max(40),
  /** Ce que tiennent ses fidèles, dans l'ordre de `VALEURS`, et ce que tient le monde. */
  values: z.array(zDixieme).length(NB_VALEURS),
  world: z.array(zDixieme).length(NB_VALEURS),
});
export type FaitsDeFoi = z.infer<typeof zFaitsDeFoi>;
