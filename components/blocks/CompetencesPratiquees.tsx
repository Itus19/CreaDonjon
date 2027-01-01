"use client";

import { useId, useMemo, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import type { Ability } from "@/src/core/rules/abilities";
import type { CompetenceVue, JetDeCompetence, PratiqueVue } from "@/src/core/rules/fichePratique";
import type { BlockReference } from "@/src/core/schemas/blocks/reference";
import { familleFr, heuresFr, PROVENANCE_FR } from "@/src/i18n/pratiqueFr";
import NomDeRegle from "./NomDeRegle";
import { refIdentity, useReferenceChips } from "./useReferenceChips";

const TITRE = "text-xs font-semibold uppercase tracking-wide text-ink-muted";
const BOUTON = "shrink-0 rounded-full border border-edge px-2.5 py-1 text-xs text-ink transition-colors hover:bg-panel-sunken disabled:opacity-50";

type Lancer = (jet: JetDeCompetence, nom: string, valeur: number) => void;

function LigneDeCompetence({ worldSlug, c, paire, nomDeRegle, onLancer, onSauvegarde }: {
  worldSlug: string;
  c: CompetenceVue;
  paire: boolean;
  nomDeRegle: (cle: string) => string;
  onLancer: Lancer;
  onSauvegarde: (ability: Ability, nom: string, valeur: number) => void;
}) {
  const t = useTranslations("pratique");
  const [ouverte, setOuverte] = useState(false);
  const id = useId();
  const pct = c.aFaire > 0 ? Math.min(100, Math.round((c.faites / c.aFaire) * 100)) : 0;
  const { jet } = c;
  return (
    <li className={paire ? "bg-panel-sunken/50" : ""}>
      <div className="flex items-center gap-2 px-2 py-1.5">
        <button type="button" onClick={() => setOuverte((v) => !v)} aria-expanded={ouverte} aria-controls={id} aria-label={t("detail", { nom: c.name })} className="flex min-w-0 flex-1 items-center gap-2 text-left transition-colors hover:text-accent">
          <span className="mech w-6 shrink-0 text-right text-base font-semibold text-accent">{c.level}</span>
          <span className="flex min-w-0 flex-1 flex-col gap-1">
            <span className="truncate text-sm text-ink">{c.name}</span>
            <span role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label={t("versSuivant", { faites: heuresFr(c.faites), total: heuresFr(c.aFaire), niveau: c.level + 1 })} className="block h-1 w-full overflow-hidden rounded-full bg-panel-sunken">
              <span className="block h-full rounded-full bg-accent" style={{ width: `${pct}%` }} />
            </span>
          </span>
        </button>
        {jet && (
          <button type="button" className={BOUTON} aria-label={t("jet", { nom: c.name })} onClick={() => onLancer(jet, c.name, c.level)}>
            {t("jetCourt")}
          </button>
        )}
      </div>
      {ouverte && (
        <div id={id} className="flex flex-col gap-1.5 px-2 pb-2.5 pl-10 text-xs text-ink-soft">
          <p>{t("versSuivant", { faites: heuresFr(c.faites), total: heuresFr(c.aFaire), niveau: c.level + 1 })}</p>
          {c.dernieres.length > 0 && (
            <p>
              <span className="text-ink-muted">{t("dernieres")} : </span>
              {c.dernieres.map((d) => `${heuresFr(d.hours)} ${PROVENANCE_FR[d.from]}`).join(" ; ")}
            </p>
          )}
          {c.techniques.length > 0 && (
            <p>
              <span className="text-ink-muted">{t("techniques")} : </span>
              {c.techniques.map((x, i) => (
                <span key={x.key}>
                  {i > 0 && ", "}
                  <NomDeRegle worldSlug={worldSlug} ruleKey={x.key}>{nomDeRegle(x.key)}</NomDeRegle>
                </span>
              ))}
            </p>
          )}
          {c.prochaine && (
            <p>
              <span className="text-ink-muted">{t("prochaine", { n: c.prochaine.level })} </span>
              <NomDeRegle worldSlug={worldSlug} ruleKey={c.prochaine.key}>{nomDeRegle(c.prochaine.key)}</NomDeRegle>
            </p>
          )}
          <div className="flex flex-wrap items-center gap-2">
            {c.fiche && <NomDeRegle worldSlug={worldSlug} ruleKey={c.key}>{t("regle")}</NomDeRegle>}
            {jet?.kind === "ability" && (
              <button type="button" className={BOUTON} onClick={() => onSauvegarde(jet.ability, c.name, c.level)}>
                {t("sauvegarde")}
              </button>
            )}
          </div>
        </div>
      )}
    </li>
  );
}

/**
 * V5-27 (esquisse A) — la fiche sans classe : les compétences pratiquées, par
 * famille, le niveau en or, une barre vers le suivant ; au toucher, d'où
 * viennent les dernières heures et les techniques. Celles qu'on n'a jamais
 * pratiquées restent repliées, avec ce que leur prête une voisine.
 */
export default function CompetencesPratiquees({ worldSlug, vue, onLancer, onSauvegarde }: {
  worldSlug: string;
  vue: PratiqueVue;
  onLancer: Lancer;
  /** Les compétences de fond portent aussi les sauvegardes. */
  onSauvegarde: (ability: Ability, nom: string, valeur: number) => void;
}) {
  const t = useTranslations("pratique");
  const locale = useLocale();
  const refs = useMemo(() => {
    const cles = vue.familles.flatMap((f) => f.competences.flatMap((c) => [...c.techniques, ...(c.prochaine ? [c.prochaine] : [])].map((x) => x.key)));
    return [...new Set(cles)].map((key): BlockReference => ({ kind: "rule", key }));
  }, [vue]);
  const chips = useReferenceChips(worldSlug, refs);
  const nomDeRegle = (key: string) => {
    const chip = chips.get(refIdentity({ kind: "rule", key }));
    return chip?.found ? chip.name : key;
  };
  return (
    <section aria-label={t("titre")} className="flex flex-col gap-3">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
        <span className={TITRE}>{t("titre")}</span>
        <span className="text-xs text-ink-muted">{t("journee", { heures: vue.journee.hours.toLocaleString(locale), max: vue.journee.max })}</span>
      </div>
      {vue.familles.length === 0 && <p className="text-sm text-ink-muted">{t("rien")}</p>}
      {vue.familles.map((f) => (
        <div key={f.key} className="flex flex-col gap-1">
          <h4 className={TITRE}>{familleFr(f.key)}</h4>
          <ul className="overflow-hidden rounded-md border border-edge/60 bg-panel-raised">
            {f.competences.map((c, i) => (
              <LigneDeCompetence key={c.key} worldSlug={worldSlug} c={c} paire={i % 2 === 1} nomDeRegle={nomDeRegle} onLancer={onLancer} onSauvegarde={onSauvegarde} />
            ))}
          </ul>
        </div>
      ))}
      {vue.dons.length > 0 && (
        <div className="flex flex-col gap-1">
          <h4 className={TITRE}>{t("dons")}</h4>
          <div className="flex flex-wrap gap-1.5">
            {vue.dons.map((d) => (
              <span key={d.key} className={`rounded-full border px-2 py-0.5 text-xs ${d.flaw ? "border-danger/60" : "border-accent/60"}`}>
                <NomDeRegle worldSlug={worldSlug} ruleKey={d.key}>{d.name}</NomDeRegle>
              </span>
            ))}
          </div>
        </div>
      )}
      {vue.dormantes.length > 0 && (
        <details className="rounded-md border border-edge px-2 py-1.5">
          <summary className={`cursor-pointer ${TITRE}`}>{t("dormantes", { n: vue.dormantes.length })}</summary>
          <ul className="mt-1 flex flex-col">
            {vue.dormantes.map((d) => {
              const { jet } = d;
              return (
                <li key={d.key} className="flex items-center gap-2 px-1 py-1 text-sm">
                  <span className="min-w-0 flex-1 truncate text-ink-soft">{d.name}</span>
                  {d.voisine && <span className="min-w-0 truncate text-xs text-ink-muted">{t("voisine", { niveau: d.roll, nom: d.voisine })}</span>}
                  {jet && (
                    <button type="button" className={BOUTON} aria-label={t("jet", { nom: d.name })} onClick={() => onLancer(jet, d.name, d.roll)}>
                      {t("jetCourt")}
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        </details>
      )}
    </section>
  );
}
