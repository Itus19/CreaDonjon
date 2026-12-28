"use client";

import { useLocale, useTranslations } from "next-intl";
import type { VersionPubliee } from "@/src/core/poste/versionPubliee";

/** V4-7 — télécharger l'app à installer. Le portail n'héberge rien : le lien mène au fichier publié sur GitHub. */
export default function AppInstalleeSection({ version }: { version: VersionPubliee }) {
  const t = useTranslations("compte");
  const locale = useLocale();
  // Le fuseau est fixé : le serveur et le navigateur écrivent la même date.
  const date = new Date(version.publieeLe).toLocaleDateString(locale, { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Paris" });
  return (
    <>
      <p className="text-sm text-ink-soft">{t("appIntro")}</p>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <a href={version.adresse} className="rounded-full bg-accent px-4 py-2 text-sm font-medium text-accent-ink no-underline transition-colors hover:bg-accent-hover motion-reduce:transition-none">
          {t("appTelecharger")}
        </a>
        <span className="text-xs text-ink-muted">{t("appVersion", { version: version.version, date, taille: Math.round(version.octets / 1e6) })}</span>
      </div>
      <p className="text-xs text-ink-muted">{t("appAvertissement")}</p>
    </>
  );
}
