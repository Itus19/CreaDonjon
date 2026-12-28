"use client";

import { useState, useSyncExternalStore } from "react";
import { useTranslations } from "next-intl";
import {
  CASE_M,
  arrondiPose,
  caseLibre,
  casesEntre,
  casesRestantes,
  echelleBarre,
  metresVersEcran,
  panDeMurSous,
  pixelsParMetre,
  jetonSeGlisse,
  positionAffichee,
  prisParLaPose,
  repartir,
  zonesPeintes,
  type DemandeDePose,
  type JetonPlan,
  type Lumiere,
  type MouvementRecu,
  type PanDeMurTouche,
  type Point,
  type ZoneDurable,
} from "@/lib/ui/planCombat";
import type { CorpsDeMur } from "@/lib/ui/planCombatApi";
import { CHOIX_PAR_DEFAUT, ELAN_MIN_METRES, abonnerAllure, allureDe } from "@/lib/ui/allureDuTour";
import { traceDElan, type Obstacle } from "@/src/core/rules/obstaclesDuCombat";
import BandeauDePose from "./plan/BandeauDePose";
import BarreDuPlan from "./plan/BarreDuPlan";
import { BarreDesObstacles, BarreDuPiege } from "./plan/BarresDePeinture";
import CalqueJetons from "./plan/CalqueJetons";
import { CalqueTenebres, VoileDeLumiere } from "./plan/CalqueLumiere";
import { TexteDeMesure, TraceDElan, TraitDeMesure } from "./plan/CalqueMesures";
import CalqueMurs from "./plan/CalqueMurs";
import CalquePieges from "./plan/CalquePieges";
import CalquePose from "./plan/CalquePose";
import { CalqueTerrain, GrilleDuPlan, LegendeDuTerrain, MotifsDeTerrain } from "./plan/CalqueTerrain";
import { CalqueAuras, CalqueToiles, CalqueZones, LegendeDesAuras } from "./plan/CalqueZones";
import CartesDePan from "./plan/CartesDePan";
import type { Dessin } from "./plan/dessin";
import type { AuraDuPlan, OutilDeLEcran, PiegeSurLePlan } from "./plan/outilDuPlan";
import ReserveDuPlan from "./plan/ReserveDuPlan";
import { useEnvoisDuPlan } from "./plan/useEnvoisDuPlan";
import { useGestesDuPlan } from "./plan/useGestesDuPlan";
import { usePoseDuPlan } from "./plan/usePoseDuPlan";
import { useVueDuPlan } from "./plan/useVueDuPlan";

/**
 * V3.1-170 (ADR 0077) — le plan du combat : une surface sans grille où les
 * jetons se posent, en mètres. Se déplace et se zoome au doigt (deux doigts) et
 * à la souris (molette) ; un jeton se déplace en le glissant et se pose là où
 * le doigt se lève. Un déplacement = UNE requête, au lâcher (docs/QUOTAS.md).
 *
 * Le composant ne charge rien : les jetons viennent de l'écran qui l'accueille
 * (docs/CABLAGE.md, C1). Le déplacement part par `onDeplacer`, qui lève une
 * erreur au refus ; le jeton revient alors où il était, avec le message de la route.
 *
 * V4-208 : ce fichier assemble. Un calque par fichier dans `plan/` (terrain,
 * pièges, zones, murs, pose, jetons, lumière, mesures), les gestes dans
 * `plan/useGestesDuPlan.ts`. V4-209 : la barre d'outils (`BarreDuPlan`) et un
 * seul mode de pose (`BandeauDePose`, `lib/ui/plan/poses.ts`).
 */

