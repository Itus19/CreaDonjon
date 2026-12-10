"use client";

import { useTranslations } from "next-intl";
import type { ItemCastView } from "@/src/server/services/rules";
import ProgressionTable from "@/components/rules/layouts/ProgressionTable";
import LienRegle from "@/components/rules/LienRegle";

/**
 * V4-59 (esquisse A, choisie par l'auteur le 10 décembre) — « Ce qu'il lance » : les sorts d'un objet en tableau
 * soigné (sort, coût, DD ou attaque, action), puis, pour le Parchemin de sort, le tableau selon le niveau du sort.
 * Remplace la lecture des briques d'activation quand chacune lance un sort.
 */
export default function CeQuIlLance({ vue, worldSlug }: { vue: ItemCastView; worldSlug: string }) {
  const t = useTranslations("regles.objet");
  return (
    <div className="border-b border-edge/60 py-4 first:pt-0 last:border-b-0">
      <h3 className="block-title mb-2">{t("ceQuIlLance")}</h3>
      <ProgressionTable
        columns={[
          { key: "sort", label: t("sort") },
          { key: "cout", label: t("cout") },
          { key: "nombres", label: t("nombres") },
          { key: "action", label: t("action") },
        ]}
        rows={vue.rows.map((r) => [
          {
            key: "sort",
            value: r.spellKey ? (
              <LienRegle worldSlug={worldSlug} ruleKey={r.spellKey} className="underline underline-offset-2" style={{ color: "var(--link-rule)" }}>
                {r.spellName}
              </LienRegle>
            ) : (
              <span title={t("inscrit")}>{r.spellName}</span>
            ),
          },
          { key: "cout", value: r.cost },
          { key: "nombres", value: r.numbers },
          { key: "action", value: r.action },
        ])}
      />
      {vue.rows.some((r) => r.spellKey === null) && <p className="mt-1 text-xs text-ink-muted">{t("inscrit")}</p>}
      {vue.byLevel.length > 0 && (
        <div className="mt-3">
          <h4 className="mb-1 text-xs font-semibold uppercase tracking-wider text-ink-muted">{t("selonNiveau")}</h4>
          <ProgressionTable
            columns={[
              { key: "niveau", label: t("niveau"), align: "center" },
              { key: "dd", label: t("dd"), align: "center" },
              { key: "attaque", label: t("attaque"), align: "center" },
            ]}
            rows={vue.byLevel.map((r) => [
              { key: "niveau", value: r.level === 0 ? t("mineur") : r.level },
              { key: "dd", value: r.dc ?? "—" },
              { key: "attaque", value: r.attackBonus !== undefined ? `+${r.attackBonus}` : "—" },
            ])}
            highlightRow={0}
          />
        </div>
      )}
    </div>
  );
}
