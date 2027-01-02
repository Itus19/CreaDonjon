"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useFormatter, useTranslations } from "next-intl";

/** « 2027-01-02T10-20-30-123Z_table_12 » : la date, le côté et le tour de la version remplacée (`registreDeSynchro.ts`). */
function lireLeNom(nom: string) {
  const [date = "", cote, tour = "0"] = nom.split("_");
  return { date: new Date(date.replace(/T(\d\d)-(\d\d)-(\d\d)-(\d{3}Z)$/, "T$1:$2:$3.$4")), cote: cote === "table" ? ("table" as const) : ("machine" as const), tour: Number(tour) };
}

/** V5-5 — sur la machine, les trois dernières versions remplacées d'une partie ; chacune se reprend comme partie à part. Lues à l'ouverture de l'onglet. */
export default function VersionsGardees({ campaignId }: { campaignId: string }) {
  const t = useTranslations("synchro");
  const format = useFormatter();
  const router = useRouter();
  const [versions, setVersions] = useState<string[]>([]);
  const [occupe, setOccupe] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);

  useEffect(() => {
    let la = true;
    fetch(`/api/poste/versions?partie=${campaignId}`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((corps: { versions: string[] }) => la && setVersions(corps.versions))
      .catch((e) => {
        console.error("Versions gardées non lues", e);
        if (la) setErreur(t("echecLecture"));
      });
    return () => {
      la = false;
    };
  }, [campaignId, t]);

  async function reprendre(version: string) {
    setOccupe(true);
    setErreur(null);
    try {
      const r = await fetch("/api/poste/versions", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ partie: campaignId, version }) });
      const corps = (await r.json()) as { worldSlug?: string; error?: string };
      if (!r.ok || !corps.worldSlug) return setErreur(corps.error ?? t("echecReprise"));
      // La partie reprise s'ouvre : on voit ce qu'on a repris, et l'accueil la listera au retour.
      router.push(`/m/${corps.worldSlug}/joueur/solo`);
    } catch (e) {
      console.error("Reprise d'une version gardée", e);
      setErreur(t("echecReprise"));
    } finally {
      setOccupe(false);
    }
  }

  if (versions.length === 0 && !erreur) return null;
  return (
    <section className="flex flex-col gap-2 border-b border-edge pb-4">
      <h3 className="text-sm font-semibold text-ink">{t("versionsTitre")}</h3>
      <p className="text-sm text-ink-muted">{t("versionsNote")}</p>
      <ul className="flex flex-col gap-1.5">
        {versions.map((nom) => {
          const v = lireLeNom(nom);
          return (
            <li key={nom} className="flex flex-wrap items-center justify-between gap-2 text-sm text-ink">
              {t("version", { cote: t(v.cote), tour: v.tour, date: format.dateTime(v.date, { dateStyle: "medium", timeStyle: "short" }) })}
              <button type="button" disabled={occupe} onClick={() => void reprendre(nom)} className="text-xs text-accent transition-colors hover:text-accent-hover disabled:opacity-50">
                {t("reprendreAPart")}
              </button>
            </li>
          );
        })}
      </ul>
      {erreur && (
        <p role="alert" className="text-sm text-danger">
          {erreur}
        </p>
      )}
    </section>
  );
}
