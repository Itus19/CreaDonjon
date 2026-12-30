"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import type { PlayerCombatParticipant } from "@/src/core/rules/combatPlayerView";
import { soignerParLaCreature } from "@/lib/ui/initiativeApi";

const PASTILLE = "min-h-11 rounded-full border border-edge px-3 py-1 text-xs text-ink-muted transition-colors hover:border-edge-strong disabled:opacity-50";

/**
 * V4-258 — le soin au contact de la créature que la joueuse pilote, en rangée d'action (grammaire §2.2) sous ses
 * attaques, comme la Foulée féerique : une pastille par allié ; le serveur lance les dés, note l'usage et dit le refus
 * (hors de portée, déjà donné). Aucune lecture au montage.
 */
export default function SoinDeLaCreature({ campaignId, combatId, creature, participants, nom }: { campaignId: string; combatId: string; creature: PlayerCombatParticipant; participants: PlayerCombatParticipant[]; nom: string }) {
  const t = useTranslations("combatJoueur");
  const [envoi, setEnvoi] = useState(false);
  const [fait, setFait] = useState<string | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);

  async function soigner(cibleId: string) {
    setEnvoi(true);
    setErreur(null);
    try {
      setFait((await soignerParLaCreature(campaignId, combatId, { participantId: creature.id, cibleId }, t("soinCreatureErreur"))).fait);
    } catch (e) {
      console.error("Soin de la créature pilotée en échec", e);
      setErreur(e instanceof Error ? e.message : t("soinCreatureErreur"));
    } finally {
      setEnvoi(false);
    }
  }

  const allies = participants.filter((p) => p.side === "ally" && p.id !== creature.id && !p.spellObject);
  return (
    <div className="flex flex-col gap-1" data-testid="soin-de-la-creature">
      <p className="text-xs text-ink-muted">{t("soinCreatureGroupe", { nom })}</p>
      {fait === null && (
        <div className="flex flex-wrap gap-1" role="group" aria-label={nom}>
          {allies.map((a) => (
            <button key={a.id} type="button" onClick={() => void soigner(a.id)} disabled={envoi} className={PASTILLE}>
              {t("soinCreaturePrendre", { nom: a.label })}
            </button>
          ))}
        </div>
      )}
      {fait !== null && <p className="text-xs text-ink-muted">{fait}</p>}
      {erreur && (
        <p role="alert" className="text-xs text-danger">
          {erreur}
        </p>
      )}
    </div>
  );
}
