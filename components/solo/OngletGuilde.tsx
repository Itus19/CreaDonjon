"use client";

import { useTranslations } from "next-intl";
import { proposerUnePhrase } from "@/components/solo/phraseProposee";
import type { PhraseDeGuilde, VueDeLaGuilde } from "@/src/i18n/guildeFr";

const CARTE = "flex flex-col gap-2 rounded-xl border border-edge bg-panel p-3 text-sm text-ink-soft";
const TITRE = "text-sm font-semibold text-ink";
const PASTILLE = "shrink-0 whitespace-nowrap rounded-full border border-edge bg-panel-sunken px-2 py-0.5 text-xs font-semibold text-ink";
const BOUTON = "rounded-full border border-edge px-3 py-1 text-xs text-ink transition-colors hover:bg-panel-raised disabled:opacity-50";

/**
 * V4-355 — L'onglet « Guilde » du volet « Ta réputation » : la plaque, les
 * quêtes prises, la compagnie, puis les gestes. Tout arrive déjà en mots. Un
 * bouton écrit sa phrase dans « Que fais-tu ? » : aucune règle n'est refaite ici.
 * Une partie vide ne s'affiche pas.
 */
export default function OngletGuilde({ guilde }: { guilde: VueDeLaGuilde }) {
  const t = useTranslations("solo.guilde");
  const { plaque, ici, quetes, compagnie, gestes } = guilde;
  const bouton = (g: PhraseDeGuilde) => (
    <button key={g.cle} type="button" onClick={() => proposerUnePhrase(g.phrase)} className={BOUTON}>
      {t(`gestes.${g.cle}`)}
    </button>
  );
  if (!plaque && !ici && quetes.length === 0 && !compagnie && gestes.length === 0) return <p className="text-sm text-ink-muted">{t("vide")}</p>;

  return (
    <div className="flex flex-col gap-4">
      {ici && <p className="text-sm text-ink-muted">{ici}</p>}
      {plaque && (
        <section className={CARTE} aria-label={t("plaque.titre")}>
          <h3 className={TITRE}>{t("plaque.titre")}</h3>
          <div className="flex items-center gap-2">
            <span className={PASTILLE}>{t("rang", { rang: plaque.rang })}</span>
            <span className="text-ink">{plaque.maison}</span>
          </div>
          {plaque.seuil !== null && plaque.suivant !== null && (
            <div className="flex flex-col gap-1">
              <div
                role="progressbar"
                aria-label={t("plaque.progression", { suivant: plaque.suivant })}
                aria-valuemin={0}
                aria-valuemax={plaque.seuil}
                aria-valuenow={Math.min(plaque.points, plaque.seuil)}
                className="h-1.5 overflow-hidden rounded-full border border-edge bg-panel-sunken"
              >
                <div className="h-full bg-accent" style={{ width: `${plaque.seuil > 0 ? Math.min(100, (plaque.points / plaque.seuil) * 100) : 100}%` }} />
              </div>
              <span className="text-xs tabular-nums text-ink-muted">{t("plaque.vers", { points: plaque.points, seuil: plaque.seuil, suivant: plaque.suivant })}</span>
            </div>
          )}
          {plaque.note && <p className="text-ink">{plaque.note}</p>}
          {plaque.ouvre.length > 0 && (
            <div className="flex flex-col gap-1">
              <span className="text-xs text-ink-muted">{t("plaque.ouvre")}</span>
              <ul className="list-disc pl-4">
                {plaque.ouvre.map((o) => (
                  <li key={o}>{o}</li>
                ))}
              </ul>
            </div>
          )}
        </section>
      )}
      {quetes.length > 0 && (
        <section className={CARTE} aria-label={t("quetes")}>
          <h3 className={TITRE}>{t("quetes")}</h3>
          <ul className="flex flex-col gap-2">
            {quetes.map((q, i) => (
              <li key={i} className="flex items-start gap-2">
                <span className={PASTILLE}>{q.rang}</span>
                <span className="flex flex-col">
                  <span className="text-ink">{q.titre}</span>
                  <span className="text-xs text-ink-muted">{q.reste}</span>
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
      {compagnie && (
        <section className={CARTE} aria-label={t("compagnie.aria", { nom: compagnie.nom })}>
          <h3 className={TITRE}>{compagnie.nom}</h3>
          <p>{compagnie.meneur ?? t("compagnie.tuMenes")}</p>
          <p>{compagnie.partage}</p>
          <p>{compagnie.caisse}</p>
          <p>{compagnie.cotisation}</p>
          {compagnie.membres.length > 0 && (
            <ul className="flex flex-col gap-3 border-t border-edge pt-2">
              {compagnie.membres.map((m, i) => (
                <li key={i} className="flex flex-col gap-1">
                  <span className="flex items-center gap-2">
                    <span className={PASTILLE}>{m.rang}</span>
                    <span className="font-semibold text-ink">{m.nom}</span>
                  </span>
                  <span>{m.humeur}</span>
                  {m.place && <span className="text-xs text-ink-muted">{m.place}</span>}
                  {m.geste && <span>{bouton(m.geste)}</span>}
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
      {gestes.length > 0 && <div className="flex flex-wrap gap-2">{gestes.map(bouton)}</div>}
    </div>
  );
}
