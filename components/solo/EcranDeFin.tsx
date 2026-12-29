"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { Histogramme } from "@/components/shell/StatsJoueur";
import { formatCpFr } from "@/src/i18n/fr";
import type { FinDePartie } from "@/src/server/services/soloFin";
import type { DureeDAbsence } from "@/src/core/rules/annees";

type Mort = Extract<FinDePartie, { status: "mort" }>;

/** La question de chaque confirmation en place. */
const QUESTION = { revenir: "revenirQuestion", nouveau: "nouveauQuestion", compagnon: "compagnonQuestion", heritier: "heritierQuestion", annees: "anneesQuestion" } as const;
/** V3.2-158 : les durées d'absence proposées (en mois, la liste fermée du serveur) et leur libellé. */
const DUREES = [
  [6, "duree6"],
  [12, "duree12"],
  [36, "duree36"],
  [120, "duree120"],
  [300, "duree300"],
] as const satisfies readonly (readonly [DureeDAbsence, string])[];
/** 2c : les trois liens d'un héritier à créer, et leur libellé. */
const LIENS_A_CREER = [
  ["enfant", "heritierCreerEnfant"],
  ["fratrie", "heritierCreerFratrie"],
  ["apprenti", "heritierCreerApprenti"],
] as const;
const LIEN_LIBELLE = { enfant: "lienEnfant", fratrie: "lienFratrie", apprenti: "lienApprenti" } as const;
const BOUTON_SECOND = "min-h-11 rounded-full border border-edge bg-panel-raised px-5 text-sm shadow-md hover:border-ink-muted disabled:opacity-50";
const BOUTON_CONFIRMER = "min-h-11 rounded-full bg-accent px-5 text-sm font-medium text-accent-ink shadow-md transition-colors hover:bg-accent-hover disabled:opacity-50";

/**
 * ADR 0124, étape 1 — L'écran de fin d'une partie solo, quand le personnage
 * est mort (maquette A3 choisie par l'auteur). Il recouvre la partie et tient
 * sur un écran sans défiler : la mort en titre et ses titres, l'épilogue
 * (écrit une fois par l'IA, puis relu du journal), quatre colonnes de
 * chiffres (Combat, Dés, Voyage, Bourse et trouvailles), et la rangée
 * « Et maintenant ? » : chaque suite dit ce qu'elle fait ; celles des étapes
 * 2 et 3 sont visibles mais éteintes.
 *
 * Coût (docs/QUOTAS.md) : une lecture à l'ouverture, un appel d'épilogue la
 * première fois seulement ; aucun sondage.
 */
