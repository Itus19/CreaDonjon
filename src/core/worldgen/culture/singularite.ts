import type { SettlementBlockData } from "../../schemas/blocks/settlement";
import { productionDuBiome } from "../../economie/familles";
import { jugementDeLaPratique } from "../jugementDesCoutumes";
import { TRACES, type Crise } from "../reponses";
import type { CleDInstitution } from "../societe";
import type { CleDeTrace } from "../reponses";
import type { Cran } from "../coutumes";
import { fetesDeLAnnee } from "./fetes";
import { beteInterdite, cultureDuPeuple, type GesteDHospitalite, type Motif } from "./peuple";

/**
 * V4-270 (`specs/societes.md` §1.7) — la fiche de singularité d'une ville,
 * reprise des villages de Caves of Qud : cinq lignes au plus, toutes déduites
 * de ce que les couches ont déjà fait. Une ligne dont la source manque ne
 * s'écrit pas. Les phrases vivent dans `src/i18n/cultureFr.ts`. Module PUR.
 */

export type DenreeDeTable = "grain" | "meat" | "fish" | "produce";

export interface SingulariteDeLaVille {
  /** Ce qu'on y mange : sa denrée la plus abondante, et la bête qu'on n'y mange pas. */
  mange?: { denree: DenreeDeTable; interdite: Motif | null };
  /** Ce qu'on y sait faire : son institution la plus forte, ou son savoir né d'une crise. */
  saitFaire?: { institution: CleDInstitution } | { savoir: CleDeTrace };
  /** Ce qu'on y dit : le dicton du fait le plus marquant de son histoire, un gabarit par genre de crise. */
  dit?: { crise: Crise; motif: Motif | null };
  /** Comment on y reçoit : le geste de son peuple le plus nombreux, et ce qu'on y pense de refuser l'abri. */
  recoit: { geste: GesteDHospitalite; refus: Cran };
  /** Ce qu'on y fête en propre : son jour du souvenir, ou sa foire. */
  fete?: "remembrance" | "fair";
}

const DENREES: readonly DenreeDeTable[] = ["grain", "meat", "fish", "produce"];

export function singulariteDeLaVille(ville: SettlementBlockData): SingulariteDeLaVille {
  const culture = cultureDuPeuple(ville);
  const p = productionDuBiome(ville.biome);
  const portuaire = ville.townFeatures?.port === true || ville.climate?.coastal === true;
  const denree = DENREES.filter((d) => d !== "fish" || portuaire).sort((a, b) => p[b] - p[a] || DENREES.indexOf(a) - DENREES.indexOf(b))[0]!;
  const bete = beteInterdite(culture);
  const mets = jugementDeLaPratique("forbidden_meat", ville);
  const out: SingulariteDeLaVille = {
    mange: { denree, interdite: bete && mets !== "accepted" && mets !== "due" && mets !== "private" ? bete : null },
    recoit: { geste: culture.hospitalite, refus: jugementDeLaPratique("refuse_shelter", ville) },
  };
  const institution = ville.history_present?.society?.institutions[0];
  const savoir = ville.history_present?.traces?.find((t) => TRACES[t.key].famille === "inventer");
  if (institution) out.saitFaire = { institution: institution.key };
  else if (savoir) out.saitFaire = { savoir: savoir.key };
  // Le fait le plus marquant : la plus vive des traces nées ici (une trace reçue d'ailleurs ne dit rien de la ville).
  const nee = ville.history_present?.traces?.find((t) => !t.borrowed);
  if (nee) out.dit = { crise: nee.crisis, motif: culture.motifs[0] ?? null };
  const propres = fetesDeLAnnee(ville).filter((f) => f.genre === "remembrance" || f.genre === "fair");
  if (propres[0]) out.fete = propres[0].genre as "remembrance" | "fair";
  return out;
}
