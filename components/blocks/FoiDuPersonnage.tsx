"use client";

import { useCallback, useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import Dropdown from "@/components/shared/Dropdown";
import { proposerUnePhrase } from "@/components/solo/phraseProposee";
import type { GesteDeFoiDemande } from "@/lib/characterActions/schemas";
import { faireUnGesteDeFoi, lireLaFoiEnJeu } from "@/lib/ui/foiApi";
import type { ActeDeFoi } from "@/src/core/rules/foi";
import { ACTE_DE_FOI_FR, direLAvis, PHRASE_DE_FOI_FR } from "@/src/i18n/foiFr";
import type { FoiVue } from "@/src/server/services/foiEnJeu";
import DoctrineDeLaFoi from "./DoctrineDeLaFoi";
import NomDeRegle from "./NomDeRegle";

const BOUTON = "rounded-full border border-edge px-3 py-1 text-xs text-ink transition-colors hover:bg-panel-raised disabled:opacity-50";
const TITRE = "text-xs font-semibold text-ink-muted";

type Acte = FoiVue["actes"][number];

/** Une colonne du barème : chaque acte, ce qu'il vaut, et de quoi le déclarer (en solo) ou le noter (le MJ). */
function Actes({ titre, actes, bouton, geste, occupe }: { titre: string; actes: Acte[]; bouton: (a: Acte) => string | null; geste: (a: ActeDeFoi) => void; occupe: boolean }) {
  const t = useTranslations("foi");
  if (actes.length === 0) return null;
  return (
    <section className="flex flex-col gap-1">
      <h4 className={TITRE}>{titre}</h4>
      <ul className="flex flex-col">
        {actes.map((a) => {
          const dit = bouton(a);
          return (
            <li key={a.acte} className="flex min-h-8 items-center gap-2 border-t border-edge/60 py-1 text-sm first:border-t-0">
              <span className="min-w-0 flex-1 text-ink">
                {ACTE_DE_FOI_FR[a.acte].nom}
                {a.faitAujourdhui && <span className="ml-1.5 text-xs text-ink-muted">{t("compte")}</span>}
              </span>
              <span className={`mech shrink-0 text-xs ${a.avis.avis === "condamne" ? "text-danger" : "text-accent"}`}>{a.avis.avis === "condamne" && a.avis.grave ? t("toutPerdu") : direLAvis(a.avis)}</span>
              {dit && (
                <button type="button" className={BOUTON} disabled={occupe || (a.faitAujourdhui && a.avis.avis === "valorise")} aria-label={`${dit} : ${ACTE_DE_FOI_FR[a.acte].nom}`} onClick={() => geste(a.acte)}>
                  {dit}
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/**
 * V5-34 — la foi en jeu, troisième section de l'onglet Magie : la réserve de
 * Faveur (l'égaliseur des points de magie, dite de la même façon), le rite du
 * jour, ce que la foi honore et condamne, et les prières que ses dieux prêtent.
 * En solo, un geste s'écrit dans « Que fais-tu ? » ; à la table, il se note ici.
 *
 * Coût (docs/QUOTAS.md) : une lecture à l'ouverture, une quand la fiche change,
 * une après un geste ; aucun sondage.
 */
export default function FoiDuPersonnage({ worldSlug, entityId, campaignId, relireQuand, enSolo, apres }: { worldSlug: string; entityId: string; campaignId: string | null; relireQuand?: unknown; enSolo: boolean; /** Un geste a compté : la fiche se relit. */ apres: () => void }) {
  const t = useTranslations("foi");
  const [vu, setVu] = useState<FoiVue | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [faits, setFaits] = useState<string[]>([]);
  const [occupe, setOccupe] = useState(false);
  const [lieu, setLieu] = useState<"elsewhere" | "temple" | "sacred">("elsewhere");

  const relire = useCallback(async () => {
    try {
      setVu(await lireLaFoiEnJeu(entityId, campaignId, t("illisible")));
      setErreur(null);
    } catch (e) {
      console.error("Foi non lue", e);
      setErreur(e instanceof Error ? e.message : t("illisible"));
    }
  }, [entityId, campaignId, t]);
  useEffect(() => {
    // Différé : la lecture ne pose l'état qu'à son retour.
    const attente = setTimeout(() => void relire(), 0);
    return () => clearTimeout(attente);
  }, [relire, relireQuand]);

  async function faire(geste: GesteDeFoiDemande) {
    setOccupe(true);
    try {
      setFaits((await faireUnGesteDeFoi(entityId, campaignId, geste, t("echec"))).faits);
      setErreur(null);
      // La fiche relue relit aussi cette section (`relireQuand`).
      apres();
    } catch (e) {
      setErreur(e instanceof Error ? e.message : t("echec"));
    } finally {
      setOccupe(false);
    }
  }

  if (!vu) return <p className={`text-sm ${erreur ? "text-danger" : "text-ink-muted"}`}>{erreur ?? t("lecture")}</p>;
  if (!vu.foi) return <p className="text-sm text-ink-muted">{t("sansFoi")}</p>;

  const note = vu.mene && !enSolo;
  const { doctrine } = vu.foi;
  // Un même dieu peut régner sur plusieurs choses : son nom n'est dit qu'une fois.
  const dieux = [...doctrine.dieux.reduce((m, d) => m.set(d.nom, [...(m.get(d.nom) ?? []), d.domaine]), new Map<string, string[]>())];
  const sansReponse = vu.honni ? t("honni") : vu.repond ? null : vu.dieux === "silent" ? t("muets") : t("voie");
  const geste = (acte: ActeDeFoi) => (enSolo ? proposerUnePhrase(PHRASE_DE_FOI_FR[acte] ?? "") : void faire({ kind: "act", act: acte }));
  const bouton = (a: Acte) => (!vu.commencee ? null : enSolo ? (a.declare && a.avis.avis === "valorise" ? t("faire") : null) : note ? t("noter") : null);
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h3 className="text-sm font-semibold text-ink">{vu.foi.nom}</h3>
          <span className="mech text-xs text-ink">{t("ferveur", { nom: vu.competence.nom, niveau: vu.competence.niveau })}</span>
        </div>
        <p className="text-xs text-ink-muted">{[doctrine.forme, ...dieux.map(([nom, regne]) => `${nom} (${regne.join(", ")})`)].join(" · ")}</p>
      </div>

      {sansReponse ? (
        <p className="text-xs text-ink-muted">{sansReponse}</p>
      ) : (
        <div className="flex flex-col gap-1">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs text-ink">{t("faveur", { reste: vu.faveur, max: vu.max })}</span>
            {note && vu.commencee && (
              <span className="flex gap-1">
                <button type="button" className={BOUTON} disabled={occupe || vu.faveur === 0} aria-label={t("retirer")} onClick={() => void faire({ kind: "grant", points: -1 })}>
                  −
                </button>
                <button type="button" className={BOUTON} disabled={occupe || vu.faveur >= vu.max} aria-label={t("accorder")} onClick={() => void faire({ kind: "grant", points: 1 })}>
                  +
                </button>
              </span>
            )}
          </div>
          <div role="progressbar" aria-label={t("faveur", { reste: vu.faveur, max: vu.max })} aria-valuemin={0} aria-valuemax={vu.max} aria-valuenow={vu.faveur} className="h-1.5 overflow-hidden rounded-full bg-edge/60">
            <div className="h-full rounded-full bg-accent" style={{ width: `${vu.max > 0 ? Math.round((100 * vu.faveur) / vu.max) : 0}%` }} />
          </div>
          {vu.dieux === "distant" && <p className="text-xs text-ink-muted">{t("distants")}</p>}
        </div>
      )}

      <div className="flex flex-col gap-2">
        {!vu.commencee && <p className="text-xs text-ink-muted">{t("premierRite")}</p>}
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className={BOUTON} disabled={occupe || vu.riteRendu} onClick={() => (enSolo ? proposerUnePhrase(PHRASE_DE_FOI_FR.rite) : void faire({ kind: "rite", ...(note ? { place: lieu } : {}) }))}>
            {vu.riteRendu ? t("riteRendu") : t("rite")}
          </button>
          {note && !vu.riteRendu && (
            <Dropdown
              value={lieu}
              options={[{ value: "elsewhere", label: t("ouAilleurs") }, { value: "temple", label: t("ouTemple") }, { value: "sacred", label: t("ouTerre") }]}
              onChange={(v) => setLieu(v as typeof lieu)}
              aria-label={t("ou")}
            />
          )}
        </div>
        {faits.map((f) => (
          <p key={f} role="status" className="text-xs text-accent">
            {f}
          </p>
        ))}
        {erreur && <p className="text-xs text-danger">{erreur}</p>}
      </div>

      <div className="grid grid-cols-[repeat(auto-fit,minmax(15rem,1fr))] gap-4">
        <Actes titre={t("valorise")} actes={vu.actes.filter((a) => a.avis.avis === "valorise")} bouton={bouton} geste={geste} occupe={occupe} />
        <Actes titre={t("condamne")} actes={vu.actes.filter((a) => a.avis.avis === "condamne")} bouton={bouton} geste={geste} occupe={occupe} />
      </div>

      <details className="text-sm">
        <summary className="cursor-pointer text-xs font-semibold text-ink-muted">{t("doctrine")}</summary>
        <div className="mt-2">
          <DoctrineDeLaFoi doctrine={doctrine} />
        </div>
      </details>

      {vu.prieres.length > 0 && (
        <section className="flex flex-col gap-1">
          <h4 className={TITRE}>{t("prieres")}</h4>
          <p className="text-xs text-ink-muted">{t("prieresAide")}</p>
          <ul className="flex flex-col">
            {vu.prieres.map((p) => (
              <li key={p.cle} className={`flex items-baseline gap-2 border-t border-edge/60 py-1 first:border-t-0 ${p.horsDePortee ? "opacity-60" : ""}`}>
                <NomDeRegle worldSlug={worldSlug} ruleKey={p.cle} className="min-w-0 flex-1 truncate text-sm">
                  {p.nom}
                </NomDeRegle>
                <span className="mech shrink-0 text-xs text-ink">{p.horsDePortee ? t("horsDePortee") : t("points", { n: p.points })}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