export default function EcranDeFin({ campaignId, onRevenu }: { campaignId: string; onRevenu: () => void }) {
  const t = useTranslations("solo.fin");
  const locale = useLocale();
  const router = useRouter();
  const [fin, setFin] = useState<Mort | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [epilogue, setEpilogue] = useState<{ etat: "attente" | "ok" | "absent"; texte: string }>({ etat: "attente", texte: "" });
  // La suite qu'on confirme en place : revenir avant le coup fatal, ou laisser la main (ADR 0130).
  const [confirmer, setConfirmer] = useState<"revenir" | "nouveau" | "compagnon" | "heritier" | "annees" | null>(null);
  /** V3.2-158 : la durée choisie avant de dire qui reprend ; `null` tant qu'elle ne l'est pas. */
  const [mois, setMois] = useState<DureeDAbsence | null>(null);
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
      setConfirmer(null);
    }
  }

  /**
   * ADR 0130 — le défunt repose ; quelqu'un d'autre reprend dans le même monde : un nouveau personnage
   * (création puis ouverture), un compagnon présent (2b : création de sa fiche, puis retour dans la scène),
   * ou un héritier (2c : un parent du wiki ou une personne à créer, puis l'ouverture qui lui remet l'héritage).
   */
  async function laisserLaMain(
    qui: { mode: "nouveau" } | { mode: "compagnon"; entityId: string } | { mode: "heritier"; entityId: string } | { mode: "heritier"; lien: "enfant" | "fratrie" | "apprenti" },
    absence?: DureeDAbsence
  ) {
    setOccupe(true);
    setErreur(null);
    try {
      const res = await fetch(`/api/campaigns/${campaignId}/solo/releve`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(absence ? { ...qui, mois: absence } : qui) });
      const corps = (await res.json().catch(() => null)) as { suite?: string; error?: string } | null;
      if (!res.ok || !corps?.suite) {
        setErreur(corps?.error ?? t("erreurNouveau"));
        setOccupe(false);
        return;
      }
      // On reste « occupé » : la page change, rien ne doit plus se cliquer ici.
      router.push(corps.suite);
    } catch (e) {
      console.error("Relève en échec", e);
      setErreur(t("erreurNouveau"));
      setOccupe(false);
    }
    setConfirmer(null);
  }

  // Rendu dans `body` : l'écran couvre tout, rail compris (qui vit dans son propre empilement). Au-dessus du rail
  // et de sa poignée (z-[90]), sous l'outil de dés (z-[95]) et la palette de commandes (z-[100]).
  // Rien au rendu serveur, le portail une fois dans le navigateur : sans quoi l'hydratation ne correspond pas.
  if (!dansLeNavigateur) return null;
  const v = fin?.chiffres.vie;
  return createPortal(
    <div role="dialog" aria-modal="true" aria-labelledby="fin-titre" className="fixed inset-0 z-[92] overflow-y-auto bg-bg text-ink">
      {!fin || !v ? (
        <p role={erreur ? "alert" : "status"} className="p-8 text-sm text-ink-soft">
          {erreur ?? t("chargement")}
        </p>
      ) : (
        // Sur grand écran, tout tient dans la hauteur (choix de l'auteur) ; dans une fenêtre basse ou étroite, la page défile au lieu de couper les chiffres (V4-253).
        <div className="mx-auto flex max-w-[1440px] flex-col gap-3 px-4 py-5 md:px-9 grand-ecran:h-dvh">
          <header className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="text-xs uppercase tracking-[0.12em] text-danger">{t("etiquette")}</p>
              <h1 id="fin-titre" ref={titreRef} tabIndex={-1} style={{ outline: "none" }} className="font-display text-3xl font-semibold leading-tight md:text-[34px]">
                {t("titre", { nom: fin.nom })}
              </h1>
              {fin.cause && <p className="text-sm text-ink-soft">{fin.cause}</p>}
            </div>
            <ul aria-label={t("titres")} className="flex flex-wrap gap-2">
              {fin.chiffres.titres.flatMap((x) =>
                x.tier ? [
                  <li key={x.family} title={x.text ?? undefined} className="flex min-h-8 items-center gap-1.5 rounded-full border border-edge px-3 text-[13px]">
                    <span aria-hidden="true" className="text-accent">
                      ◆
                    </span>
                    {x.tier.name}
                  </li>,
                ] : []
              )}
            </ul>
          </header>

          <article aria-labelledby="fin-epilogue" className="flex shrink-0 flex-col gap-1.5 rounded-lg border border-edge bg-panel px-5 py-3">
            <h2 id="fin-epilogue" className="text-xs uppercase tracking-[0.12em] text-ink-soft">
              {t("epilogue")}
            </h2>
            {epilogue.etat === "attente" && (
              <p role="status" className="text-sm text-ink-muted">
                {t("epilogueEnCours")}
              </p>
            )}
            {epilogue.etat === "ok" && (
              // Trois colonnes de texte sur grand écran, une par paragraphe : l'épilogue tient sans défiler.
              <div className="gap-7 text-sm leading-[1.55] lg:columns-3">
                {epilogue.texte.split(/\n\s*\n/).map((p, i) => (
                  <p key={i} className="mb-2.5 break-inside-avoid-column">
                    {p}
                  </p>
                ))}
              </div>
            )}
            {epilogue.etat === "absent" && (
              <div className="flex flex-wrap items-center gap-3">
                <p className="text-sm text-ink-muted">{t("epilogueAbsent", { raison: epilogue.texte })}</p>
                <button type="button" onClick={() => void demanderEpilogue()} className="min-h-11 rounded-full border border-edge px-3 text-sm hover:bg-panel-raised">
                  {t("epilogueReessayer")}
                </button>
              </div>
            )}
          </article>

          <div className="grid gap-3 md:grid-cols-2 grand-ecran:min-h-0 grand-ecran:flex-1 xl:grid-cols-4">
            <Colonne titre={t("colCombat")} graphe={<Anneau gagnes={fin.chiffres.combatsGagnes} livres={fin.chiffres.combatsLivres} legende={t("combatsGagnes")} />}>
              <Ligne nom={t("armeFavorite")} valeur={v.armeFavorite?.nom ?? "–"} />
              <Ligne nom={t("coupsAuBut")} valeur={`${v.touches} / ${v.attaques}`} />
              <Ligne nom={t("plusGrosCoup")} valeur={v.plusGrosCoup ?? "–"} />
              <Ligne nom={t("critiques")} valeur={v.critiques} />
              <Ligne nom={t("degats")} valeur={v.degats} />
            </Colonne>
            <Colonne titre={t("colDes")} graphe={<Histogramme compteurs={fin.chiffres.histogramme.counts} total={fin.chiffres.histogramme.total} moyenne={fin.chiffres.moyenne} locale={locale} />}>
              <Ligne nom={t("competenceFavorite")} valeur={v.competenceFavorite?.nom ?? "–"} />
              <Ligne nom={t("testsReussis")} valeur={`${v.testsReussis} / ${v.tests}`} />
              <Ligne nom={t("series")} valeur={t("seriesValeur", { pire: v.pireSerie, meilleure: v.meilleureSerie })} />
              <Ligne nom={t("sortFavori")} valeur={v.sortFavori?.nom ?? "–"} />
              <Ligne nom={t("sortsLances")} valeur={v.sorts} />
            </Colonne>
            <Colonne titre={t("colVoyage")} graphe={<Trajet lieux={fin.lieux} aria={t("trajetAria", { lieux: fin.lieux.join(", ") })} />}>
              <Ligne nom={t("jours")} valeur={fin.jours ?? "–"} />
              <Ligne nom={t("nuits")} valeur={v.nuits} />
              <Ligne nom={t("repas")} valeur={v.repas} />
              <Ligne nom={t("lieux")} valeur={fin.lieux.length} />
              <Ligne nom={t("personnes")} valeur={fin.personnes} />
            </Colonne>
            <Colonne titre={t("colBourse")} graphe={<Bourse gagne={fin.chiffres.gagneCp} depense={fin.chiffres.depenseCp} libelles={{ gagne: t("gagne"), depense: t("depense") }} />}>
              <Ligne nom={t("fortune")} valeur={fin.chiffres.fortuneCp === null ? "–" : formatCpFr(fin.chiffres.fortuneCp)} />
              <Ligne nom={t("decouvertes")} valeur={fin.chiffres.decouvertes} />
              <Ligne nom={t("quetes")} valeur={t("quetesValeur", { reussies: v.quetes.reussies, echouees: v.quetes.echouees })} />
              <Ligne nom={t("tours")} valeur={v.tours} />
              <Ligne nom={t("retours")} valeur={v.retours} />
            </Colonne>
          </div>

          <section aria-labelledby="fin-suite" className="flex flex-col gap-2">
            <h2 id="fin-suite" className="text-xs uppercase tracking-[0.12em] text-ink-soft">
              {t("etMaintenant")}
            </h2>
            {confirmer ? (
              <div className="flex min-h-[68px] flex-wrap items-center gap-3 rounded-lg border border-accent bg-panel px-4 py-3">
                <span className="text-[15px]">{confirmer === "annees" && mois ? t("anneesQui", { duree: t(DUREES.find(([d]) => d === mois)![1]).toLowerCase() }) : t(QUESTION[confirmer])}</span>
                {confirmer === "annees" ? (
                  // V3.2-158 : d'abord la durée, puis qui reprend (quelqu'un de neuf ou un héritier ; un compagnon reprend sur-le-champ, jamais des années après).
                  mois === null ? (
                    DUREES.map(([d, cle]) => (
                      <button key={d} type="button" disabled={occupe} onClick={() => setMois(d)} className={BOUTON_SECOND}>
                        {t(cle)}
                      </button>
                    ))
                  ) : (
                    <>
                      <button type="button" disabled={occupe} onClick={() => void laisserLaMain({ mode: "nouveau" }, mois)} className={BOUTON_CONFIRMER}>
                        {t("anneesNouveau")}
                      </button>
                      {fin.heritiers.map((h) => (
                        <button key={h.id} type="button" disabled={occupe} onClick={() => void laisserLaMain({ mode: "heritier", entityId: h.id }, mois)} className={BOUTON_SECOND}>
                          {h.nom} <span className="font-normal opacity-80">({t(LIEN_LIBELLE[h.lien])})</span>
                        </button>
                      ))}
                      {LIENS_A_CREER.map(([lien, cle]) => (
                        <button key={lien} type="button" disabled={occupe} onClick={() => void laisserLaMain({ mode: "heritier", lien }, mois)} className={BOUTON_SECOND}>
                          {t(cle)}
                        </button>
                      ))}
                    </>
                  )
                ) : confirmer === "compagnon" ? (
                  // 2b : un bouton par compagnon possible ; le serveur revérifie le choix contre la scène.
                  fin.compagnons.map((c) => (
                    <button key={c.id} type="button" disabled={occupe} onClick={() => void laisserLaMain({ mode: "compagnon", entityId: c.id })} className={BOUTON_CONFIRMER}>
                      {c.nom}
                    </button>
                  ))
                ) : confirmer === "heritier" ? (
                  // 2c : un bouton par parent du wiki (revérifié côté serveur), puis les trois liens d'une personne à créer.
                  <>
                    {fin.heritiers.map((h) => (
                      <button key={h.id} type="button" disabled={occupe} onClick={() => void laisserLaMain({ mode: "heritier", entityId: h.id })} className={BOUTON_CONFIRMER}>
                        {h.nom} <span className="font-normal opacity-80">({t(LIEN_LIBELLE[h.lien])})</span>
                      </button>
                    ))}
                    {LIENS_A_CREER.map(([lien, cle]) => (
                      <button key={lien} type="button" disabled={occupe} onClick={() => void laisserLaMain({ mode: "heritier", lien })} className={fin.heritiers.length > 0 ? BOUTON_SECOND : BOUTON_CONFIRMER}>
                        {t(cle)}
                      </button>
                    ))}
                  </>
                ) : (
                  <button type="button" disabled={occupe} onClick={() => void (confirmer === "revenir" ? revenir() : laisserLaMain({ mode: "nouveau" }))} className={BOUTON_CONFIRMER}>
                    {confirmer === "revenir" ? t("revenirConfirmer") : t("nouveauConfirmer")}
                  </button>
                )}
                <button
                  type="button"
                  disabled={occupe}
                  onClick={() => {
                    setConfirmer(null);
                    setMois(null);
                  }}
                  className="min-h-11 rounded-full border border-edge bg-panel-raised px-5 text-sm shadow-md hover:border-ink-muted disabled:opacity-50"
                >
                  {t("garder")}
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2.5 md:grid-cols-4 xl:grid-cols-7">
                {/* V3.2-91 : la mort définitive éteint le retour ; le serveur le refuse de toute façon. */}
                {fin.revenirPermis ? (
                  <Suite icone="revenir" nom={t("revenir")} detail={t("revenirDetail")} principale onClick={() => setConfirmer("revenir")} />
                ) : (
                  <Suite icone="revenir" nom={t("revenir")} detail={t("revenirInterditDetail")} bientot={t("revenirInterdit")} />
                )}
                <Suite icone="nouveau" nom={t("nouveau")} detail={t("nouveauDetail")} onClick={() => setConfirmer("nouveau")} />
                <Suite icone="heritier" nom={t("heritier")} detail={t("heritierDetail")} onClick={() => setConfirmer("heritier")} />
                {fin.compagnons.length > 0 ? (
                  <Suite icone="compagnon" nom={t("compagnon")} detail={t("compagnonDetail")} onClick={() => setConfirmer("compagnon")} />
                ) : (
                  <Suite icone="compagnon" nom={t("compagnon")} detail={t("compagnonPersonne")} bientot={t("compagnonAucun")} />
                )}
                <Suite icone="annees" nom={t("annees")} detail={t("anneesDetail")} onClick={() => setConfirmer("annees")} />
                {/* V3.2-78 (point 8) : une partie neuve, copiée à nouveau du monde d'origine quand il y en a un (ADR 0126) ; celle-ci reste telle quelle. */}
                <Suite
                  icone="neuf"
                  nom={t("neuf")}
                  detail={fin.sourceWorldId ? t("neufDetail") : t("neufDetailVierge")}
                  onClick={() => router.push(fin.sourceWorldId ? `/nouvelle-partie?monde=${encodeURIComponent(fin.sourceWorldId)}` : "/nouvelle-partie")}
                />
                <Suite icone="quitter" nom={t("quitter")} detail={t("quitterDetail")} onClick={() => router.push("/")} />
              </div>
            )}
            {erreur && (
              <p role="alert" className="text-sm text-danger">
                {erreur}
              </p>
            )}
          </section>
        </div>
      )}
    </div>,
    document.body
  );
}

