"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import type { ItemReceives } from "@/src/core/schemas/rule-blocks/blocks";
import RuleEntryAutocomplete from "./RuleEntryAutocomplete";
import { useWorldRuleEntries } from "./useWorldRuleEntries";

/** Les fiches qu'un objet peut recevoir, par ce qu'il reçoit (V4-59, ADR 0157). */
const TYPES_RECUS: Record<ItemReceives, readonly string[]> = {
  spell: ["spell"],
  weapon: ["weapon"],
  armor: ["armor"],
};

/**
 * V4-59, esquisse B choisie par l'auteur (10 décembre) : la puce « Choisir le sort » (ou l'arme, l'armure) sur la
 * ligne d'un objet qui reçoit quelque chose et ne l'a pas encore. L'objet entre au sac tel quel ; la puce ouvre un
 * champ de recherche, et le choix s'enregistre dès qu'une fiche de la liste est retenue — une frappe libre qui ne
 * nomme aucune fiche n'enregistre rien.
 */
export function PuceChoixRecu({ recoit, ouvert, onBasculer }: { recoit: ItemReceives; ouvert: boolean; onBasculer: () => void }) {
  const t = useTranslations("regles.objet");
  return (
    <button
      type="button"
      onClick={onBasculer}
      aria-expanded={ouvert}
      className="rounded-full border border-accent/60 px-2 py-0.5 text-xs text-accent transition-colors hover:bg-accent/10"
    >
      {t(`choisir.${recoit}`)}
    </button>
  );
}

export function ChampChoixRecu({ worldSlug, recoit, onChoisir }: { worldSlug: string; recoit: ItemReceives; onChoisir: (key: string) => void }) {
  const t = useTranslations("regles.objet");
  const entrees = useWorldRuleEntries(worldSlug);
  const [saisie, setSaisie] = useState("");
  const types = TYPES_RECUS[recoit];
  return (
    <div className="flex flex-col gap-1">
      <RuleEntryAutocomplete
        worldSlug={worldSlug}
        entryTypes={types}
        value={saisie}
        placeholder={t(`choisir.${recoit}`)}
        onChange={(cle) => {
          setSaisie(cle);
          if (entrees.some((e) => e.key === cle && types.includes(e.entryType))) onChoisir(cle);
        }}
      />
      <span className="text-xs text-ink-muted">{t("choisirAide")}</span>
    </div>
  );
}
