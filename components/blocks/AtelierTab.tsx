"use client";

import { useCallback, useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import ProgressionTable from "@/components/rules/layouts/ProgressionTable";
import { ErreurLancer } from "@/lib/ui/outilDes";
import CommandesDeLAtelier from "@/components/blocks/CommandesDeLAtelier";
import EnchanterDansLAtelier from "@/components/blocks/EnchanterDansLAtelier";
import GemmesDeLAtelier from "@/components/blocks/GemmesDeLAtelier";
import TraitsVoulus from "@/components/blocks/TraitsVoulus";
import { phraseDeFabrication, phraseDeTravail } from "@/lib/ui/atelierPhrases";
import { jouerLaFabrication, lireAides, lireAtelier, lireAutresBases, lireMagiques } from "@/lib/ui/atelierApi";
import type { AideVue, AtelierVu, GroupeAFabriquer, LigneAFabriquer, OuvrageVu } from "@/src/server/services/fabrication";
import { formatCpFr } from "@/src/i18n/fr";

const BOUTON = "rounded-full border border-edge px-2.5 py-1 text-xs text-ink transition-colors hover:border-accent hover:text-accent disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:border-edge disabled:hover:text-ink";
const PUCE = "rounded-full border border-edge px-2 py-0.5 text-xs text-ink-muted";
const CHAMP = "rounded-md border border-edge bg-panel-sunken px-2 py-1 text-xs text-ink";

/** La valeur de l'option « Une autre arme… » du menu « Poser sur ». */
const AUTRES = "__autres";

const signe = (n: number) => (n < 0 ? `−${-n}` : `+${n}`);

const messageDe = (e: unknown, parDefaut: string) => (e instanceof ErreurLancer || e instanceof Error ? e.message : parDefaut);

/**
 * V4-212 (esquisse A choisie par l'auteur le 20 décembre 2026) — l'onglet « Atelier » de la fiche : en haut les
 * ouvrages en cours (« Travailler ▸ » déplie les journées et les aides), dessous « Fabriquer », ce que permettent
 * les outils du sac, dans le tableau soigné des fiches ; une ligne injouable reste grisée avec sa raison en mots.
 * À la table, les gestes passent par `POST …/actions/fabrication` ; en solo, « Travailler » et « Fabriquer »
 * envoient au fil la phrase que le moteur lit (`envoyerAuJeu`), le même moteur jugeant les mêmes conditions.
 *
 * V4-295 : en solo, « Ton commerce » s'intercale entre les deux : le même atelier, ce qu'il vend et ses réglages.
 *
 * Coût (docs/QUOTAS.md) : une lecture à l'ouverture (et à chaque tour solo, tant que l'onglet est ouvert), une de
 * plus en dépliant les objets magiques, une autre en dépliant « Travailler » (les aides) ; jamais en sondage.
 */
export default function AtelierTab({
  entityId,
  campaignId,
  envoyerAuJeu,
  relireQuand,
  apres,
}: {
  entityId: string;
  campaignId: string | null;
  /** Le solo : joue la phrase comme une action libre du fil. Absent : la table, les gestes passent par la route. */
  envoyerAuJeu?: (phrase: string) => void;
  /** Le solo : change à chaque tour ; l'atelier se relit alors. */
  relireQuand?: unknown;
  /** Après un geste écrit au sac (la fiche se relit). */
  apres?: () => void;
}) {
  const t = useTranslations("fabrication");
  const [atelier, setAtelier] = useState<AtelierVu | "chargement" | "erreur">("chargement");
  const [magiques, setMagiques] = useState<GroupeAFabriquer[] | "chargement" | "erreur" | null>(null);
  // V4-212 (esquisse A) : les autres bases (armes ou armures hors du sac) d'un objet +N, lues quand on choisit « Une autre arme… ».
  const [autres, setAutres] = useState<Record<string, LigneAFabriquer[] | "chargement" | "erreur">>({});
  const [ouvert, setOuvert] = useState<string | null>(null);
  const [occupe, setOccupe] = useState(false);
  const [resultat, setResultat] = useState<{ texte: string; erreur: boolean } | null>(null);

  const lire = useCallback(() => {
    lireAtelier(entityId, campaignId, t("erreurLecture"))
      .then(setAtelier)
      .catch((e: unknown) => {
        console.error("Atelier non lu", entityId, e);
        setAtelier("erreur");
      });
  }, [entityId, campaignId, t]);
  // Un tour solo ajouté pendant que l'onglet est ouvert relit l'atelier, sans repasser par « Chargement ».
  useEffect(() => {
    lire();
  }, [lire, relireQuand]);

  async function jouer(geste: Parameters<typeof jouerLaFabrication>[2]) {
    setOccupe(true);
    try {
      const r = await jouerLaFabrication(entityId, campaignId, geste, t("erreurGeste"));
      setResultat({ texte: r.faits.join(" "), erreur: false });
      setAtelier((a) => (typeof a === "object" ? { ...a, ouvrages: r.ouvrages } : a));
      setOuvert(null);
      apres?.();
      // Le sac a changé (matières payées, objet livré) : la liste « Fabriquer » se relit, elle aussi.
      lire();
      if (Array.isArray(magiques)) lireMagiques(entityId, campaignId, t("erreurLecture")).then(setMagiques).catch((e: unknown) => console.error("Objets magiques de l'atelier non relus", entityId, e));
    } catch (e) {
      console.error("Geste de fabrication en échec", geste, e);
      setResultat({ texte: messageDe(e, t("erreurGeste")), erreur: true });
    } finally {
      setOccupe(false);
    }
  }

  function envoyer(phrase: string) {
    setOuvert(null);
    setResultat({ texte: t("envoye"), erreur: false });
    envoyerAuJeu?.(phrase);
  }

  function declarer(l: LigneAFabriquer, make?: { material: string; traits?: string[] }) {
    if (envoyerAuJeu) return envoyer(l.phrase);
    void jouer(l.genre === "parchemin" ? { kind: "declarer", spellKey: l.sortCle! } : { kind: "declarer", itemKey: l.cle, ...(l.baseCle ? { baseKey: l.baseCle } : {}), ...(make ? { make } : {}) });
  }

  async function chargerAutres(cle: string) {
    setAutres((a) => ({ ...a, [cle]: "chargement" }));
    try {
      const variantes = await lireAutresBases(entityId, campaignId, cle, t("erreurLecture"));
      setAutres((a) => ({ ...a, [cle]: variantes }));
    } catch (e) {
      console.error("Autres bases de l'atelier non lues", cle, e);
      setAutres((a) => ({ ...a, [cle]: "erreur" }));
    }
  }

  async function deplierLesMagiques() {
    if (magiques !== null) return;
    setMagiques("chargement");
    try {
      setMagiques(await lireMagiques(entityId, campaignId, t("erreurLecture")));
    } catch (e) {
      console.error("Objets magiques de l'atelier non lus", entityId, e);
      setMagiques("erreur");
    }
  }

  if (atelier === "chargement") return <p className="text-sm text-ink-muted">{t("chargement")}</p>;
  if (atelier === "erreur") {
    return (
      <p role="alert" className="text-sm text-danger">
        {t("erreurLecture")}{" "}
        <button type="button" className={BOUTON} onClick={() => { setAtelier("chargement"); lire(); }}>
          {t("reessayer")}
        </button>
      </p>
    );
  }

  const groupes = atelier.groupes;
  return (
    <div className="flex flex-col gap-4">
      <section aria-label={t("enCours")} className="flex flex-col gap-2">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-ink-muted">{t("enCours")}</h3>
        {atelier.ouvrages.length === 0 && <p className="text-sm text-ink-muted">{t("aucunOuvrage")}</p>}
        <ul className="flex flex-col gap-2">
          {atelier.ouvrages.map((o) => (
            <RangeeOuvrage
              key={o.id}
              ouvrage={o}
              atelier={atelier}
              ouvertId={ouvert}
              setOuvert={setOuvert}
              occupe={occupe}
              solo={envoyerAuJeu !== undefined}
              entityId={entityId}
              campaignId={campaignId}
              onTravailler={(jours, aides) => (envoyerAuJeu ? envoyer(phraseDeTravail(o.nom, jours)) : void jouer({ kind: "jours", workId: o.id, jours: Math.min(jours, 30), ...(aides.length > 0 ? { aides } : {}) }))}
              onCorriger={(c) => void jouer({ kind: "corriger", workId: o.id, ...c })}
              onAbandonner={() => void jouer({ kind: "abandonner", workId: o.id })}
            />
          ))}
        </ul>
      </section>

      {resultat && (
        <p role={resultat.erreur ? "alert" : "status"} className={`text-xs ${resultat.erreur ? "text-danger" : "text-ink-muted"}`}>
          {resultat.texte}
        </p>
      )}

      {atelier.commerce.length > 0 && (
        <section aria-label={t("commerce")} className="flex flex-col gap-2">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-ink-muted">{t("commerce")}</h3>
          <ul className="flex flex-col gap-2 text-sm">
            {atelier.commerce.map((l, i) => (
              <li key={i} className="flex flex-col gap-1.5">
                {l.ville !== undefined && <span className="text-xs text-ink-muted">{l.ville}</span>}
                <span className="text-ink">{l.texte}</span>
                {envoyerAuJeu && l.gestes.length > 0 && (
                  <span className="flex flex-wrap gap-2">
                    {l.gestes.map((g) => (
                      <button key={g.phrase} type="button" className={BOUTON} onClick={() => envoyer(g.phrase)}>
                        {g.libelle ?? t(`gestesDuCommerce.${g.cle}`)}
                      </button>
                    ))}
                  </span>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      {(atelier.commandes.enCours.length > 0 || atelier.commandes.bases.length > 0) && envoyerAuJeu && (
        <CommandesDeLAtelier entityId={entityId} campaignId={campaignId} commandes={atelier.commandes} occupe={occupe} envoyer={envoyer} />
      )}

      {atelier.gemmes && <GemmesDeLAtelier gemmes={atelier.gemmes} occupe={occupe} onGeste={(geste, phrase) => (envoyerAuJeu ? envoyer(phrase) : void jouer(geste))} />}

      {atelier.aEnchanter && <EnchanterDansLAtelier entityId={entityId} campaignId={campaignId} objets={atelier.aEnchanter} occupe={occupe} onGeste={(geste, phrase) => (envoyerAuJeu ? envoyer(phrase) : void jouer(geste))} />}

      <section aria-label={t("fabriquer")} className="flex flex-col gap-3">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-ink-muted">{t("fabriquer")}</h3>
        {groupes.length === 0 && <p className="text-sm text-ink-muted">{t("aucunOutil")}</p>}
        {groupes.map((g) => (
          <TableDeLignes key={g.id} groupe={g} occupe={occupe} solo={envoyerAuJeu !== undefined} autres={autres} chargerAutres={(c) => void chargerAutres(c)} onFabriquer={declarer} />
        ))}
        {magiques === null && (
          <button type="button" className={`${BOUTON} self-start`} aria-expanded={false} onClick={() => void deplierLesMagiques()}>
            {t("magiques")} ▸
          </button>
        )}
        {magiques === "chargement" && <p className="text-sm text-ink-muted">{t("chargement")}</p>}
        {magiques === "erreur" && (
          <p role="alert" className="text-sm text-danger">
            {t("erreurLecture")}
          </p>
        )}
        {Array.isArray(magiques) && magiques.length === 0 && <p className="text-sm text-ink-muted">{t("aucunMagique")}</p>}
        {Array.isArray(magiques) && magiques.map((g) => <TableDeLignes key={g.id} groupe={g} occupe={occupe} solo={envoyerAuJeu !== undefined} autres={autres} chargerAutres={(c) => void chargerAutres(c)} onFabriquer={declarer} />)}
      </section>
    </div>
  );
}

function TableDeLignes({
  groupe,
  occupe,
  solo,
  autres,
  chargerAutres,
  onFabriquer,
}: {
  groupe: GroupeAFabriquer;
  occupe: boolean;
  solo: boolean;
  autres: Record<string, LigneAFabriquer[] | "chargement" | "erreur">;
  chargerAutres: (cle: string) => void;
  onFabriquer: (l: LigneAFabriquer, make?: { material: string; traits?: string[] }) => void;
}) {
  const t = useTranslations("fabrication");
  // La base choisie pour chaque objet +N (clé de l'objet -> clé de la base).
  const [choix, setChoix] = useState<Record<string, string>>({});
  // V4-408 : la matière et les traits choisis pour chaque objet assemblé.
  const [matieres, setMatieres] = useState<Record<string, string>>({});
  const [traits, setTraits] = useState<Record<string, string[]>>({});
  return (
    <div className="flex flex-col gap-1">
      <h4 className="text-sm font-semibold text-ink">{groupe.titre}</h4>
      <ProgressionTable
        columns={[
          { key: "nom", label: t("colObjet") },
          { key: "cout", label: t("colMatieres"), align: "center" },
          { key: "jours", label: t("colJours"), align: "center" },
          { key: "geste", label: "", align: "center" },
        ]}
        rows={groupe.lignes.map((ligne) => {
          const lues = autres[ligne.cle];
          const toutes = [...(ligne.variantes ?? []), ...(Array.isArray(lues) ? lues : [])];
          // Un objet +N se joue par sa variante : la ligne de la base choisie ; sans choix, la ligne attend.
          const voulus = traits[ligne.cle] ?? [];
          const matiere = ligne.choix?.matieres.find((m) => m.cle === matieres[ligne.cle]) ?? ligne.choix?.matieres[0];
          const make = matiere ? { material: matiere.cle, ...(voulus.length > 0 ? { traits: voulus } : {}) } : undefined;
          const l: LigneAFabriquer = matiere
            ? {
                ...ligne,
                prixCp: matiere.prixCp,
                jours: matiere.jours,
                refus: matiere.refus,
                phrase: phraseDeFabrication(ligne.nom, matiere.mots, (ligne.choix?.traits ?? []).filter((x) => voulus.includes(x.cle)).sort((a, b) => voulus.indexOf(a.cle) - voulus.indexOf(b.cle)).map((x) => x.nom)),
              }
            : ligne.recoit ? (toutes.find((v) => v.baseCle === choix[ligne.cle]) ?? { ...ligne, prixCp: 0, jours: 0, refus: [t("choisisLaBase")], phrase: "" }) : ligne;
          // En solo, une ligne sans phrase (un « +N » dont on ne sait pas écrire la phrase) se joue en la disant dans le fil.
          const sansPhrase = solo && l.phrase === "";
          const refuse = l.refus.length > 0 || sansPhrase;
          const raisons = sansPhrase && l.refus.length === 0 ? [t("diteLeDansLeFil")] : l.refus;
          return [
            {
              key: "nom",
              value: (
                <span className={`flex flex-col ${refuse ? "opacity-60" : ""}`}>
                  <span>{ligne.recoit ? ligne.nom : l.nom}</span>
                  {ligne.recoit && (
                    <select
                      aria-label={t("poserSur")}
                      value={choix[ligne.cle] ?? ""}
                      onChange={(e) => {
                        if (e.target.value === AUTRES) chargerAutres(ligne.cle);
                        else setChoix((c) => ({ ...c, [ligne.cle]: e.target.value }));
                      }}
                      className={`${CHAMP} mt-1 w-fit max-w-full`}
                    >
                      <option value="">{t("poserSur")}</option>
                      {(ligne.variantes ?? []).map((v) => (
                        <option key={v.baseCle} value={v.baseCle}>{`${v.baseNom ?? v.baseCle} (${t("dansLeSac")})`}</option>
                      ))}
                      {Array.isArray(lues) && lues.length > 0 && (
                        <optgroup label={t("aAcheter")}>
                          {lues.map((v) => (
                            <option key={v.baseCle} value={v.baseCle}>{v.baseNom ?? v.baseCle}</option>
                          ))}
                        </optgroup>
                      )}
                      {!Array.isArray(lues) && <option value={AUTRES}>{lues === "chargement" ? t("chargement") : t(ligne.recoit === "armor" ? "uneAutreArmure" : "uneAutreArme")}</option>}
                    </select>
                  )}
                  {ligne.choix && matiere && (
                    <>
                      <select aria-label={t("matiere")} value={matiere.cle} onChange={(e) => setMatieres((c) => ({ ...c, [ligne.cle]: e.target.value }))} className={`${CHAMP} mt-1 w-fit max-w-full`}>
                        {ligne.choix.matieres.map((m) => (
                          <option key={m.cle} value={m.cle}>{m.nom}</option>
                        ))}
                      </select>
                      <TraitsVoulus traits={ligne.choix.traits} voulus={voulus} max={3} changer={(v) => setTraits((c) => ({ ...c, [ligne.cle]: v }))} />
                      <small className="text-xs text-ink-muted">{ligne.choix.metier < 9 ? t("risque", { metier: signe(ligne.choix.metier), de: 9 - ligne.choix.metier }) : t("sansRisque", { metier: signe(ligne.choix.metier) })}</small>
                    </>
                  )}
                  {refuse && <small className="text-xs text-danger">{`${raisons.join(" ; ")}.`.replace(/^./, (c) => c.toUpperCase())}</small>}
                </span>
              ),
            },
            { key: "cout", value: l.prixCp > 0 ? formatCpFr(l.prixCp) : "—" },
            { key: "jours", value: l.jours > 0 ? String(l.jours) : "—" },
            {
              key: "geste",
              value: (
                <button type="button" className={BOUTON} disabled={occupe || refuse} title={refuse ? raisons.join(" ; ") : undefined} onClick={() => onFabriquer(l, make)}>
                  {t("fabriquerBouton")}
                </button>
              ),
            },
          ];
        })}
      />
    </div>
  );
}

function RangeeOuvrage({
  ouvrage: o,
  atelier,
  ouvertId,
  setOuvert,
  occupe,
  solo,
  entityId,
  campaignId,
  onTravailler,
  onCorriger,
  onAbandonner,
}: {
  ouvrage: OuvrageVu;
  atelier: AtelierVu;
  ouvertId: string | null;
  setOuvert: (id: string | null) => void;
  occupe: boolean;
  solo: boolean;
  entityId: string;
  campaignId: string | null;
  onTravailler: (jours: number, aides: string[]) => void;
  onCorriger: (c: { outil?: string | null; maxAides?: number | null; travailFait?: number }) => void;
  onAbandonner: () => void;
}) {
  const t = useTranslations("fabrication");
  const deplie = ouvertId === o.id;
  const [jours, setJours] = useState(1);
  const [aides, setAides] = useState<AideVue[] | "chargement" | null>(null);
  const [cochees, setCochees] = useState<string[]>([]);
  const [outil, setOutil] = useState(o.outilImpose ?? "");
  const [maxAides, setMaxAides] = useState(String(o.maxAides));
  const [fait, setFait] = useState(String(o.fait));
  const [abandon, setAbandon] = useState(false);
  const avance = o.jours > 0 ? Math.min(100, Math.round((o.fait / o.jours) * 100)) : 0;
  const refuse = o.refus.length > 0;

  async function deplier() {
    setOuvert(deplie ? null : o.id);
    setAbandon(false);
    if (deplie || solo || aides !== null || !campaignId) return;
    setAides("chargement");
    try {
      setAides(await lireAides(entityId, campaignId, o.id, t("erreurLecture")));
    } catch (e) {
      console.error("Aides de l'ouvrage non lues", o.id, e);
      setAides([]);
    }
  }

  return (
    <li className="flex flex-col gap-1">
      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-edge bg-panel-sunken px-2.5 py-1.5">
        <span className="flex min-w-0 flex-1 flex-col">
          <b className="truncate text-sm font-semibold text-ink">{o.nom}</b>
          <small className="text-xs text-ink-muted">
            {t("avance", { fait: o.fait, jours: o.jours, restants: o.restants })}
            {o.matieresPayeesCp > 0 ? ` · ${t("matieresPayees", { prix: formatCpFr(o.matieresPayeesCp) })}` : ""}
          </small>
          <span className="mt-1 h-1.5 w-full overflow-hidden rounded bg-edge/50" aria-hidden="true">
            <span className="block h-full bg-accent" style={{ width: `${avance}%` }} />
          </span>
          {refuse && <small className="mt-1 text-xs text-danger">{`${o.refus.join(" ; ")}.`.replace(/^./, (c) => c.toUpperCase())}</small>}
        </span>
        <span className={PUCE}>{o.outils.map((c) => atelier.outilsSrd.find((x) => x.cle === c)?.nom ?? c).join(" · ") || t("sansOutil")}</span>
        <button type="button" className={BOUTON} aria-expanded={deplie} disabled={occupe || refuse} title={refuse ? o.refus.join(" ; ") : undefined} onClick={() => void deplier()}>
          {t("travailler")} ▸
        </button>
      </div>
      {deplie && (
        <div className="ml-3.5 flex flex-col gap-2 border-t border-dashed border-edge pt-2 text-xs text-ink">
          <label className="flex flex-wrap items-center gap-2">
            {t("journees")}
            <input type="number" min={1} max={30} value={jours} onChange={(e) => setJours(Math.max(1, Math.min(30, Number(e.target.value) || 1)))} className={`${CHAMP} w-16`} />
            <button type="button" className={BOUTON} onClick={() => setJours(Math.max(1, Math.min(30, o.restants)))}>
              {t("jusquAuBout", { restants: o.restants })}
            </button>
          </label>
          {solo ? (
            <p className="text-ink-muted">{t("aidesSolo")}</p>
          ) : aides === "chargement" ? (
            <p className="text-ink-muted">{t("chargement")}</p>
          ) : Array.isArray(aides) && aides.length > 0 ? (
            <fieldset className="flex flex-wrap items-center gap-2">
              <legend className="sr-only">{t("aide")}</legend>
              <span>{t("aide")}</span>
              {aides.map((a) => (
                <label key={a.id} className={`flex items-center gap-1 ${a.ok ? "" : "opacity-50"}`} title={a.raison ?? undefined}>
                  <input type="checkbox" disabled={!a.ok} checked={cochees.includes(a.id)} onChange={(e) => setCochees((c) => (e.target.checked ? [...c, a.id] : c.filter((x) => x !== a.id)))} />
                  {a.nom}
                  {!a.ok && a.raison && <small className="text-ink-muted">({a.raison})</small>}
                </label>
              ))}
            </fieldset>
          ) : null}
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" className={BOUTON} disabled={occupe} onClick={() => onTravailler(jours, cochees)}>
              {t("travaillerN", { n: jours })}
            </button>
            <small className="text-ink-muted">{t("huitHeures")}</small>
            {!abandon ? (
              <button type="button" className={`${BOUTON} ml-auto`} disabled={occupe} onClick={() => setAbandon(true)}>
                {t("abandonner")}
              </button>
            ) : (
              <button type="button" className={`${BOUTON} ml-auto border-danger text-danger`} disabled={occupe} onClick={onAbandonner}>
                {t("abandonnerConfirmer")}
              </button>
            )}
          </div>
          {atelier.mj && (
            <div className="flex flex-wrap items-center gap-2 rounded-lg border border-edge bg-panel p-2" role="group" aria-label={t("mj")}>
              <span className={PUCE}>{t("mj")}</span>
              <label className="flex items-center gap-1">
                {t("outil")}
                <select value={outil} onChange={(e) => setOutil(e.target.value)} className={CHAMP}>
                  <option value="">{t("outilDeLaListe")}</option>
                  {atelier.outilsSrd.map((x) => (
                    <option key={x.cle} value={x.cle}>
                      {x.nom}
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex items-center gap-1">
                {t("aidesPermises")}
                <input type="number" min={0} max={10} value={maxAides} onChange={(e) => setMaxAides(e.target.value)} className={`${CHAMP} w-14`} />
              </label>
              <label className="flex items-center gap-1">
                {t("travailFait")}
                <input type="number" min={0} value={fait} onChange={(e) => setFait(e.target.value)} className={`${CHAMP} w-16`} />
              </label>
              <button
                type="button"
                className={BOUTON}
                disabled={occupe}
                onClick={() => {
                  // Seul ce que le MJ a changé part au serveur.
                  const c: { outil?: string | null; maxAides?: number | null; travailFait?: number } = {};
                  if (outil !== (o.outilImpose ?? "")) c.outil = outil === "" ? null : outil;
                  if (maxAides !== String(o.maxAides)) c.maxAides = Math.max(0, Math.min(10, Math.round(Number(maxAides) || 0)));
                  if (fait !== String(o.fait)) c.travailFait = Math.max(0, Math.round(Number(fait) || 0));
                  if (Object.keys(c).length > 0) onCorriger(c);
                }}
              >
                {t("corriger")}
              </button>
            </div>
          )}
        </div>
      )}
    </li>
  );
}
