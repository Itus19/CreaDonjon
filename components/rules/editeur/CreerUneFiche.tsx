"use client";

import { useRouter } from "next/navigation";
import type { EntryType } from "@/src/core/schemas/rule-blocks";
import EditeurDeFiche from "@/components/rules/editeur/EditeurDeFiche";
import RuleEntryView from "@/components/rules/RuleEntryView";

/**
 * V4-63 — « Créer un sort… » : l'éditeur de fiche unique sur une fiche vide.
 * Dans une fenêtre secondaire, `onDone` ferme la fenêtre (le brouillon d'une
 * fenêtre parente reste intact) ; en page, on va sur la fiche créée, que la
 * navigation demande fraîche au serveur (C5).
 */
export default function CreerUneFiche({ worldSlug, entryType, onDone }: { worldSlug: string; entryType: EntryType; onDone?: () => void }) {
  const router = useRouter();
  return (
    <EditeurDeFiche
      worldSlug={worldSlug}
      entryType={entryType}
      apercu={(e) => <RuleEntryView entry={e} worldSlug={worldSlug} apercu />}
      onDone={(cle) => (onDone ? onDone() : router.push(`/m/${worldSlug}/regles/${cle}`))}
      onCancel={() => (onDone ? onDone() : router.push(`/m/${worldSlug}/regles`))}
    />
  );
}
