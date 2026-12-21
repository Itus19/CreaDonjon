"use client";

import { useTranslations } from "next-intl";
import Dropdown from "@/components/shared/Dropdown";
import { CURRENCY_LABELS_FR } from "@/src/i18n/fr";
import { ftToM, kgToLb, lbToKg, mToFt } from "@/src/core/rules/encumbrance";
import type { Quantity } from "@/src/core/schemas/rule-blocks/primitives";
import { ChampNombre } from "@/components/rules/editeur/Pastilles";

/**
 * V4-63, PR 5 — le poids, le prix et une distance d'objet, communs à l'arme,
 * à l'armure et aux autres objets. La fiche garde les unités du SRD (livres,
 * pieds) ; la personne qui écrit saisit des kilos et des mètres, comme
 * partout dans l'interface (`lbToKg`, `ftToM`). Rien ne s'écrit tant qu'on
 * ne touche pas au champ : rouvrir une fiche du SRD ne l'arrondit pas.
 */

const UNITES_MONNAIE = ["gp", "sp", "cp", "ep", "pp"] as const;

export function ChampPoids({ valeur, onChange }: { valeur: Quantity | undefined; onChange: (q: Quantity | undefined) => void }) {
  const t = useTranslations("regles.editeur.objet");
  const kg = valeur === undefined ? undefined : valeur.unit === "kg" ? valeur.value : lbToKg(valeur.value);
  return <ChampNombre libelle={t("poids")} suffixe="kg" valeur={kg} onChange={(n) => onChange(n === undefined ? undefined : { value: kgToLb(n), unit: "lb" })} />;
}

export function ChampPrix({ valeur, onChange }: { valeur: Quantity | undefined; onChange: (q: Quantity | undefined) => void }) {
  const t = useTranslations("regles.editeur.objet");
  const unite = valeur?.unit ?? "gp";
  return (
    <div className="flex items-end gap-1">
      <ChampNombre libelle={t("prix")} valeur={valeur?.value} onChange={(n) => onChange(n === undefined ? undefined : { value: n, unit: unite })} />
      <Dropdown
        value={unite}
        options={UNITES_MONNAIE.map((u) => ({ value: u, label: CURRENCY_LABELS_FR[u] ?? u }))}
        onChange={(u) => valeur && onChange({ value: valeur.value, unit: u })}
        aria-label={t("monnaie")}
        disabled={!valeur}
        triggerClassName="w-16 rounded-md border border-edge bg-transparent px-2 py-1 text-sm text-ink outline-none"
      />
    </div>
  );
}

/** Une distance stockée en pieds (portée d'une arme), saisie en mètres. */
export function ChampDistance({ libelle, valeur, onChange }: { libelle: string; valeur: Quantity | undefined; onChange: (q: Quantity | undefined) => void }) {
  const m = valeur === undefined ? undefined : valeur.unit === "m" ? valeur.value : ftToM(valeur.value);
  return <ChampNombre libelle={libelle} suffixe="m" valeur={m} onChange={(n) => onChange(n === undefined ? undefined : { value: mToFt(n), unit: "ft" })} />;
}
