import { z } from "zod";
import donnees from "@/data/nature/substances.json";
import { BIOMES, type Biome } from "../worldgen/biomes";
import { ANIMALS, GOODS_FAMILIES, PLANTS } from "./catalogue";
import { TEINTES } from "./teintes";

/**
 * V4-217 (docs/economie/substances.md) — le catalogue des substances : ce que
 * c'est, d'où ça vient, comment ça se prend, dans quelle famille de denrées
 * ça se vend. **Ni effet, ni DD, ni prix, ni degré de dépendance ici** : ce
 * sont des règles, en données dans le ruleset personnel (V4-218).
 */
export const PRISES = ["smoked", "eaten", "drunk", "chewed", "snorted", "applied"] as const;

export const zSubstance = z
  .strictObject({
    key: z.string().regex(/^[a-z]+(_[a-z]+)*$/),
    name: z.string().trim().min(1),
    kind: z.enum(["plant", "animal", "preparation", "magic"]),
    family: z.enum(GOODS_FAMILIES),
    /** Des plantes ou des bêtes du catalogue, ou d'autres substances. Absent : elle naît de la magie. */
    from: z.array(z.string()).min(1).optional(),
    taken: z.array(z.enum(PRISES)).min(1),
    /** Il faut un atelier : une ville de plus de 2 000 âmes, ou la fabrication du personnage. */
    workshop: z.literal(true).optional(),
    /** Les empreintes magiques où elle naît. */
    tints: z.array(z.enum(TEINTES)).min(1).optional(),
    /** Ne s'affiche sur aucun étal : seulement chez les connaisseurs. */
    connoisseurs: z.literal(true).optional(),
    /** Ne concerne que des adultes (`substances.md` §4.1). */
    adultsOnly: z.literal(true).optional(),
  })
  .refine((s) => (s.kind === "magic") !== (s.from !== undefined), { message: "une substance magique n'a pas d'origine au catalogue, les autres en ont une" });
export type Substance = z.infer<typeof zSubstance>;

export const SUBSTANCES: readonly Substance[] = z.array(zSubstance).parse(donnees);

/** Les biomes où pousse ou vit ce dont une substance est faite, de proche en proche ; vide pour une substance magique. */
export function biomesDeLaSubstance(cle: string): ReadonlySet<Biome> {
  const s = SUBSTANCES.find((x) => x.key === cle);
  if (s) return new Set((s.from ?? []).flatMap((o) => [...biomesDeLaSubstance(o)]));
  const plante = PLANTS.find((p) => p.key === cle);
  const lieux = plante ? [...(plante.wild?.biomes ?? []), ...(plante.cultivated?.biomes ?? [])] : (ANIMALS.find((a) => a.key === cle)?.biomes ?? []);
  return new Set(BIOMES.filter((b) => lieux.includes(b)));
}
