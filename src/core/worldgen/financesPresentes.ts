import { z } from "zod";
import { COMMANDS, LEVIES } from "./armes";
import { POSTES } from "./depense";
import { COLLECTORS, TAX_BASES, TAX_FORMS } from "./finances";

/** V4-342 — la forme de ce que la page d'une ville garde des finances de son État, à part de ce qui la lit (`financesEnVille.ts`) : le schéma d'un bloc part au navigateur. Module PUR. */
export const zFinancesDeVille = z.object({
  base: z.enum(TAX_BASES),
  /** La terre se loue : l'impôt de la terre descend sur qui la travaille. */
  tenancy: z.literal(true).optional(),
  form: z.enum(TAX_FORMS),
  collector: z.enum(COLLECTORS),
  levy: z.enum(LEVIES),
  command: z.enum(COMMANDS),
  /** Ce que le pouvoir paie cette année, et ce qu'il ne paie plus. */
  funded: z.array(z.enum(POSTES)).max(POSTES.length),
  cut: z.array(z.enum(POSTES)).max(POSTES.length).optional(),
  /** L'armée attend sa solde. */
  unpaid: z.literal(true).optional(),
  /** La ville a été prise, et une garnison la tient (§7.6). */
  garrison: z.literal(true).optional(),
});
export type FinancesDeVille = z.infer<typeof zFinancesDeVille>;

const APPELLE: ReadonlySet<string> = new Set(["all_adults", "all_free", "sworn"]);
/** Ceux-là ne naissent que des finances d'un État : une levée quand la guerre est là, une armée sans solde, un poste coupé. */
const DES_FINANCES: Readonly<Record<string, (f: FinancesDeVille, guerre: boolean) => boolean>> = {
  levee: (f, guerre) => guerre && APPELLE.has(f.levy),
  mutinerie: (f) => f.unpaid === true,
  garde_sans_solde: (f) => f.cut?.includes("guard") === true,
  grenier_vide: (f) => f.cut?.includes("granaries") === true,
};
/** Ce que les finances font à la fréquence d'un événement de la semaine ; `null` : il n'est pas des leurs. */
export function facteurDesFinances(key: string, present: { finances?: FinancesDeVille; war: string | null } | undefined): number | null {
  const arrive = DES_FINANCES[key];
  if (!arrive) return null;
  return present?.finances && arrive(present.finances, present.war !== null) ? 1 : 0;
}
