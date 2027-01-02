"use client";

import { useMemo, useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import Dropdown from "@/components/shared/Dropdown";
import Stepper from "@/components/shared/Stepper";
import { chercherLeSort, type RechercheDeSort } from "@/lib/ui/atelierDeMagieApi";
import { avecLeMelangeSuppose, composerDApresLaPhrase, compositionDeDepart, etatsPossibles, MELANGE_INCONNU, natureDe, pouvoirsDe, regler } from "@/src/core/rules/atelierDeMagie";
import { composer, DUREES, effortDuSort, plafondDuSort, PORTEES, type Composition } from "@/src/core/rules/composer";
import { ORDRES_MAGIQUES, pouvoirDe, type CleDePouvoir } from "@/src/core/rules/pouvoirsMagiques";
import { MATIERES } from "@/src/core/economie/transmuter";
import { TAILLE_DE_ZONE_MAX } from "@/src/core/schemas/rule-blocks/effectVocabulary";
import { nomDeLaDenreeFr } from "@/src/i18n/denreesFr";
import { ddDuCout, minutesDeRecherche } from "@/src/core/rules/recettes";
import { CIELS } from "@/src/core/weather/cielAppele";
import { CIEL_FR, DUREE_FR, etatFr, JET_FR, ORDRE_DONNE_FR, PORTEE_FR, POSTE_FR, POUVOIR_FR, typeDeDegatsFr, VITESSE_FR, ZONE_FR } from "@/src/i18n/atelierMagieFr";
import { EFFORT_FR, refusDeComposerFr } from "@/src/i18n/magieFr";
import type { AtelierDeMagieVu } from "@/src/server/services/atelierDeMagie";

const PUCE = "rounded-full border px-3 py-1 text-xs transition-colors disabled:opacity-40";
const puce = (prise: boolean) => `${PUCE} ${prise ? "border-accent bg-accent/15 text-accent" : "border-edge text-ink hover:bg-panel-raised"}`;
const CHAMP = "min-w-0 rounded-md border border-edge bg-transparent px-2 py-1.5 text-sm text-ink outline-none";
const options = <K extends string>(cles: readonly K[], nom: (k: K) => string) => cles.map((k) => ({ value: k, label: nom(k) }));

function Rang({ titre, children }: { titre: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1">
      <p className="text-xs text-ink-muted">{titre}</p>
      <div className="flex flex-wrap items-center gap-1.5">{children}</div>
    </div>
  );
}

function Nombre({ nom, valeur, min, max, pas = 1, unite = "", changer }: { nom: string; valeur: number; min: number; max: number; pas?: number; unite?: string; changer: (n: number) => void }) {
  return (
    <div className="flex items-center gap-2">
      <span className="text-xs text-ink-muted">{nom}</span>
      <Stepper className="w-16" onIncrement={() => changer(Math.min(max, valeur + pas))} onDecrement={() => changer(Math.max(min, valeur - pas))} incrementDisabled={valeur >= max} decrementDisabled={valeur <= min} incrementLabel={`${nom} : plus`} decrementLabel={`${nom} : moins`}>
        <span className="text-sm">
          {valeur}
          {unite}
        </span>
      </Stepper>
    </div>
  );
}

function Liste<K extends string>({ nom, valeur, cles, dire, changer }: { nom: string; valeur: K; cles: readonly K[]; dire: (k: K) => string; changer: (k: K) => void }) {
  return (
    <div className="flex items-center gap-2">
      <span className="text-xs text-ink-muted">{nom}</span>
      <Dropdown value={valeur} options={options(cles, dire)} onChange={(v) => changer(v as K)} aria-label={nom} />
    </div>
  );
}

const QUI = ["one", "many", "touch", "self", "cone", "line", "sphere"] as const;
type Qui = (typeof QUI)[number];
const quiDe = (c: Composition): Qui => (c.zone ? c.zone.forme : c.cible === "self" || c.cible === "touch" ? c.cible : c.cible > 1 ? "many" : "one");
const visant = (qui: Qui): Partial<Composition> => (qui === "cone" || qui === "line" ? { zone: { forme: qui, taille: 5 } } : qui === "sphere" ? { zone: { forme: qui, taille: 6 } } : qui === "many" ? { cible: 2 } : qui === "one" ? { cible: 1, zone: undefined } : { cible: qui });

/**
 * V5-33 (esquisse A) — composer un sort : ce qu'on veut, avec quel élément,
 * puis les réglages que ce pouvoir admet. Le coût se recalcule à chaque geste
 * avec le `composer` du serveur, qui seul lance les dés et décide. Deux
 * éléments jamais mêlés se chiffrent, mais l'écran dit qu'on ne sait pas.
 */
export default function ComposerUnSort({ entityId, campaignId, vu, apres }: { entityId: string; campaignId: string | null; vu: AtelierDeMagieVu; apres: () => void }) {
  const t = useTranslations("atelierMagie");
  const [phrase, setPhrase] = useState("");
  const [pasCompris, setPasCompris] = useState(false);
  const [intention, setIntention] = useState<string | null>(null);
  const [pouvoir, setPouvoir] = useState<CleDePouvoir | null>(null);
  const [elements, setElements] = useState<string[]>([]);
  const [c, setC] = useState<Composition | null>(null);
  const [nom, setNom] = useState("");
  const [occupe, setOccupe] = useState(false);
  const [issue, setIssue] = useState<RechercheDeSort | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);

  const catalogue = useMemo(() => avecLeMelangeSuppose(vu.catalogue, elements), [vu.catalogue, elements]);
  const intentions = vu.catalogue.filter((x) => x.magic?.kind === "intention");
  const lesElements = vu.catalogue.filter((x) => x.magic?.kind === "element");
  const verbe = intentions.find((x) => x.key === intention)?.magic;
  const pouvoirs = verbe?.kind === "intention" ? pouvoirsDe(verbe.verb) : [];
  const ouvre = (cle: string, p: CleDePouvoir) => natureDe(vu.catalogue, [cle])?.opens.includes(p) === true;
  const nature = natureDe(catalogue, elements);
  const lu = c ? composer(catalogue, c, nom || "Essai") : null;
  const inconnu = lu?.ok === true && lu.sort.melange?.key === MELANGE_INCONNU;
  const niveaux = Object.fromEntries(vu.catalogue.map((x) => [x.key, x.level]));
  const effort = lu?.ok ? effortDuSort(lu.sort.cout, plafondDuSort({ propres: niveaux }, lu.sort.competences) + vu.renfort) : null;
  const reste = vu.reserve?.reste ?? 0;

  /** Un autre pouvoir ou d'autres éléments : les réglages repartent de ce qu'ils permettent. */
  function poser(p: CleDePouvoir | null, es: string[]) {
    setPouvoir(p);
    setElements(es);
    setIssue(null);
    setErreur(null);
    setC(p && es.length > 0 ? compositionDeDepart(avecLeMelangeSuppose(vu.catalogue, es), p, es) : null);
  }
  const changer = (plus: Partial<Composition>) => {
    if (c) setC(regler(c, plus));
    setIssue(null);
  };
  function choisirElement(cle: string) {
    if (elements.includes(cle)) return poser(pouvoir, elements.filter((e) => e !== cle));
    return poser(pouvoir, elements.length === 2 ? [elements[1]!, cle] : [...elements, cle]);
  }
  function proposer() {
    const p = composerDApresLaPhrase(vu.catalogue, phrase);
    setPasCompris(p === null);
    if (!p) return;
    setIntention(p.intention);
    setPouvoir(p.pouvoir);
    setElements(p.elements);
    setC(p);
    setIssue(null);
    setErreur(null);
  }
  async function chercher() {
    if (!c || !campaignId) return;
    setOccupe(true);
    setErreur(null);
    try {
      const r = await chercherLeSort(entityId, campaignId, nom.trim(), c, t("echec"));
      setIssue(r);
      apres();
    } catch (e) {
      console.error("Recherche d'un sort refusée", e);
      setErreur(e instanceof Error ? e.message : t("echec"));
    } finally {
      setOccupe(false);
    }
  }

  const besoins = pouvoir ? (pouvoirDe(pouvoir).besoins ?? []) : [];
  const sur = pouvoir ? pouvoirDe(pouvoir).sur : null;
  const etats = etatsPossibles(nature);
  const empeche = !lu?.ok
    ? null
    : !campaignId
      ? t("horsPartie")
      : !vu.peutInscrire
        ? t("reglesFermees")
        : effort?.geste === "refus"
          ? EFFORT_FR.refus(effort.de)
          : reste < lu.sort.cout
            ? t("sansPoints", { cout: lu.sort.cout, reste })
            : nom.trim() === ""
              ? t("sansNom")
              : null;

  return (
    <div className="flex flex-col gap-4">
      <form
        className="flex flex-col gap-1"
        onSubmit={(e) => {
          e.preventDefault();
          proposer();
        }}
      >
        <label className="flex flex-col gap-1 text-xs text-ink-muted">
          {t("phrase")}
          <span className="flex gap-2">
            <input className={`${CHAMP} flex-1`} value={phrase} maxLength={300} placeholder={t("phraseExemple")} onChange={(e) => setPhrase(e.target.value)} />
            <button type="submit" disabled={phrase.trim() === ""} className={puce(false)}>
              {t("proposer")}
            </button>
          </span>
        </label>
        {pasCompris && <p className="text-xs text-ink-muted">{t("pasCompris")}</p>}
      </form>

      <Rang titre={t("intention")}>
        {intentions.map((x) => (
          <button key={x.key} type="button" aria-pressed={intention === x.key} className={puce(intention === x.key)} onClick={() => { setIntention(x.key); poser(null, elements); }}>
            {x.name} <span className="mech opacity-70">{x.level}</span>
          </button>
        ))}
      </Rang>

      {pouvoirs.length > 0 && (
        <Rang titre={t("pouvoir")}>
          {pouvoirs.map((p) => (
            <button key={p} type="button" aria-pressed={pouvoir === p} className={puce(pouvoir === p)} onClick={() => poser(p, elements.length === 1 && !ouvre(elements[0]!, p) ? [] : elements)}>
              {POUVOIR_FR[p]}
            </button>
          ))}
        </Rang>
      )}

      {pouvoir && (
        <Rang titre={t("elements")}>
          {lesElements.map((x) => (
            <button
              key={x.key}
              type="button"
              aria-pressed={elements.includes(x.key)}
              disabled={elements.length === 0 && !ouvre(x.key, pouvoir)}
              title={elements.length === 0 && !ouvre(x.key, pouvoir) ? refusDeComposerFr({ raison: "hors_de_l_element" }) : undefined}
              className={puce(elements.includes(x.key))}
              onClick={() => choisirElement(x.key)}
            >
              {x.name} <span className="mech opacity-70">{x.level}</span>
            </button>
          ))}
        </Rang>
      )}
      {pouvoir && elements.length > 0 && !c && <p className="text-xs text-ink-muted">{refusDeComposerFr({ raison: "hors_de_l_element" })}</p>}

      {c && (
        <div className="flex flex-col gap-3 border-t border-edge/60 pt-3">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
            {besoins.includes("tranches") && <Nombre nom={t("force")} valeur={2 * (c.tranches ?? 1)} min={2} max={60} pas={2} unite="d6" changer={(n) => changer({ tranches: n / 2 })} />}
            {besoins.includes("type") && c.type && nature && <Liste nom={t("type")} valeur={c.type} cles={nature.damage} dire={typeDeDegatsFr} changer={(type) => changer({ type })} />}
            {besoins.includes("etat") && c.etat && <Liste nom={t("etat")} valeur={c.etat} cles={etats} dire={etatFr} changer={(etat) => changer({ etat })} />}
            {pouvoir === "damage" && etats.length > 0 && <Liste nom={t("etatEnPlus")} valeur={c.etat ?? "none"} cles={["none" as const, ...etats]} dire={(e) => (e === "none" ? t("aucun") : etatFr(e))} changer={(e) => changer({ etat: e === "none" ? undefined : e })} />}
            {besoins.includes("metres") && <Nombre nom={t("distance")} valeur={c.metres ?? 3} min={3} max={60} pas={3} unite=" m" changer={(metres) => changer({ metres })} />}
            {besoins.includes("niveau") && <Nombre nom={t("niveau")} valeur={c.niveau ?? 1} min={1} max={9} changer={(niveau) => changer({ niveau })} />}
            {besoins.includes("ordre") && c.ordre && <Liste nom={t("ordre")} valeur={c.ordre} cles={ORDRES_MAGIQUES} dire={(o) => ORDRE_DONNE_FR[o]} changer={(ordre) => changer({ ordre })} />}
            {besoins.includes("ciel") && c.ciel && <Liste nom={t("ciel")} valeur={c.ciel} cles={CIELS} dire={(x) => CIEL_FR[x]} changer={(ciel) => changer({ ciel })} />}
            {besoins.includes("annees") && <Nombre nom={t("annees")} valeur={c.annees ?? 1} min={1} max={1000} pas={(c.annees ?? 1) >= 100 ? 50 : (c.annees ?? 1) >= 10 ? 10 : 1} changer={(annees) => changer({ annees })} />}
            {besoins.includes("matiere") && c.matiere && (
              <>
                <Liste nom={t("matiereDe")} valeur={c.matiere.de} cles={MATIERES.filter((m) => m !== c.matiere!.vers)} dire={nomDeLaDenreeFr} changer={(de) => changer({ matiere: { ...c.matiere!, de } })} />
                <Liste nom={t("matiereVers")} valeur={c.matiere.vers} cles={MATIERES.filter((m) => m !== c.matiere!.de)} dire={nomDeLaDenreeFr} changer={(vers) => changer({ matiere: { ...c.matiere!, vers } })} />
              </>
            )}
            {besoins.includes("livres") && <Nombre nom={t("livres")} valeur={c.livres ?? 250} min={250} max={10_000} pas={250} unite=" lb" changer={(livres) => changer({ livres })} />}
          </div>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
            {(sur === "oppose" || sur === "consent") && (
              <Liste nom={t("qui")} valeur={quiDe(c)} cles={QUI.filter((q) => q !== "self" || sur === "consent")} dire={(q) => (q === "cone" || q === "line" || q === "sphere" ? ZONE_FR[q] : t(`qui_${q}`))} changer={(q) => changer(visant(q))} />
            )}
            {typeof c.cible === "number" && c.cible > 1 && <Nombre nom={t("creatures")} valeur={c.cible} min={2} max={64} changer={(cible) => changer({ cible })} />}
            {c.zone && <Nombre nom={t("taille")} valeur={c.zone.taille} min={c.zone.forme === "sphere" ? 3 : 5} max={TAILLE_DE_ZONE_MAX} pas={c.zone.taille >= 300 ? 150 : c.zone.taille >= 60 ? 30 : c.zone.forme === "sphere" ? 3 : 5} unite=" m" changer={(taille) => changer({ zone: { ...c.zone!, taille } })} />}
            {(sur === "oppose" || sur === "consent") && typeof c.cible === "number" && <Liste nom={t("portee")} valeur={c.portee} cles={PORTEES} dire={(x) => PORTEE_FR[x]} changer={(portee) => changer({ portee })} />}
            {c.duree !== "instant" && <Liste nom={t("duree")} valeur={c.duree} cles={DUREES.filter((d) => d !== "instant")} dire={(x) => DUREE_FR[x]} changer={(duree) => changer({ duree })} />}
            {sur === "oppose" && <Liste nom={t("jet")} valeur={c.jet} cles={(["save", "attack", "sure"] as const).filter((j) => j !== "attack" || !c.zone)} dire={(x) => JET_FR[x]} changer={(jet) => changer({ jet })} />}
            <Liste nom={t("vitesse")} valeur={c.vitesse} cles={["action", "bonus_action", "reaction"] as const} dire={(x) => VITESSE_FR[x]} changer={(vitesse) => changer({ vitesse })} />
          </div>

          <div className="flex flex-col gap-2 rounded-lg border border-edge bg-panel-sunken p-3">
            {lu?.ok ? (
              <>
                <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                  <span className="mech text-lg text-ink">{t("cout", { n: lu.sort.cout })}</span>
                  {lu.sort.postes.map((p) => (
                    <span key={p.poste} className="text-xs text-ink-muted">
                      {POSTE_FR[p.poste]} {p.points > 0 ? `+${p.points}` : `−${-p.points}`}
                    </span>
                  ))}
                </div>
                {inconnu && <p className="text-xs text-ink">{t("melangeInconnu")}</p>}
                {lu.sort.melange && !inconnu && <p className="text-xs text-ink-muted">{t("melange", { nom: lu.sort.melange.name })}</p>}
                {effort && <p className={`text-xs ${effort.geste === "refus" ? "text-danger" : effort.geste === "forcer" ? "text-accent" : "text-ink-muted"}`}>{effort.geste === "libre" ? t("sousLePlafond") : effort.geste === "forcer" ? EFFORT_FR.forcer(effort.de, effort.dd) : EFFORT_FR.refus(effort.de)}</p>}
                <p className="text-xs text-ink-muted">{t("arcanes", { dd: ddDuCout(lu.sort.cout), cout: lu.sort.cout, heures: minutesDeRecherche(lu.sort.cout) / 60 })}</p>
              </>
            ) : (
              lu && <p className="text-xs text-ink-muted">{refusDeComposerFr(lu.refus)}</p>
            )}
            <div className="flex flex-wrap items-end gap-2">
              <label className="flex min-w-40 flex-1 flex-col gap-1 text-xs text-ink-muted">
                {t("nom")}
                <input className={CHAMP} value={nom} maxLength={80} onChange={(e) => setNom(e.target.value)} />
              </label>
              <button type="button" disabled={occupe || !lu?.ok || empeche !== null} onClick={() => void chercher()} className="rounded-full bg-accent px-4 py-2 text-sm font-medium text-accent-ink transition-colors hover:bg-accent-hover disabled:opacity-50">
                {occupe ? t("enCours") : effort?.geste === "forcer" ? t("forcerEtChercher") : t("chercher")}
              </button>
            </div>
            {empeche && effort?.geste !== "refus" && <p className="text-xs text-ink-muted">{empeche}</p>}
            {erreur && <p role="alert" className="text-xs text-danger">{erreur}</p>}
          </div>
        </div>
      )}

      {issue && (
        <div role="status" className={`flex flex-col gap-1 rounded-lg border p-3 text-sm ${issue.trouve ? "border-accent" : "border-edge"} text-ink`}>
          <p className="font-medium">{issue.trouve && issue.sort ? t("trouve", { sort: issue.sort.nom }) : t("manque")}</p>
          {issue.faits.map((f, i) => (
            <p key={i} className="text-xs text-ink-muted">
              {f}
            </p>
          ))}
          {issue.melange && <p className="text-xs text-ink">{t("melangeAppris", { nom: issue.melange.name })}</p>}
        </div>
      )}
    </div>
  );
}
