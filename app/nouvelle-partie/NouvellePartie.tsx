"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import Dropdown from "@/components/shared/Dropdown";
import FriseDuCalcul from "@/components/shared/FriseDuCalcul";
import { useCalculDeLHistoire } from "@/lib/histoire/useCalculDeLHistoire";
import ReglagesPartie, { Section, type ValeursReglagesPartie } from "@/components/solo/reglages/ReglagesPartie";
import { DEFAULT_TABLE_SETTINGS, type CampaignTableSettingsPatch } from "@/src/core/campaigns/tableSettings";
import { mergeRecit } from "@/src/core/campaigns/recit";
import { drawGameSeed, isGameSeed } from "@/src/core/worldgen/gameSeed";
import { lancerPartieSoloAction } from "./actions";
import PeuplesDeLaCarte from "@/components/solo/nouvellePartie/PeuplesDeLaCarte";
import { chargerLesEspeces } from "@/lib/histoire/especes";
import type { PeupleDeCarte } from "@/src/core/worldgen/azgaar/peuples";
import type { EspeceDePeuple } from "@/src/core/worldgen/longevite";
import MondeNeuf from "@/components/solo/nouvellePartie/MondeNeuf";
import Choix from "@/components/solo/reglages/Choix";
import ReglagesDuMonde from "@/components/solo/reglages/ReglagesDuMonde";
import type { ReglagesDuMonde as Reglages } from "@/src/core/worldgen/reglagesDuMonde";
import type { PresentDuMonde } from "@/src/core/worldgen/history/histoireDuMonde";
import { memesReglages, type ReglagesDeCarte } from "@/lib/monde/reglagesDeCarte";
import { useCarteNeuve } from "@/lib/monde/useCarteNeuve";
import SectionTemps from "@/components/solo/nouvellePartie/SectionTemps";
import { calendrierDeLaPartie, type TempsDeLaPartie } from "@/lib/solo/nouvellePartie";
import { WORLD_AGE_MAX, WORLD_AGE_MIN } from "@/src/core/worldgen/azgaar/bornes";

type Source = "neuf" | "vierge" | "monde" | "carte";

const CHAMP = "rounded-md border border-edge bg-transparent px-2.5 py-1.5 text-sm text-ink outline-none";

/** Une carte d'Azgaar se reconnaît à sa version et à ses villes (même test que `ImportWorldForm`). */
function estUneCarteAzgaar(json: unknown): boolean {
  if (typeof json !== "object" || json === null || !("info" in json) || !("pack" in json)) return false;
  const pack = json.pack;
  return typeof pack === "object" && pack !== null && "burgs" in pack;
}

/** V4-266 — d'où vient le présent d'un monde neuf : de son histoire, ou de la carte générée. */
const PRESENTS = ["histoire", "carte"] as const;
type PresentVoulu = (typeof PRESENTS)[number];

/**
 * V3.2-91 — L'écran « Nouvelle partie ». Un seul écran, en sections
 * repliables ouvertes d'office, avec des valeurs par défaut qui lancent en un
 * clic : un monde vierge sur la première base officielle, une graine tirée,
 * tous les contenus matures coupés. Les réglages viennent du composant
 * partagé avec le volet « Réglages » de l'écran solo (V3.2-105) ; l'écran
 * n'en garde ici que les changements, envoyés à la création.
 */