function Colonne({ titre, graphe, children }: { titre: string; graphe: ReactNode; children: ReactNode }) {
  return (
    <section className="flex min-w-0 flex-col gap-2 rounded-lg border border-edge bg-panel px-4 py-3 grand-ecran:min-h-0">
      <h2 className="text-xs uppercase tracking-[0.12em] text-ink-soft">{titre}</h2>
      <div className="shrink-0">{graphe}</div>
      <dl className="flex flex-col grand-ecran:min-h-0 grand-ecran:overflow-hidden">{children}</dl>
    </section>
  );
}

function Ligne({ nom, valeur }: { nom: string; valeur: string | number }) {
  return (
    <div className="flex items-baseline justify-between gap-3 border-b border-edge/60 py-1 text-[13px] last:border-b-0">
      <dt className="text-ink-soft">{nom}</dt>
      <dd className="truncate font-medium">{valeur}</dd>
    </div>
  );
}

/** Les combats gagnés sur les combats livrés, en anneau. */
function Anneau({ gagnes, livres, legende }: { gagnes: number; livres: number; legende: string }) {
  const r = 26;
  const tour = 2 * Math.PI * r;
  const part = livres > 0 ? gagnes / livres : 0;
  return (
    <div className="flex items-center gap-3">
      <svg width="64" height="64" viewBox="0 0 64 64" aria-hidden="true">
        <circle cx="32" cy="32" r={r} fill="none" strokeWidth="9" className="stroke-edge" />
        {part > 0 && <circle cx="32" cy="32" r={r} fill="none" strokeWidth="9" strokeLinecap="round" strokeDasharray={`${tour * part} ${tour}`} transform="rotate(-90 32 32)" className="stroke-accent" />}
      </svg>
      <div>
        <p className="font-display text-2xl font-semibold">
          {gagnes} / {livres}
        </p>
        <p className="text-xs text-ink-muted">{legende}</p>
      </div>
    </div>
  );
}