export interface PlanCombatProps {
  jetons: readonly JetonPlan[];
  /** Les jetons que cette personne déplace (le MJ : tous ; la joueuse : le sien). */
  deplacables: (id: string) => boolean;
  /** Sans cette fonction, le plan est en lecture seule. Elle lève une erreur dont le message s'affiche. */
  onDeplacer?: (id: string, position: Point | null) => Promise<MouvementRecu | null>;
  /** « Retirer du plan » (le MJ). */
  retirable?: boolean;
  /** Le jeton de la personne qui regarde. */
  moiId?: string | null;
  /** V4-208 : la peinture que l'écran tient ouverte (le terrain, un piège) ; une seule à la fois. */
  outil?: OutilDeLEcran | null;
  /** V4-209 : la pose qu'une rangée d'action demande à ce plan-ci. Un plan de combat (`combatId`) en prend aussi par `hotesDuPlan`. */
  demande?: DemandeDePose | null;
  /** V3.1-184 : la lumière du combat ; le plan s'assombrit en lumière faible et dans les ténèbres. */
  lumiere?: Lumiere | string | null;
  /** V4-108 (esquisse A) : les zones qui durent, peintes et nommées ; chacune suit son jeton central. */
  zonesDurables?: readonly ZoneDurable[];
  /** Une joueuse ne voit rien dans des ténèbres : la zone opaque se peint par-dessus les jetons. */
  opaquesParDessus?: boolean;
  /** V4-158 : la créature sélectionnée par l'écran (la liste, le volet). Un changement venu d'ailleurs que du plan la désigne ici. */
  selectionId?: string | null;
  /** V4-158 : un jeton touché ou lâché est la créature sélectionnée de l'écran. */
  onSelection?: (id: string) => void;
  /** V4-158 : le plan prend toute la hauteur que son parent lui laisse (l'écran de bataille, où la poignée la règle), au lieu de sa hauteur fixe. */
  remplir?: boolean;
  /** V4-161 : les cases peintes du plan (teintes par sorte, légende sous le plan). En peinture : le brouillon. */
  obstacles?: readonly Obstacle[];
  /** V4-161 (MJ) : le bouton « Obstacles et abris » de la barre du plan. */
  onObstacles?: () => void;
  /** V4-96 (MJ seul) : les pièges posés sur ce plan, hachurés. */
  pieges?: readonly PiegeSurLePlan[];
  /** V4-96 (MJ) : le bouton « Pièges » de la barre du plan. */
  onPieges?: () => void;
  /**
   * V4-143 (esquisse A) : poser un mur par deux touches (ligne : début puis fin ; anneau : centre puis bord), ou
   * retourner son côté actif. Sans cette fonction, les murs se peignent sans boutons. Lève une erreur dont le message s'affiche.
   */
  onMur?: (corps: CorpsDeMur) => Promise<void>;
  /** V4-181 (esquisse A) : la personne qui mène ; elle seule fait s'effondrer les pans voisins d'un pan tombé. */
  mj?: boolean;
  /** V4-179 (esquisse A) : le combat du plan ; avec lui, toucher un pan de mur ouvre sa carte (CA, PV) et « Attaquer ce pan ». */
  combatId?: string;
  /** V4-182 (esquisse A, élan) : le tour en cours (`cleDuTour`), pour lire le saut choisi sous la capsule et tracer l'élan. */
  cleDuTour?: string;
  /**
   * V4-166 (maquette validée de l'écran de bataille) : les auras portées (l'Aura de protection), en cercle doré
   * pointillé autour du jeton de leur porteur, et nommées dans la légende sous le plan. Un porteur sans jeton n'en dessine pas.
   */
  auras?: readonly AuraDuPlan[];
}

