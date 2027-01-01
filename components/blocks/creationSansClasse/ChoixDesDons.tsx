"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import Dropdown from "@/components/shared/Dropdown";
import NomDeRegle from "@/components/blocks/NomDeRegle";
import type { DonDuJeu, DonPorte } from "@/src/core/rules/dons";
import type { JeuDeNaissance } from "@/src/core/rules/naitre";
import { refusDeCeDon, type Berceau } from "@/src/core/rules/naissanceChoisie";
import { categorieDeDonFr, familleFr } from "@/src/i18n/pratiqueFr";
import { BOUTON, ETIQUETTE } from "./commun";

/** Les dons et les tares, à la manière d'un budget : ce qui ne se peut pas reste montré et dit pourquoi. */
export default function ChoixDesDons({ worldSlug, jeu, reglages, choisis, recus, onChange }: { worldSlug: string; jeu: JeuDeNaissance; reglages: Berceau["reglages"]; choisis: DonPorte[]; recus: DonPorte[]; onChange: (d: DonPorte[]) => void }) {
  const t = useTranslations("naissance");
  const [sorte, setSorte] = useState<DonDuJeu["kind"]>("gift");
  const don = (key: string) => jeu.dons.find((d) => d.key === key);
  const prix = (d: DonDuJeu) => t(d.kind === "gift" ? "coute" : "rend", { n: d.cost });
  const enVente = jeu.dons.filter((d) => d.kind === sorte && !d.drawn);
  const categories = [...new Set(enVente.map((d) => d.category ?? ""))];
  const nommables = (d: DonDuJeu) => {
    const permises = jeu.competences.filter((c) => d.choose?.among?.includes(c.family) ?? true);
    return d.choose?.kind === "family" ? [...new Set(permises.map((c) => c.family))].map((f) => ({ value: f, label: familleFr(f) })) : permises.map((c) => ({ value: c.key, label: c.name, groupe: familleFr(c.family) })).sort((a, b) => a.groupe.localeCompare(b.groupe, "fr"));
  };

  return (
    <div className="flex flex-col gap-3">
      {recus.length > 0 && <p className="text-sm text-ink-soft">{t("deNaissance", { noms: recus.map((r) => don(r.key)?.name ?? r.key).join(", ") })}</p>}
      {choisis.length === 0 ? (
        <p className="text-sm text-ink-muted">{t("rien")}</p>
      ) : (
        <ul className="flex flex-col gap-1.5">
          {choisis.map((c) => {
            const d = don(c.key);
            return d ? (
              <li key={c.key} className="flex flex-wrap items-center gap-2 text-sm">
                <NomDeRegle worldSlug={worldSlug} ruleKey={d.key}>{d.name}</NomDeRegle>
                <span className="text-xs text-ink-muted">{prix(d)}</span>
                {d.choose && (
                  <Dropdown
                    aria-label={t("nommer", { nom: d.name })}
                    value={c.of ?? ""}
                    options={[{ value: "", label: t("aChoisir") }, ...nommables(d)]}
                    onChange={(v) => onChange(choisis.map((x) => (x.key === c.key ? { key: x.key, ...(v ? { of: v } : {}) } : x)))}
                  />
                )}
                <button type="button" className={`${BOUTON} ml-auto`} aria-label={t("retirerNom", { nom: d.name })} onClick={() => onChange(choisis.filter((x) => x.key !== c.key))}>
                  {t("retirer")}
                </button>
              </li>
            ) : null;
          })}
        </ul>
      )}
      <div className="flex gap-2" role="group">
        {(["gift", "flaw"] as const).map((k) => (
          <button key={k} type="button" aria-pressed={sorte === k} onClick={() => setSorte(k)} className={`rounded-full border px-3 py-1 text-xs transition-colors ${sorte === k ? "border-accent text-accent" : "border-edge text-ink-muted hover:text-ink"}`}>
            {t(k)}
          </button>
        ))}
      </div>
      {categories.map((cat) => (
        <div key={cat} className="flex flex-col gap-1">
          {cat && <h3 className={ETIQUETTE}>{categorieDeDonFr(cat)}</h3>}
          <ul className="grid gap-x-6 @lg/naissance:grid-cols-2">
            {enVente
              .filter((d) => (d.category ?? "") === cat && !choisis.some((c) => c.key === d.key))
              .map((d) => {
                const [refus] = refusDeCeDon({ key: d.key }, choisis, recus, { jeu, reglages });
                return (
                  <li key={d.key} className="flex items-start gap-2 border-b border-edge py-1.5 text-sm">
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span>
                        <NomDeRegle worldSlug={worldSlug} ruleKey={d.key}>{d.name}</NomDeRegle> <span className="text-xs text-ink-muted">{prix(d)}</span>
                      </span>
                      {refus && <span className="text-xs text-ink-muted">{refus}</span>}
                    </span>
                    <button type="button" className={BOUTON} disabled={refus !== undefined} aria-label={t("prendreNom", { nom: d.name })} onClick={() => onChange([...choisis, { key: d.key }])}>
                      {t("prendre")}
                    </button>
                  </li>
                );
              })}
          </ul>
        </div>
      ))}
    </div>
  );
}
