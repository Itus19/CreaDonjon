"use client";

import { useState } from "react";
import Link from "@/components/shared/Lien";
import { useLocale, useTranslations } from "next-intl";
import { delaiEcoule, formaterSeance, type MondeAccueil, type SeanceAVenir } from "@/lib/ui/accueil";
import type { DerniereVisite } from "@/lib/ui/recents";

type Role = "gm" | "player" | null;

interface MondeHaut extends MondeAccueil {
  name: string;
  slug: string;
  campaignName: string | null;
}

/**
 * Haut de l'accueil (V3.1-35) : les prochaines séances de tous les mondes, et
 * « Reprendre » sur la dernière fiche ouverte (mémorisée dans le navigateur,
 * ADR 0036 §4). Aucun appel réseau : la liste des mondes est déjà là.
 */
export default function AccueilHaut({
  seances,
  reprise,
  enCases = false,
}: {
  seances: SeanceAVenir<MondeHaut>[];
  /** La dernière fiche ouverte sur cet appareil, et son monde. */
  reprise: { visite: DerniereVisite; monde: MondeHaut } | null;
  enCases?: boolean;
}) {
  const t = useTranslations("accueil");
  const locale = useLocale();
  // L'heure est lue une fois, au montage : « il y a … » n'a pas besoin de tourner.
  const [maintenant] = useState(() => Date.now());

  function libelleRole(m: MondeHaut): string {
    const role: Role = m.myRole;
    return role === "player" ? t("roleJoueur") : m.mode === "solo" ? t("roleSolo") : t("roleMj");
  }

  function ilYa(quand: string): string {
    const d = delaiEcoule(quand, maintenant);
    if (d.unite === "minutes") return t("ilYaMinutes", { nombre: d.nombre });
    if (d.unite === "heures") return t("ilYaHeures", { nombre: d.nombre });
    if (d.unite === "jours") return t("ilYaJours", { nombre: d.nombre });
    return t("ilYaMaintenant");
  }

  // V4-249 : une case sans contenu n'existe pas, sa place revient aux autres.
  if (seances.length === 0 && !reprise) return null;
  const classeCase = `min-w-0 rounded-lg border border-edge bg-panel p-3 ${enCases ? "flex h-full min-h-0 flex-col justify-center overflow-hidden" : "flex-1"}`;

  const caseSeances =
    seances.length > 0 ? (
      <section className={classeCase} aria-label={t("seancesTitre")}>
        <h2 className="mb-1.5 truncate text-xs font-bold uppercase tracking-widest text-ink-muted">{t("seancesTitre")}</h2>
        <ul className={`zone-defilante flex flex-col gap-1 ${enCases ? "" : "max-h-32"}`}>
          {seances.map((s) => (
            <li key={s.monde.id} className="text-sm text-ink-muted">
              {/* AG-17 : la date dans la même police que le reste. */}
              <span className="text-ink">{formaterSeance(s.startsAt, locale)}</span>
              {" · "}
              <span className="text-ink">{s.monde.name}</span>
              {s.monde.campaignName && <> · {s.monde.campaignName}</>}
              {" · "}
              {libelleRole(s.monde)}
            </li>
          ))}
        </ul>
      </section>
    ) : null;

  const caseReprendre =
    reprise ? (
      <section className={classeCase} aria-label={t("reprendreTitre")}>
        <h2 className="mb-1.5 truncate text-xs font-bold uppercase tracking-widest text-ink-muted">{t("reprendreTitre")}</h2>
        <div className="flex items-center justify-between gap-3">
          <p className="min-w-0 truncate text-sm text-ink-muted">
            <span className="text-ink">{reprise.monde.name}</span>
            {" · "}
            {reprise.visite.titre}
            {" · "}
            {ilYa(reprise.visite.quand)}
          </p>
          <Link
            href={reprise.visite.href}
            className="shrink-0 rounded-full bg-accent px-4 py-1.5 text-sm font-medium text-accent-ink transition-colors hover:bg-accent-hover"
          >
            {t("reprendre")}
          </Link>
        </div>
      </section>
    ) : null;

  if (enCases) {
    return (
      <>
        {caseSeances}
        {caseReprendre}
      </>
    );
  }
  return (
    <div className="flex flex-col gap-3 md:flex-row md:items-start">
      {caseSeances}
      {caseReprendre}
    </div>
  );
}