export default function NouvellePartie({
  rulesets,
  mondes,
  graineInitiale,
  mondeInitial = null,
}: {
  rulesets: { id: string; name: string; is_official_base: boolean }[];
  mondes: { id: string; name: string }[];
  /** Tirée par la page, côté serveur : un tirage au premier rendu donnerait deux graines (serveur et navigateur). */
  graineInitiale: number;
  /** V3.2-78 (point 8) : « Recommencer à neuf » arrive avec le monde d'origine de la partie finie, déjà choisi. Toujours un des `mondes`. */
  mondeInitial?: string | null;
}) {
  const t = useTranslations("partie");
  const router = useRouter();
  const [nom, setNom] = useState(t("monde.nomParDefaut"));
  const [source, setSource] = useState<Source>(mondeInitial ? "monde" : "vierge");
  const [rulesetId, setRulesetId] = useState(rulesets[0]?.id ?? "");
  const [mondeId, setMondeId] = useState(mondeInitial ?? mondes[0]?.id ?? "");
  // V3.2-184 : le fichier lu est gardé, et converti au lancement avec l'âge du monde choisi.
  const [carte, setCarte] = useState<{ json: unknown; resume: string; presentYear: number; minYears: number; peuples: PeupleDeCarte[]; especes: EspeceDePeuple[] } | null>(null);
  // V4-41 : l'espèce de chaque peuple de la carte, par clé de fiche.
  const [especesDesPeuples, setEspecesDesPeuples] = useState<Record<string, string>>({});
  const [temps, setTemps] = useState<TempsDeLaPartie>({ calendrier: "gregorian", depart: { mode: "random" }, annee: 1 });
  const [ageMonde, setAgeMonde] = useState(WORLD_AGE_MIN);
  const [lectureCarte, setLectureCarte] = useState(false);
  const [graine, setGraine] = useState(String(graineInitiale));
  const [patch, setPatch] = useState<CampaignTableSettingsPatch>({});
  const [occupe, setOccupe] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  // V3.2-197 : l'histoire de la carte se calcule dans un Web Worker ; la frise se dessine siècle par siècle.
  const histoire = useCalculDeLHistoire();
  // V4-245 : la carte tirée de la graine, dans le navigateur ; elle ne vaut que pour la graine et les réglages affichés.
  const { carte: neuve, generer: genererLaCarteNeuve, annuler: annulerLaCarteNeuve } = useCarteNeuve();
  const [reglagesDeCarte, setReglagesDeCarte] = useState<ReglagesDeCarte>({});
  // V4-277 : ce que l'histoire de la carte simule.
  const [reglagesDuMonde, setReglagesDuMonde] = useState<Reglages>({});
  // V4-266 : le présent d'un monde neuf sort de l'histoire, sauf si la personne préfère celui de la carte. Fixé à la création.
  const [presentDuMonde, setPresentDuMonde] = useState<PresentVoulu>("histoire");
  /** Le monde est créé, mais son présent n'est pas celui du premier essai : on le dit avant d'y entrer. */
  const [cree, setCree] = useState<{ slug: string; present: PresentDuMonde } | null>(null);
  const [nomPropose, setNomPropose] = useState(nom);

  const valeurs: ValeursReglagesPartie = {
    recit: mergeRecit(DEFAULT_TABLE_SETTINGS.recit, patch.recit),
    solo_show_outcome: patch.solo_show_outcome ?? DEFAULT_TABLE_SETTINGS.solo_show_outcome,
    solo_permadeath: patch.solo_permadeath ?? DEFAULT_TABLE_SETTINGS.solo_permadeath,
    solo_hunger_thirst: patch.solo_hunger_thirst ?? DEFAULT_TABLE_SETTINGS.solo_hunger_thirst,
    solo_lifestyle: patch.solo_lifestyle !== undefined ? patch.solo_lifestyle : DEFAULT_TABLE_SETTINGS.solo_lifestyle,
    solo_costly_components: patch.solo_costly_components ?? DEFAULT_TABLE_SETTINGS.solo_costly_components,
    solo_intrigue_density: patch.solo_intrigue_density ?? DEFAULT_TABLE_SETTINGS.solo_intrigue_density,
    solo_destiny: patch.solo_destiny ?? DEFAULT_TABLE_SETTINGS.solo_destiny,
    solo_road_danger: patch.solo_road_danger ?? DEFAULT_TABLE_SETTINGS.solo_road_danger,
  };
  const graineNombre = Number(graine);
  const graineValable = isGameSeed(graineNombre);
  const neuveAJour = neuve.phase === "prete" && neuve.graine === graineNombre && memesReglages(neuve.reglages, reglagesDeCarte);
  /** La carte dont naîtra le monde : le fichier importé, ou la carte tirée de la graine et des réglages affichés. */
  const carteDuMonde =
    source === "carte" ? carte : source === "neuf" && neuve.phase === "prete" && neuveAJour ? { json: neuve.json, presentYear: neuve.apercu.anneePresente, minYears: neuve.apercu.dureeMinimum } : null;
  const pret = nom.trim() !== "" && graineValable && (source === "vierge" ? rulesetId !== "" : source === "monde" ? mondeId !== "" : carteDuMonde !== null);

  /** Le nom de la carte devient celui de la partie, sauf si la personne en a écrit un. */
  function proposerUnNom(propose: string) {
    setNom((avant) => (avant === nomPropose ? propose.slice(0, 100) : avant));
    setNomPropose(propose.slice(0, 100));
  }

  async function genererLeMonde(g: number) {
    setErreur(null);
    const apercu = await genererLaCarteNeuve(g, reglagesDeCarte);
    if (apercu) proposerUnNom(apercu.nom);
  }

  function choisirLaSource(cle: Source) {
    setSource(cle);
    if (cle !== "neuf") annulerLaCarteNeuve();
    else if (graineValable && !neuveAJour) void genererLeMonde(graineNombre);
  }

  function changer(p: CampaignTableSettingsPatch) {
    setPatch((avant) => ({ ...avant, ...p, ...(p.recit || avant.recit ? { recit: { ...avant.recit, ...p.recit } } : {}) }));
  }

  async function lireCarte(fichier: File | undefined) {
    setCarte(null);
    setErreur(null);
    if (!fichier) return;
    setLectureCarte(true);
    try {
      const json: unknown = JSON.parse(await fichier.text());
      if (!estUneCarteAzgaar(json)) {
        setErreur(t("monde.carteErreur"));
        return;
      }
      // Chargé à la demande : le convertisseur n'alourdit pas l'écran, et le fichier ne transite pas par une fonction Vercel.
      const [{ azgaarFileToWorldExport }, { peuplesDeLaCarte, choixDOffice }, especes] = await Promise.all([
        import("@/src/core/worldgen/azgaar/toWorldExport"),
        import("@/src/core/worldgen/azgaar/peuples"),
        chargerLesEspeces(),
      ]);
      const { summary } = azgaarFileToWorldExport(json);
      const peuples = peuplesDeLaCarte(json);
      setCarte({ json, resume: `« ${summary.name} », ${summary.notables} villes notables, ${summary.sites} lieux en tout`, presentYear: summary.presentYear, minYears: summary.minYears, peuples, especes });
      setEspecesDesPeuples(choixDOffice(peuples));
      proposerUnNom(summary.name);
    } catch (e) {
      console.error("Carte Azgaar illisible", e);
      setErreur(t("monde.carteErreur"));
    } finally {
      setLectureCarte(false);
    }
  }

  /** Un tirage neuf à chaque clic ; le choix gardé est celui que l'écran montre. */
  async function tirerLesPeuples() {
    if (!carte) return;
    const { tirerLesEspeces } = await import("@/src/core/worldgen/azgaar/peuples");
    setEspecesDesPeuples(tirerLesEspeces(carte.peuples, carte.especes.map((e) => e.key), drawGameSeed()));
  }

  async function lancer() {
    if (!pret || occupe || cree) return;
    setOccupe(true);
    setErreur(null);
    try {
      if (carteDuMonde) {
        const { choixDOffice, especesChoisies, peuplesDeLaCarte } = await import("@/src/core/worldgen/azgaar/peuples");
        // V4-41 : les peuples d'une carte importée suivent le choix de l'écran ; ceux d'un monde neuf, leur nom, comme un import qu'on ne retouche pas.
        const importee = source === "carte" ? carte : null;
        const especes = especesChoisies(importee ? especesDesPeuples : choixDOffice(peuplesDeLaCarte(carteDuMonde.json)), importee ? importee.especes : await chargerLesEspeces());
        const calcule = await histoire.lancer({ json: carteDuMonde.json, years: ageMonde, ...(especes ? { especes } : {}), reglages: reglagesDuMonde, ...(source === "neuf" && presentDuMonde === "histoire" ? { presentLibre: true } : {}) });
        // Annulé : rien n'est écrit, l'écran reste tel quel.
        if (!calcule) return;
        const { data, summary } = calcule;
        // La carte passe par la route d'import (trop lourde pour une action serveur), puis le calendrier et les réglages par leurs routes.
        const res = await fetch("/api/worlds/import", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ mode: "solo", data: { ...data, world: { ...data.world, name: nom.trim() } }, worldSeed: graineNombre }),
        });
        const corps = (await res.json().catch(() => null)) as { error?: string; world?: { slug: string }; campaign?: { id: string } } | null;
        if (!res.ok || !corps?.world || !corps.campaign) {
          setErreur(corps?.error ?? t("nouvelle.erreur"));
          return;
        }
        // V3.2-184 : le calendrier choisi, sa date du jour à l'année de la carte.
        const calendrier = calendrierDeLaPartie({ ...temps, annee: carteDuMonde.presentYear }, graineNombre);
        const c = await fetch(`/api/worlds/${corps.world.slug}/calendar`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(calendrier) });
        if (!c.ok) console.error("Calendrier de la nouvelle partie non écrit", c.status);
        if (Object.keys(patch).length > 0) {
          const r = await fetch(`/api/campaigns/${corps.campaign.id}/table-settings`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(patch) });
          if (!r.ok) console.error("Réglages de la nouvelle partie non écrits", r.status);
        }
        if (summary.present && summary.present.essais > 1) {
          setCree({ slug: corps.world.slug, present: summary.present });
          return;
        }
        router.push(`/m/${corps.world.slug}/joueur`);
        return;
      }
      const commun = { name: nom.trim(), worldSeed: graineNombre, reglages: patch };
      const resultat = await lancerPartieSoloAction(source === "vierge" ? { ...commun, source, rulesetId, temps } : { ...commun, source: "monde", sourceWorldId: mondeId });
      if (resultat?.error) setErreur(resultat.error);
    } catch (e) {
      console.error("Lancement de la partie en échec", e);
      setErreur(t("nouvelle.erreur"));
    } finally {
      setOccupe(false);
    }
  }

  const choixSource = (cle: Source, titre: string, aide: string, desactive = false) => (
    <label className={`flex items-start gap-2 rounded-md border px-3 py-2 text-sm ${source === cle ? "border-accent bg-accent/10" : "border-edge"} ${desactive ? "opacity-50" : "cursor-pointer"}`}>
      <input type="radio" name="source" checked={source === cle} disabled={desactive} onChange={() => choisirLaSource(cle)} className="mt-1" />
      <span className="flex flex-col">
        <span className="text-ink">{titre}</span>
        <span className="text-xs text-ink-muted">{aide}</span>
      </span>
    </label>
  );

  const sectionMonde = (
    <Section titre={t("monde.titre")}>
      <label className="flex flex-col gap-1">
        <span className="text-xs text-ink-muted">{t("monde.nom")}</span>
        <input value={nom} maxLength={100} onChange={(e) => setNom(e.target.value)} className={CHAMP} />
      </label>
      <div className="flex flex-col gap-2" role="radiogroup" aria-label={t("monde.depart")}>
        <span className="text-xs text-ink-muted">{t("monde.depart")}</span>
        {choixSource("neuf", t("neuf.titre"), t("neuf.aide"))}
        {source === "neuf" && (
          <MondeNeuf
            carte={neuve}
            aJour={neuveAJour}
            reglages={reglagesDeCarte}
            onReglages={setReglagesDeCarte}
            graine={graineValable ? graineNombre : null}
            occupe={occupe}
            onGenerer={() => void genererLeMonde(graineNombre)}
            onAutre={() => {
              const g = drawGameSeed();
              setGraine(String(g));
              void genererLeMonde(g);
            }}
            onAnnuler={annulerLaCarteNeuve}
            onImporter={() => choisirLaSource("carte")}
          />
        )}
        {choixSource("vierge", t("monde.vierge"), t("monde.viergeAide"))}
        {choixSource("monde", t("monde.mien"), mondes.length > 0 ? t("monde.mienAide") : t("monde.aucunMonde"), mondes.length === 0)}
        {source === "monde" && (
          <Dropdown value={mondeId} onChange={setMondeId} options={mondes.map((m) => ({ value: m.id, label: m.name }))} aria-label={t("monde.choisirMonde")} size="md" />
        )}
        {choixSource("carte", t("monde.carte"), t("monde.carteAide"))}
        {source === "carte" && (
          <div className="flex flex-col gap-1">
            <input type="file" accept="application/json,.json" onChange={(e) => void lireCarte(e.target.files?.[0])} className="text-sm text-ink" />
            {lectureCarte && <span className="text-xs text-ink-muted">{t("monde.carteLecture")}</span>}
            {carte && <span className="text-xs text-ink-muted">{t("monde.carteLue", { resume: carte.resume })}</span>}
            {carte && (
              <PeuplesDeLaCarte
                peuples={carte.peuples}
                especes={carte.especes}
                choix={especesDesPeuples}
                onChoix={(peuple, espece) => setEspecesDesPeuples((avant) => ({ ...avant, [peuple]: espece }))}
                onTirer={() => void tirerLesPeuples()}
                onTousHumains={() => setEspecesDesPeuples(Object.fromEntries(carte.peuples.map((p) => [p.id, "human"])))}
              />
            )}
          </div>
        )}
      </div>
      <div className="flex flex-col gap-1">
        <span className="text-xs text-ink-muted">{t("monde.graine")}</span>
        <div className="flex flex-wrap items-center gap-2">
          <input
            value={graine}
            inputMode="numeric"
            onChange={(e) => setGraine(e.target.value.replace(/\D/g, "").slice(0, 10))}
            aria-invalid={!graineValable}
            className={`${CHAMP} w-36 tabular-nums ${graineValable ? "" : "border-danger"}`}
          />
          <button type="button" onClick={() => setGraine(String(drawGameSeed()))} className="rounded-full border border-edge px-3 py-1 text-xs text-ink transition-colors hover:bg-panel-raised">
            {t("monde.retirer")}
          </button>
        </div>
        <span className="text-xs text-ink-muted">{t("monde.graineAide")}</span>
      </div>
      {source === "vierge" && (
        <label className="flex flex-col gap-1">
          <span className="text-xs text-ink-muted">{t("monde.regles")}</span>
          <Dropdown
            value={rulesetId}
            onChange={setRulesetId}
            options={rulesets.map((r) => ({ value: r.id, label: r.name, groupe: r.is_official_base ? "Bases officielles" : "Mes rulesets" }))}
            aria-label={t("monde.regles")}
            size="md"
          />
        </label>
      )}
      {source === "monde" && <span className="text-xs text-ink-muted">{t("monde.reglesSource")}</span>}
    </Section>
  );

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-4">
      <Link href="/" className="w-fit text-xs text-ink-muted transition-colors hover:text-ink">
        {t("nouvelle.retour")}
      </Link>
      <div className="flex flex-col gap-1">
        <h1 className="font-display text-2xl font-bold text-ink">{t("nouvelle.titre")}</h1>
        <p className="text-sm text-ink-soft">{t("nouvelle.intro")}</p>
      </div>
      <ReglagesPartie
        valeurs={valeurs}
        onChange={changer}
        occupe={occupe}
        avant={
          <>
            {sectionMonde}
            <SectionTemps
              source={source === "neuf" ? "carte" : source}
              temps={temps}
              onChange={setTemps}
              graine={graineValable ? graineNombre : null}
              anneeCarte={carteDuMonde?.presentYear ?? null}
              ageMonde={ageMonde}
              onAgeMonde={(age) => {
                // V3.2-197 : un autre âge du monde arrête le calcul en cours (rien n'est écrit).
                histoire.annuler();
                setAgeMonde(age);
              }}
              ageMinimum={carteDuMonde?.minYears ?? null}
              ageBornes={{ min: WORLD_AGE_MIN, max: WORLD_AGE_MAX }}
            />
            {(source === "neuf" || source === "carte") && (
              <Section titre={t("histoire.titre")} aide={t("histoire.aideDepart")}>
                {source === "neuf" && (
                  <Choix
                    libelle={t("histoire.present.titre")}
                    options={PRESENTS.map((x) => ({ valeur: x, texte: t(`histoire.present.${x}`) }))}
                    actuelle={presentDuMonde}
                    aide={t(`histoire.present.${presentDuMonde}Aide`)}
                    occupe={occupe}
                    onChange={(x) => {
                      histoire.annuler();
                      setPresentDuMonde(x);
                    }}
                  />
                )}
                <ReglagesDuMonde
                  valeurs={reglagesDuMonde}
                  occupe={occupe}
                  onChange={(p) => {
                    // Comme l'âge du monde : un autre réglage arrête le calcul en cours.
                    histoire.annuler();
                    setReglagesDuMonde((avant) => ({ ...avant, ...p }));
                  }}
                />
              </Section>
            )}
          </>
        }
      />
      {erreur && (
        <p role="alert" className="text-sm text-danger">
          {erreur}
        </p>
      )}
      {cree ? (
        <div role="status" className="flex flex-col items-start gap-3 rounded-md border border-edge bg-panel px-4 py-3 text-sm text-ink">
          <p>{cree.present.source === "carte" ? t("histoire.present.repli", { essais: cree.present.essais }) : t("histoire.present.rejoue", { essais: cree.present.essais })}</p>
          <button type="button" onClick={() => router.push(`/m/${cree.slug}/joueur`)} className="w-fit rounded-full bg-accent px-6 py-3 text-base font-semibold text-accent-ink transition-colors hover:bg-accent-hover">
            {t("histoire.present.entrer")}
          </button>
        </div>
      ) : (
        <button
          type="button"
          disabled={!pret}
          aria-disabled={occupe}
          onClick={() => void lancer()}
          className="w-fit rounded-full bg-accent px-6 py-3 text-base font-semibold text-accent-ink transition-colors hover:bg-accent-hover disabled:opacity-50"
        >
          {occupe ? t("nouvelle.lancement") : t("nouvelle.lancer")}
        </button>
      )}
      {histoire.enCours && <FriseDuCalcul avancements={histoire.avancements} onAnnuler={histoire.annuler} />}
    </div>
  );
}
