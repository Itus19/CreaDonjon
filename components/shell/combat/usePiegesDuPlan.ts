"use client";

import { useEffect, useRef, useState } from "react";
import { basculerCase } from "@/src/core/rules/piegesDuPlan";
import type { CaseDePiege } from "@/src/core/schemas/blocks/traps";
import { jouerUnGesteDePiege, lireLesPiegesDuPlan, type PiegeDuPlan } from "@/lib/ui/piegesApi";
import { jetonsSurUnPiege, passagesSurLesPieges, positionsDesLignes, type LigneSurLePlan, type Passage } from "@/lib/ui/piegesDuPlan";
import type { PeintureDePiege } from "./PlanCombat";

/**
 * V4-96 (esquisse C) — les pièges du plan, sur l'écran de bataille du MJ seul :
 * leurs cases (hachurées pour le MJ), l'outil « Pièges » qui peint celles d'un
 * piège posé depuis le bloc du lieu, et le déclenchement quand un jeton entre
 * sur un piège armé (le serveur juge et lance les dés, règle 8).
 *
 * Lu à l'ouverture, quand `cle` change (le tour) et après un geste ; jamais par
 * pas ni en boucle (docs/QUOTAS.md). Un passage coûte une requête, seulement
 * quand un jeton entre vraiment sur un piège armé.
 */
export function usePiegesDuPlan(campaignId: string, combatId: string, cle: string, lignes: readonly (LigneSurLePlan & { label: string })[]) {
  const [pieges, setPieges] = useState<PiegeDuPlan[]>([]);
  const [lecture, setLecture] = useState(0);
  const [faits, setFaits] = useState<string[]>([]);
  const [brouillon, setBrouillon] = useState<{ trapId: string; cases: CaseDePiege[] } | null>(null);
  const [occupe, setOccupe] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  // Esquisse C, rattrapage : à la première lecture, les jetons déjà sur un piège armé (entrés écran fermé), proposés au MJ.
  const [enAttente, setEnAttente] = useState<(Passage & { qui: string; nom: string })[]>([]);
  const departFait = useRef(false);
  const lignesRef = useRef(lignes);
  useEffect(() => {
    lignesRef.current = lignes;
  }, [lignes]);

  useEffect(() => {
    let vivant = true;
    lireLesPiegesDuPlan(campaignId, combatId).then(
      (p) => {
        if (!vivant) return;
        setPieges(p);
        if (!departFait.current) {
          departFait.current = true;
          setEnAttente(jetonsSurUnPiege(lignesRef.current, p));
        }
      },
      (e: unknown) => console.error("Lecture des pièges du plan en échec", e),
    );
    return () => {
      vivant = false;
    };
  }, [campaignId, combatId, cle, lecture]);

  // Les positions vues la fois précédente : un jeton qui en change et entre sur un piège armé le déclenche.
  const avant = useRef<Map<string, { x: number; y: number } | null> | null>(null);
  const signales = useRef(new Set<string>());
  useEffect(() => {
    const precedentes = avant.current;
    avant.current = positionsDesLignes(lignes);
    if (!precedentes) return;
    for (const p of passagesSurLesPieges(precedentes, lignes, pieges)) {
      const cleDuPassage = `${p.participantId}:${p.trapId}:${lignes.find((l) => l.id === p.participantId)?.pos_x}:${lignes.find((l) => l.id === p.participantId)?.pos_y}`;
      if (signales.current.has(cleDuPassage)) continue;
      signales.current.add(cleDuPassage);
      jouerUnGesteDePiege(campaignId, p.locationId, { kind: "passage", trapId: p.trapId, participantId: p.participantId }).then(
        (r) => {
          if (r.faits.length > 0) setFaits((f) => [...f, ...r.faits].slice(-6));
          setLecture((n) => n + 1);
        },
        (e: unknown) => {
          console.error("Passage sur un piège en échec", e);
          setFaits((f) => [...f, e instanceof Error ? e.message : "Le piège n'a pas pu jouer."].slice(-6));
        },
      );
    }
  }, [lignes, pieges, campaignId]);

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
  const peinture: PeintureDePiege | undefined = brouillon
    ? {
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

  function declencherEnAttente(a: Passage) {
    setEnAttente((l) => l.filter((x) => !(x.participantId === a.participantId && x.trapId === a.trapId)));
    jouerUnGesteDePiege(campaignId, a.locationId, { kind: "passage", trapId: a.trapId, participantId: a.participantId }).then(
      (r) => {
        if (r.faits.length > 0) setFaits((f) => [...f, ...r.faits].slice(-6));
        setLecture((n) => n + 1);
      },
      (e: unknown) => {
        console.error("Piège rattrapé en échec", e);
        setFaits((f) => [...f, e instanceof Error ? e.message : "Le piège n'a pas pu jouer."].slice(-6));
      },
    );
  }

  return {
    enAttente,
    declencherEnAttente,
    ignorerEnAttente: (a: Passage) => setEnAttente((l) => l.filter((x) => !(x.participantId === a.participantId && x.trapId === a.trapId))),
    /** Pour le dessin : le brouillon remplace les cases du piège qu'on peint. */
    pieges: brouillon ? pieges.map((p) => (p.id === brouillon.trapId ? { ...p, cases: brouillon.cases } : p)) : pieges,
    peinture,
    onPieges: pieges.length > 0 && !brouillon ? () => choisir(pieges[0]!.id) : undefined,
    faits,
    effacerFaits: () => setFaits([]),
  };
}
