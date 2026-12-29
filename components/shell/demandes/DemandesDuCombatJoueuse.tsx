"use client";

import { useMemo } from "react";
import { useTranslations } from "next-intl";
import type { InfosCombatJoueur } from "@/lib/ui/combatJoueur";
import { tableChute, tableOpportunite, tableReaction } from "@/lib/ui/demandesDeTable";
import { pileDeLaPage } from "@/lib/ui/pileDeLaTable";
import type { PlayerCombatParticipant } from "@/src/core/rules/combatPlayerView";
import { chuteALaTable } from "@/src/core/rules/enVol";
import { useComplements } from "./useComplements";
import { useDeposer } from "./useDeposer";

/**
 * V4-65, V4-109 et V4-182, réunis par V4-203 — ce que le combat demande à la joueuse : l'attaque d'opportunité
 * (la sienne ou celle de la créature qu'elle pilote), sa réaction à un événement, sa chute. Tout est dans la vue
 * filtrée déjà lue ; elle se met à jour par le canal du combat, et la réponse du MJ y retire l'offre.
 */
export default function DemandesDuCombatJoueuse({ campaignId, combat, participants, moiId, onRelire }: { campaignId: string; combat: InfosCombatJoueur; participants: readonly PlayerCombatParticipant[]; moiId: string | null; onRelire: () => void }) {
  const t = useTranslations("demande");
  const enCours = combat.status === "running";
  const combatId = combat.id;
  const { opportunites, reactions, chutes } = useMemo(() => {
    const nom = (id: string) => participants.find((q) => q.id === id)?.label;
    const moi = enCours ? participants.filter((p) => p.id === moiId) : [];
    return {
      opportunites: (enCours ? participants : [])
        .filter((p) => p.id === moiId || p.mine)
        .flatMap((p) => p.opportunites.flatMap((moverId) => ((partant) => (partant === undefined ? [] : [{ reactorId: p.id, moverId, attaquant: p.label, partant }]))(nom(moverId)))),
      // V4-258 : et la riposte de la créature qu'elle pilote.
      reactions: [...moi, ...(enCours ? participants : []).filter((p) => p.mine && p.id !== moiId)].flatMap((p) => (p.reactions ?? []).flatMap((r) => ((source) => (source === undefined ? [] : [{ reactorId: p.id, sourceId: r.sourceId, regle: r.regle, reacteur: p.label, source }]))(nom(r.sourceId)))),
      chutes: moi.flatMap((p) => ((c) => (c ? [{ id: p.id, label: p.label, ...c }] : []))(chuteALaTable(p.conditions))),
    };
  }, [participants, moiId, enCours]);

  const complement = useComplements(campaignId, combatId, `${combat.round}:${combat.turnIndex}`, reactions);
  const offres = useMemo(() => {
    const c = { campaignId, combatId, vue: "joueuse" as const, t };
    return [...opportunites.map((o) => tableOpportunite(c, o, true)), ...reactions.map((r) => tableReaction(c, r, true, complement(r)))];
  }, [campaignId, combatId, t, opportunites, reactions, complement]);
  const tombe = useMemo(() => chutes.map((c) => tableChute({ campaignId, combatId, vue: "joueuse", t, apres: onRelire }, c, true)), [campaignId, combatId, t, chutes, onRelire]);
  useDeposer(pileDeLaPage, "offre", offres);
  useDeposer(pileDeLaPage, "chute", tombe);
  return null;
}
