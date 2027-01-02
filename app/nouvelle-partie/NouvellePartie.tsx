"use client";

import { useRef, useState } from "react";
import Link from "@/components/shared/Lien";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useSurLaMachine } from "@/components/shell/Cote";
import Dropdown from "@/components/shared/Dropdown";
import FriseDuCalcul from "@/components/shared/FriseDuCalcul";
import { useCalculDeLHistoire } from "@/lib/histoire/useCalculDeLHistoire";
import ReglagesPartie, { Section, type ValeursReglagesPartie } from "@/components/solo/reglages/ReglagesPartie";
import { DEFAULT_TABLE_SETTINGS, type CampaignTableSettingsPatch } from "@/src/core/campaigns/tableSettings";
import { mergeRecit } from "@/src/core/campaigns/recit";
import { drawGameSeed, isGameSeed } from "@/src/core/worldgen/gameSeed";
import { lancerPartieSoloAction } from "./actions";
import PeuplesDeLaCarte from "@/components/solo/nouvellePartie/PeuplesDeLaCarte";
import EspecesDuMonde, { ESPECES_D_OFFICE, especesValables, type EspecesVoulues } from "@/components/solo/nouvellePartie/EspecesDuMonde";
import { useReglesDuDepart } from "@/lib/histoire/useReglesDuDepart";
import { defautsDuProfil, sansLesDomaines } from "@/src/core/campaigns/registreDesReglages";
import { sourcesDeLaPartie, sourcesParDefaut, type SourcesChoisies } from "@/src/core/rules/profil";
import { avecLesVies, choixDOffice, especesChoisies, tirerLesEspeces, type PeupleDeCarte } from "@/src/core/worldgen/azgaar/especesDesPeuples";
import Lancement, { type Erreur } from "@/components/solo/nouvellePartie/Lancement";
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
 * clic : un monde vierge sur le SRD 5.2, une graine tirée,
 * tous les contenus matures coupés. Les réglages viennent du composant
 * partagé avec le volet « Réglages » de l'écran solo (V3.2-105) ; l'écran
 * n'en garde ici que les changements, envoyés à la création.
 */
