"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import type { ModifiersBlockData } from "@/src/core/schemas/rule-blocks";
import { modificateursEcrits, modificateursVersBrouillons, nouveauModificateur } from "@/lib/ui/briquesRegle";
import { modifiersFusionnes } from "@/lib/ui/editeurDeFiche";
import { EditeurModificateurs } from "@/components/rules/briques/BriqueEffet";
import { BoutonPetit } from "@/components/rules/briques/ContexteBriques";
import type { PropsEditeurDeBloc } from "@/components/rules/editeur/contexte";

/**
 * V4-63 — les effets chiffrés d'une règle (la liste `modifiers.modifiers`) :
 * cible, opération, valeur en formule, comme dans les briques. Les auras et
 * retouches du même bloc se saisissent dans « Ce que la règle fait » ; les
 * armes accordées se gardent telles quelles.
 */
export default function BlocModificateurs({ data, onChange, onErreurs }: PropsEditeurDeBloc) {
  const t = useTranslations("regles.briques");
  const courant = data as ModifiersBlockData | null;
  const [liste, setListe] = useState(() => modificateursVersBrouillons(courant?.modifiers ?? []));

  function maj(suivante: typeof liste) {
    setListe(suivante);
    const r = modificateursEcrits(suivante);
    onErreurs(r.erreurs);
    if (r.erreurs.length === 0) onChange(modifiersFusionnes(courant, { modifiers: r.modifiers }));
  }

  return (
    <div className="flex flex-col gap-3">
      <EditeurModificateurs modificateurs={liste} onChange={maj} />
      <div className="w-fit">
        <BoutonPetit onClick={() => maj([...liste, nouveauModificateur("ac", "add", "1")])}>{t("ajouterModificateur")}</BoutonPetit>
      </div>
    </div>
  );
}