/** Le trajet du personnage : ses lieux dans l'ordre, le dernier barré. Au-delà de cinq, le premier et les trois derniers. */
function Trajet({ lieux, aria }: { lieux: string[]; aria: string }) {
  const montres: (string | null)[] = lieux.length > 5 ? [lieux[0], null, ...lieux.slice(-3)] : lieux;
  const n = montres.length;
  const x = (i: number) => (n <= 1 ? 50 : 6 + (88 * i) / (n - 1));
  return (
    <div role="img" aria-label={aria} className="relative h-[64px]">
      <svg width="100%" height="64" viewBox="0 0 100 64" preserveAspectRatio="none" aria-hidden="true" className="absolute inset-0">
        {n > 1 && <line x1={x(0)} y1="24" x2={x(n - 1)} y2="24" strokeWidth="1.5" strokeDasharray="3 3" vectorEffect="non-scaling-stroke" className="stroke-ink-muted" />}
      </svg>
      {montres.map((nom, i) => (
        <div key={i} className="absolute top-[16px] flex w-[80px] -translate-x-1/2 flex-col items-center gap-1" style={{ left: `${x(i)}%` }}>
          {nom === null ? (
            <span className="h-4 text-xs leading-4 text-ink-muted">…</span>
          ) : (
            <span className={`flex h-4 w-4 items-center justify-center rounded-full ${i === n - 1 ? "border-2 border-danger text-xs leading-none text-danger" : "bg-accent"}`}>{i === n - 1 ? "✕" : ""}</span>
          )}
          {nom !== null && <span className="max-w-full truncate text-xs text-ink-muted">{nom}</span>}
        </div>
      ))}
    </div>
  );
}

