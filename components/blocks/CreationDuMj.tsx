"use client";

import CharacterCreatorWizard from "@/components/blocks/CharacterCreatorWizard";
import CreationSansClasse from "@/components/blocks/CreationSansClasse";
import { creerNaissanceAction } from "@/app/m/[worldSlug]/mj/creation-personnage/actions";
import type { FoiProposee } from "@/src/core/worldgen/foisDuMonde";
import type { NaissanceProposee } from "@/src/server/services/naissanceChoisie";

/** L'outil « Création de personnage » du MJ, page ou fenêtre : l'assistant ordinaire, ou l'écran des règles sans classes (V5-26). */
export default function CreationDuMj({ worldSlug, worldId, fois, naissance }: { worldSlug: string; worldId: string; fois: FoiProposee[]; naissance: NaissanceProposee | null }) {
  return naissance ? <CreationSansClasse worldSlug={worldSlug} proposee={naissance} foi={{ fois }} onCreate={creerNaissanceAction} /> : <CharacterCreatorWizard worldSlug={worldSlug} worldId={worldId} foi={{ fois }} />;
}
