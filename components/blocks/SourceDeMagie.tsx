"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { sourceDeMagieALaFiche } from "@/lib/ui/sourceDeMagie";
import { posterActionFiche } from "@/lib/ui/ficheDesApi";
import { ErreurLancer } from "@/lib/ui/outilDes";

/**
 * V4-134 (esquisse 3A) — Source de magie dans l'onglet Magie : les emplacements par niveau, avec un
 * « → points » pour en convertir un (sans action), un emplacement créé marqué jusqu'au repos long, puis
 * les points de sorcellerie et la création d'un emplacement (action Bonus en combat). Une route
 * (`font-of-magic`) par geste, au clic seulement ; le serveur décide et répond par sa phrase.
 */
export default function SourceDeMagie(p: {
  entityId: string;
  campaignId: string | null;
  slots: Readonly<Record<number, number>>;
  depenses: Readonly<Record<string, number>>;
  pointsMax: number;
  pointsUtilises: number;
  niveauEnsorceleur: number;
  /** Relit la fiche après un geste (emplacements et points). */
  onApres: () => void;
}) {
  const t = useTranslations("creation.magie");
  const vue = sourceDeMagieALaFiche(p);
  const [niveauACreer, setNiveauACreer] = useState<number | null>(null);
  const [envoi, setEnvoi] = useState(false);
  const [message, setMessage] = useState<{ texte: string; erreur: boolean } | null>(null);
  const creable = vue.creations.filter((c) => c.possible);
  const choisi = creable.find((c) => c.niveau === niveauACreer) ?? creable[0] ?? null;

  async function jouer(mode: "convertir" | "creer", niveau: number) {
    setEnvoi(true);
    setMessage(null);
    try {
      const r = await posterActionFiche<{ fait: string }>(p.entityId, "font-of-magic", { campaignId: p.campaignId, mode, niveau }, t("sourceErreur"));
      setMessage({ texte: r.fait, erreur: false });
      p.onApres();
    } catch (e) {
      if (e instanceof ErreurLancer) setMessage({ texte: e.message, erreur: true });
      else {
        console.error("Source de magie non jouée", e);
        setMessage({ texte: t("sourceErreur"), erreur: true });
      }
    } finally {
      setEnvoi(false);
    }
  }

  return (
    <section aria-label={t("sourceTitre")} className="flex flex-col gap-2 rounded-md border border-edge bg-panel-sunken px-3 py-2">
      <h3 className="text-xs font-semibold uppercase tracking-wide text-ink-muted">{t("sourceTitre")}</h3>
      <ul className="flex flex-col gap-1">
        {vue.lignes.map((l) => (
          <li key={l.niveau} className="flex flex-wrap items-center gap-2 text-sm text-ink">
            <span className="w-16 shrink-0">{t("sourceNiveau", { n: l.niveau })}</span>
            <span aria-label={`${l.restants}/${l.total}`} className="tracking-widest text-accent">
              {"●".repeat(l.restants)}
              <span className="text-ink-muted">{"○".repeat(Math.max(0, l.total - l.restants))}</span>
            </span>
            {l.crees > 0 && <span className="text-xs italic text-ink-muted">{t("sourceCrees", { n: l.crees })}</span>}
            <button
              type="button"
              disabled={envoi || l.gain === 0}
              title={t("sourceConvertirAide", { n: l.niveau })}
              onClick={() => void jouer("convertir", l.niveau)}
              className="ml-auto rounded-full border border-edge px-2.5 py-0.5 text-xs text-ink transition-colors hover:border-accent hover:text-accent disabled:opacity-40 disabled:hover:border-edge disabled:hover:text-ink"
            >
              {t("sourceConvertir", { n: l.gain || l.niveau })}
            </button>
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap items-center gap-2 border-t border-edge pt-2 text-sm text-ink">
        <span>{t("sourcePoints")}</span>
        <b className="font-semibold text-accent">
          {vue.points.restants} / {vue.points.max}
        </b>
        {vue.creations.length > 0 && (
          <span className="ml-auto flex items-center gap-2">
            <select
              aria-label={t("sourceCreerAide")}
              value={choisi?.niveau ?? ""}
              disabled={envoi || creable.length === 0}
              onChange={(e) => setNiveauACreer(Number(e.target.value))}
              className="rounded-md border border-edge bg-panel px-2 py-0.5 text-xs text-ink"
            >
              {vue.creations.map((c) => (
                <option key={c.niveau} value={c.niveau} disabled={!c.possible}>
                  {t("sourceCreerOption", { n: c.niveau, cout: c.cout })}
                </option>
              ))}
            </select>
            <button
              type="button"
              disabled={envoi || choisi === null}
              title={t("sourceCreerAide")}
              onClick={() => choisi && void jouer("creer", choisi.niveau)}
              className="rounded-full border border-accent bg-accent px-3 py-0.5 text-xs font-semibold text-accent-ink transition-colors hover:bg-accent-hover disabled:opacity-50"
            >
              {t("sourceCreer")}
            </button>
          </span>
        )}
      </div>
      {message && (
        <p role={message.erreur ? "alert" : "status"} className={message.erreur ? "text-xs text-danger" : "text-xs text-ink-muted"}>
          {message.texte}
        </p>
      )}
    </section>
  );
}
