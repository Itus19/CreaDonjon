"use client";

import { useCallback, useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import Dropdown from "@/components/shared/Dropdown";
import { proposerUnePhrase } from "@/components/solo/phraseProposee";
import type { GesteDePacteDemande } from "@/lib/characterActions/schemas";
import { faireUnGesteDePacte, lireLePacte } from "@/lib/ui/pacteApi";
import { GENRES_DE_PUISSANCE, PUISSANCES, type GenreDePuissance } from "@/src/core/worldgen/puissances";
import { direLaDette, PHRASE_DE_PACTE_FR } from "@/src/i18n/pacteFr";
import type { PacteVu, PuissanceEnVue } from "@/src/server/services/pacteEnJeu";
import NomDeRegle from "./NomDeRegle";

const BOUTON = "rounded-full border border-edge px-3 py-1 text-xs text-ink transition-colors hover:bg-panel-raised disabled:opacity-50";
const CHAMP = "w-full rounded-md border border-edge bg-panel px-2.5 py-1.5 text-sm text-ink";
const TITRE = "text-xs font-semibold text-ink-muted";

/** Avec qui signer. En solo, la puissance qui tient ces terres ; à la table, le MJ en choisit une, ou en nomme une. */
function Signer({ vu, occupe, faire }: { vu: PacteVu; occupe: boolean; faire: (g: GesteDePacteDemande) => void }) {
  const t = useTranslations("pacte");
  const [nom, setNom] = useState("");
  const [genre, setGenre] = useState<GenreDePuissance>("dragon");
  const note = vu.mene && !vu.enSolo;
  const signer = (p: PuissanceEnVue) => (vu.enSolo ? proposerUnePhrase(PHRASE_DE_PACTE_FR.sceller(p.name)) : faire({ kind: "seal", power: { source: p.source } }));
  return (
    <section className="flex flex-col gap-2">
      <p className="text-xs text-ink-muted">{t("principe")}</p>
      {vu.puissances.length > 0 ? (
        <ul className="flex flex-col">
          {vu.puissances.map((p) => (
            <li key={p.source} className="flex min-h-9 items-center gap-2 border-t border-edge/60 py-1 text-sm first:border-t-0">
              <span className="min-w-0 flex-1 text-ink">
                {p.name}
                <span className="block text-xs text-ink-muted">{t("quiFait", { genre: p.genre, conduite: p.conduite })}</span>
              </span>
              <button type="button" className={BOUTON} disabled={occupe} aria-label={t("signerAvec", { nom: p.name })} onClick={() => signer(p)}>
                {t("signer")}
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-ink-muted">{vu.enSolo ? t("personneIci") : note ? t("aucuneAuMonde") : t("leMjDecide")}</p>
      )}
      {note && (
        <form
          className="flex flex-wrap items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (nom.trim()) faire({ kind: "seal", power: { name: nom.trim(), kind: genre } });
          }}
        >
          <input className={`${CHAMP} min-w-40 flex-1`} value={nom} maxLength={120} placeholder={t("nommer")} aria-label={t("nommer")} onChange={(e) => setNom(e.target.value)} />
          <Dropdown value={genre} options={GENRES_DE_PUISSANCE.map((g) => ({ value: g, label: PUISSANCES[g].nom }))} onChange={(v) => setGenre(v as GenreDePuissance)} aria-label={t("genre")} />
          <button type="submit" className={BOUTON} disabled={occupe || nom.trim() === ""}>
            {t("signer")}
          </button>
        </form>
      )}
    </section>
  );
}

/**
 * V5-35 — le pacte, quatrième section de l'onglet Magie, de la même forme que
 * la foi : le crédit (l'égaliseur), ce qui est dû, les sorts prêtés. En solo,
 * un geste s'écrit dans « Que fais-tu ? » ; à la table, il se fait ici.
 *
 * Coût (docs/QUOTAS.md) : une lecture à l'ouverture, une quand la fiche change,
 * une après un geste ; aucun sondage.
 */
export default function PacteDuPersonnage({ worldSlug, entityId, campaignId, relireQuand, apres }: { worldSlug: string; entityId: string; campaignId: string | null; relireQuand?: unknown; /** Un geste a compté : la fiche se relit. */ apres: () => void }) {
  const t = useTranslations("pacte");
  const [vu, setVu] = useState<PacteVu | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [faits, setFaits] = useState<string[]>([]);
  const [occupe, setOccupe] = useState(false);

  const relire = useCallback(async () => {
    try {
      setVu(await lireLePacte(entityId, campaignId, t("illisible")));
      setErreur(null);
    } catch (e) {
      console.error("Pacte non lu", e);
      setErreur(e instanceof Error ? e.message : t("illisible"));
    }
  }, [entityId, campaignId, t]);
  useEffect(() => {
    // Différé : la lecture ne pose l'état qu'à son retour.
    const attente = setTimeout(() => void relire(), 0);
    return () => clearTimeout(attente);
  }, [relire, relireQuand]);

  async function faire(geste: GesteDePacteDemande) {
    setOccupe(true);
    try {
      setFaits((await faireUnGesteDePacte(entityId, campaignId, geste, t("echec"))).faits);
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

  const { pacte } = vu;
  const actif = pacte !== null && pacte.rompu === null;
  const note = vu.mene && !vu.enSolo;
  const pleine = actif && pacte.credit >= vu.max;
  return (
    <div className="flex flex-col gap-4">
      {pacte && (
        <div className="flex flex-col gap-1">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h3 className="text-sm font-semibold text-ink">{pacte.puissance}</h3>
            <span className="mech text-xs text-ink">
              {vu.lien.nom} {vu.lien.niveau}
            </span>
          </div>
          <p className="text-xs text-ink-muted">{[pacte.genre, ...(pacte.services > 0 ? [t("services", { n: pacte.services })] : [])].join(" · ")}</p>
          {pacte.rompu && <p className="text-xs text-danger">{pacte.rompu === "gone" ? t("disparue") : t("rompu")}</p>}
        </div>
      )}

      {actif && (
        <>
          <div className="flex flex-col gap-1">
            <span className="text-xs text-ink">{t("credit", { reste: pacte.credit, max: vu.max })}</span>
            <div role="progressbar" aria-label={t("credit", { reste: pacte.credit, max: vu.max })} aria-valuemin={0} aria-valuemax={vu.max} aria-valuenow={pacte.credit} className="h-1.5 overflow-hidden rounded-full bg-edge/60">
              <div className="h-full rounded-full bg-accent" style={{ width: `${vu.max > 0 ? Math.min(100, Math.round((100 * pacte.credit) / vu.max)) : 0}%` }} />
            </div>
            <p className={`text-xs ${pacte.dette?.reclamee ? "text-danger" : "text-ink-muted"}`}>{!pacte.dette ? t("quitte") : t(pacte.dette.reclamee ? "reclamee" : "due", { dette: direLaDette(pacte.dette.poids) })}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" className={BOUTON} disabled={occupe || pleine || pacte.dette?.reclamee === true} onClick={() => (vu.enSolo ? proposerUnePhrase(PHRASE_DE_PACTE_FR.puiser(pacte.puissance)) : void faire({ kind: "more" }))}>
              {t("davantage")}
            </button>
            {note && pacte.dette && (
              <button type="button" className={BOUTON} disabled={occupe} onClick={() => void faire({ kind: "served" })}>
                {t("serviceRendu")}
              </button>
            )}
            {note && (
              <button type="button" className={BOUTON} disabled={occupe} onClick={() => void faire({ kind: "gone" })}>
                {t("plusLa")}
              </button>
            )}
            <button type="button" className={BOUTON} disabled={occupe} onClick={() => (vu.enSolo ? proposerUnePhrase(PHRASE_DE_PACTE_FR.rompre) : void faire({ kind: "break" }))}>
              {t("rompre")}
            </button>
          </div>
        </>
      )}

      {(faits.length > 0 || erreur) && (
        <div className="flex flex-col gap-1">
          {faits.map((f) => (
            <p key={f} role="status" className="text-xs text-accent">
              {f}
            </p>
          ))}
          {erreur && <p className="text-xs text-danger">{erreur}</p>}
        </div>
      )}

      {!actif && <Signer vu={vu} occupe={occupe} faire={(g) => void faire(g)} />}

      {vu.sorts.length > 0 && (
        <section className="flex flex-col gap-1">
          <h4 className={TITRE}>{t("sorts")}</h4>
          <p className="text-xs text-ink-muted">{t("sortsAide")}</p>
          <ul className="flex flex-col">
            {vu.sorts.map((s) => (
              <li key={s.cle} className={`flex items-baseline gap-2 border-t border-edge/60 py-1 first:border-t-0 ${s.horsDePortee ? "opacity-60" : ""}`}>
                <NomDeRegle worldSlug={worldSlug} ruleKey={s.cle} className="min-w-0 flex-1 truncate text-sm">
                  {s.nom}
                </NomDeRegle>
                <span className="mech shrink-0 text-xs text-ink">{s.horsDePortee ? t("horsDePortee") : t("points", { n: s.points })}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
