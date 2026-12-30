"use client";

import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import CarnetDesJournees from "@/components/solo/CarnetDesJournees";
import type { NotebookWorkspaceData } from "@/src/server/services/sharedNotes";

// L'éditeur du cahier est lourd : il ne se charge qu'à l'ouverture de l'entrée Notes.
const NotebookWorkspace = dynamic(() => import("@/components/shell/notebook/NotebookWorkspace"), {
  ssr: false,
  loading: () => <p className="text-sm text-ink-muted">Chargement…</p>,
});

/**
 * ADR 0120 (V3.2-58) — Le cahier de notes dans le volet de consultation : le
 * même cahier que la page Notes, sans quitter la partie (retour de l'auteur,
 * 27 novembre : l'entrée Notes du rail menait à la page Notes, qui reprend
 * l'ancien rail de l'app). Chargé à l'ouverture, une fois. V4-322 : les
 * journées du personnage, écrites par le moteur, se lisent au-dessus.
 */
export default function VoletNotes({ worldSlug, campaignId }: { worldSlug: string; campaignId: string }) {
  const [etat, setEtat] = useState<{ statut: "pret"; donnees: NotebookWorkspaceData } | { statut: "erreur" } | null>(null);

  useEffect(() => {
    let annule = false;
    fetch(`/api/worlds/${encodeURIComponent(worldSlug)}/joueur/notes`)
      .then(async (res) => {
        if (!res.ok) throw new Error(`Réponse ${res.status}`);
        const donnees = (await res.json()) as NotebookWorkspaceData;
        if (!annule) setEtat({ statut: "pret", donnees });
      })
      .catch((erreur: unknown) => {
        console.error("Cahier de notes non chargé dans le volet", erreur);
        if (!annule) setEtat({ statut: "erreur" });
      });
    return () => {
      annule = true;
    };
  }, [worldSlug]);

  return (
    <>
      <CarnetDesJournees campaignId={campaignId} />
      {!etat ? (
        <p className="text-sm text-ink-muted">Chargement…</p>
      ) : etat.statut === "erreur" ? (
        <p className="text-sm text-ink-muted">Le cahier ne peut pas s&apos;afficher.</p>
      ) : (
        <NotebookWorkspace worldSlug={worldSlug} initial={etat.donnees} />
      )}
    </>
  );
}
