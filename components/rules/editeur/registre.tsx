"use client";

import type { ComponentType } from "react";
import type { BlockType } from "@/src/core/schemas/rule-blocks";
import type { PropsEditeurDeBloc } from "@/components/rules/editeur/contexte";
import BlocIncantation from "@/components/rules/editeur/BlocIncantation";
import BlocEffets from "@/components/rules/editeur/BlocEffets";
import BlocMonteeEnPuissance from "@/components/rules/editeur/BlocMonteeEnPuissance";
import BlocDescription from "@/components/rules/editeur/BlocDescription";

/**
 * V4-63 — le registre des éditeurs de bloc (`specs/editeur-de-fiche.md` §4.1) :
 * le troisième registre, à côté de la validation (`blocks.ts`) et de
 * l'affichage (`RuleBlockRenderer`), sous la même clé `block_type`. Brancher
 * une famille, c'est écrire ici les éditeurs de ses blocs. Un bloc sans
 * éditeur se garde tel quel dans la fiche.
 */
export const EDITEURS_DE_BLOC: Partial<Record<BlockType, ComponentType<PropsEditeurDeBloc>>> = {
  spell_casting: BlocIncantation,
  effects: BlocEffets,
  scaling: BlocMonteeEnPuissance,
  description: BlocDescription,
};
