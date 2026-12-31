"use client";

import { useTranslations } from "next-intl";

/**
 * V4-408 : les traits de facture qu'on aimerait sur un objet, dans l'ordre où on les coche ; la facture dit combien il en
 * porte. Partagé par « Fabriquer » et « Commander à un atelier » de l'onglet Atelier.
 */
export default function TraitsVoulus({ traits, voulus, max, changer }: { traits: readonly { cle: string; nom: string; texte: string }[]; voulus: readonly string[]; max: number; changer: (v: string[]) => void }) {
  const t = useTranslations("fabrication");
  if (traits.length === 0 || max === 0) return null;
  return (
    <details className="mt-1 text-xs text-ink">
      <summary className="cursor-pointer text-ink-muted hover:text-accent">
        {t("traits")}
        {voulus.length > 0 ? ` : ${voulus.map((k) => traits.find((x) => x.cle === k)?.nom ?? k).join(", ")}` : ""}
      </summary>
      <fieldset className="mt-1 flex flex-col gap-1 border-t border-dashed border-edge pt-1">
        <legend className="sr-only">{t("traits")}</legend>
        <small className="text-ink-muted">{t("traitsMax", { max })}</small>
        {traits.map((x) => (
          <label key={x.cle} className="flex items-baseline gap-1.5">
            <input type="checkbox" checked={voulus.includes(x.cle)} disabled={!voulus.includes(x.cle) && voulus.length >= max} onChange={(e) => changer(e.target.checked ? [...voulus, x.cle] : voulus.filter((k) => k !== x.cle))} />
            <span>
              <b className="font-semibold">{x.nom}</b> <span className="text-ink-muted">{x.texte}</span>
            </span>
          </label>
        ))}
      </fieldset>
    </details>
  );
}
