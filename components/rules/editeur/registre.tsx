"use client";

import type { ComponentType } from "react";
import type { BlockType } from "@/src/core/schemas/rule-blocks";
import type { PropsEditeurDeBloc } from "@/components/rules/editeur/contexte";
import BlocIncantation from "@/components/rules/editeur/BlocIncantation";
import BlocEffets from "@/components/rules/editeur/BlocEffets";
import BlocMonteeEnPuissance from "@/components/rules/editeur/BlocMonteeEnPuissance";
import BlocDescription from "@/components/rules/editeur/BlocDescription";
import BlocDon from "@/components/rules/editeur/BlocDon";
import BlocPrerequis from "@/components/rules/editeur/BlocPrerequis";
import BlocJouable from "@/components/rules/editeur/BlocJouable";
import BlocOptionsAuJet from "@/components/rules/editeur/BlocOptionsAuJet";
import BlocModificateurs from "@/components/rules/editeur/BlocModificateurs";
import BlocDeclencheurs from "@/components/rules/editeur/BlocDeclencheurs";
import BlocEtat from "@/components/rules/editeur/BlocEtat";
import BlocSortsAccordes from "@/components/rules/editeur/BlocSortsAccordes";
import BlocAptitudesSousClasse from "@/components/rules/editeur/BlocAptitudesSousClasse";
import BlocIncantationSousClasse from "@/components/rules/editeur/BlocIncantationSousClasse";
import BlocLangue from "@/components/rules/editeur/BlocLangue";
import BlocEspece from "@/components/rules/editeur/BlocEspece";
import BlocHistorique from "@/components/rules/editeur/BlocHistorique";
import BlocArme from "@/components/rules/editeur/BlocArme";
import BlocArmure from "@/components/rules/editeur/BlocArmure";
import BlocObjet from "@/components/rules/editeur/BlocObjet";
import BlocCreature from "@/components/rules/editeur/BlocCreature";
import BlocTraitsCreature from "@/components/rules/editeur/BlocTraitsCreature";
import { BlocActionsCreature, BlocActionsLegendaires } from "@/components/rules/editeur/BlocActionsCreature";
import BlocBasesClasse from "@/components/rules/editeur/BlocBasesClasse";
import BlocProgressionClasse from "@/components/rules/editeur/BlocProgressionClasse";
import BlocEmplacementSousClasse from "@/components/rules/editeur/BlocEmplacementSousClasse";
import BlocIncantationDeClasse from "@/components/rules/editeur/BlocIncantationDeClasse";
import BlocEquipementDeClasse from "@/components/rules/editeur/BlocEquipementDeClasse";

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
  feat: BlocDon,
  prerequisites: BlocPrerequis,
  // « Ce que la règle fait » : tient aussi ressources, lacunes et échecs forcés (BLOCS_DU_GROUPE_JOUABLE).
  activation: BlocJouable,
  roll_options: BlocOptionsAuJet,
  modifiers: BlocModificateurs,
  triggers: BlocDeclencheurs,
  condition_effects: BlocEtat,
  granted_spells: BlocSortsAccordes,
  subclass_features: BlocAptitudesSousClasse,
  subclass_spellcasting: BlocIncantationSousClasse,
  species_traits: BlocEspece,
  language: BlocLangue,
  background: BlocHistorique,
  weapon: BlocArme,
  armor: BlocArmure,
  item_properties: BlocObjet,
  stat_block: BlocCreature,
  traits: BlocTraitsCreature,
  actions: BlocActionsCreature,
  legendary_actions: BlocActionsLegendaires,
  class_basics: BlocBasesClasse,
  class_progression: BlocProgressionClasse,
  subclass_slot: BlocEmplacementSousClasse,
  spellcasting_progression: BlocIncantationDeClasse,
  class_equipment: BlocEquipementDeClasse,
};
