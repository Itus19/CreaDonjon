import { z } from "zod";
import { NIVEAUX_D_ABONDANCE } from "../../economie/familles";

/**
 * V4-86 (specs/economie-des-denrees.md §5) — bloc « Cours connus » d'une
 * ville : ce que le personnage sait du prix des denrées en gros là-bas, et de
 * quand cela date. Ce n'est pas le prix d'aujourd'hui (il se calcule à la
 * lecture, règle 16) mais un souvenir : il reste tel quel quand le monde
 * change. Le moteur l'écrit, au comptoir ou quand une rumeur arrive.
 */
export const zCoursConnu = z.object({
  /** Une clé de `DENREES_EN_GROS`. */
  good: z.string().regex(/^[a-z_]{1,40}$/),
  level: z.enum(NIVEAUX_D_ABONDANCE),
  /** Le prix d'un lot, en cuivre ; `null` quand on sait seulement qu'elle manque ou abonde. */
  price_cp: z.number().int().min(0).nullable(),
  /** Le jour de jeu où c'était vrai. */
  day: z.number().int(),
  /** Ce jour, dans le calendrier du monde ; `null` sans calendrier réglé. */
  date: z.string().trim().min(1).max(80).nullable(),
  source: z.enum(["seen", "rumour"]),
});
export type CoursConnu = z.infer<typeof zCoursConnu>;

export const zKnownPricesBlockData = z.object({ __v: z.literal(1), entries: z.array(zCoursConnu).max(40) });
export type KnownPricesBlockData = z.infer<typeof zKnownPricesBlockData>;

export const DEFAULT_KNOWN_PRICES_BLOCK_DATA: KnownPricesBlockData = { __v: 1, entries: [] };

/** Une ligne par denrée : la plus récente l'emporte, et le même jour ce qu'on a vu l'emporte sur ce qu'on a entendu. `null` : rien d'appris. */
export function retenirDesCours(data: KnownPricesBlockData, appris: readonly CoursConnu[]): KnownPricesBlockData | null {
  const parDenree = new Map(data.entries.map((e) => [e.good, e]));
  let change = false;
  for (const a of appris) {
    const su = parDenree.get(a.good);
    if (su && (su.day > a.day || (su.day === a.day && (su.source === "seen" || a.source === "rumour")))) continue;
    parDenree.set(a.good, a);
    change = true;
  }
  return change ? { ...data, entries: [...parDenree.values()] } : null;
}
