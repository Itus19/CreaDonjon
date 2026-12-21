"use client";

import { useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import type { ModifiersBlockData } from "@/src/core/schemas/rule-blocks";
import { blocsVersBrouillon, brouillonVersBlocs, nouvelEffet, type Brouillon } from "@/lib/ui/briquesRegle";
import { BLOCS_DU_GROUPE_JOUABLE, modifiersFusionnes } from "@/lib/ui/editeurDeFiche";
import { CorpsBriques, numerosDuBrouillon, ressourcesDepensables, useRessourcesDeclarees } from "@/components/rules/PlayableBricksEditor";
import { FournisseurBriques, type ContexteBriquesValeur } from "@/components/rules/briques/ContexteBriques";
import { useContexteEditeur, type PropsEditeurDeBloc } from "@/components/rules/editeur/contexte";

/**
 * V4-63 — « Ce que la règle fait » d'une aptitude ou d'un don : les briques de
 * l'éditeur d'aptitudes (V3.1-132), sans rien changer à leur comportement.
 * Cette carte tient un groupe de blocs liés (ressources, utilisations,
 * lacunes, échecs forcés, et les auras et retouches de `modifiers`) : elle les
 * réécrit ensemble, et seulement quand on touche à ses briques.
 */
export default function BlocJouable({ onErreurs }: PropsEditeurDeBloc) {
  const t = useTranslations("regles.briques");
  const { worldSlug, regles, selection, blocs, majBlocs } = useContexteEditeur();
  const [brouillon, setBrouillon] = useState<Brouillon>(() =>
    blocsVersBrouillon(blocs.filter((b) => b.data !== null && b.data !== undefined && BLOCS_DU_GROUPE_JOUABLE.includes(b.block_type)).map((b) => ({ blockType: b.block_type, data: b.data })))
  );
  const [survol, setSurvol] = useState<string | null>(null);
  const { declarees, indisponibles } = useRessourcesDeclarees(worldSlug, true);

  const etats = useMemo(() => regles.filter((r) => r.entryType === "condition").map((r) => ({ value: r.key, label: r.name })), [regles]);
  const nomsEtats = useMemo(() => Object.fromEntries(etats.map((e) => [e.value, e.label])), [etats]);
  const sorts = useMemo(() => regles.filter((r) => r.entryType === "spell").map((r) => ({ key: r.key, name: r.name })), [regles]);
  const ressources = useMemo(() => ressourcesDepensables(declarees, brouillon), [declarees, brouillon]);
  const numeros = useMemo(() => numerosDuBrouillon(brouillon), [brouillon]);

  function maj(b: Brouillon) {
    setBrouillon(b);
    const r = brouillonVersBlocs(b, nomsEtats);
    if (!r.ok) {
      onErreurs(r.erreurs);
      return;
    }
    onErreurs([]);
    const courant = blocs.find((x) => x.block_type === "modifiers")?.data as ModifiersBlockData | undefined;
    majBlocs({
      resources: r.resources,
      activation: r.activation,
      coverage: r.coverage,
      forced_save_failures: r.forced_save_failures,
      modifiers: modifiersFusionnes(courant, { auras: r.modifiers?.auras ?? null, patches: r.modifiers?.patches ?? null }),
    });
  }

  const contexte: ContexteBriquesValeur = {
    selection,
    survol,
    setSurvol,
    etats,
    ressources,
    numeros,
    creerEffet: (entree) => nouvelEffet(entree, brouillon),
    utilisations: brouillon.activations.map((a) => ({ value: a.id, label: a.label.trim() || a.id })),
  };

  return (
    <FournisseurBriques value={contexte}>
      <div className="flex flex-col gap-6">
        {indisponibles && <p className="text-xs text-ink-muted">{t("ressourcesIndisponibles")}</p>}
        <CorpsBriques brouillon={brouillon} onChange={maj} ressources={ressources} etats={etats} sorts={sorts} />
      </div>
    </FournisseurBriques>
  );
}
