"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { gestePageDesNoms, lirePageDesNoms } from "@/lib/ui/activationApi";
import { ErreurLancer } from "@/lib/ui/outilDes";
import { candidatsLibres, peutInscrire, type EtatPageDesNoms } from "@/lib/ui/pacteDeLaChaine";

const CARTE = "flex flex-col gap-2 rounded-md border border-edge/60 bg-panel-raised px-2.5 py-2.5";
const BOUTON_PRINCIPAL =
  "min-h-11 shrink-0 rounded-full bg-accent px-4 py-2 text-sm font-medium text-accent-ink transition-colors hover:bg-accent-hover disabled:opacity-50";
const BOUTON_SECONDAIRE = "min-h-11 rounded-full border border-edge px-3 py-1 text-xs text-ink transition-colors hover:bg-panel-raised disabled:opacity-50";
const SELECT = "min-h-11 min-w-0 flex-1 rounded-md border border-edge bg-panel px-3 py-1 text-sm text-ink";

/**
 * V4-138 (esquisse 2A) — la carte « Page des noms » du Présent des sauveurs : les noms
 * inscrits (autant que le modificateur de Charisme), « Effacer » pour libérer une place,
 * « Inscrire » parmi les personnages du groupe et les alliés. La page se lit AU DÉPLIAGE
 * de la carte (jamais au montage) et se relit après chaque geste ; le serveur revérifie tout.
 */
export default function CartePageDesNoms(p: { entityId: string; campaignId: string }) {
  const t = useTranslations("fiche.activation.pageDesNoms");
  const [ouverte, setOuverte] = useState(false);
  const [etat, setEtat] = useState<EtatPageDesNoms | null>(null);
  const [choisi, setChoisi] = useState("");
  const [occupe, setOccupe] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);

  async function relire() {
    setEtat(await lirePageDesNoms(p.entityId, p.campaignId, t("erreur")));
  }

  async function executer(travail: () => Promise<void>) {
    setOccupe(true);
    setErreur(null);
    try {
      await travail();
    } catch (e) {
      if (e instanceof ErreurLancer) setErreur(e.message);
      else {
        console.error("Page des noms en échec", e);
        setErreur(t("erreur"));
      }
    } finally {
      setOccupe(false);
    }
  }

  function basculer() {
    const ouvrir = !ouverte;
    setOuverte(ouvrir);
    if (ouvrir && etat === null) void executer(relire);
  }

  function geste(geste: "inscrire" | "effacer", nameEntityId: string) {
    void executer(async () => {
      await gestePageDesNoms(p.entityId, { geste, campaignId: p.campaignId, nameEntityId }, t("erreur"));
      setChoisi("");
      await relire();
    });
  }

  const libres = etat ? candidatsLibres(etat) : [];

  return (
    <div className={CARTE} data-testid="carte-page-des-noms">
      <button type="button" aria-expanded={ouverte} onClick={basculer} className="flex min-h-11 w-full items-center gap-2 text-left">
        <span className="min-w-0 flex-1 break-words text-sm font-semibold text-ink">
          {etat ? t("titre", { n: etat.noms.length, places: etat.places }) : t("titreSimple")}
        </span>
        <span aria-hidden className="text-ink-muted">
          {ouverte ? "▾" : "▸"}
        </span>
      </button>

      {ouverte && etat && (
        <>
          {etat.noms.length === 0 ? (
            <p className="text-xs text-ink-muted">{t("vide")}</p>
          ) : (
            <ul className="flex flex-col gap-1.5">
              {etat.noms.map((n) => (
                <li key={n.id} className="flex items-center gap-2 rounded-xl border border-edge bg-panel-sunken px-2.5 py-1.5">
                  <span className="min-w-0 flex-1 break-words text-sm text-ink">{n.name}</span>
                  <button type="button" className={BOUTON_SECONDAIRE} disabled={occupe} onClick={() => geste("effacer", n.id)}>
                    {t("effacer")}
                  </button>
                </li>
              ))}
            </ul>
          )}

          <div className="flex flex-wrap items-center gap-2">
            <select aria-label={t("choisir")} value={choisi} onChange={(e) => setChoisi(e.target.value)} className={SELECT} disabled={!peutInscrire(etat)}>
              <option value="">{t("choisir")}</option>
              {libres.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            <button type="button" className={BOUTON_PRINCIPAL} disabled={occupe || choisi === "" || !peutInscrire(etat)} onClick={() => geste("inscrire", choisi)}>
              {t("inscrire")}
            </button>
          </div>

          <p className="text-xs text-ink-muted">{etat.disponible ? t("disponible") : t("utilise")}</p>
        </>
      )}
      {ouverte && etat === null && !erreur && <p className="text-xs text-ink-muted">{t("lecture")}</p>}
      {erreur && (
        <p role="alert" className="text-xs text-danger">
          {erreur}
        </p>
      )}
    </div>
  );
}
