"use client";

import { useCallback, useEffect, useEffectEvent, useMemo, useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { demandeDInitiative } from "@/lib/ui/demande";
import { demandesDuBandeau, idDeReaction, type DemandeDuBandeau } from "@/lib/ui/demandesDeReponse";
import { tableChute, tableOpportunite, tablePret, tableReaction, tableVigilant } from "@/lib/ui/demandesDeTable";
import * as api from "@/lib/ui/initiativeApi";
import { joueusesEnAttente } from "@/lib/ui/initiative";
import { offresDuCombat } from "@/lib/ui/offresOpportunite";
import { reactionsDuCombat } from "@/lib/ui/offresReaction";
import type { DemandeDeTable } from "@/lib/ui/pileDeLaTable";
import { pretsARappeler } from "@/lib/ui/pretsTable";
import { corpsDInitiative } from "@/lib/ui/reponsesDeDemande";
import { demandesDuCombat, type DemandeSauvegarde } from "@/lib/ui/sauvegardes";
import { vigilantDesLignes } from "@/lib/ui/vigilantDuMj";
import { chuteALaTable } from "@/src/core/rules/enVol";
import type { CombatParticipantRow, CombatRow } from "@/src/server/repos/combats";
import { useComplements } from "./useComplements";
import { useDeposer } from "./useDeposer";
import { usePileDuMj } from "./usePileDuMj";
import { useSauvegardesDeTable } from "./useSauvegardesDeTable";

const RIEN = { offres: [], reactions: [], prets: [], chutes: [], vigilants: [], initiatives: [] };

export interface DemandesDuMj {
  /** Tout ce qui attend une réponse que le MJ peut donner. */
  demandes: readonly DemandeDeTable[];
  /** Celles d'un PJ, et les actions prêtes : le bandeau doré et la pastille de la ligne. */
  bandeau: DemandeDuBandeau[];
  ouvrir: (id: string) => void;
  /** La fenêtre commune, et l'annonce de ce qu'une sauvegarde ratée fait bouger. */
  fenetres: ReactNode;
}

/**
 * V4-203 — ce que le combat ouvert attend du MJ, tiré des lignes que le suivi d'initiative a déjà lues : attaques
 * d'opportunité, réactions, actions prêtes, chutes, sauvegardes, Vigilant, initiatives manquantes. Aucune lecture,
 * sauf les places d'une danse ou les candidats d'un soin, quand le MJ ouvre cette demande-là. `relire` relit le
 * combat après une réponse, comme avant.
 */
export function useDemandesDuMj(p: { campaignId: string; combat: CombatRow | null; participants: readonly CombatParticipantRow[]; enAttente: readonly DemandeSauvegarde[]; relire: () => void; noteInitiative: string }): DemandesDuMj {
  const { campaignId, combat, participants, enAttente, relire, noteInitiative } = p;
  const t = useTranslations("demande");
  // Une réponse partie demande une relecture ; le compteur garde `apres` stable, sans quoi la pile se redéposerait à chaque rendu.
  const [reponses, setReponses] = useState(0);
  const apres = useCallback(() => setReponses((n) => n + 1), []);
  const relireLeCombat = useEffectEvent(relire);
  useEffect(() => {
    if (reponses > 0) relireLeCombat();
  }, [reponses]);
  /** V4-166 : les actions prêtes gardées ce tour-ci (qui, contre qui, quel round) ne se reproposent pas. */
  const [gardees, setGardees] = useState<ReadonlySet<string>>(() => new Set());

  const actif = combat?.status === "running" ? (participants[combat.turn_index] ?? null) : null;
  const attentes = useMemo(() => {
    if (!combat) return RIEN;
    const etats = (l: CombatParticipantRow) => (Array.isArray(l.conditions) ? l.conditions.filter((x): x is string => typeof x === "string") : []);
    return {
      offres: offresDuCombat(participants, combat),
      reactions: reactionsDuCombat(participants, combat),
      prets: pretsARappeler(participants, combat),
      chutes: combat.status === "running" ? participants.flatMap((l) => ((c) => (c ? [{ id: l.id, label: l.label, ...c }] : []))(chuteALaTable(etats(l)))) : [],
      vigilants: vigilantDesLignes(participants, combat),
      initiatives: combat.status === "rolling" ? joueusesEnAttente(participants) : [],
    };
  }, [combat, participants]);
  const { offres, reactions, prets, chutes, vigilants, initiatives } = attentes;

  const { pile, demandes, ouverte, ouvrir, fenetre } = usePileDuMj(chutes.map((c) => `chute:${c.id}:${c.metres}`));

  const combatId = combat?.id ?? null;
  const tour = combat ? `${combat.round}:${combat.turn_index}` : "";
  const aLire = useMemo(() => reactions.filter((r) => idDeReaction(r) === ouverte), [reactions, ouverte]);
  const complement = useComplements(campaignId, combatId, tour, aLire);
  const contexte = useMemo(() => (combatId ? { campaignId, combatId, vue: "mj" as const, t, apres } : null), [campaignId, combatId, t, apres]);
  const estPj = useCallback((id: string) => participants.some((l) => l.id === id && l.source_kind === "entity"), [participants]);
  const clePret = useCallback((holderId: string) => `${holderId}:${actif?.id ?? ""}:${tour}`, [actif?.id, tour]);
  const pretsARepondre = useMemo(() => prets.filter((r) => !gardees.has(clePret(r.holderId))), [prets, gardees, clePret]);

  const desOffres = useMemo(
    () =>
      contexte
        ? [
            ...offres.map((o) => tableOpportunite(contexte, o, estPj(o.reactorId))),
            ...reactions.map((r) => tableReaction(contexte, r, estPj(r.reactorId), complement(r))),
            ...(actif ? pretsARepondre.map((r) => tablePret(contexte, r, actif, () => setGardees((g) => new Set(g).add(clePret(r.holderId))))) : []),
          ]
        : [],
    [contexte, offres, reactions, pretsARepondre, actif, complement, estPj, clePret]
  );
  const desChutes = useMemo(() => (contexte ? chutes.map((c) => tableChute(contexte, c, estPj(c.id))) : []), [contexte, chutes, estPj]);
  const desVigilants = useMemo(
    () => (contexte ? vigilants.flatMap(({ ligne, vue }) => ((d) => (d ? [d] : []))(tableVigilant(contexte, vue, ligne.label))) : []),
    [contexte, vigilants]
  );
  const desInitiatives = useMemo<DemandeDeTable[]>(
    () =>
      contexte
        ? initiatives.map((l) => ({
            vue: { ...demandeDInitiative({ combatId: contexte.combatId, qui: l.label, options: [] }, t), id: `ini:${l.id}` },
            dejaRepondu: t("dejaRepondu.joueuse", { nom: l.label }),
            note: t("notes.memeFenetre", { nom: l.label }),
            envoyer: async (r) => {
              const { campaignId: c, combatId: k } = contexte;
              const corps = corpsDInitiative(r);
              const echec = t("erreurs.initiative");
              if (corps.mode === "roll") await api.lancerInitiatives(c, k, [l.id], echec);
              else if (corps.modifierIncluded) await api.modifierParticipant(c, k, l.id, { initiative: corps.natural }, noteInitiative, echec);
              else await api.initiativeDuDeDeLaTable(c, k, l.id, corps.natural, echec);
              apres();
              return null;
            },
          }))
        : [],
    [contexte, initiatives, noteInitiative, apres, t]
  );

  const sauvegardes = useMemo(() => (combatId ? demandesDuCombat(enAttente, combatId) : []), [enAttente, combatId]);
  const nomDeLaCible = useCallback((d: DemandeSauvegarde) => participants.find((l) => l.id === d.target_id)?.label ?? null, [participants]);
  const { demandes: desSauvegardes, fenetre: annonces } = useSauvegardesDeTable({ campaignId, vue: "mj", liste: sauvegardes, qui: nomDeLaCible, onRepondue: apres });

  useDeposer(pile, "offre", desOffres);
  useDeposer(pile, "chute", desChutes);
  useDeposer(pile, "vigilant", desVigilants);
  useDeposer(pile, "initiative", desInitiatives);
  useDeposer(pile, "sauvegarde", desSauvegardes);

  return {
    demandes,
    bandeau: demandesDuBandeau({ participants, offres, reactions, sauvegardes, prets: pretsARepondre, actif: actif?.label ?? null }).filter((d) => demandes.some((x) => x.vue.id === d.id)),
    ouvrir,
    fenetres: (
      <>
        {fenetre}
        {annonces}
      </>
    ),
  };
}