export default function PlanCombat({ jetons, deplacables, onDeplacer, retirable = false, moiId = null, outil = null, demande = null, lumiere = null, zonesDurables = [], opaquesParDessus = false, selectionId = null, onSelection, remplir = false, obstacles = [], onObstacles, pieges = [], onPieges, onMur, combatId, mj = false, cleDuTour, auras = [] }: PlanCombatProps) {
  const t = useTranslations("planCombat");
  const { conteneur, cadre, vue, pointEcran, enMetres, glisserVue, pincer, zoomer, cadrerSur } = useVueDuPlan(jetons);
  const { surcharges, erreur, mouvement, poser, envoyerMur } = useEnvoisDuPlan({ jetons, onDeplacer, onMur, actifId: jetons.find((j) => j.actif)?.id ?? null });

  const [glisse, setGlisse] = useState<{ id: string; pos: Point } | null>(null);
  const [choisi, setChoisi] = useState<string | null>(null);
  const [cibleToucher, setCibleToucher] = useState<string | null>(null);
  const [survol, setSurvol] = useState<string | null>(null);
  /** V4-179 : le pan de mur touché (sa carte). */
  const [panTouche, setPanTouche] = useState<PanDeMurTouche | null>(null);

  // V4-158 : la sélection de l'écran. Ce que le plan a lui-même annoncé (`emis`) n'est pas un changement venu d'ailleurs.
  const [selectionVue, setSelectionVue] = useState<string | null>(selectionId);
  const [emis, setEmis] = useState<string | null>(null);
  if (selectionId !== selectionVue) {
    setSelectionVue(selectionId);
    if (selectionId !== null && selectionId === emis) setEmis(null);
    else {
      setChoisi(selectionId);
      setCibleToucher(null);
    }
  }
  function annoncer(id: string) {
    if (!onSelection) return;
    setEmis(id);
    onSelection(id);
  }

  // Les jetons tels qu'on les montre : la surcharge optimiste, puis le jeton en cours de glissé.
  const affiches: JetonPlan[] = jetons.map((j) => ({ ...j, pos: glisse?.id === j.id ? glisse.pos : positionAffichee(j.pos, surcharges[j.id]) }));
  const { poses, reserve } = repartir(affiches);
  // Les cases prises par les autres jetons : un jeton glissé ou posé ne se superpose à aucun.
  const casesPrises = (sauf: string): Point[] => poses.flatMap((j) => (j.id !== sauf ? [j.pos] : []));

  const { pose, ouvrir, toucher, toucherJeton: poserSurUnJeton, viser, annuler, valider } = usePoseDuPlan({
    demande,
    combatId: combatId ?? null,
    enPeinture: outil !== null,
    conteneur,
    jetons: affiches,
    zones: zonesDurables,
    onMur: (corps) => void envoyerMur(corps),
    onSauter: (id, vers) => void poser(id, vers),
  });
  const deplacable = (id: string) => jetonSeGlisse({ envoyable: onDeplacer !== undefined, pose, sien: deplacables(id) });

  // « Tout ranger » : chaque jeton retourne à « À poser », l'un après l'autre (une requête par jeton, comme un retrait à la main).
  async function toutRanger() {
    for (const j of poses) if (deplacables(j.id)) await poser(j.id, null);
    setChoisi(null);
  }

  function toucherJeton(id: string, p: Point) {
    if (pose) return poserSurUnJeton(id, p);
    annoncer(id);
    if (choisi !== null && choisi !== id) {
      setCibleToucher(id);
      return;
    }
    setChoisi(id);
    setCibleToucher(null);
  }

  function toucherFond(p: Point) {
    if (pose) return toucher(p);
    // V4-179 (esquisse A) : un pan de mur sous le doigt ouvre sa carte.
    const sous = combatId ? panDeMurSous(zonesDurables, affiches, p) : null;
    setPanTouche(sous);
    if (sous) return;
    setChoisi(null);
    setCibleToucher(null);
  }

  const gestes = useGestesDuPlan({
    vue: { pointEcran, enMetres, glisserVue, pincer },
    jetons: affiches,
    deplacable,
    peindre: outil?.onPeindre ?? null,
    onGlisser: (id, cible) => {
      const pos = caseLibre(cible, casesPrises(id));
      setGlisse({ id, pos });
      return pos;
    },
    onLacher: (id, pos) => {
      setGlisse(null);
      if (!pos) return;
      void poser(id, arrondiPose(pos));
      annoncer(id);
      setChoisi(id);
      setCibleToucher(null);
    },
    onToucherJeton: toucherJeton,
    onToucherFond: toucherFond,
    onSurvoler: viser,
  });

  // ---- ce qu'on dessine ----

  const k = pixelsParMetre(vue);
  const dessin: Dessin = { ecran: (p) => metresVersEcran(p, vue, cadre), k, casePx: CASE_M * k };
  const echelle = echelleBarre(vue);

  const jetonChoisi = choisi ? affiches.find((j) => j.id === choisi) : undefined;
  const autreId = survol ?? cibleToucher;
  const autre = autreId && autreId !== choisi ? affiches.find((j) => j.id === autreId) : undefined;
  const mesure = jetonChoisi?.pos && autre?.pos ? { de: jetonChoisi, vers: autre, ...casesEntre(jetonChoisi.pos, autre.pos) } : null;

  // V4-155 : pendant qu'on glisse le jeton dont c'est le tour, les cases qu'il lui reste (le mouvement vient de la dernière réponse du serveur).
  const jetonGlisse = glisse ? jetons.find((j) => j.id === glisse.id) : undefined;
  const depart = jetonGlisse?.pos ?? null;
  const mouvementGlisse = mouvement && mouvement.id === glisse?.id ? mouvement : null;
  const restant = glisse && jetonGlisse?.actif && depart && mouvementGlisse ? casesRestantes(mouvementGlisse.vitesse, mouvementGlisse.deplace, casesEntre(depart, glisse.pos).cases) : null;
  // V4-182 (esquisse A, élan) : un saut avec élan pas encore acquis (moins de 3 m courus) : la course de 3 m, derrière le jeton.
  const idGlisse = glisse?.id ?? null;
  const choixDuGlisse = useSyncExternalStore(
    abonnerAllure,
    () => (idGlisse && cleDuTour ? allureDe(idGlisse, cleDuTour) : CHOIX_PAR_DEFAUT),
    () => CHOIX_PAR_DEFAUT,
  );
  const elanPaye = choixDuGlisse.saut?.elan === true && (mouvementGlisse?.deplace ?? 0) < ELAN_MIN_METRES - 1e-9;
  // V4-209 : le même élan pour un saut posé d'une touche (l'outil « Déplacer »).
  const sauteurIds = useSyncExternalStore(
    abonnerAllure,
    () => (cleDuTour && onDeplacer ? poses.filter((j) => deplacables(j.id) && allureDe(j.id, cleDuTour).saut !== null).map((j) => j.id).join(" ") : ""),
    () => "",
  );
  const saut = pose?.genre === "saut" && pose.vers ? { id: pose.jetonId, vers: pose.vers } : null;
  const elanDuSaut = saut !== null && cleDuTour !== undefined && allureDe(saut.id, cleDuTour).saut?.elan === true && (mouvement?.id === saut.id ? mouvement.deplace : 0) < ELAN_MIN_METRES - 1e-9;
  const course = glisse && elanPaye ? { id: glisse.id, depart, vers: glisse.pos } : saut && elanDuSaut ? { ...saut, depart: poses.find((j) => j.id === saut.id)?.pos ?? null } : null;
  const elan =
    course?.depart && (course.vers.x !== course.depart.x || course.vers.y !== course.depart.y)
      ? traceDElan({ obstacles, autres: casesPrises(course.id), depart: course.depart, vers: course.vers })
      : null;

  const peintes = zonesPeintes(zonesDurables, affiches, lumiere);
  const aurasPosees = auras.flatMap((a) => {
    const pos = affiches.find((j) => j.id === a.porteurId)?.pos;
    return pos ? [{ ...a, pos }] : [];
  });
  const aide = t(outil ? "obstacles.aide" : "aide");

  return (
    <div className={`flex flex-col gap-2 ${remplir ? "h-full min-h-0" : ""}`} data-testid="plan-combat">
      {!outil && (
        <BarreDuPlan
          pose={pose}
          onOuvrir={ouvrir}
          onZoom={zoomer}
          onRecentrer={() => cadrerSur(poses.map((j) => j.pos))}
          onToutRanger={retirable && poses.some((j) => deplacable(j.id)) ? () => void toutRanger() : undefined}
          onObstacles={onObstacles}
          onPieges={onPieges}
          onRetourner={onMur && ((zoneId) => void envoyerMur({ zoneId, retourner: true }))}
          sauteurs={poses.filter((j) => sauteurIds.split(" ").includes(j.id))}
          aRetirer={retirable && jetonChoisi?.pos && deplacable(jetonChoisi.id) ? jetonChoisi : null}
          onRetirer={(id) => void poser(id, null)}
          zones={zonesDurables}
          jetons={affiches}
        />
      )}
      {outil?.genre === "obstacles" && <BarreDesObstacles peinture={outil} />}
      {outil?.genre === "piege" && <BarreDuPiege peinture={outil} />}
      {outil?.erreur && (
        <p role="alert" className="text-xs text-danger">
          {outil.erreur}
        </p>
      )}

      <div ref={conteneur} className={`relative w-full touch-none select-none overflow-hidden rounded-xl border border-edge bg-panel-sunken ${remplir ? "min-h-24 flex-1" : "h-[min(60vh,26rem)]"}`} {...gestes}>
        <VoileDeLumiere lumiere={lumiere} />
        {/* Les calques, du fond vers le dessus. */}
        <svg width={cadre.largeur} height={cadre.hauteur} className="absolute inset-0" role="img" aria-label={t("planTitre")}>
          <GrilleDuPlan cadre={cadre} {...dessin} />
          <MotifsDeTerrain />
          <CalquePieges pieges={pieges} peintId={outil?.genre === "piege" ? outil.piegeId : null} {...dessin} />
          <CalqueTerrain obstacles={obstacles} {...dessin} />
          <CalqueAuras auras={aurasPosees} {...dessin} />
          <CalqueZones peintes={opaquesParDessus ? peintes.filter((z) => !z.opaque) : peintes} zones={zonesDurables} {...dessin} />
          <CalqueMurs zones={zonesDurables} jetons={affiches} {...dessin} />
          <CalqueToiles zones={zonesDurables} jetons={affiches} {...dessin} />
          <CalquePose pose={pose} jetons={affiches} zones={zonesDurables} {...dessin} />
          <TraitDeMesure mesure={mesure} {...dessin} />
          <CalqueJetons
            poses={poses}
            choisi={choisi}
            survol={survol}
            onSurvol={setSurvol}
            glisseId={idGlisse}
            restant={restant}
            moiId={moiId}
            deplacable={deplacable}
            dedans={new Set(pose ? prisParLaPose(pose, { jetons: affiches, zones: zonesDurables }) : [])}
            epargnes={new Set(zonesDurables.flatMap((z) => z.epargnes ?? []))}
            {...dessin}
          />
          <TraceDElan elan={elan} {...dessin} />
          {opaquesParDessus && <CalqueTenebres peintes={peintes} zones={zonesDurables} {...dessin} />}
          <TexteDeMesure mesure={mesure} {...dessin} />
        </svg>

        {/* L'échelle en mètres, toujours visible. */}
        <div className="pointer-events-none absolute bottom-2 left-2 flex flex-col gap-0.5" aria-hidden="true">
          <span className="font-mech text-xs text-ink-soft">{t("metres", { n: echelle.metres })}</span>
          <span className="block h-1.5 border-x-2 border-b-2 border-ink-soft" style={{ width: echelle.px }} />
        </div>

        {poses.length === 0 && (
          <p className="pointer-events-none absolute inset-x-0 top-1/2 -translate-y-1/2 px-4 text-center text-xs italic text-ink-muted">{t("planVide")}</p>
        )}
      </div>

      {pose && <BandeauDePose pose={pose} jetons={affiches} zones={zonesDurables} sansElan={elan !== null && !elan.libre} onChanger={ouvrir} onAnnuler={annuler} onValider={valider} />}

      <LegendeDesAuras auras={aurasPosees} />
      <LegendeDuTerrain obstacles={obstacles} />

      {/* Ce que le plan dit, pour tout le monde (lecteurs d'écran compris). */}
      <div className={`flex shrink-0 flex-col gap-1 text-xs ${remplir ? "[&>p]:truncate" : ""}`} aria-live="polite">
        {mesure ? (
          <p className="text-ink" data-testid="plan-distance">
            {t("distanceEntre", { de: mesure.de.label, vers: mesure.vers.label, cases: mesure.cases, n: mesure.metres })}
          </p>
        ) : (
          // Pendant une pose, seule sa consigne parle (le bandeau).
          !pose && (
            <p className="text-ink-muted" title={aide}>
              {aide}
            </p>
          )
        )}
        {mouvement && (
          <p className={mouvement.depasse ? "text-accent" : "text-ink-soft"} data-testid="plan-mouvement">
            {t("mouvementTour", { nom: mouvement.nom, deplace: mouvement.deplace, vitesse: mouvement.vitesse })}
            {mouvement.depasse && ` ${t("mouvementDepasse")}`}
          </p>
        )}
        {combatId && (
          <CartesDePan
            pan={panTouche}
            combatId={combatId}
            onFaireTomber={
              mj && onMur
                ? (objetId, rang) => {
                    setPanTouche(null);
                    void envoyerMur({ objetId, faireTomber: rang });
                  }
                : null
            }
          />
        )}
      </div>
      {erreur && (
        <p role="alert" className="text-xs text-danger">
          {erreur}
        </p>
      )}

      <ReserveDuPlan reserve={reserve} deplacable={deplacable} onPoser={(id) => void poser(id, caseLibre(vue.centre, casesPrises(id)))} />
    </div>
  );
}