/** Les pièces gagnées et dépensées, en deux barres à la même échelle. */
function Bourse({ gagne, depense, libelles }: { gagne: number; depense: number; libelles: { gagne: string; depense: string } }) {
  const max = Math.max(gagne, depense, 1);
  const barre = (nom: string, cp: number, couleur: string) => (
    <div className="flex flex-col gap-1">
      <div className="flex justify-between text-xs">
        <span className="text-ink-soft">{nom}</span>
        <span>{formatCpFr(cp)}</span>
      </div>
      <div className="h-2 rounded-full bg-edge">
        <div className={`h-2 rounded-full ${couleur}`} style={{ width: `${(100 * cp) / max}%` }} />
      </div>
    </div>
  );
  return (
    <div className="flex flex-col gap-2">
      {barre(libelles.gagne, gagne, "bg-accent")}
      {barre(libelles.depense, depense, "bg-ink-muted")}
    </div>
  );
}

const ICONES: Record<string, ReactNode> = {
  revenir: (
    <>
      <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
      <path d="M3 3v5h5" />
    </>
  ),
  nouveau: (
    <>
      <circle cx="10" cy="8" r="4" />
      <path d="M3 21c0-3.9 3.1-7 7-7" />
      <path d="M18 14v6M15 17h6" />
    </>
  ),
  heritier: (
    <>
      <circle cx="8" cy="7" r="3" />
      <circle cx="17" cy="10" r="2.2" />
      <path d="M2 20c0-3.3 2.7-6 6-6s6 2.7 6 6" />
      <path d="M14.5 20c.3-2.3 1.6-4 3.5-4.5" />
    </>
  ),
  compagnon: (
    <>
      <circle cx="8" cy="8" r="3" />
      <circle cx="16" cy="8" r="3" />
      <path d="M2 20c0-3 2.7-5.5 6-5.5 1.5 0 2.9.5 4 1.4 1.1-.9 2.5-1.4 4-1.4 3.3 0 6 2.5 6 5.5" />
    </>
  ),
  annees: (
    <>
      <path d="M6 3h12M6 21h12" />
      <path d="M7 3c0 5 10 5 10 9s-10 4-10 9" />
      <path d="M17 3c0 5-10 5-10 9" />
    </>
  ),
  neuf: (
    <>
      <path d="M21 12a9 9 0 1 1-3-6.7" />
      <path d="M21 3v6h-6" />
      <path d="M12 8v8M8 12h8" />
    </>
  ),
  quitter: (
    <>
      <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
      <path d="m16 17 5-5-5-5" />
      <path d="M21 12H9" />
    </>
  ),
};

