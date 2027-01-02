"use client";

import { createContext, useContext, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import ProgressionTable from "@/components/rules/layouts/ProgressionTable";
import LienRegle from "@/components/rules/LienRegle";
import type { Cellule, VueDeFiche } from "@/src/i18n/fichesSansClasseFr";

/** Les noms des fiches citées, posés par la page : le rendu d'un bloc les lit sans les recevoir de proche en proche. */
const NomsCites = createContext<Readonly<Record<string, string>>>({});
export const FournirNomsCites = NomsCites.Provider;

/** Une fiche citée par sa clé, en lien. Sans fiche dans ces règles, rien à ouvrir : un nom seul. */
export function Citees({ cles, worldSlug }: { cles: readonly string[]; worldSlug: string }) {
  const noms = useContext(NomsCites);
  return cles.map((cle, i) => (
    <span key={cle}>
      {i > 0 && ", "}
      {noms[cle] ? (
        <LienRegle worldSlug={worldSlug} ruleKey={cle} style={{ color: "var(--link-rule)" }}>
          {noms[cle]}
        </LienRegle>
      ) : (
        cle
      )}
    </span>
  ));
}

/**
 * V5-49 — une compétence, un don, une origine ou un gabarit de créature sur la
 * page de règle : puces d'identité et tableaux soignés (la forme que l'auteur a
 * prise pour les sorts, les espèces et les objets). Ce qu'on y lit vient de
 * `src/i18n/fichesSansClasseFr.ts` ; une longue liste reste repliée.
 */
export default function FicheSansClasse({ vue, worldSlug }: { vue: VueDeFiche; worldSlug: string }) {
  const t = useTranslations("regles");
  const dire = (c: Cellule): ReactNode => (typeof c === "string" ? c : <Citees cles={c.cles} worldSlug={worldSlug} />);
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap gap-1.5">
        {vue.puces.map((p, i) => (
          <span key={p} className={`rounded-full border px-2 py-0.5 text-xs ${i === 0 ? "border-accent/60 text-accent" : "border-edge text-ink-soft"}`}>
            {p}
          </span>
        ))}
      </div>
      {vue.tableaux.map((tab) => {
        const table = (
          <>
            <ProgressionTable
              columns={tab.colonnes.map((label, i) => ({ key: `${i}`, label }))}
              rows={tab.lignes.map((l) => l.map((c, i) => ({ key: `${i}`, value: dire(c) })))}
            />
            {tab.note && <p className="mt-1 text-xs text-ink-muted">{tab.note}</p>}
          </>
        );
        const titre = "text-xs font-semibold uppercase tracking-wider text-ink-muted";
        return tab.repliee ? (
          <details key={tab.titre}>
            <summary className={`${titre} cursor-pointer`}>{t("listeRepliee", { titre: tab.titre, n: tab.lignes.length > 1 ? tab.lignes.length : nombreCite(tab.lignes[0]) })}</summary>
            <div className="mt-1">{table}</div>
          </details>
        ) : (
          <section key={tab.titre}>
            <h4 className={`mb-1 ${titre}`}>{tab.titre}</h4>
            {table}
          </section>
        );
      })}
    </div>
  );
}

const nombreCite = (ligne: readonly Cellule[] | undefined): number => (ligne ?? []).reduce((n, c) => n + (typeof c === "string" ? 0 : c.cles.length), 0);
