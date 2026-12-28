"use client";

import { useEffect, useState } from "react";
import { basculerCase } from "@/src/core/rules/piegesDuPlan";
import type { CaseDePiege } from "@/src/core/schemas/blocks/traps";
import { jouerUnGesteDePiege, lireLesPiegesDuPlan, type PiegeDuPlan } from "@/lib/ui/piegesApi";
import { bilanDePeinture, peintureChangee, sommeDesBilans } from "@/lib/ui/plan/peinture";
import type { PeintureDuPlan } from "./plan/outilDuPlan";

/** V4-210 : le piège qu'on peint, et les cases de chaque piège déjà touché : passer d'un piège à l'autre ne perd rien. */
interface Brouillon {
  trapId: string;
  cases: Readonly<Record<string, readonly CaseDePiege[]>>;
}

/**
 * V4-96 (esquisse C) — les pièges du plan, sur l'écran de bataille du MJ seul :
 * leurs cases (hachurées pour le MJ), l'outil « Pièges » qui peint celles d'un
 * piège posé depuis le bloc du lieu. Le piège joue au serveur quand un jeton
 * entre sur ses cases (`piegesAuPas`, au pas), écran ouvert ou non.
 *
 * Lu à l'ouverture, quand `cle` change (le tour) et après un geste ; jamais par
 * pas ni en boucle (docs/QUOTAS.md).
 */
export function usePiegesDuPlan(campaignId: string, combatId: string, cle: string) {
  const [pieges, setPieges] = useState<PiegeDuPlan[]>([]);
  const [lecture, setLecture] = useState(0);
  const [faits, setFaits] = useState<string[]>([]);
  const [brouillon, setBrouillon] = useState<Brouillon | null>(null);
  const [occupe, setOccupe] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  useEffect(() => {
    let vivant = true;
    lireLesPiegesDuPlan(campaignId, combatId).then(
      (p) => {
        if (vivant) setPieges(p);
      },
      (e: unknown) => console.error("Lecture des pièges du plan en échec", e),
    );
    return () => {
      vivant = false;
    };
  }, [campaignId, combatId, cle, lecture]);

  const fermer = () => {
    setBrouillon(null);
    setErreur(null);
  };
  const casesDe = (p: PiegeDuPlan) => brouillon?.cases[p.id] ?? p.cases;

  async function valider() {
    if (!brouillon) return;
    setOccupe(true);
    setErreur(null);
    try {
      // Une requête par piège changé. Un refus au milieu garde la peinture ouverte ; ce qui est passé se relit.
      for (const piege of pieges) {
        const cases = casesDe(piege);
        if (!peintureChangee(bilanDePeinture(piege.cases, cases))) continue;
        const r = await jouerUnGesteDePiege(campaignId, piege.locationId, { kind: "cases", trapId: piege.id, cases: [...cases] });
        if (r.faits.length > 0) setFaits((f) => [...f, ...r.faits]);
      }
      setBrouillon(null);
    } catch (e) {
      console.error("Enregistrement des cases du piège en échec", e);
      setErreur(e instanceof Error ? e.message : "Les cases n'ont pas pu s'enregistrer.");
    } finally {
      setLecture((n) => n + 1);
      setOccupe(false);
    }
  }

  const premier = pieges[0];
  const outil: PeintureDuPlan | undefined = brouillon
    ? {
        genre: "pieges",
        pinceaux: pieges.map((p) => ({ id: p.id, nom: `${p.nom} · ${p.lieu}` })),
        pinceauId: brouillon.trapId,
        onPinceau: (trapId) => setBrouillon({ ...brouillon, trapId }),
        onPeindre: (c, r) =>
          setBrouillon((b) => {
            if (!b) return b;
            const avant = b.cases[b.trapId] ?? pieges.find((p) => p.id === b.trapId)?.cases ?? [];
            return { ...b, cases: { ...b.cases, [b.trapId]: basculerCase(avant, c, r) } };
          }),
        bilan: sommeDesBilans(pieges.map((p) => bilanDePeinture(p.cases, casesDe(p)))),
        onValider: () => void valider(),
        onAnnuler: fermer,
        occupe,
        erreur,
      }
    : undefined;

  return {
    /** Pour le dessin : le brouillon remplace les cases des pièges qu'on peint. */
    pieges: brouillon ? pieges.map((p) => ({ ...p, cases: casesDe(p) })) : pieges,
    /** L'outil « Pièges » du plan, pendant la peinture. */
    outil,
    /** Absent quand aucun piège n'est posé sur ce plan : l'outil n'est pas dans la barre. */
    onPieges: premier ? () => setBrouillon({ trapId: premier.id, cases: {} }) : undefined,
    faits,
    effacerFaits: () => setFaits([]),
  };
}
