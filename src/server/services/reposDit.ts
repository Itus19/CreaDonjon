import "server-only";
import type { IssueRepos } from "@/src/core/rules/sleepRest";
import type { IssueReposCourt } from "@/src/core/rules/shortRest";
import type { NuitCoupee } from "@/src/core/rules/sleepInterrupt";
import type { FaitADire } from "@/src/core/plume/fait";
import { dire } from "@/src/server/services/recueilDesFaits";

/**
 * V4-315 — Le repos du tour en fait typé : `ligne` garde tout ce que la règle a
 * rendu (points de vie, emplacements, rappels), la plume ne raconte que la nuit
 * ou la halte. Un repos que la base a refusé reste une ligne seule.
 */
export function reposDit(
  ligne: string,
  r: { sommeil: IssueRepos | null; pause: IssueReposCourt | null; nuit: Pick<NuitCoupee, "minutesDormies" | "evenement"> | null; hante: boolean; applique: boolean; heure: number | null; enChemin: boolean }
): string {
  const commun = { texte: ligne, ...(r.enChemin ? { circonstances: ["dehors"] as const } : {}) };
  const fait: FaitADire = !r.applique
    ? { sorte: "repos_non_applique", ...commun }
    : r.sommeil && r.nuit
      ? { sorte: "nuit_coupee", moyen: { cle: "nuit", nom: r.nuit.evenement.phrase }, mesures: { minutes: r.nuit.minutesDormies }, ...commun }
      : r.sommeil && r.hante
        ? { sorte: "nuit_hantee", ...commun }
        : r.sommeil
          ? { sorte: "repos_long", moyen: { cle: r.sommeil, nom: "" }, ...(r.heure === null ? {} : { mesures: { heure: r.heure } }), ...commun }
          : { sorte: "repos_court", issue: r.pause === "applique" ? "reussite" : "echec", ...commun };
  return dire(fait);
}
