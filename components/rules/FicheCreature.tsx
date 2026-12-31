"use client";

import type { ReactNode } from "react";
import { useTranslations } from "next-intl";
import type { ActionsBlockData, LegendaryActionsBlockData, StatBlockBlockData, TraitsBlockData } from "@/src/core/schemas/rule-blocks";
import { vueCreature, type CarteAction } from "@/lib/ui/ficheCreature";
import ProgressionTable from "./layouts/ProgressionTable";
import MonsterRollButton from "./MonsterRollButton";
import { renderMarkdownBoldText } from "./layouts/Prose";

const PUCE = "rounded-full border px-2 py-0.5 text-xs";
const PUCE_NEUTRE = `${PUCE} border-edge-strong text-ink`;
const PUCE_OR = `${PUCE} border-accent text-accent`;

function TitreSection({ children }: { children: ReactNode }) {
  return <h4 className="parchemin-titre mb-1.5 mt-3 pb-0.5 text-base font-semibold">{children}</h4>;
}

function Carte({ c }: { c: CarteAction }) {
  const t = useTranslations("regles.creature");
  return (
    <div className="parchemin-carte flex flex-col gap-1 p-2.5">
      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
        <b className="text-sm text-ink">{c.nom}</b>
        {c.usage && <span className={PUCE_OR}>{c.usage}</span>}
        {c.etiquette && <span className="text-xs text-ink-muted">{c.etiquette}</span>}
        {!c.jouee && !c.sorts && c.etiquette !== undefined && (
          <span className={`${PUCE} border-edge text-ink-muted`} title={t("nonJoueeAide")}>
            {t("nonJouee")}
          </span>
        )}
      </div>
      {c.chiffres.length > 0 && (
        <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-sm text-ink">
          {c.chiffres.map((x, i) => (
            <span key={i}>
              {x.libelle && <span className="text-ink-muted">{x.libelle} </span>}
              <b className="text-accent">{x.valeur}</b>
              {x.suite && <span> {x.suite}</span>}
            </span>
          ))}
        </div>
      )}
      {c.jets.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {c.jets.map((j) => (
            <MonsterRollButton key={j.libelle} label={j.libelle} formula={j.formule} />
          ))}
        </div>
      )}
      {c.jouee ? (
        <details className="text-xs text-ink-muted">
          <summary className="cursor-pointer select-none">{t("texteDeLaRegle")}</summary>
          <div className="mt-1 whitespace-pre-line text-sm text-ink-soft">{renderMarkdownBoldText(c.texte, c.cle)}</div>
        </details>
      ) : (
        <div className="whitespace-pre-line text-sm text-ink-soft">{renderMarkdownBoldText(c.texte, c.cle)}</div>
      )}
    </div>
  );
}

/**
 * V4-60 (esquisse E, choisie par l'auteur le 10 décembre) — la fiche de
 * créature standard : puces d'identité, chiffres, caractéristiques en tableau
 * soigné, une carte par trait et par action (groupées par moment, avec leur
 * usage en puce), actions légendaires en tableau soigné ; le tout dans l'habit
 * du bloc de stats du livre (`.parchemin`). Lecture seule : une fiche de
 * règle ne se saisit pas ici (l'éditeur unique viendra avec V4-63).
 */
export default function FicheCreature(props: {
  statBlock: StatBlockBlockData;
  traits?: TraitsBlockData;
  actions?: ActionsBlockData;
  legendaryActions?: LegendaryActionsBlockData;
}) {
  const t = useTranslations("regles.creature");
  const v = vueCreature(props);
  const colonnes = [{ key: "l", label: "" }, ...["FOR", "DEX", "CON", "INT", "SAG", "CHA"].map((k) => ({ key: k, label: k, align: "center" as const }))];
  return (
    <div className="parchemin flex flex-col gap-2 p-3.5 text-ink">
      <div className="flex flex-wrap gap-1.5">
        {v.puces.map((p) => (
          <span key={p.texte} className={p.or ? PUCE_OR : PUCE_NEUTRE}>
            {p.texte}
          </span>
        ))}
      </div>
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
        <span>
          {t("ca")} <b className="text-accent">{v.ca}</b>
        </span>
        <span>
          {t("pv")} <b className="text-accent">{v.pv.valeur}</b>
          {v.pv.des && <span className="text-ink-muted"> ({v.pv.des})</span>}
        </span>
        <span>
          {t("vitesse")} <b className="text-accent">{v.vitesse}</b>
        </span>
        <span>
          {t("maitrise")} <b className="text-accent">+{v.maitrise}</b>
        </span>
      </div>
      <ProgressionTable
        columns={colonnes}
        rows={v.caracteristiques.map((l) => [{ key: "l", value: l.libelle }, ...l.valeurs.map((x, i) => ({ key: colonnes[i + 1]!.key, value: x }))])}
        highlightRow={0}
      />
      {v.pucesSecondaires.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {v.pucesSecondaires.map((p) => (
            <span key={p} className={PUCE_NEUTRE}>
              {p}
            </span>
          ))}
        </div>
      )}
      {v.traits.length > 0 && (
        <section>
          <TitreSection>{t("traits")}</TitreSection>
          <div className="flex flex-col gap-2">
            {v.traits.map((c) => (
              <Carte key={c.cle} c={c} />
            ))}
          </div>
        </section>
      )}
      {v.groupes.map((g) => (
        <section key={g.cle}>
          <TitreSection>{t(g.cle)}</TitreSection>
          <div className="flex flex-col gap-2">
            {g.cartes.map((c) => (
              <Carte key={c.cle} c={c} />
            ))}
          </div>
        </section>
      ))}
      {v.legendaires && (
        <section>
          <TitreSection>
            {t("legendaires")}
            {v.legendaires.utilisations && ` · ${v.legendaires.utilisations}`}
          </TitreSection>
          <ProgressionTable
            columns={[
              { key: "a", label: t("colAction") },
              { key: "c", label: t("colCout"), align: "center" },
              { key: "e", label: t("colEffet") },
            ]}
            rows={v.legendaires.lignes.map((l) => [
              { key: "a", value: l.nom },
              { key: "c", value: l.cout },
              { key: "e", value: l.effet },
            ])}
          />
        </section>
      )}
    </div>
  );
}
