"use client";

import { useTranslations } from "next-intl";
import RuleEntryAutocomplete from "@/components/blocks/RuleEntryAutocomplete";
import type { BackgroundEquipmentItem, BackgroundEquipmentOption } from "@/src/core/schemas/rule-blocks";
import { useContexteEditeur } from "@/components/rules/editeur/contexte";

const OBJETS = ["item", "weapon", "armor", "magic_item", "mount"] as const;
const champ = "rounded-md border border-edge bg-transparent px-2 py-1 text-sm text-ink outline-none";
const bouton = "w-fit rounded-full border border-edge px-3 py-1 text-xs text-ink hover:bg-panel-raised";

/**
 * V4-63, PR 4 et 7 — l'équipement de départ, tel que l'historique et la
 * classe le portent (même forme, `zBackgroundEquipmentOption`) : une liste
 * d'objets cherchés dans les règles du monde, avec leur quantité ; un objet
 * « au choix » d'une catégorie du SRD se garde tel quel.
 */
export function ObjetsDEquipement({ items, onChange }: { items: readonly BackgroundEquipmentItem[]; onChange: (items: BackgroundEquipmentItem[]) => void }) {
  const t = useTranslations("regles.editeur.equipement");
  const { regles, worldSlug } = useContexteEditeur();
  const objetChoisi = (it: BackgroundEquipmentItem, cle: string): BackgroundEquipmentItem => {
    const nom = regles.find((r) => r.key === cle)?.name;
    return nom ? { label: nom, quantity: it.quantity, ref: { kind: "rule", key: cle } } : { label: cle.trim(), quantity: it.quantity };
  };
  const majObjet = (j: number, it: BackgroundEquipmentItem) => onChange(items.map((x, k) => (k === j ? it : x)));
  return (
    <>
      {items.map((it, j) => (
        <div key={j} className="flex items-center gap-1.5">
          <div className="min-w-0 flex-1">
            {it.category_options ? (
              <span className="text-sm text-ink">
                {it.label} <span className="text-xs text-ink-muted">({t("auChoix")})</span>
              </span>
            ) : (
              <RuleEntryAutocomplete
                worldSlug={worldSlug}
                entryTypes={OBJETS}
                value={it.ref?.key ?? it.label}
                onChange={(cle) => majObjet(j, objetChoisi(it, cle))}
                placeholder={t("chercherObjet")}
                className={`${champ} w-full`}
              />
            )}
          </div>
          <input
            type="number"
            min={1}
            value={it.quantity}
            aria-label={t("quantite")}
            onChange={(e) => majObjet(j, { ...it, quantity: Math.max(1, Math.round(e.target.valueAsNumber || 1)) })}
            className={`${champ} w-16 shrink-0`}
          />
          <button type="button" onClick={() => onChange(items.filter((_, k) => k !== j))} className="shrink-0 text-xs text-ink-muted hover:text-danger">
            {t("retirer")}
          </button>
        </div>
      ))}
    </>
  );
}

/** Les options A / B… d'un choix d'équipement : des objets, et de l'or. */
export function OptionsDEquipement({ options, onChange }: { options: readonly BackgroundEquipmentOption[]; onChange: (options: BackgroundEquipmentOption[]) => void }) {
  const t = useTranslations("regles.editeur.equipement");
  const majOption = (i: number, o: BackgroundEquipmentOption) => onChange(options.map((x, k) => (k === i ? o : x)));
  return (
    <div className="flex flex-col gap-2">
      {options.map((o, i) => (
        <div key={i} className="flex flex-col gap-2 rounded-lg border border-edge/60 p-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-ink-muted">{t("option", { lettre: o.label })}</span>
            {options.length > 1 && (
              <button
                type="button"
                onClick={() => onChange(options.filter((_, k) => k !== i).map((x, k) => ({ ...x, label: String.fromCharCode(65 + k) })))}
                className="text-xs text-ink-muted hover:text-danger"
              >
                {t("retirer")}
              </button>
            )}
          </div>
          <ObjetsDEquipement items={o.items} onChange={(items) => majOption(i, { ...o, items })} />
          <div className="flex flex-wrap items-end gap-3">
            <button type="button" onClick={() => majOption(i, { ...o, items: [...o.items, { label: "", quantity: 1 }] })} className={bouton}>
              {t("ajouterObjet")}
            </button>
            <label className="flex items-center gap-1.5 text-xs text-ink-soft">
              {t("or")}
              <input
                type="number"
                min={0}
                value={o.gold?.value ?? ""}
                onChange={(e) => {
                  const n = e.target.valueAsNumber;
                  const suivante: BackgroundEquipmentOption = { ...o, gold: { value: n, unit: o.gold?.unit ?? "gp" } };
                  if (!Number.isFinite(n)) delete suivante.gold;
                  majOption(i, suivante);
                }}
                className={`${champ} w-20`}
              />
              {t("po")}
            </label>
          </div>
        </div>
      ))}
      <button type="button" onClick={() => onChange([...options, { label: String.fromCharCode(65 + options.length), items: [], gold: { value: 50, unit: "gp" } }])} className={bouton}>
        {t("ajouterOption")}
      </button>
    </div>
  );
}
