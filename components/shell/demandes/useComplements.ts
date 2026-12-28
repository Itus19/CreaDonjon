"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { complementALire, type ComplementDeReaction } from "@/lib/ui/demande";
import { idDeReaction } from "@/lib/ui/demandesDeReponse";
import type { ReactionDuCombat } from "@/lib/ui/offresReaction";
import { candidatsDuSoin, placesDeDanse } from "@/lib/ui/reactionTableApi";

/**
 * V4-197, repris par V4-203 — les places d'une danse et les candidats d'un soin, lus UNE fois par offre affichée
 * (les deux lectures d'avant, au même moment). `tour` (`round:turn_index`) : la même offre, à un autre tour, se
 * relit. Une lecture en échec rend la carte ordinaire, et se voit en console.
 * Rend `undefined` tant que l'offre se lit, `{}` quand elle n'a rien à lire.
 */
export function useComplements(campaignId: string, combatId: string | null, tour: string, offres: readonly ReactionDuCombat[]): (r: ReactionDuCombat) => ComplementDeReaction | undefined {
  const [lus, setLus] = useState<Readonly<Record<string, ComplementDeReaction>>>({});
  const demandes = useRef(new Set<string>());
  useEffect(() => {
    if (!combatId) return;
    for (const r of offres) {
      const genre = complementALire(r.regle);
      const cle = `${tour}:${idDeReaction(r)}`;
      if (!genre || demandes.current.has(cle)) continue;
      demandes.current.add(cle);
      const corps = { reactorId: r.reactorId, sourceId: r.sourceId, regle: r.regle };
      const lecture: Promise<ComplementDeReaction> = genre === "soin" ? candidatsDuSoin(campaignId, combatId, corps).then((soin) => ({ soin })) : placesDeDanse(campaignId, combatId, corps).then((danse) => ({ danse }));
      lecture
        .catch((e: unknown): ComplementDeReaction => {
          console.error("Choix de la réaction illisibles", e);
          return {};
        })
        .then((c) => setLus((avant) => ({ ...avant, [cle]: c })));
    }
  }, [campaignId, combatId, tour, offres]);
  return useCallback((r) => (complementALire(r.regle) ? lus[`${tour}:${idDeReaction(r)}`] : {}), [lus, tour]);
}
