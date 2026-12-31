import type { ReglagesDuMonde } from "./reglagesDuMonde";
import { REGLAGES_PAR_DEFAUT } from "./reglagesDuMonde";

/**
 * V4-359 (`specs/histoire-du-monde.md` §32.10) — les réglages des donjons sous
 * un seul choix. Un préréglage n'est jamais gardé : il se déduit des réglages
 * du monde, et `sur_mesure` dit seulement qu'aucun des trois ne leur
 * correspond. Module PUR.
 */
export const REGLAGES_DES_DONJONS = ["profondeur", "lieuxProfonds", "letalite", "enigmes", "repeuplement", "grandDonjon"] as const;
type DesDonjons = Required<Pick<ReglagesDuMonde, (typeof REGLAGES_DES_DONJONS)[number]>>;

export const PREREGLAGES_DES_DONJONS = ["aujourdhui", "classiques", "sans_pitie"] as const;
export type PrereglageDesDonjons = (typeof PREREGLAGES_DES_DONJONS)[number];

const { profondeur, lieuxProfonds, letalite, enigmes, repeuplement, grandDonjon } = REGLAGES_PAR_DEFAUT;
export const REGLAGES_DU_PREREGLAGE: Readonly<Record<PrereglageDesDonjons, DesDonjons>> = {
  aujourdhui: { profondeur, lieuxProfonds, letalite, enigmes, repeuplement, grandDonjon },
  classiques: { profondeur: "ordinaires", lieuxProfonds: "ordinaires", letalite: "mesuree", enigmes: "quelques", repeuplement: "lent", grandDonjon: "aucun" },
  sans_pitie: { profondeur: "profonds", lieuxProfonds: "nombreux", letalite: "monde", enigmes: "nombreuses", repeuplement: "vif", grandDonjon: "un" },
};

/** Le préréglage que disent ces réglages ; un réglage absent vaut son défaut. */
export function prereglageDesDonjons(r: ReglagesDuMonde): PrereglageDesDonjons | "sur_mesure" {
  const v = { ...REGLAGES_PAR_DEFAUT, ...r };
  return PREREGLAGES_DES_DONJONS.find((p) => REGLAGES_DES_DONJONS.every((k) => REGLAGES_DU_PREREGLAGE[p][k] === v[k])) ?? "sur_mesure";
}
