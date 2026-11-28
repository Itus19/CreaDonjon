"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { Histogramme, Titres } from "@/components/shell/StatsJoueur";
import { formatCpFr } from "@/src/i18n/fr";
import type { FinDePartie } from "@/src/server/services/soloFin";

type Mort = Extract<FinDePartie, { status: "mort" }>;

/**
 * ADR 0124, étape 1 — L'écran de fin d'une partie solo, quand le personnage
 * est mort. Il recouvre la partie : la mort en titre, l'épilogue (écrit une
 * fois par l'IA, puis relu du journal), la chronique tirée du journal, la
 * vie en chiffres (le volet « Tes dés et tes titres » de l'accueil, limité à
 * ce personnage), et la suite : revenir avant le coup fatal (l'annulation
 * du dernier tour), continuer dans ce monde (étape 2, pas encore), quitter.
 *
 * Coût (docs/QUOTAS.md) : une lecture à l'ouverture, un appel d'épilogue la
 * première fois seulement ; aucun sondage.
 */
export default function EcranDeFin({ campaignId, onRevenu }: { campaignId: string; onRevenu: () => void }) {
  const t = useTranslations("solo.fin");
  const locale = useLocale();
  const [fin, setFin] = useState<Mort | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [epilogue, setEpilogue] = useState<{ etat: "attente" | "ok" | "absent"; texte: string }>({ etat: "attente", texte: "" });
  const [confirmer, setConfirmer] = useState(false);
  const [occupe, setOccupe] = useState(false);
  const titreRef = useRef<HTMLHeadingElement>(null);
  const dansLeNavigateur = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false
  );

  const demanderEpilogue = useCallback(async () => {
    setEpilogue({ etat: "attente", texte: "" });
    try {
      const res = await fetch(`/api/campaigns/${campaignId}/solo/fin/epilogue`, { method: "POST" });
      const corps = (await res.json().catch(() => null)) as { epilogue?: string; error?: string } | null;
      if (res.ok && corps?.epilogue) setEpilogue({ etat: "ok", texte: corps.epilogue });
      else setEpilogue({ etat: "absent", texte: corps?.error ?? "" });
    } catch (e) {
      console.error("Épilogue non obtenu", e);
      setEpilogue({ etat: "absent", texte: "" });
    }
  }, [campaignId]);

  useEffect(() => {
    let vivant = true;
    fetch(`/api/campaigns/${campaignId}/solo/fin`)
      .then(async (res) => {
        if (!res.ok) throw new Error(String(res.status));
        const corps = (await res.json()) as FinDePartie;
        if (!vivant) return;
        if (corps.status !== "mort") return onRevenu();
        setFin(corps);
        if (corps.epilogue) setEpilogue({ etat: "ok", texte: corps.epilogue });
        else void demanderEpilogue();
      })
      .catch((e) => {
        console.error("Écran de fin non chargé", e);
        if (vivant) setErreur(t("erreur"));
      });
    return () => {
      vivant = false;
    };
  }, [campaignId, demanderEpilogue, onRevenu, t]);

  useEffect(() => {
    if (fin) titreRef.current?.focus();
  }, [fin]);

  async function revenir() {
    setOccupe(true);
    setErreur(null);
    try {
      const res = await fetch(`/api/campaigns/${campaignId}/solo/annuler-tour`, { method: "POST" });
      if (!res.ok) {
        const corps = (await res.json().catch(() => null)) as { error?: string } | null;
        setErreur(corps?.error ?? t("erreurRevenir"));
        return;
      }
      onRevenu();
    } catch (e) {
      console.error("Retour avant le coup fatal en échec", e);
      setErreur(t("erreurRevenir"));
    } finally {
      setOccupe(false);
      setConfirmer(false);
    }
  }

  // Rendu dans `body` : l'écran couvre tout, rail compris (qui vit dans son propre empilement). Au-dessus du rail
  // et de sa poignée (z-[90]), sous l'outil de dés (z-[95]) et la palette de commandes (z-[100]).
  // Rien au rendu serveur, le portail une fois dans le navigateur : sans quoi l'hydratation ne correspond pas.
  if (!dansLeNavigateur) return null;
  return createPortal(
    <div role="dialog" aria-modal="true" aria-labelledby="fin-titre" className="fixed inset-0 z-[92] overflow-y-auto bg-bg text-ink">
      {!fin ? (
        <p role={erreur ? "alert" : "status"} className="p-8 text-sm text-ink-soft">
          {erreur ?? t("chargement")}
        </p>
      ) : (
        <div className="mx-auto flex max-w-[1280px] flex-col gap-8 px-4 py-8 md:px-14 md:py-10">
          <div className="grid gap-8 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
            <section aria-labelledby="fin-titre" className="flex flex-col gap-4">
              <p className="text-xs uppercase tracking-[0.14em] text-danger">{t("etiquette")}</p>
              <h1 id="fin-titre" ref={titreRef} tabIndex={-1} className="font-display text-4xl font-semibold leading-tight focus:outline-none focus-visible:outline-none md:text-[44px]">
                {t("titre", { nom: fin.nom })}
              </h1>
              {fin.cause && <p className="text-[15px] text-ink-soft">{fin.cause}</p>}
              <article aria-labelledby="fin-epilogue" className="flex flex-col gap-3 rounded-lg border border-edge bg-panel p-6">
                <h2 id="fin-epilogue" className="text-sm font-medium text-ink-soft">
                  {t("epilogue")}
                </h2>
                {epilogue.etat === "attente" && (
                  <p role="status" className="text-sm text-ink-muted">
                    {t("epilogueEnCours")}
                  </p>
                )}
                {epilogue.etat === "ok" &&
                  epilogue.texte.split(/\n\s*\n/).map((p, i) => (
                    <p key={i} className="text-base leading-relaxed">
                      {p}
                    </p>
                  ))}
                {epilogue.etat === "absent" && (
                  <div className="flex flex-wrap items-center gap-3">
                    <p className="text-sm text-ink-muted">{t("epilogueAbsent", { raison: epilogue.texte })}</p>
                    <button type="button" onClick={() => void demanderEpilogue()} className="min-h-11 rounded-full border border-edge px-3 text-sm hover:bg-panel-raised">
                      {t("epilogueReessayer")}
                    </button>
                  </div>
                )}
              </article>
            </section>

            <aside aria-labelledby="fin-chronique" className="flex flex-col gap-4">
              <h2 id="fin-chronique" className="font-display text-xl font-semibold">
                {t("chronique")}
              </h2>
              <dl className="grid grid-cols-3 gap-2">
                <Case nom={t("jours")} valeur={fin.jours ?? "–"} />
                <Case nom={t("lieux")} valeur={fin.lieux} />
                <Case nom={t("personnes")} valeur={fin.personnes} />
              </dl>
              {fin.moments.length === 0 ? (
                <p className="text-sm text-ink-muted">{t("aucunMoment")}</p>
              ) : (
                <ol className="ml-1.5 flex max-h-[420px] flex-col overflow-y-auto border-l-2 border-edge">
                  {fin.moments.map((m, i) => (
                    <li key={i} className="pb-3 pl-4 text-sm text-ink-soft last:pb-0 last:text-ink">
                      {m.jour !== null && <span className="block text-xs text-ink-muted">{t("jour", { jour: m.jour })}</span>}
                      {m.texte}
                    </li>
                  ))}
                </ol>
              )}
              <div className="mt-auto flex flex-col gap-2">
                <h2 className="text-sm font-medium text-ink-soft">{t("etMaintenant")}</h2>
                {confirmer ? (
                  <div className="flex flex-wrap items-center gap-2 rounded-lg border border-edge bg-panel p-3">
                    <span className="text-sm">{t("revenirQuestion")}</span>
                    <button type="button" disabled={occupe} onClick={() => void revenir()} className="min-h-11 rounded-full bg-accent px-4 text-sm font-medium text-accent-ink hover:bg-accent-hover disabled:opacity-50">
                      {t("revenirConfirmer")}
                    </button>
                    <button type="button" disabled={occupe} onClick={() => setConfirmer(false)} className="min-h-11 rounded-full border border-edge px-4 text-sm hover:bg-panel-raised disabled:opacity-50">
                      {t("garder")}
                    </button>
                  </div>
                ) : (
                  <button type="button" onClick={() => setConfirmer(true)} className="min-h-12 rounded-md border border-edge bg-panel px-4 text-left text-[15px] hover:bg-panel-raised">
                    {t("revenir")}
                  </button>
                )}
                <button type="button" disabled aria-describedby="fin-bientot" className="min-h-12 rounded-md bg-accent px-4 text-left text-[15px] font-medium text-accent-ink opacity-50">
                  {t("continuer")}
                </button>
                <p id="fin-bientot" className="text-xs text-ink-muted">
                  {t("continuerBientot")}
                </p>
                <Link href="/" className="flex min-h-11 items-center px-4 text-sm text-ink-soft hover:text-ink">
                  {t("quitter")}
                </Link>
                {erreur && (
                  <p role="alert" className="text-sm text-danger">
                    {erreur}
                  </p>
                )}
              </div>
            </aside>
          </div>

          <section aria-labelledby="fin-chiffres" className="flex flex-col gap-3">
            <h2 id="fin-chiffres" className="text-xs uppercase tracking-[0.14em] text-ink-soft">
              {t("chiffres")}
            </h2>
            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-[minmax(0,1.6fr)_repeat(3,minmax(0,1fr))]">
              <Histogramme compteurs={fin.chiffres.histogramme.counts} total={fin.chiffres.histogramme.total} moyenne={fin.chiffres.moyenne} locale={locale} />
              <Chiffre nom={t("gagne")} valeur={formatCpFr(fin.chiffres.gagneCp)} detail={t("depense", { montant: formatCpFr(fin.chiffres.depenseCp) })} />
              <Chiffre nom={t("combats")} valeur={`${fin.chiffres.combatsGagnes} / ${fin.chiffres.combatsLivres}`} detail={t("combatsDetail")} />
              <Chiffre nom={t("decouvertes")} valeur={String(fin.chiffres.decouvertes)} detail={t("decouvertesDetail")} />
              <div className="md:col-span-2 xl:col-span-4">
                <Titres titres={fin.chiffres.titres} />
              </div>
            </div>
          </section>
        </div>
      )}
    </div>,
    document.body
  );
}

function Case({ nom, valeur }: { nom: string; valeur: number | string }) {
  return (
    <div className="rounded-md border border-edge bg-panel px-3 py-2">
      <dt className="text-xs text-ink-soft">{nom}</dt>
      <dd className="mt-1 font-display text-xl">{valeur}</dd>
    </div>
  );
}

function Chiffre({ nom, valeur, detail }: { nom: string; valeur: string; detail: string }) {
  return (
    <div className="flex min-h-[110px] flex-col justify-between rounded-lg border border-edge bg-panel p-3">
      <span className="text-xs text-ink-soft">{nom}</span>
      <span className="font-display text-2xl">{valeur}</span>
      <span className="text-xs text-ink-muted">{detail}</span>
    </div>
  );
}