export default function NouvellePartie({
  rulesets,
  rulesetParDefaut,
  mondes,
  graineInitiale,
  mondeInitial = null,
}: {
  rulesets: { id: string; name: string; is_official_base: boolean }[];
  /** V4-418 : le SRD 5.2, ce que recevait déjà toute carte ; sinon le premier de la liste. */
  rulesetParDefaut: string | null;
  /** V5-28 : `rulesetId`, les règles que la copie garderait. */
  mondes: { id: string; name: string; rulesetId: string | null }[];
  /** Tirée par la page, côté serveur : un tirage au premier rendu donnerait deux graines (serveur et navigateur). */
  graineInitiale: number;
  /** V3.2-78 (point 8) : « Recommencer à neuf » arrive avec le monde d'origine de la partie finie, déjà choisi. Toujours un des `mondes`. */
  mondeInitial?: string | null;
}) {
  const t = useTranslations("partie");
  const surLaMachine = useSurLaMachine();
  const router = useRouter();
  const [nom, setNom] = useState(t("monde.nomParDefaut"));
  const [source, setSource] = useState<Source>(mondeInitial ? "monde" : "vierge");
  const [rulesetId, setRulesetId] = useState(rulesetParDefaut ?? "");
  const [mondeId, setMondeId] = useState(mondeInitial ?? mondes[0]?.id ?? "");
  // V3.2-184 : le fichier lu est gardé, et converti au lancement avec l'âge du monde choisi.
  const [carte, setCarte] = useState<{ json: unknown; resume: string; presentYear: number; minYears: number; peuples: PeupleDeCarte[] } | null>(null);
  // V4-419 : la présence et la longévité de chaque espèce, et les peuples d'une carte importée repris à la main (V4-41).
  const [especesVoulues, setEspecesVoulues] = useState<EspecesVoulues>(ESPECES_D_OFFICE);
  const [peuplesRepris, setPeuplesRepris] = useState<Record<string, string>>({});
  // V5-28 : sans carte, les règles ne se lisent que pour savoir si elles ont des classes ; une base officielle en a toujours.
  const reglesDuDepart = source === "monde" ? (mondes.find((m) => m.id === mondeId)?.rulesetId ?? "") : rulesetId;
  const regles = useReglesDuDepart(reglesDuDepart, source === "neuf" || source === "carte" || !rulesets.some((r) => r.id === reglesDuDepart && r.is_official_base));
  const especes = regles?.especes ?? null;
  const [temps, setTemps] = useState<TempsDeLaPartie>({ calendrier: "gregorian", depart: { mode: "random" }, annee: 1 });
  const [ageMonde, setAgeMonde] = useState(WORLD_AGE_MIN);
  const [lectureCarte, setLectureCarte] = useState(false);
  const [graine, setGraine] = useState(String(graineInitiale));
  const [patch, setPatch] = useState<CampaignTableSettingsPatch>({});
  const [occupe, setOccupe] = useState(false);
  const [erreur, setErreur] = useState<Erreur | null>(null);
  // V3.2-197 : l'histoire de la carte se calcule dans un Web Worker ; la frise se dessine siècle par siècle.
  const histoire = useCalculDeLHistoire();
  const dernierCalcul = useRef<{ json: unknown; cle: string; calcule: NonNullable<Awaited<ReturnType<typeof histoire.lancer>>> } | null>(null);
  // V4-245 : la carte tirée de la graine, dans le navigateur ; elle ne vaut que pour la graine et les réglages affichés.
  const { carte: neuve, generer: genererLaCarteNeuve, annuler: annulerLaCarteNeuve } = useCarteNeuve();
  const [reglagesDeCarte, setReglagesDeCarte] = useState<ReglagesDeCarte>({});
  // V4-277 : ce que l'histoire de la carte simule. V4-417 : l'écran ne garde que les choix de la personne ; le profil des règles donne les autres.
  const [reglagesChoisis, setReglagesChoisis] = useState<Reglages>({});
  const reglagesDuMonde: Reglages = { ...(regles?.profil && regles.contenu ? defautsDuProfil(sourcesParDefaut(regles.profil, regles.contenu)) : {}), ...reglagesChoisis };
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
    harmonisation: patch.harmonisation !== undefined ? patch.harmonisation : DEFAULT_TABLE_SETTINGS.harmonisation,
    aging: patch.aging ?? DEFAULT_TABLE_SETTINGS.aging,
    gods: patch.gods ?? DEFAULT_TABLE_SETTINGS.gods,
  };
  const graineNombre = Number(graine);
  const graineValable = isGameSeed(graineNombre);
  const neuveAJour = neuve.phase === "prete" && neuve.graine === graineNombre && memesReglages(neuve.reglages, reglagesDeCarte);
  /** La carte dont naîtra le monde : le fichier importé, ou la carte tirée de la graine et des réglages affichés. */
  // V5-81 : un monde né de l'histoire part de ses propres peuples ; celui de la carte, des siens.
  const departNeuf = neuve.phase === "prete" ? ((presentDuMonde === "histoire" && neuve.apercu.deLaTerre) || neuve.apercu.deLaCarte) : null;
  const carteDuMonde =
    source === "carte" ? carte : source === "neuf" && neuve.phase === "prete" && neuveAJour && departNeuf ? { json: neuve.json, presentYear: neuve.apercu.anneePresente, minYears: departNeuf.dureeMinimum, peuples: departNeuf.peuples } : null;
  /** L'espèce de chaque peuple : celle de sa langue ou le tirage selon les parts, à la graine de la partie, puis ce qui est repris à la main. */
  const especesDes = (peuples: readonly PeupleDeCarte[]): Record<string, string> => ({
    ...(especesVoulues.mode === "carte" || !especes ? choixDOffice(peuples) : tirerLesEspeces(peuples, especes.map((e) => e.key), graineValable ? graineNombre : 1, especesVoulues.presences)),
    ...Object.fromEntries(peuples.flatMap((p) => (peuplesRepris[p.id] ? [[p.id, peuplesRepris[p.id]!]] : []))),
  });
  const pret = nom.trim() !== "" && graineValable && (source === "monde" ? mondeId !== "" : rulesetId !== "" && (source === "vierge" || (carteDuMonde !== null && especes !== null && especesValables(especesVoulues, especes))));

  /** Le nom de la carte devient celui de la partie, sauf si la personne en a écrit un. */
  function proposerUnNom(propose: string) {
    setNom((avant) => (avant === nomPropose ? propose.slice(0, 100) : avant));
    setNomPropose(propose.slice(0, 100));
  }

  async function genererLeMonde(g: number) {
    setErreur(null);
    setPeuplesRepris({});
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
        setErreur({ message: t("monde.carteErreur"), lancement: false });
        return;
      }
      // Chargé à la demande : le convertisseur n'alourdit pas l'écran, et le fichier ne transite pas par une fonction Vercel.
      const [{ azgaarFileToWorldExport }, { peuplesDeLaCarte }] = await Promise.all([
        import("@/src/core/worldgen/azgaar/toWorldExport"),
        import("@/src/core/worldgen/azgaar/peuples"),
      ]);
      const { summary } = azgaarFileToWorldExport(json);
      const peuples = peuplesDeLaCarte(json);
      setCarte({ json, resume: `« ${summary.name} », ${summary.notables} villes notables, ${summary.sites} lieux en tout`, presentYear: summary.presentYear, minYears: summary.minYears, peuples });
      setPeuplesRepris({});
      proposerUnNom(summary.name);
    } catch (e) {
      console.error("Carte Azgaar illisible", e);
      setErreur({ message: t("monde.carteErreur"), lancement: false });
    } finally {
      setLectureCarte(false);
    }
  }

  async function lancer() {
    if (!pret || occupe || cree) return;
    setOccupe(true);
    setErreur(null);
    try {
      if (carteDuMonde) {
        // V4-41, V4-419 : sans rien toucher, chaque peuple a l'espèce que dit sa langue, comme un import qu'on ne retouche pas.
        const choisies = especesChoisies(especesDes(carteDuMonde.peuples), especes ?? [], especesVoulues.vies);
        const demande = { json: carteDuMonde.json, years: ageMonde, ...(choisies ? { especes: choisies } : {}), reglages: reglagesDuMonde, ...(regles?.sorts ? { sorts: regles.sorts } : {}), ...(source === "neuf" && presentDuMonde === "histoire" ? { presentLibre: true } : {}) };
        // V4-421 : après un échec de l'écriture, la même demande ne refait pas des siècles d'histoire.
        const cle = JSON.stringify({ ...demande, json: null });
        const garde = dernierCalcul.current;
        const calcule = garde && garde.json === demande.json && garde.cle === cle ? garde.calcule : await histoire.lancer(demande);
        // Annulé : rien n'est écrit, l'écran reste tel quel.
        if (!calcule) return;
        dernierCalcul.current = { json: demande.json, cle, calcule };
        const { data, summary } = calcule;
        // V4-416 : le serveur vérifie ces sources contre le jeu de règles, et garde celles qui n'ont pas leur propre réglage.
        const { langues, prix, objets } = sourcesDeLaPartie(null, reglagesDuMonde);
        const sources: SourcesChoisies = { ...(regles?.contenu ? { langues, prix, objets } : {}), ...(Object.keys(especesVoulues.vies).length > 0 ? { longevite: "monde" } : {}) };
        // La carte passe par la route d'import (trop lourde pour une action serveur), avec ses règles, son calendrier et ses réglages : une seule écriture (V4-421).
        const res = await fetch("/api/worlds/import", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            mode: "solo",
            data: { ...data, world: { ...data.world, name: nom.trim() } },
            worldSeed: graineNombre,
            rulesetId,
            // V3.2-184 : le calendrier choisi, sa date du jour à l'année de la carte.
            calendar: calendrierDeLaPartie({ ...temps, annee: carteDuMonde.presentYear }, graineNombre),
            reglages: patch,
            sources,
          }),
        });
        const corps = (await res.json().catch(() => null)) as { error?: string; world?: { slug: string } } | null;
        if (!res.ok || !corps?.world) {
          setErreur({ message: corps?.error ?? t("nouvelle.erreur"), lancement: true });
          return;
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
      if (resultat?.error) setErreur({ message: resultat.error, lancement: true });
    } catch (e) {
      console.error("Lancement de la partie en échec", e);
      setErreur({ message: t("nouvelle.erreur"), lancement: true });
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
      {source === "monde" ? (
        <span className="text-xs text-ink-muted">{t("monde.reglesSource")}</span>
      ) : (
        <label className="flex flex-col gap-1">
          <span className="text-xs text-ink-muted">{t("monde.regles")}</span>
          <Dropdown
            value={rulesetId}
            onChange={(id) => {
              // V4-419 : ces réglages parlaient des espèces d'un autre jeu de règles.
              histoire.annuler();
              setRulesetId(id);
              setEspecesVoulues(ESPECES_D_OFFICE);
              setPeuplesRepris({});
              // V4-417 : les langues et les prix reprennent la source du nouveau profil.
              setReglagesChoisis(sansLesDomaines);
            }}
            options={rulesets.map((r) => ({ value: r.id, label: r.name, groupe: r.is_official_base ? "Bases officielles" : "Mes rulesets" }))}
            aria-label={t("monde.regles")}
            size="md"
          />
          {surLaMachine && rulesets.every((r) => r.is_official_base) && (
            <span className="text-xs text-ink-muted">
              {t("monde.sesRegles")}{" "}
              <Link href="/?vue=compte#compte-section-regles" className="text-accent hover:text-accent-hover">
                {t("monde.copierSesRegles")}
              </Link>
            </span>
          )}
        </label>
      )}
      <div className="flex flex-col gap-2" role="radiogroup" aria-label={t("monde.depart")}>
        <span className="text-xs text-ink-muted">{t("monde.depart")}</span>
        {choixSource("neuf", t("neuf.titre"), t("neuf.aide"))}
        {source === "neuf" && (
          <MondeNeuf
            carte={neuve}
            depart={departNeuf}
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
        sansClasses={regles?.profil === "sans_classes"}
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
              <EspecesDuMonde
                especes={especes}
                voulues={especesVoulues}
                occupe={occupe}
                onChange={(v) => {
                  histoire.annuler();
                  setEspecesVoulues(v);
                }}
              >
                {carteDuMonde && especes && (
                  <PeuplesDeLaCarte peuples={carteDuMonde.peuples} especes={avecLesVies(especes, especesVoulues.vies)} choix={especesDes(carteDuMonde.peuples)} onChoix={(peuple, espece) => setPeuplesRepris((avant) => ({ ...avant, [peuple]: espece }))} />
                )}
              </EspecesDuMonde>
            )}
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
                  contenu={regles?.contenu}
                  occupe={occupe}
                  onChange={(p) => {
                    // Comme l'âge du monde : un autre réglage arrête le calcul en cours.
                    histoire.annuler();
                    setReglagesChoisis((avant) => ({ ...avant, ...p }));
                  }}
                />
              </Section>
            )}
          </>
        }
      />
      {cree ? (
        <div role="status" className="flex flex-col items-start gap-3 rounded-md border border-edge bg-panel px-4 py-3 text-sm text-ink">
          <p>{cree.present.source === "carte" ? t("histoire.present.repli", { essais: cree.present.essais }) : t("histoire.present.rejoue", { essais: cree.present.essais })}</p>
          <button type="button" onClick={() => router.push(`/m/${cree.slug}/joueur`)} className="w-fit rounded-full bg-accent px-6 py-3 text-base font-semibold text-accent-ink transition-colors hover:bg-accent-hover">
            {t("histoire.present.entrer")}
          </button>
        </div>
      ) : (
        <Lancement erreur={erreur} pret={pret} occupe={occupe} onLancer={() => void lancer()} />
      )}
      {histoire.enCours && <FriseDuCalcul avancements={histoire.avancements} onAnnuler={histoire.annuler} />}
    </div>
  );
}
