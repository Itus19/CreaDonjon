"use client";

import { useTranslations } from "next-intl";
import { poidsDuLien } from "@/src/core/butin/rarete";
import { liensEnTrop, liensPris, type TempsDuLien } from "@/src/core/rules/harmonisation";
import type { InventoryItem } from "@/src/core/schemas/blocks/inventory";

/** V5-51 : ce que la fiche du serveur dit des liens. `limite` `null` : aucun lien à nouer dans cette partie. */
export interface ReglesDesLiens {
  limite: number | null;
  temps: TempsDuLien;
}

/** AG-19, V5-51 — la bascule d'un objet qui demande un lien : « Non lié », « Au prochain repos » (le lien est voulu), « Lié ». */
export function PastilleDuLien({ item, temps, occupe = false, onBasculer }: { item: Pick<InventoryItem, "attuned" | "bonding">; temps: TempsDuLien; occupe?: boolean; onBasculer: () => void }) {
  const t = useTranslations("liens");
  const etat = item.attuned ? "lie" : item.bonding ? "attente" : "libre";
  const style = { lie: "border-accent/50 bg-accent/20 text-accent", attente: "border-dashed border-accent/60 text-accent", libre: "border-edge text-ink-muted hover:bg-panel-raised" }[etat];
  return (
    <button
      type="button"
      disabled={occupe}
      onClick={onBasculer}
      aria-pressed={etat !== "libre"}
      title={etat === "libre" ? t(`aideLibre.${temps}`) : t(`aide.${etat}`)}
      className={`rounded-full border px-2 py-0.5 text-xs transition-colors disabled:opacity-50 ${style}`}
    >
      {etat === "attente" ? t(temps === "long_rest" ? "etats.attenteLong" : "etats.attente") : t(`etats.${etat}`)}
    </button>
  );
}

/** V5-51 — « Liens : 2 sur 3 », et, quand la limite a baissé, combien en rompre : la personne choisit lesquels. */
export function CompteDesLiens({ items, limite }: { items: readonly InventoryItem[]; limite: number | null }) {
  const t = useTranslations("liens");
  const pris = liensPris(items, poidsDuLien);
  if (limite === null || pris === 0) return null;
  const trop = liensEnTrop(items, limite, poidsDuLien);
  if (trop === 0) return <p className="text-xs text-ink-muted">{t("compte", { pris, limite })}</p>;
  return (
    <p role="status" className="rounded-md border border-danger/50 bg-danger/10 px-3 py-2 text-xs text-ink">
      {t("trop", { pris, limite, trop })}
    </p>
  );
}
