"use client";

import { useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useTranslations } from "next-intl";
import { useModalKeyboard } from "@/components/shared/useModalKeyboard";
import PoseTeleportation from "@/components/blocks/PoseTeleportation";
import { phraseDAnnonce, type AnnonceDeDeplacement } from "@/src/core/rules/annonceDeDeplacement";
import { causesDistinctes, placementsAPoser, placerLesJetons, poseDeTeleportation, teleporter } from "@/lib/ui/fenetreDeplacement";
import type { JetonPlan, Point } from "@/lib/ui/planCombat";

/**
 * V4-147 (esquisse A, choisie par l'auteur) — la fenêtre au centre qui dit à la
 * table qu'une créature bouge, sans rien déplacer d'office. « Compris » ferme ;
 * « Placer les jetons » écrit les places calculées (il faut le combat) ;
 * « Choisir sur le plan » ouvre la pose de téléportation (il faut les jetons du
 * plan et l'entité qui se téléporte). Aucun chargement ici : tout vient de
 * l'appelant (CABLAGE C1). Même coque que `ConfirmDialog`.
 */

const BOUTON_PRINCIPAL = "rounded-full bg-accent px-3 py-1 text-xs font-medium text-accent-ink transition-colors hover:bg-accent-hover disabled:opacity-50";
const BOUTON_SECONDAIRE = "rounded-full border border-edge px-3 py-1 text-xs text-ink transition-colors hover:bg-panel disabled:opacity-50";

export interface FenetreDeplacementProps {
  annonces: readonly AnnonceDeDeplacement[];
  campaignId: string;
  /** Le combat en cours, quand on le connaît : sans lui, pas de « Placer les jetons ». */
  combatId?: string | null;
  /** Les jetons du plan, quand l'écran les a déjà : sans eux, pas de « Choisir sur le plan ». */
  jetons?: readonly JetonPlan[] | null;
  /** L'entité qui se téléporte (la route de téléportation en a besoin). */
  entiteId?: string | null;
  /** Sans jetons : les lire au toucher de « Choisir sur le plan » (une lecture, seulement sur ce geste). */
  chargerJetons?: (() => Promise<JetonPlan[] | null>) | null;
  onFermer: () => void;
}

export default function FenetreDeplacement({ annonces, campaignId, combatId, jetons: jetonsDonnes, entiteId, chargerJetons, onFermer }: FenetreDeplacementProps) {
  const t = useTranslations("fenetreDeplacement");
  const panelRef = useRef<HTMLDivElement>(null);
  useModalKeyboard({ open: true, onClose: onFermer, panelRef });
  const [envoi, setEnvoi] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const [surLePlan, setSurLePlan] = useState(false);
  const [jetonsLus, setJetonsLus] = useState<readonly JetonPlan[] | null>(null);
  const jetons = jetonsDonnes ?? jetonsLus;

  const placements = placementsAPoser(annonces);
  const pose = poseDeTeleportation(annonces);
  const peutPlacer = placements.length > 0 && !!combatId;
  const peutChoisir = pose !== null && !!entiteId && ((!!jetons && jetons.length > 0) || !!chargerJetons);

  async function choisirSurLePlan() {
    if (jetons && jetons.length > 0) return setSurLePlan(true);
    if (!chargerJetons) return;
    setEnvoi(true);
    setErreur(null);
    try {
      const lus = await chargerJetons();
      if (!lus || lus.length === 0) setErreur(t("sansPlan"));
      else {
        setJetonsLus(lus);
        setSurLePlan(true);
      }
    } catch (e) {
      setErreur(e instanceof Error ? e.message : t("erreur"));
    } finally {
      setEnvoi(false);
    }
  }

  async function executer(geste: () => Promise<void>) {
    setEnvoi(true);
    setErreur(null);
    try {
      await geste();
      onFermer();
    } catch (e) {
      setErreur(e instanceof Error ? e.message : t("erreur"));
      setEnvoi(false);
    }
  }

  const placer = () => combatId && executer(async () => { for (const p of placements) await placerLesJetons(campaignId, combatId, p, t("erreur")); });
  const teleporterIci = (destination: Point) => pose && entiteId && executer(() => teleporter(entiteId, campaignId, pose.jeton, destination, t("erreur")));

  const titre = causesDistinctes(annonces).join(" · ");

  return createPortal(
    <div className="voile-floute fixed inset-0 z-[1100] flex items-center justify-center bg-scrim" onClick={onFermer} role="dialog" aria-modal="true" aria-label={titre}>
      <div
        ref={panelRef}
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-sm rounded-[18px] border border-edge-strong bg-panel-raised p-4 shadow-2xl outline-none backdrop-blur-[var(--blur)]"
      >
        <h2 className="text-sm font-semibold text-ink">{titre}</h2>
        <ul className="mt-1.5 flex flex-col gap-1 text-sm text-ink-muted">
          {annonces.map((a, i) => (
            <li key={i}>{phraseDAnnonce(a)}</li>
          ))}
        </ul>
        {surLePlan && pose && jetons && entiteId && (
          <div className="mt-3">
            <PoseTeleportation jetons={jetons} lanceurId={pose.participantId} porteeM={pose.porteeM} envoi={envoi} onValider={(d) => void teleporterIci(d)} onAnnuler={() => setSurLePlan(false)} />
          </div>
        )}
        {erreur && (
          <p role="alert" className="mt-2 text-xs text-danger">
            {erreur}
          </p>
        )}
        <div className="mt-4 flex flex-wrap justify-end gap-2">
          {peutChoisir && !surLePlan && (
            <button type="button" className={BOUTON_SECONDAIRE} disabled={envoi} onClick={() => void choisirSurLePlan()}>
              {t("choisirSurLePlan")}
            </button>
          )}
          {peutPlacer && (
            <button type="button" className={BOUTON_SECONDAIRE} disabled={envoi} onClick={() => void placer()}>
              {t("placerLesJetons")}
            </button>
          )}
          <button type="button" className={BOUTON_PRINCIPAL} disabled={envoi} onClick={onFermer}>
            {t("compris")}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
