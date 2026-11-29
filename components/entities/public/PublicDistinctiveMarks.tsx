"use client";

import { useTranslations } from "next-intl";
import type { DistinctiveMarkLine } from "@/src/core/rules/concealedMarks";

/**
 * V3.2-103 — La liste des signes distinctifs d'une fiche (un tatouage, une
 * cicatrice), sous le texte qui les décrit. Les lignes arrivent déjà filtrées
 * par le serveur (`distinctiveMarks`, règle 5) : la personne qui joue voit
 * l'état, la difficulté et ce qui cache chaque signe de son personnage ;
 * d'un autre personnage, seulement ce qu'elle a découvert.
 */
export default function PublicDistinctiveMarks({ marks }: { marks: readonly DistinctiveMarkLine[] }) {
  const t = useTranslations("fiche.signes");
  if (marks.length === 0) return null;
  const etat = (m: DistinctiveMarkLine) => {
    if (m.state === "visible") return t("visible");
    if (m.state === "found") return m.under ? t("repereSous", { sous: m.under }) : t("repere");
    return m.under ? t("cacheSous", { sous: m.under }) : t("cache");
  };
  return (
    <section aria-label={t("titre")} className="mt-3 rounded-lg border border-edge bg-panel-raised px-3 py-2">
      <h4 className="text-xs font-semibold uppercase tracking-wider text-ink-muted">{t("titre")}</h4>
      <ul className="mt-1.5 flex flex-col gap-1 text-sm">
        {marks.map((m) => (
          <li key={m.id} className="flex flex-wrap items-baseline gap-x-2">
            <span className="text-ink">{m.text}</span>
            <span className={`text-xs ${m.state === "visible" ? "text-ink-muted" : "text-accent"}`}>
              {etat(m)}
              {m.dc !== undefined && <> · {t("dd", { dd: m.dc })}</>}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
