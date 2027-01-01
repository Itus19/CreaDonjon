"use client";

import { useTranslations } from "next-intl";
import Dropdown from "@/components/shared/Dropdown";
import { competencesAFaireProgresser, competencesCommunes, lireHeures, octroisDe, TOUTE_LA_TABLE, type LigneDHeures, type SaisieDHeures } from "@/lib/ui/heuresALaTable";
import type { PratiqueVue } from "@/src/core/rules/fichePratique";
import { familleFr, heuresFr } from "@/src/i18n/pratiqueFr";

const CHAMP = "w-20 rounded-md border border-edge bg-transparent px-2 py-1 text-right text-sm text-ink outline-none focus:border-accent";
const TITRE = "text-xs font-bold uppercase tracking-wide text-ink-muted";
/** Une séance ordinaire : le MJ corrige d'un geste. */
const HEURES_PROPOSEES = "2";

export interface PersonneDeLaTable {
  entityId: string;
  name: string;
  pratique: PratiqueVue;
}

/**
 * V5-42 (esquisse A) — les heures d'une séance, sans qu'aucun jet ait été fait
 * dans l'app : d'abord ce que toute la table a pratiqué, puis ce que chaque
 * personne y ajoute, avec le niveau qui en sort. Rien ne part avant « Valider ».
 */
export default function HeuresDeLaTable({ personnes, saisie, onChange, fige }: { personnes: readonly PersonneDeLaTable[]; saisie: SaisieDHeures; onChange: (saisie: SaisieDHeures) => void; fige: boolean }) {
  const t = useTranslations("table.heures");
  const poser = (qui: string, lignes: readonly LigneDHeures[]) => onChange({ ...saisie, [qui]: lignes });

  function lignesDe(qui: string, choix: readonly { key: string; name: string; family: string }[]) {
    const lignes = saisie[qui] ?? [];
    const options = choix
      .filter((c) => !lignes.some((l) => l.key === c.key))
      .map((c) => ({ value: c.key, label: c.name, groupe: familleFr(c.family) }))
      .sort((a, b) => a.groupe.localeCompare(b.groupe, "fr") || a.label.localeCompare(b.label, "fr"));
    return (
      <>
        {lignes.map((l) => {
          const nom = choix.find((c) => c.key === l.key)?.name ?? l.key;
          return (
            <div key={l.key} className="flex items-center gap-2">
              <span className="min-w-0 flex-1 truncate text-sm text-ink">{nom}</span>
              <input
                type="text"
                inputMode="decimal"
                value={l.texte}
                disabled={fige}
                aria-label={t("heuresDe", { nom })}
                aria-invalid={lireHeures(l.texte) === null}
                onChange={(e) => poser(qui, lignes.map((x) => (x.key === l.key ? { ...x, texte: e.target.value } : x)))}
                className={`${CHAMP} ${lireHeures(l.texte) === null ? "border-danger" : ""}`}
              />
              <span className="text-xs text-ink-muted">h</span>
              <button type="button" disabled={fige} aria-label={t("retirer", { nom })} onClick={() => poser(qui, lignes.filter((x) => x.key !== l.key))} className="min-h-7 min-w-7 rounded-md text-ink-muted transition-colors hover:bg-panel-raised hover:text-danger disabled:opacity-50">
                ×
              </button>
            </div>
          );
        })}
        {options.length > 0 && (
          <Dropdown value="" options={[{ value: "", label: t("ajouter") }, ...options]} onChange={(key) => key !== "" && poser(qui, [...lignes, { key, texte: HEURES_PROPOSEES }])} disabled={fige} aria-label={t("ajouter")} className="w-fit" />
        )}
      </>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <section className="flex flex-col gap-2">
        <h3 className={TITRE}>{t("touteLaTable")}</h3>
        {lignesDe(TOUTE_LA_TABLE, competencesCommunes(personnes.map((p) => p.pratique)))}
      </section>
      {personnes.map((p) => {
        const octrois = octroisDe(p.pratique, saisie, p.entityId);
        return (
          <section key={p.entityId} className="flex flex-col gap-2 rounded-md border border-edge/60 bg-panel-raised p-3">
            <h3 className="text-sm font-semibold text-ink">{p.name}</h3>
            {lignesDe(p.entityId, competencesAFaireProgresser(p.pratique))}
            {octrois.length > 0 && (
              <ul className="flex flex-col gap-0.5 border-t border-edge/60 pt-2 text-xs text-ink-soft" aria-live="polite">
                {octrois.map((o) => (
                  <li key={o.key}>
                    {t("octroi", { nom: o.name, heures: `${o.hours > 0 ? "+" : ""}${heuresFr(o.hours)}` })}{" "}
                    {o.apres !== o.avant ? <span className="font-semibold text-accent">{t("niveaux", { avant: o.avant, apres: o.apres })}</span> : t("encore", { niveau: o.apres, reste: heuresFr(o.reste) })}
                  </li>
                ))}
              </ul>
            )}
          </section>
        );
      })}
    </div>
  );
}