/**
 * Une suite possible : un vrai bouton, avec du relief et un effet au survol (demande de l'auteur). La principale
 * (revenir) est pleine ; une suite pas encore prête est éteinte, en pointillé, et dit quand elle viendra.
 */
function Suite({ icone, nom, detail, principale, bientot, onClick }: { icone: string; nom: string; detail: string; principale?: boolean; bientot?: string; onClick?: () => void }) {
  const eteinte = bientot !== undefined;
  const allure = eteinte
    ? "cursor-not-allowed border border-dashed border-edge bg-transparent text-ink-soft opacity-60"
    : principale
      ? "border border-accent bg-accent text-accent-ink shadow-lg hover:-translate-y-0.5 hover:bg-accent-hover active:translate-y-0"
      : "border border-edge bg-panel-raised text-ink shadow-lg hover:-translate-y-0.5 hover:border-ink-muted active:translate-y-0";
  return (
    <button type="button" disabled={eteinte} onClick={onClick} className={`flex min-h-[68px] min-w-0 flex-col gap-1 rounded-lg px-3.5 py-2 text-left transition ${allure}`}>
      <span className="flex items-center gap-2 text-sm font-medium">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="shrink-0">
          {ICONES[icone]}
        </svg>
        <span className="min-w-0">
          {nom}
          {eteinte && <span className="ml-1.5 whitespace-nowrap rounded-full border border-edge px-1.5 text-xs font-normal">{bientot}</span>}
        </span>
      </span>
      <span className={`text-xs leading-snug ${principale ? "text-accent-ink/80" : "text-ink-muted"}`}>{detail}</span>
    </button>
  );
}
