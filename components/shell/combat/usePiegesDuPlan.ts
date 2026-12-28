"use client";

import { useEffect, useState } from "react";
import { basculerCase } from "@/src/core/rules/piegesDuPlan";
import type { CaseDePiege } from "@/src/core/schemas/blocks/traps";
import { jouerUnGesteDePiege, lireLesPiegesDuPlan, type PiegeDuPlan } from "@/lib/ui/piegesApi";
import type { OutilDeLEcran } from "./plan/outilDuPlan";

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
  const [brouillon, setBrouillon] = useState<{ trapId: string; cases: CaseDePiege[] } | null>(null);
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

  async function terminer() {
    if (!brouillon) return;
    const piege = pieges.find((p) => p.id === brouillon.trapId);
    if (!piege) return setBrouillon(null);
    setOccupe(true);
    setErreur(null);
    try {
      const r = await jouerUnGesteDePiege(campaignId, piege.locationId, { kind: "cases", trapId: piege.id, cases: brouillon.cases });
      setFaits(r.faits);
      setBrouillon(null);
      setLecture((n) => n + 1);
    } catch (e) {
      console.error("Enregistrement des cases du piège en échec", e);
      setErreur(e instanceof Error ? e.message : "Les cases n'ont pas pu s'enregistrer.");
    } finally {
      setOccupe(false);
    }
  }

  const choisir = (trapId: string) => setBrouillon({ trapId, cases: [...(pieges.find((p) => p.id === trapId)?.cases ?? [])] });
  const outil: OutilDeLEcran | undefined = brouillon
    ? {
        genre: "piege",
        choix: pieges.map((p) => ({ id: p.id, nom: `${p.nom} · ${p.lieu}` })),
        piegeId: brouillon.trapId,
        onChoisir: choisir,
        onPeindre: (c, r) => setBrouillon((b) => (b ? { ...b, cases: basculerCase(b.cases, c, r) } : b)),
        onTermine: () => void terminer(),
        onAnnuler: () => {
          setBrouillon(null);
          setErreur(null);
        },
        occupe,
        erreur,
      }
    : undefined;

  return {
    /** Pour le dessin : le brouillon remplace les cases du piège qu'on peint. */
    pieges: brouillon ? pieges.map((p) => (p.id === brouillon.trapId ? { ...p, cases: brouillon.cases } : p)) : pieges,
    /** L'outil « Pièges » du plan, pendant la peinture. */
    outil,
    onPieges: pieges.length > 0 && !brouillon ? () => choisir(pieges[0]!.id) : undefined,
    faits,
    effacerFaits: () => setFaits([]),
  };
}
