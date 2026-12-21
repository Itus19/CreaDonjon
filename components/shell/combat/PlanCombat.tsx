"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useTranslations } from "next-intl";
import {
  VUE_DEPART,
  apercuZone,
  CASE_M,
  arrondiPose,
  caseLibre,
  casesEntre,
  casesRestantes,
  contourZone,
  deplacerVue,
  echelleBarre,
  ecranVersMetres,
  etapesZone,
  initiales,
  metresVersEcran,
  pixelsParMetre,
  positionAffichee,
  repartir,
  resumeMouvement,
  vueQuiCadre,
  voileLumiere,
  zoomerAutour,
  zonesPeintes,
  casesBruleesDuPlan,
  panDeMurSous,
  ajouterUnCoude,
  ligneDeVent,
  coneDeLanterne,
  longueurRestante,
  traitsDesPans,
  type PanDeMurTouche,
  type Cadre,
  type EtapeZone,
  type JetonPlan,
  type Lumiere,
  type MouvementRecu,
  type Point,
  type Surcharge,
  type VuePlan,
  type ZoneAPoser,
  type ZoneDurable,
  type ZonePeinte,
  type ContourZone,
} from "@/lib/ui/planCombat";
import { abonnerAuPanVise, panVise, viserUnPan } from "@/lib/ui/panDeMurVise";
import { apercuDeLaPoussee } from "@/src/core/rules/zones";
import type { CorpsDeMur } from "@/lib/ui/planCombatApi";
import { compteParSorte, OUTILS_DE_PEINTURE, type OutilDePeinture } from "@/lib/ui/obstaclesPlan";
import { caseDe, traceDElan, type Obstacle, type ObstacleKind } from "@/src/core/rules/obstaclesDuCombat";
import { abonnerAllure, allureDe, CHOIX_PAR_DEFAUT, ELAN_MIN_METRES } from "@/lib/ui/allureDuTour";

/**
 * V3.1-170 (ADR 0077) — le plan du combat : une surface sans grille où les
 * jetons se posent, en mètres. Se déplace et se zoome au doigt (deux doigts) et
 * à la souris (molette) ; un jeton se déplace en le glissant et se pose là où
 * le doigt se lève. Un déplacement = UNE requête, au lâcher (docs/QUOTAS.md).
 *
 * Le composant ne charge rien : les jetons viennent de l'écran qui l'accueille
 * (docs/CABLAGE.md, C1). Le déplacement part par `onDeplacer`, qui lève une
 * erreur au refus ; le jeton revient alors où il était, avec le message de la route.
 */

/** Cible de toucher d'un jeton : 44 px de diamètre au moins (charte, §4). */
const RAYON_TOUCHER = 22;
const RAYON_JETON = 16;
/** V4-166 : en deçà de cet écart horizontal (px) entre deux jetons à la même hauteur, leurs noms se chevauchent. */
const ECART_DES_NOMS = 96;
/** En dessous de ce déplacement (pixels), un appui est un toucher, pas un glissé. */
const SEUIL_GLISSE = 6;

/** Une zone en cours de pose (l'outil de zone de la fiche). Les jetons n'y sont pas déplaçables. */
export interface ZonePosee {
  zone: ZoneAPoser;
  point?: Point;
  aim?: Point;
  /** Ce qu'un toucher sur le plan pose maintenant ; `null` : tout est posé. */
  etape: EtapeZone | null;
  onPoser: (etape: EtapeZone, p: Point) => void;
  /** V4-113 : la portée (`zone.portee`) dessinée en cercle pointillé autour du lanceur (la téléportation). */
  cercleDePortee?: boolean;
  /** V4-113 : la consigne affichée sous le plan, à la place de celle de l'étape. */
  consigne?: string;
}

/** V4-161 : la peinture des obstacles et abris, tenue par l'écran du MJ (le plan dessine et relaie les clics, rien de plus). */
export interface PeintureDesObstacles {
  outil: OutilDePeinture;
  onOutil: (o: OutilDePeinture) => void;
  /** Une case touchée (un clic, ou chaque case traversée d'un glissé) : l'écran pose la sorte choisie. */
  onPeindre: (c: number, r: number) => void;
  onTermine: () => void;
  onAnnuler: () => void;
  occupe: boolean;
  erreur: string | null;
}

/** V4-96 (esquisse C) : la peinture des cases d'un piège du bloc « Pièges », tenue par l'écran du MJ (un clic pose ou enlève une case). */
export interface PeintureDePiege {
  choix: readonly { id: string; nom: string }[];
  piegeId: string;
  onChoisir: (id: string) => void;
  onPeindre: (c: number, r: number) => void;
  onTermine: () => void;
  onAnnuler: () => void;
  occupe: boolean;
  erreur: string | null;
}

/** V4-96 (esquisse C) : un piège posé sur le plan, tel que le MJ seul le voit (hachuré ; repéré par la table, il est aussi dans `obstacles`). */
export interface PiegeSurLePlan {
  id: string;
  nom: string;
  cases: readonly { c: number; r: number }[];
  etat: "arme" | "neutralise" | "inerte";
}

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
  zone?: ZonePosee;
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
  /** V4-161 (MJ) : en mode peinture, la barre des sortes ; les jetons ne bougent plus. */
  peinture?: PeintureDesObstacles;
  /** V4-96 (MJ seul) : les pièges posés sur ce plan, hachurés. */
  pieges?: readonly PiegeSurLePlan[];
  /** V4-96 (MJ) : le bouton « Pièges » de la barre du plan. */
  onPieges?: () => void;
  /** V4-96 (MJ) : en peinture d'un piège, la barre du piège ; les jetons ne bougent plus. */
  peintureDePiege?: PeintureDePiege;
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

/** V4-166 : une aura à dessiner autour du jeton `porteurId` ; `nom` est celui de son porteur. */
export interface AuraDuPlan {
  porteurId: string;
  nom: string;
  rayonM: number;
}

interface Glisse {
  id: string;
  pos: Point;
}

type Geste =
  | { type: "aucun" }
  | { type: "jeton"; id: string; pointeur: number; decalage: Point; depart: Point; bouge: boolean }
  | { type: "pan"; pointeur: number; dernier: Point; depart: Point; bouge: boolean; jetonTouche: string | null }
  | { type: "pincer"; dist: number; milieu: Point }
  | { type: "peindre"; pointeur: number; derniere: string };

/** V4-161 : une teinte sobre par sorte, lisible sur le fond sombre et sans dépendre de la couleur seule (motif distinct). */
const MOTIF_OBSTACLE: Record<ObstacleKind, { motif: string | null; fond: string; trait: string; pointille?: string }> = {
  wall: { motif: null, fond: "fill-ink-muted", trait: "stroke-ink" },
  three_quarters: { motif: "obstacle-trois-quarts", fond: "", trait: "stroke-accent" },
  half: { motif: "obstacle-moitie", fond: "", trait: "stroke-accent", pointille: "4 3" },
  difficult: { motif: "obstacle-difficile", fond: "", trait: "stroke-success", pointille: "1 3" },
  // V4-182 (esquisse A) : l'eau en vagues bleues, la paroi en hachures verticales, le vide en noir plein.
  water: { motif: "obstacle-eau", fond: "", trait: "stroke-hp-temp" },
  sheer: { motif: "obstacle-paroi", fond: "", trait: "stroke-ink-soft" },
  void: { motif: null, fond: "fill-bg", trait: "stroke-edge-strong", pointille: "2 2" },
  // V4-182 (esquisse A) : l'obstacle bas en briques basses (ocre), le haut en gris plein strié.
  low: { motif: "obstacle-bas", fond: "", trait: "stroke-accent", pointille: "6 2" },
  high: { motif: "obstacle-haut", fond: "", trait: "stroke-ink" },
  // V4-96 (esquisse C) : un piège repéré, en pointillé rouge.
  trap: { motif: null, fond: "fill-danger/15", trait: "stroke-danger", pointille: "3 3" },
};
const PINCEAU_OBSTACLE: Record<OutilDePeinture, string> = { wall: "wall", three_quarters: "troisQuarts", half: "moitie", difficult: "difficile", water: "eau", sheer: "paroi", void: "vide", low: "bas", high: "haut", erase: "gomme" };

const COULEURS: Record<JetonPlan["camp"], { rond: string; texte: string }> = {
  ally: { rond: "fill-accent stroke-accent", texte: "fill-accent-ink" },
  enemy: { rond: "fill-danger stroke-danger", texte: "fill-accent-ink" },
  neutral: { rond: "fill-panel-raised stroke-edge-strong", texte: "fill-ink" },
};

const BOUTON_PETIT = "min-h-11 min-w-11 rounded-full border border-edge px-3 py-1 text-xs text-ink transition-colors hover:bg-panel-raised disabled:opacity-50";

export default function PlanCombat({ jetons, deplacables, onDeplacer, retirable = false, moiId = null, zone, lumiere = null, zonesDurables = [], opaquesParDessus = false, selectionId = null, onSelection, remplir = false, obstacles = [], onObstacles, peinture: peintureDesObstacles, pieges = [], onPieges, peintureDePiege, onMur, combatId, mj = false, cleDuTour, auras = [] }: PlanCombatProps) {
  const t = useTranslations("planCombat");
  const conteneur = useRef<HTMLDivElement | null>(null);
  const cadreRef = useRef<Cadre>({ largeur: 320, hauteur: 320 });
  const geste = useRef<Geste>({ type: "aucun" });
  const pointeurs = useRef(new Map<number, Point>());
  const cadrageFait = useRef(false);

  const [cadre, setCadre] = useState<Cadre>({ largeur: 320, hauteur: 320 });
  const [vue, setVue] = useState<VuePlan>(VUE_DEPART);
  const [surcharges, setSurcharges] = useState<Record<string, Surcharge>>({});
  const [glisse, setGlisse] = useState<Glisse | null>(null);
  const idGlisse = glisse?.id ?? null;
  const choixDuGlisse = useSyncExternalStore(
    abonnerAllure,
    () => (idGlisse && cleDuTour ? allureDe(idGlisse, cleDuTour) : CHOIX_PAR_DEFAUT),
    () => CHOIX_PAR_DEFAUT,
  );
  const [choisi, setChoisi] = useState<string | null>(null);
  const [cibleToucher, setCibleToucher] = useState<string | null>(null);
  /** V4-179 : le pan de mur touché (sa carte), et celui que l'outil de dés propose en tête des cibles. */
  const [panTouche, setPanTouche] = useState<PanDeMurTouche | null>(null);
  const vise = useSyncExternalStore(abonnerAuPanVise, panVise, () => null);
  const [survol, setSurvol] = useState<string | null>(null);
  /** V4-143 : le mur en cours de pose (sa première touche, une fois posée). */
  // V4-181 (esquisse A) : un mur à forme libre (Mur de vent) prend des coudes, jusqu'à sa longueur.
  const [murEnPose, setMurEnPose] = useState<{ id: string; label: string; forme: "ligne" | "anneau"; a?: Point; coudes?: Point[]; tailleMax?: number } | null>(null);
  /** V4-187 (esquisse A) : une ligne de vent (Bourrasque) qu'une touche dirige ; `visee`, l'aperçu qui suit le doigt ou la souris. */
  const [ventEnPose, setVentEnPose] = useState<{ id: string; label: string; ancreId: string; tourner: boolean; /** V4-187 (esquisse A) : une lanterne sourde, tournée par la route de sa fiche. */ lanterneDe?: string } | null>(null);
  const [visee, setVisee] = useState<Point | null>(null);
  /** V4-181 (esquisse A) : le mur tracé mais pas encore validé, quand il repousse des créatures ; `retournes` : celles poussées de l'autre côté. */
  const [poussee, setPoussee] = useState<{ zoneId: string; label: string; a: Point; b: Point; mur: { forme: "ligne" | "anneau"; tailleMax: number; epaisseur: number }; retournes: string[] } | null>(null);
  /** Un outil de pose occupe le plan : les jetons ne se glissent pas. */
  // V4-96 : la peinture d'un piège prend les doigts comme celle des obstacles ; seule sa barre diffère.
  const peinture = peintureDesObstacles;
  const peintreDesCases = peintureDesObstacles ?? peintureDePiege;
  const outilActif = Boolean(zone) || murEnPose !== null || poussee !== null || ventEnPose !== null;
  const [erreur, setErreur] = useState<string | null>(null);
  const [mouvement, setMouvement] = useState<{ id: string; nom: string; deplace: number; vitesse: number; depasse: boolean } | null>(null);
  const [selectionVue, setSelectionVue] = useState<string | null>(selectionId);
  const [emis, setEmis] = useState<string | null>(null);
  // V4-158 : la sélection de l'écran. Ce que le plan a lui-même annoncé (`emis`) n'est pas un changement venu d'ailleurs.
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

  // Les gestes lisent la vue et les jetons les plus récents sans se réabonner : copies tenues à jour après chaque rendu.
  const vueRef = useRef(vue);
  const jetonsRef = useRef<readonly JetonPlan[]>(jetons);
  useEffect(() => {
    vueRef.current = vue;
    jetonsRef.current = jetons;
  });

  // Les jetons tels qu'on les montre : la surcharge optimiste, puis le jeton en cours de glissé.
  const affiches: JetonPlan[] = jetons.map((j) => {
    const base = positionAffichee(j.pos, surcharges[j.id]);
    return { ...j, pos: glisse?.id === j.id ? glisse.pos : base };
  });
  const { poses, reserve } = repartir(affiches);
  // V4-181 : les créatures du plan (sans les jetons qui portent un mur ou une zone).
  const creaturesDuPlan = affiches.filter((j) => !zonesDurables.some((z) => z.ancreId === j.id));
  const prisDansLeMur = poussee ? apercuDeLaPoussee(poussee.mur, poussee.a, poussee.b, creaturesDuPlan, poussee.retournes) : [];

  // Le mouvement lu vaut pour le tour d'une créature : il s'efface quand la main passe à une autre.
  const actifId = affiches.find((j) => j.actif)?.id ?? null;
  const [actifVu, setActifVu] = useState(actifId);
  if (actifVu !== actifId) {
    setActifVu(actifId);
    setMouvement(null);
  }

  // Les cases prises par les autres jetons : un jeton glissé ou posé ne se superpose à aucun.
  const casesPrises = (sauf: string): Point[] => affiches.flatMap((j) => (j.pos && j.id !== sauf ? [j.pos] : []));

  // ---- le cadre : mesuré, jamais supposé ----

  useEffect(() => {
    const el = conteneur.current;
    if (!el) return;
    const mesurer = () => {
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) return;
      const mesure = { largeur: r.width, hauteur: r.height };
      cadreRef.current = mesure;
      setCadre(mesure);
      if (!cadrageFait.current) {
        cadrageFait.current = true;
        setVue(
          vueQuiCadre(
            jetonsRef.current.flatMap((j) => (j.pos ? [j.pos] : [])),
            mesure
          )
        );
      }
    };
    mesurer();
    const observateur = new ResizeObserver(mesurer);
    observateur.observe(el);
    return () => observateur.disconnect();
  }, []);

  // ---- la molette : zoom autour du curseur (écouteur natif, non passif, pour retenir le défilement de la page) ----

  useEffect(() => {
    const el = conteneur.current;
    if (!el) return;
    const surMolette = (e: WheelEvent) => {
      e.preventDefault();
      const r = el.getBoundingClientRect();
      const facteur = Math.exp(-e.deltaY * 0.0015);
      setVue((v) => zoomerAutour(v, cadreRef.current, { x: e.clientX - r.left, y: e.clientY - r.top }, facteur));
    };
    el.addEventListener("wheel", surMolette, { passive: false });
    return () => el.removeEventListener("wheel", surMolette);
  }, []);

  function pointEcran(e: { clientX: number; clientY: number }): Point {
    const r = conteneur.current?.getBoundingClientRect();
    return { x: e.clientX - (r?.left ?? 0), y: e.clientY - (r?.top ?? 0) };
  }

  // ---- le déplacement d'un jeton : une requête, au lâcher ----

  async function poser(id: string, position: Point | null) {
    if (!onDeplacer) return;
    const jeton = jetonsRef.current.find((j) => j.id === id);
    if (!jeton) return;
    setErreur(null);
    setSurcharges((s) => ({ ...s, [id]: { base: jeton.pos, pos: position } }));
    try {
      const mv = resumeMouvement(await onDeplacer(id, position));
      setMouvement(mv ? { id, nom: jeton.label, ...mv } : null);
    } catch (e) {
      // Refus ou réseau : le jeton revient où il était, et la raison s'affiche telle que la route l'a donnée.
      setSurcharges((s) => Object.fromEntries(Object.entries(s).filter(([cle]) => cle !== id)));
      setErreur(e instanceof Error ? e.message : t("erreurDeplacement"));
    }
  }

  // V4-143 : le mur posé ou retourné ; le plan relit ses zones (l'appelant) et le jeton suit au temps réel.
  async function envoyer(corps: CorpsDeMur) {
    if (!onMur) return;
    setErreur(null);
    try {
      await onMur(corps);
    } catch (e) {
      setErreur(e instanceof Error ? e.message : t("murErreur"));
    }
  }

  // « Tout ranger » : chaque jeton retourne à « À poser », l'un après l'autre (une requête par jeton, comme un retrait à la main).
  async function toutRanger() {
    for (const j of poses) if (deplacables(j.id)) await poser(j.id, null);
    setChoisi(null);
  }

  function toucherJeton(id: string) {
    // V4-181 : pendant l'aperçu de la poussée, toucher une créature prise dans le mur retourne son côté.
    if (poussee) {
      if (prisDansLeMur.some((x) => x.id === id)) setPoussee({ ...poussee, retournes: poussee.retournes.includes(id) ? poussee.retournes.filter((r) => r !== id) : [...poussee.retournes, id] });
      return;
    }
    annoncer(id);
    if (choisi !== null && choisi !== id) {
      setCibleToucher(id);
      return;
    }
    setChoisi(id);
    setCibleToucher(null);
  }

  function toucherFond(p: Point) {
    if (ventEnPose && onMur) {
      const vers = arrondiPose(ecranVersMetres(p, vueRef.current, cadreRef.current));
      const corps = ventEnPose.lanterneDe ? { lanterneDe: ventEnPose.lanterneDe, vers } : { zoneId: ventEnPose.id, vers };
      setVentEnPose(null);
      setVisee(null);
      void envoyer(corps);
      return;
    }
    if (murEnPose && onMur) {
      const point = arrondiPose(ecranVersMetres(p, vueRef.current, cadreRef.current));
      if (murEnPose.coudes && murEnPose.tailleMax !== undefined) {
        setMurEnPose({ ...murEnPose, coudes: ajouterUnCoude(murEnPose.coudes, point, murEnPose.tailleMax) });
        return;
      }
      if (!murEnPose.a) {
        setMurEnPose({ ...murEnPose, a: point });
        return;
      }
      const corps = { zoneId: murEnPose.id, a: murEnPose.a, b: point };
      setMurEnPose(null);
      // V4-181 : un mur qui repousse qui est pris dedans attend que le lanceur choisisse le côté de chacun.
      const mur = zonesDurables.find((z) => z.id === murEnPose.id)?.mur;
      if (mur?.repousseALaPose && apercuDeLaPoussee(mur, corps.a, corps.b, creaturesDuPlan, []).length > 0) {
        setPoussee({ zoneId: corps.zoneId, label: murEnPose.label, a: corps.a, b: corps.b, mur, retournes: [] });
        return;
      }
      void envoyer(corps);
      return;
    }
    if (poussee) return;
    if (zone?.etape) {
      zone.onPoser(zone.etape, arrondiPose(ecranVersMetres(p, vueRef.current, cadreRef.current)));
      return;
    }
    // V4-179 (esquisse A) : un pan de mur sous le doigt ouvre sa carte.
    const sous = combatId ? panDeMurSous(zonesDurables, affiches, ecranVersMetres(p, vueRef.current, cadreRef.current)) : null;
    setPanTouche(sous);
    if (sous) return;
    setChoisi(null);
    setCibleToucher(null);
  }

  // ---- les doigts ----

  function surAppui(e: React.PointerEvent<HTMLDivElement>) {
    const p = pointEcran(e);
    pointeurs.current.set(e.pointerId, p);
    e.currentTarget.setPointerCapture(e.pointerId);

    if (pointeurs.current.size >= 2) {
      // Deux doigts : on pince. Un glissé de jeton en cours est abandonné (le jeton revient).
      setGlisse(null);
      const [a, b] = [...pointeurs.current.values()];
      geste.current = { type: "pincer", dist: Math.hypot(a.x - b.x, a.y - b.y), milieu: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } };
      return;
    }

    if (peintreDesCases) {
      // En peinture, un doigt pose des cases : ni jeton déplacé, ni plan glissé (deux doigts zooment toujours).
      const sous = caseDe(ecranVersMetres(p, vueRef.current, cadreRef.current));
      peintreDesCases.onPeindre(sous.c, sous.r);
      geste.current = { type: "peindre", pointeur: e.pointerId, derniere: `${sous.c}:${sous.r}` };
      return;
    }

    const cible = e.target instanceof Element ? e.target.closest("[data-jeton]") : null;
    const id = cible?.getAttribute("data-jeton") ?? null;
    const jeton = id ? affiches.find((j) => j.id === id) : undefined;
    if (id && jeton?.pos && onDeplacer && !outilActif && deplacables(id)) {
      const sous = ecranVersMetres(p, vueRef.current, cadreRef.current);
      geste.current = { type: "jeton", id, pointeur: e.pointerId, decalage: { x: jeton.pos.x - sous.x, y: jeton.pos.y - sous.y }, depart: p, bouge: false };
      return;
    }
    geste.current = { type: "pan", pointeur: e.pointerId, dernier: p, depart: p, bouge: false, jetonTouche: id };
  }

  function surMouvement(e: React.PointerEvent<HTMLDivElement>) {
    // V4-187 (esquisse A) : la ligne de vent suit le doigt ou la souris depuis son porteur.
    if (ventEnPose) setVisee(ecranVersMetres(pointEcran(e), vueRef.current, cadreRef.current));
    if (!pointeurs.current.has(e.pointerId)) return;
    const p = pointEcran(e);
    pointeurs.current.set(e.pointerId, p);
    const g = geste.current;

    if (g.type === "pincer" && pointeurs.current.size >= 2) {
      const [a, b] = [...pointeurs.current.values()];
      const dist = Math.hypot(a.x - b.x, a.y - b.y);
      const milieu = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      const facteur = g.dist > 0 ? dist / g.dist : 1;
      setVue((v) => deplacerVue(zoomerAutour(v, cadreRef.current, milieu, facteur), milieu.x - g.milieu.x, milieu.y - g.milieu.y));
      geste.current = { type: "pincer", dist, milieu };
    } else if (g.type === "peindre" && g.pointeur === e.pointerId && peintreDesCases) {
      const sous = caseDe(ecranVersMetres(p, vueRef.current, cadreRef.current));
      const cle = `${sous.c}:${sous.r}`;
      if (cle !== g.derniere) {
        peintreDesCases.onPeindre(sous.c, sous.r);
        geste.current = { ...g, derniere: cle };
      }
    } else if (g.type === "jeton" && g.pointeur === e.pointerId) {
      const bouge = g.bouge || Math.hypot(p.x - g.depart.x, p.y - g.depart.y) > SEUIL_GLISSE;
      if (bouge) {
        const sous = ecranVersMetres(p, vueRef.current, cadreRef.current);
        setGlisse({ id: g.id, pos: caseLibre({ x: sous.x + g.decalage.x, y: sous.y + g.decalage.y }, casesPrises(g.id)) });
        geste.current = { ...g, bouge: true };
      }
    } else if (g.type === "pan" && g.pointeur === e.pointerId) {
      const bouge = g.bouge || Math.hypot(p.x - g.depart.x, p.y - g.depart.y) > SEUIL_GLISSE;
      if (bouge) setVue((v) => deplacerVue(v, p.x - g.dernier.x, p.y - g.dernier.y));
      geste.current = { ...g, dernier: p, bouge };
    }
  }

  function surLever(e: React.PointerEvent<HTMLDivElement>, annule: boolean) {
    const p = pointEcran(e);
    pointeurs.current.delete(e.pointerId);
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
    const g = geste.current;

    if (g.type === "pincer") {
      // Un doigt reste : le plan continue de suivre ce doigt, sans que ce soit un toucher.
      const [reste] = [...pointeurs.current.entries()];
      geste.current = reste ? { type: "pan", pointeur: reste[0], dernier: reste[1], depart: reste[1], bouge: true, jetonTouche: null } : { type: "aucun" };
      return;
    }
    geste.current = { type: "aucun" };

    if (g.type === "jeton" && g.pointeur === e.pointerId) {
      const fin = glisse;
      setGlisse(null);
      if (annule) return;
      if (g.bouge && fin) void poser(g.id, arrondiPose(fin.pos));
      else toucherJeton(g.id);
      if (g.bouge) {
        annoncer(g.id);
        setChoisi(g.id);
        setCibleToucher(null);
      }
    } else if (g.type === "pan" && g.pointeur === e.pointerId && !g.bouge && !annule) {
      if (g.jetonTouche) toucherJeton(g.jetonTouche);
      else toucherFond(p);
    }
  }

  // ---- ce qu'on dessine ----

  const k = pixelsParMetre(vue);
  const ecran = (p: Point) => metresVersEcran(p, vue, cadre);
  const echelle = echelleBarre(vue);

  const jetonChoisi = choisi ? affiches.find((j) => j.id === choisi) : undefined;
  const autreId = survol ?? cibleToucher;
  const autre = autreId && autreId !== choisi ? affiches.find((j) => j.id === autreId) : undefined;
  const mesure = jetonChoisi?.pos && autre?.pos ? { de: jetonChoisi, vers: autre, ...casesEntre(jetonChoisi.pos, autre.pos) } : null;

  // V4-155 : pendant qu'on glisse le jeton dont c'est le tour, les cases qu'il lui reste (le mouvement vient de la dernière réponse du serveur).
  const jetonGlisse = glisse ? affiches.find((j) => j.id === glisse.id) : undefined;
  const depart = glisse ? jetons.find((j) => j.id === glisse.id)?.pos ?? null : null;
  const restant =
    glisse && jetonGlisse?.actif && depart && mouvement?.id === glisse.id
      ? casesRestantes(mouvement.vitesse, mouvement.deplace, casesEntre(depart, glisse.pos).cases)
      : null;
  // V4-182 (esquisse A, élan) : un saut avec élan pas encore acquis (moins de 3 m courus) : la course de 3 m, derrière le jeton.
  const elanPaye = choixDuGlisse.saut?.elan === true && !(mouvement?.id === glisse?.id && (mouvement?.deplace ?? 0) >= ELAN_MIN_METRES - 1e-9);
  const elan =
    glisse && depart && elanPaye && (glisse.pos.x !== depart.x || glisse.pos.y !== depart.y)
      ? traceDElan({ obstacles, autres: affiches.flatMap((j) => (j.id !== glisse.id && j.pos ? [j.pos] : [])), depart, vers: glisse.pos })
      : null;
  const grille = metresVersEcran({ x: 0, y: 0 }, vue, cadre);
  const casePx = CASE_M * k;

  const apercu = zone ? apercuZone({ zone: zone.zone, jetons: affiches, point: zone.point, aim: zone.aim }) : null;
  const dedans = new Set(apercu?.etat === "ok" ? apercu.ids : []);
  const contour = zone && apercu?.etat === "ok" ? contourZone(zone.zone.spec, apercu.origine, apercu.aim) : null;
  const etapesZoneListe = zone ? etapesZone(zone.zone.spec) : [];

  const voile = voileLumiere(lumiere);
  const peintes = zonesPeintes(zonesDurables, affiches, lumiere);
  const dessous = peintes.filter((z) => !(z.opaque && opaquesParDessus));
  const dessus = peintes.filter((z) => z.opaque && opaquesParDessus);
  // V4-108 (esquisse A des épargnées) : les jetons qu'une zone épargne portent un anneau pointillé vert.
  const epargnes = new Set(zonesDurables.flatMap((z) => z.epargnes ?? []));
  // V4-143 : la bande du côté actif d'un mur (Mur de feu), sous le mur.
  const peindreBande = (c: ContourZone) =>
    c.type === "cercle" ? (
      <circle cx={ecran(c.centre).x} cy={ecran(c.centre).y} r={c.rayon * k} className="fill-none stroke-danger/40" strokeWidth={Math.max(4, (zonesDurables.find((z) => z.mur?.portee)?.mur?.portee ?? 3) * k)} data-testid="plan-bande-mur" />
    ) : (
      <polygon points={c.points.map((p) => `${ecran(p).x},${ecran(p).y}`).join(" ")} className="fill-danger/20 stroke-none" data-testid="plan-bande-mur" />
    );
  const peindre = (z: ZonePeinte) => (
    <g key={z.id} pointerEvents="none" data-zone={z.id}>
      {z.bande && peindreBande(z.bande)}
      {z.contour.type === "cercle" ? (
        <circle cx={ecran(z.contour.centre).x} cy={ecran(z.contour.centre).y} r={z.contour.rayon * k} className={z.traitSeul ? `${z.teinte} fill-none` : z.teinte} strokeWidth={z.traitSeul ? 4 : 1.5} />
      ) : (
        <polygon points={z.contour.points.map((p) => `${ecran(p).x},${ecran(p).y}`).join(" ")} className={z.teinte} strokeWidth={1.5} strokeLinejoin="round" />
      )}
      <text x={ecran(z.etiquette).x} y={ecran(z.etiquette).y - 4} textAnchor="middle" className={`${z.texte} text-xs`}>
        {z.label}
      </text>
    </g>
  );
  const peutRetirer = retirable && onDeplacer && jetonChoisi?.pos && deplacables(jetonChoisi.id) && !outilActif;
  const aurasPosees = auras.flatMap((a) => {
    const pos = affiches.find((j) => j.id === a.porteurId)?.pos;
    return pos ? [{ ...a, pos }] : [];
  });

  return (
    <div className={`flex flex-col gap-2 ${remplir ? "h-full min-h-0" : ""}`} data-testid="plan-combat">
      {/* V4-166 : en peinture, la barre des sortes prend la place des boutons du plan, sur une seule ligne, pour que le plan garde sa hauteur. */}
      {!peintreDesCases && (
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className={BOUTON_PETIT} onClick={() => setVue((v) => zoomerAutour(v, cadre, { x: cadre.largeur / 2, y: cadre.hauteur / 2 }, 1.5))} aria-label={t("zoomer")}>
          +
        </button>
        <button type="button" className={BOUTON_PETIT} onClick={() => setVue((v) => zoomerAutour(v, cadre, { x: cadre.largeur / 2, y: cadre.hauteur / 2 }, 1 / 1.5))} aria-label={t("dezoomer")}>
          −
        </button>
        <button
          type="button"
          className={BOUTON_PETIT}
          onClick={() =>
            setVue(
              vueQuiCadre(
                affiches.flatMap((j) => (j.pos ? [j.pos] : [])),
                cadre
              )
            )
          }
        >
          {t("recentrer")}
        </button>
        {retirable && onDeplacer && !outilActif && poses.some((j) => deplacables(j.id)) && (
          <button type="button" className={BOUTON_PETIT} onClick={() => void toutRanger()}>
            {t("toutRanger")}
          </button>
        )}
        {onObstacles && !zone && !peinture && !murEnPose && (
          <button type="button" className={BOUTON_PETIT} onClick={onObstacles}>
            {t("obstacles.ouvrir")}
          </button>
        )}
        {onPieges && !zone && !murEnPose && (
          <button type="button" className={BOUTON_PETIT} onClick={onPieges} data-testid="plan-pieges">
            {t("pieges.ouvrir")}
          </button>
        )}
        {onMur &&
          !zone &&
          !poussee &&
          !murEnPose &&
          (ventEnPose ? (
            <button type="button" className={BOUTON_PETIT} onClick={() => { setVentEnPose(null); setVisee(null); }}>
              {t("ventAnnuler")}
            </button>
          ) : (
            <>
              {zonesDurables
                .filter((z) => z.ligne?.dirigeable)
                .map((z) => (
                  <button
                    key={z.id}
                    type="button"
                    className={BOUTON_PETIT}
                    data-testid="plan-vent-diriger"
                    onClick={() => setVentEnPose({ id: z.id, label: z.label, ancreId: z.ancreId, tourner: z.ligne!.angle !== null })}
                  >
                    {z.ligne!.angle === null ? t("ventDiriger", { nom: z.label }) : t("ventTourner", { nom: z.label })}
                  </button>
                ))}
              {/* V4-187 (esquisse A) : tourner la lanterne sourde d'une touche, sans action. */}
              {zonesDurables
                .filter((z) => z.faisceau?.tournable)
                .map((z) => {
                  const nom = affiches.find((j) => j.id === z.ancreId)?.label ?? z.label;
                  return (
                    <button
                      key={z.id}
                      type="button"
                      className={BOUTON_PETIT}
                      data-testid="plan-lanterne-tourner"
                      onClick={() => setVentEnPose({ id: z.id, label: nom, ancreId: z.ancreId, tourner: true, lanterneDe: z.faisceau!.entityId })}
                    >
                      {t("lanterneTourner", { nom })}
                    </button>
                  );
                })}
            </>
          ))}
        {onMur &&
          !zone &&
          !poussee &&
          !ventEnPose &&
          (murEnPose ? (
            <button type="button" className={BOUTON_PETIT} onClick={() => setMurEnPose(null)}>
              {t("murAnnuler")}
            </button>
          ) : (
            zonesDurables
              .filter((z) => z.mur?.posable)
              .map((z) => (
                <span key={z.id} className="contents">
                  <button
                    type="button"
                    className={BOUTON_PETIT}
                    onClick={() => setMurEnPose({ id: z.id, label: z.label, forme: z.mur!.forme, ...(z.mur!.formeLibre ? { coudes: [], tailleMax: z.mur!.tailleMax } : {}) })}
                  >
                    {t("murPoser", { nom: z.label })}
                  </button>
                  {z.mur!.cote && (
                    <button type="button" className={BOUTON_PETIT} onClick={() => void envoyer({ zoneId: z.id, retourner: true })} aria-label={t("murRetournerAide", { nom: z.label })}>
                      {t("murRetourner")}
                    </button>
                  )}
                </span>
              ))
          ))}
        {peutRetirer && jetonChoisi && (
          <button type="button" className={`${BOUTON_PETIT} border-danger text-danger`} onClick={() => void poser(jetonChoisi.id, null)}>
            {t("retirerDuPlan", { nom: jetonChoisi.label })}
          </button>
        )}
      </div>
      )}

      {peinture && (
        <div className="flex shrink-0 items-center gap-2 overflow-x-auto rounded-xl border border-accent bg-accent/10 px-2.5 py-1.5" role="group" aria-label={t("obstacles.barre")} data-testid="barre-obstacles">
          <span className="shrink-0 text-xs font-bold uppercase tracking-wide text-ink-muted">{t("obstacles.consigne")}</span>
          {OUTILS_DE_PEINTURE.map((o) => (
            <button
              key={o}
              type="button"
              aria-pressed={peinture.outil === o}
              disabled={peinture.occupe}
              onClick={() => peinture.onOutil(o)}
              className={`min-h-11 shrink-0 whitespace-nowrap rounded-full border px-3 py-1 text-xs transition-colors disabled:opacity-50 ${peinture.outil === o ? "border-accent bg-accent/15 text-accent" : "border-edge text-ink hover:bg-panel-raised"}`}
            >
              {t(`obstacles.outil.${PINCEAU_OBSTACLE[o]}`)}
            </button>
          ))}
          <span className="ml-auto flex shrink-0 items-center gap-2">
            <button type="button" disabled={peinture.occupe} onClick={peinture.onAnnuler} className={BOUTON_PETIT}>
              {t("obstacles.annuler")}
            </button>
            <button type="button" disabled={peinture.occupe} onClick={peinture.onTermine} className="min-h-11 rounded-full bg-accent px-4 py-1 text-xs font-semibold text-accent-ink transition-colors hover:bg-accent-hover disabled:opacity-50">
              {t("obstacles.termine")}
            </button>
          </span>
        </div>
      )}
      {peintureDePiege && (
        <div className="flex shrink-0 items-center gap-2 overflow-x-auto rounded-xl border border-danger bg-danger/10 px-2.5 py-1.5" role="group" aria-label={t("pieges.barre")} data-testid="barre-pieges">
          <span className="shrink-0 text-xs font-bold uppercase tracking-wide text-ink-muted">{t("pieges.consigne")}</span>
          <select
            value={peintureDePiege.piegeId}
            disabled={peintureDePiege.occupe}
            onChange={(e) => peintureDePiege.onChoisir(e.target.value)}
            aria-label={t("pieges.lequel")}
            className="min-h-11 shrink-0 rounded-full border border-edge bg-panel px-3 py-1 text-xs text-ink"
          >
            {peintureDePiege.choix.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nom}
              </option>
            ))}
          </select>
          <span className="ml-auto flex shrink-0 items-center gap-2">
            <button type="button" disabled={peintureDePiege.occupe} onClick={peintureDePiege.onAnnuler} className={BOUTON_PETIT}>
              {t("obstacles.annuler")}
            </button>
            <button type="button" disabled={peintureDePiege.occupe} onClick={peintureDePiege.onTermine} className="min-h-11 rounded-full bg-accent px-4 py-1 text-xs font-semibold text-accent-ink transition-colors hover:bg-accent-hover disabled:opacity-50">
              {t("obstacles.termine")}
            </button>
          </span>
        </div>
      )}
      {peintureDePiege?.erreur && (
        <p role="alert" className="text-xs text-danger">
          {peintureDePiege.erreur}
        </p>
      )}
      {peinture?.erreur && (
        <p role="alert" className="text-xs text-danger">
          {peinture.erreur}
        </p>
      )}

      <div
        ref={conteneur}
        className={`relative w-full touch-none select-none overflow-hidden rounded-xl border border-edge bg-panel-sunken ${remplir ? "min-h-24 flex-1" : "h-[min(60vh,26rem)]"}`}
        onPointerDown={surAppui}
        onPointerMove={surMouvement}
        onPointerUp={(e) => surLever(e, false)}
        onPointerCancel={(e) => surLever(e, true)}
      >
        {voile && <div className={`pointer-events-none absolute inset-0 ${voile}`} data-testid="plan-voile" aria-hidden="true" />}
        <svg width={cadre.largeur} height={cadre.hauteur} className="absolute inset-0" role="img" aria-label={t("planTitre")}>
          {casePx >= 8 && (
            <>
              <defs>
                <pattern id="plan-grille" x={grille.x} y={grille.y} width={casePx} height={casePx} patternUnits="userSpaceOnUse">
                  <path d={`M ${casePx} 0 L 0 0 L 0 ${casePx}`} className="fill-none stroke-edge" strokeWidth={1} />
                </pattern>
              </defs>
              <rect width={cadre.largeur} height={cadre.hauteur} fill="url(#plan-grille)" pointerEvents="none" data-testid="plan-grille" />
            </>
          )}
          <defs>
            <pattern id="obstacle-trois-quarts" width={7} height={7} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
              <line x1={0} y1={0} x2={0} y2={7} className="stroke-accent" strokeWidth={3.5} />
            </pattern>
            <pattern id="obstacle-moitie" width={9} height={9} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
              <line x1={0} y1={0} x2={0} y2={9} className="stroke-accent" strokeWidth={1.5} strokeOpacity={0.7} />
            </pattern>
            <pattern id="obstacle-difficile" width={9} height={9} patternUnits="userSpaceOnUse">
              <circle cx={4.5} cy={4.5} r={1.5} className="fill-success" fillOpacity={0.7} />
            </pattern>
            <pattern id="obstacle-eau" width={12} height={8} patternUnits="userSpaceOnUse">
              <path d="M0 4 Q3 1 6 4 T12 4" fill="none" className="stroke-hp-temp" strokeWidth={1.2} strokeOpacity={0.8} />
            </pattern>
            <pattern id="obstacle-paroi" width={6} height={6} patternUnits="userSpaceOnUse">
              <line x1={1.5} y1={0} x2={1.5} y2={6} className="stroke-ink-soft" strokeWidth={1.5} strokeOpacity={0.7} />
            </pattern>
            <pattern id="obstacle-bas" width={12} height={6} patternUnits="userSpaceOnUse">
              <path d="M0 5.5 H12 M6 2.5 V5.5" fill="none" className="stroke-accent" strokeWidth={1.2} strokeOpacity={0.75} />
            </pattern>
            <pattern id="obstacle-haut" width={6} height={6} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
              <rect width={6} height={6} className="fill-ink-muted" fillOpacity={0.45} />
              <line x1={0} y1={0} x2={0} y2={6} className="stroke-ink" strokeWidth={2} strokeOpacity={0.6} />
            </pattern>
          </defs>
          {/* V4-96 (MJ seul) : les cases des pièges du plan, hachurées de rouge ; le piège peint en ce moment, plus marqué. */}
          <defs>
            <pattern id="piege-mj" width={6} height={6} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
              <line x1={0} y1={0} x2={0} y2={6} className="stroke-danger" strokeWidth={2} strokeOpacity={0.55} />
            </pattern>
          </defs>
          {pieges.flatMap((pg) =>
            pg.cases.map((x) => {
              const coin = ecran({ x: x.c * CASE_M, y: x.r * CASE_M });
              const actif = peintureDePiege?.piegeId === pg.id;
              return (
                <rect
                  key={`piege:${pg.id}:${x.c}:${x.r}`}
                  x={coin.x}
                  y={coin.y}
                  width={casePx}
                  height={casePx}
                  fill="url(#piege-mj)"
                  className="stroke-danger"
                  strokeWidth={actif ? 2 : 1}
                  strokeOpacity={pg.etat === "arme" ? 1 : 0.4}
                  pointerEvents="none"
                  data-piege={pg.id}
                >
                  <title>{pg.nom}</title>
                </rect>
              );
            }),
          )}
          {obstacles.map((o) => {
            const m = MOTIF_OBSTACLE[o.k];
            const coin = ecran({ x: o.c * CASE_M, y: o.r * CASE_M });
            return (
              <rect
                key={`${o.c}:${o.r}`}
                x={coin.x}
                y={coin.y}
                width={casePx}
                height={casePx}
                fill={m.motif ? `url(#${m.motif})` : undefined}
                className={`${m.fond} ${m.trait}`}
                fillOpacity={o.k === "wall" || o.k === "void" ? 0.85 : undefined}
                strokeWidth={1}
                strokeDasharray={m.pointille}
                pointerEvents="none"
                data-obstacle={o.k}
              />
            );
          })}
          {/* V4-166 : les auras, sous les zones et les jetons ; un rayon mesuré de centre à centre, comme le moteur (`aurasCovering`). */}
          {aurasPosees.map((a) => (
            <circle key={`aura-${a.porteurId}`} cx={ecran(a.pos).x} cy={ecran(a.pos).y} r={a.rayonM * k} className="fill-accent/[0.07] stroke-accent" strokeWidth={1.5} strokeDasharray="6 4" pointerEvents="none" data-aura={a.porteurId} />
          ))}
          {dessous.map(peindre)}
          {/* V4-179 : les jointures des pans d'un mur qu'on brise, et ses brèches (le fond du plan, bordé de pointillés). */}
          {zonesDurables.map((z) => {
            const centre = z.mur?.pans ? affiches.find((j) => j.id === z.ancreId)?.pos : undefined;
            if (!z.mur || !centre) return null;
            const traits = traitsDesPans(z.mur, centre);
            const large = Math.max(6, (Math.max(z.mur.epaisseur, 0.3) + 0.2) * k);
            return (
              <g key={`pans-${z.id}`} pointerEvents="none" data-testid="plan-pans">
                {traits.jointures.map(([a, b], i) => (
                  <line key={i} x1={ecran(a).x} y1={ecran(a).y} x2={ecran(b).x} y2={ecran(b).y} className="stroke-ink-soft" strokeWidth={1.5} />
                ))}
                {traits.breches.map((pts, i) => {
                  const points = pts.map((q) => `${ecran(q).x},${ecran(q).y}`).join(" ");
                  return (
                    <g key={`b-${i}`} data-testid="plan-breche">
                      <polyline points={points} className="fill-none stroke-panel-sunken" strokeWidth={large} />
                      <polyline points={points} className="fill-none stroke-ink-muted" strokeWidth={1.5} strokeDasharray="4 4" />
                    </g>
                  );
                })}
              </g>
            );
          })}
          {/* V4-195 (Toile d'araignée) : les cases que le feu a prises, comme les brèches d'un mur (le fond du plan, bordé
              de pointillés) ; une case qui brûle encore ce round, teintée de danger. */}
          {zonesDurables.map((z) => {
            const centre = z.toile ? affiches.find((j) => j.id === z.ancreId)?.pos : undefined;
            if (!centre) return null;
            return (
              <g key={`toile-${z.id}`} pointerEvents="none" data-testid="plan-toile">
                {casesBruleesDuPlan(z, centre).map((c, i) => (
                  <rect
                    key={i}
                    x={ecran({ x: c.x, y: c.y }).x}
                    y={ecran({ x: c.x, y: c.y }).y}
                    width={c.cote * k}
                    height={c.cote * k}
                    className={c.enFeu ? "fill-danger/40 stroke-danger" : "fill-panel-sunken stroke-ink-muted"}
                    strokeWidth={1.5}
                    strokeDasharray={c.enFeu ? undefined : "4 4"}
                    data-testid={c.enFeu ? "plan-case-en-feu" : "plan-case-brulee"}
                  />
                ))}
              </g>
            );
          })}
          {contour?.type === "cercle" && (
            <circle cx={ecran(contour.centre).x} cy={ecran(contour.centre).y} r={contour.rayon * k} className="fill-accent/15 stroke-accent" strokeWidth={2} />
          )}
          {contour?.type === "polygone" && (
            <polygon
              points={contour.points.map((p) => `${ecran(p).x},${ecran(p).y}`).join(" ")}
              className="fill-accent/15 stroke-accent"
              strokeWidth={2}
              strokeLinejoin="round"
            />
          )}
          {zone?.cercleDePortee && zone.zone.portee !== undefined && (() => {
            const centre = affiches.find((j) => j.id === zone.zone.lanceurId)?.pos;
            return centre ? (
              <circle cx={ecran(centre).x} cy={ecran(centre).y} r={zone.zone.portee * k} className="fill-none stroke-accent" strokeWidth={2} strokeDasharray="6 5" data-testid="plan-portee" />
            ) : null;
          })()}
          {ventEnPose && visee && (() => {
            const depuis = affiches.find((j) => j.id === ventEnPose.ancreId)?.pos;
            const zoneVisee = zonesDurables.find((z) => z.id === ventEnPose.id);
            const ligne = zoneVisee?.ligne;
            const trace = depuis && ligne ? ligneDeVent(ligne, depuis, visee) : depuis && zoneVisee?.faisceau ? coneDeLanterne(zoneVisee.faisceau, depuis, visee) : null;
            return trace?.type === "polygone" ? (
              <polygon points={trace.points.map((q) => `${ecran(q).x},${ecran(q).y}`).join(" ")} className="fill-accent/15 stroke-accent" strokeWidth={2} strokeDasharray="6 5" data-testid="plan-vent-apercu" />
            ) : null;
          })()}
          {murEnPose?.a && <circle cx={ecran(murEnPose.a).x} cy={ecran(murEnPose.a).y} r={5} className="fill-accent" data-testid="plan-mur-a" />}
          {murEnPose?.coudes && murEnPose.coudes.length > 0 && (
            <g data-testid="plan-mur-coudes">
              {murEnPose.coudes.length > 1 && (
                <polyline points={murEnPose.coudes.map((c) => `${ecran(c).x},${ecran(c).y}`).join(" ")} className="fill-none stroke-accent" strokeWidth={3} strokeLinejoin="round" />
              )}
              {murEnPose.coudes.map((c, i) => (
                <circle key={i} cx={ecran(c).x} cy={ecran(c).y} r={4} className="fill-accent" />
              ))}
            </g>
          )}
          {poussee && (() => {
            // V4-181 (esquisse A) : le mur tracé, pas encore posé, et une flèche par créature prise dedans vers le côté où elle sera poussée.
            const d = Math.hypot(poussee.b.x - poussee.a.x, poussee.b.y - poussee.a.y);
            const l = Math.min(Math.max(d, 0.5), poussee.mur.tailleMax);
            const fin = d === 0 ? poussee.a : { x: poussee.a.x + ((poussee.b.x - poussee.a.x) / d) * l, y: poussee.a.y + ((poussee.b.y - poussee.a.y) / d) * l };
            const large = Math.max(3, poussee.mur.epaisseur * k);
            return (
              <g pointerEvents="none" data-testid="plan-poussee">
                {poussee.mur.forme === "ligne" ? (
                  <line x1={ecran(poussee.a).x} y1={ecran(poussee.a).y} x2={ecran(fin).x} y2={ecran(fin).y} className="stroke-ink-muted" strokeWidth={large} strokeOpacity={0.6} />
                ) : (
                  <circle cx={ecran(poussee.a).x} cy={ecran(poussee.a).y} r={l * k} className="fill-none stroke-ink-muted" strokeWidth={large} strokeOpacity={0.6} />
                )}
                {prisDansLeMur.map((x) => {
                  const de = ecran(x.de);
                  const vers = ecran(x.vers);
                  const n = Math.hypot(vers.x - de.x, vers.y - de.y) || 1;
                  const ux = (vers.x - de.x) / n;
                  const uy = (vers.y - de.y) / n;
                  const bout = { x: de.x + ux * (RAYON_JETON + 22), y: de.y + uy * (RAYON_JETON + 22) };
                  const pointe = `${bout.x + ux * 8},${bout.y + uy * 8} ${bout.x - uy * 6},${bout.y + ux * 6} ${bout.x + uy * 6},${bout.y - ux * 6}`;
                  return (
                    <g key={x.id} data-fleche={x.id}>
                      <line x1={de.x + ux * (RAYON_JETON + 2)} y1={de.y + uy * (RAYON_JETON + 2)} x2={bout.x} y2={bout.y} className="stroke-accent" strokeWidth={3} />
                      <polygon points={pointe} className="fill-accent" />
                    </g>
                  );
                })}
              </g>
            );
          })()}
          {zone?.point && <circle cx={ecran(zone.point).x} cy={ecran(zone.point).y} r={5} className="fill-accent" />}
          {zone?.aim && (
            <circle cx={ecran(zone.aim).x} cy={ecran(zone.aim).y} r={5} className="fill-none stroke-accent" strokeWidth={2} />
          )}

          {mesure && mesure.de.pos && mesure.vers.pos && (
            <g pointerEvents="none">
              <line
                x1={ecran(mesure.de.pos).x}
                y1={ecran(mesure.de.pos).y}
                x2={ecran(mesure.vers.pos).x}
                y2={ecran(mesure.vers.pos).y}
                className="stroke-ink-soft"
                strokeWidth={1.5}
                strokeDasharray="5 4"
              />
            </g>
          )}

          {poses.map((j) => {
            const s = ecran(j.pos);
            const c = COULEURS[j.camp];
            const enGlisse = glisse?.id === j.id;
            // V4-166 : deux jetons voisins (plan dézoomé, téléphone) mêlaient leurs noms. Le nom d'un jeton qui a un
            // voisin trop proche se tait, sauf s'il est actif, choisi ou survolé ; l'initiale et la bulle restent.
            const nomVisible =
              j.actif || choisi === j.id || survol === j.id || enGlisse ||
              !poses.some((o) => {
                if (o.id === j.id) return false;
                const v = ecran(o.pos);
                return Math.abs(v.x - s.x) < ECART_DES_NOMS && Math.abs(v.y - s.y) < RAYON_JETON * 2 + 8;
              });
            return (
              <g
                key={j.id}
                data-jeton={j.id}
                transform={`translate(${s.x} ${s.y})`}
                opacity={j.abattu ? 0.45 : 1}
                onPointerEnter={(e) => e.pointerType === "mouse" && setSurvol(j.id)}
                onPointerLeave={() => setSurvol((v) => (v === j.id ? null : v))}
                className={onDeplacer && !outilActif && deplacables(j.id) ? "cursor-grab" : "cursor-pointer"}
              >
                <title>{j.discret ? `${j.label} (${t(j.discret === "invisible" ? "invisible" : "cache")})` : j.label}</title>
                {/* La cible de toucher : 44 px au moins, invisible. */}
                <circle r={RAYON_TOUCHER} className="fill-transparent" />
                {j.actif && <circle r={RAYON_JETON + 5} className="fill-none stroke-ink" strokeWidth={2} />}
                {dedans.has(j.id) && <circle r={RAYON_JETON + 5} className="fill-none stroke-success" strokeWidth={3} />}
                {epargnes.has(j.id) && <circle r={RAYON_JETON + 5} className="fill-none stroke-success" strokeWidth={2} strokeDasharray="3 3" data-epargne={j.id} />}
                {choisi === j.id && <circle r={RAYON_JETON + 8} className="fill-none stroke-ink-soft" strokeWidth={1.5} strokeDasharray="3 3" />}
                <circle
                  r={enGlisse ? RAYON_JETON + 3 : RAYON_JETON}
                  className={c.rond}
                  strokeWidth={j.discret || j.id === moiId ? 3 : 1}
                  strokeDasharray={j.discret ? "4 3" : undefined}
                  fillOpacity={j.discret ? 0.55 : undefined}
                />
                <text textAnchor="middle" dominantBaseline="central" className={`${c.texte} pointer-events-none text-xs font-semibold`}>
                  {initiales(j.label)}
                </text>
                {/* V4-182 (esquisse A) : en l'air, sa hauteur en badge (« ↑6 », « ↑4,5 »). */}
                {j.hauteur != null && j.hauteur > 0 && (() => {
                  const texte = t("badgeHauteur", { m: String(j.hauteur).replace(".", ",") });
                  const largeur = 10 + texte.length * 7;
                  return (
                    <g transform={`translate(${RAYON_JETON * 0.85} ${-RAYON_JETON * 0.85})`} className="pointer-events-none" data-testid="badge-hauteur">
                      <rect x={-largeur / 2} y={-9} width={largeur} height={18} rx={9} className="fill-panel stroke-accent" strokeWidth={1} />
                      <text textAnchor="middle" dominantBaseline="central" className="fill-accent text-xs font-semibold">
                        {texte}
                      </text>
                    </g>
                  );
                })()}
                {enGlisse && restant !== null && (
                  <text y={-RAYON_JETON - 10} textAnchor="middle" className={`pointer-events-none text-xs font-semibold ${restant < 0 ? "fill-danger" : "fill-ink"}`} data-testid="plan-restant">
                    {restant < 0 ? t("casesAuDela", { n: -restant }) : t("casesRestantes", { n: restant })}
                  </text>
                )}
                {nomVisible && (
                  <text y={RAYON_JETON + 13} textAnchor="middle" className="pointer-events-none fill-ink text-xs">
                    {j.label}
                  </text>
                )}
              </g>
            );
          })}

          {elan && (
            <g className="pointer-events-none" data-testid="trace-elan">
              <line
                x1={ecran(elan.de).x}
                y1={ecran(elan.de).y}
                x2={ecran(elan.a).x}
                y2={ecran(elan.a).y}
                className={elan.libre ? "stroke-accent" : "stroke-danger"}
                strokeWidth={2.5}
                strokeDasharray="6 4"
              />
              <text
                x={ecran(elan.a).x}
                y={ecran(elan.a).y - 8}
                textAnchor="middle"
                className={`text-xs font-semibold ${elan.libre ? "fill-accent" : "fill-danger"}`}
                paintOrder="stroke"
                strokeWidth={4}
                stroke="var(--color-panel-sunken, transparent)"
              >
                {t(elan.libre ? "elan" : "elanSansPlace")}
              </text>
            </g>
          )}

          {dessus.map(peindre)}

          {mesure && mesure.de.pos && mesure.vers.pos && (
            <text
              x={(ecran(mesure.de.pos).x + ecran(mesure.vers.pos).x) / 2}
              y={(ecran(mesure.de.pos).y + ecran(mesure.vers.pos).y) / 2 - 6}
              textAnchor="middle"
              className="pointer-events-none fill-ink text-xs font-semibold"
              paintOrder="stroke"
              strokeWidth={4}
              stroke="var(--color-panel-sunken, transparent)"
            >
              {t("casesEtMetres", { cases: mesure.cases, n: mesure.metres })}
            </text>
          )}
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

      {aurasPosees.length > 0 && (
        <ul className="flex shrink-0 flex-wrap gap-x-3 gap-y-1 text-xs text-ink-soft" aria-label={t("auras.legende")} data-testid="legende-auras">
          {aurasPosees.map((a) => (
            <li key={a.porteurId} className="flex items-center gap-1.5">
              <svg width={14} height={14} aria-hidden="true" className="shrink-0">
                <circle cx={7} cy={7} r={6} className="fill-accent/[0.07] stroke-accent" strokeWidth={1.5} strokeDasharray="3 2" />
              </svg>
              {t("auras.protection", { nom: a.nom, n: a.rayonM })}
            </li>
          ))}
        </ul>
      )}

      {obstacles.length > 0 && (
        <ul className="flex shrink-0 flex-wrap gap-x-3 gap-y-1 text-xs text-ink-soft" aria-label={t("obstacles.legende")} data-testid="legende-obstacles">
          {(Object.entries(compteParSorte(obstacles)) as [ObstacleKind, number][])
            .filter(([, n]) => n > 0)
            .map(([k, n]) => (
              <li key={k} className="flex items-center gap-1.5">
                <svg width={14} height={14} aria-hidden="true" className="shrink-0">
                  <rect width={14} height={14} fill={MOTIF_OBSTACLE[k].motif ? `url(#${MOTIF_OBSTACLE[k].motif})` : undefined} className={`${MOTIF_OBSTACLE[k].fond} ${MOTIF_OBSTACLE[k].trait}`} fillOpacity={k === "wall" || k === "void" ? 0.85 : undefined} strokeWidth={1} strokeDasharray={MOTIF_OBSTACLE[k].pointille} />
                </svg>
                {t(`obstacles.sorte.${k}`, { n })}
              </li>
            ))}
        </ul>
      )}

      {/* Ce que le plan dit, pour tout le monde (lecteurs d'écran compris). */}
      <div className={`flex shrink-0 flex-col gap-1 text-xs ${remplir ? "[&>p]:truncate" : ""}`} aria-live="polite">
        {mesure ? (
          <p className="text-ink" data-testid="plan-distance">
            {t("distanceEntre", { de: mesure.de.label, vers: mesure.vers.label, cases: mesure.cases, n: mesure.metres })}
          </p>
        ) : (
          <p className="text-ink-muted" title={t(peintreDesCases ? "obstacles.aide" : "aide")}>{t(peintreDesCases ? "obstacles.aide" : "aide")}</p>
        )}
        {mouvement && (
          <p className={mouvement.depasse ? "text-accent" : "text-ink-soft"} data-testid="plan-mouvement">
            {t("mouvementTour", { nom: mouvement.nom, deplace: mouvement.deplace, vitesse: mouvement.vitesse })}
            {mouvement.depasse && ` ${t("mouvementDepasse")}`}
          </p>
        )}
        {panTouche?.tombe && combatId && (
          <div className="flex flex-wrap items-center gap-2" data-testid="plan-pan-tombe">
            <span className="text-ink">{t("panTombeCarte", { nom: panTouche.label })}</span>
            {mj && onMur && panTouche.tombe.voisins.length > 0 && (
              <>
                <span className="text-ink-soft">{t("panVoisinsQuestion")}</span>
                {panTouche.tombe.voisins.map((r) => (
                  <button
                    key={r}
                    type="button"
                    className={BOUTON_PETIT}
                    onClick={() => {
                      setPanTouche(null);
                      void envoyer({ objetId: panTouche.objetId, faireTomber: r });
                    }}
                  >
                    {t("panFaireTomber", { n: r + 1 })}
                  </button>
                ))}
              </>
            )}
          </div>
        )}
        {panTouche?.couches && combatId && (
          <CarteDeCouches
            pan={panTouche}
            couches={panTouche.couches}
            onViser={() => viserUnPan({ ...panTouche, combatId })}
            onDefaire={
              mj && onMur
                ? () => {
                    setPanTouche(null);
                    void envoyer({ objetId: panTouche.objetId, faireTomber: panTouche.rang });
                  }
                : null
            }
          />
        )}
        {panTouche && !panTouche.tombe && !panTouche.couches && combatId && (
          <div className="flex flex-wrap items-center gap-2" data-testid="plan-pan">
            <span className="text-ink">
              {panTouche.ca === null ? t("panTombe", { nom: panTouche.label }) : t("panCarte", { nom: panTouche.label, ca: panTouche.ca, restants: panTouche.restants, pv: panTouche.pv })}
            </span>
            <button type="button" className={BOUTON_PETIT} onClick={() => viserUnPan({ ...panTouche, combatId })}>
              {t(panTouche.ca === null ? "viserLeMur" : "attaquerCePan")}
            </button>
          </div>
        )}
        {vise && vise.combatId === combatId && (
          <p className="flex flex-wrap items-center gap-2 text-accent" data-testid="plan-pan-vise">
            {t("panVise", { nom: vise.label })}
            <button type="button" className={BOUTON_PETIT} onClick={() => viserUnPan(null)}>
              {t("panOublier")}
            </button>
          </p>
        )}
        {poussee && (
          <div className="flex flex-wrap items-center gap-2" data-testid="plan-poussee-consigne">
            <span className="text-ink-soft">{t("pousseeConsigne", { nom: poussee.label, n: prisDansLeMur.length })}</span>
            <button
              type="button"
              className={`${BOUTON_PETIT} border-accent bg-accent text-accent-ink`}
              onClick={() => {
                const { zoneId, a, b, retournes } = poussee;
                setPoussee(null);
                void envoyer({ zoneId, a, b, ...(retournes.length > 0 ? { retournes } : {}) });
              }}
            >
              {t("pousseeValider")}
            </button>
            <button type="button" className={BOUTON_PETIT} onClick={() => setPoussee(null)}>
              {t("murAnnuler")}
            </button>
          </div>
        )}
        {murEnPose?.coudes && murEnPose.tailleMax !== undefined && murEnPose.coudes.length > 0 && (
          <p className="flex flex-wrap items-center gap-2 text-ink-soft" data-testid="plan-mur-coudes-consigne">
            {t("murCoudes", { nom: murEnPose.label, n: Math.max(0, murEnPose.coudes.length - 2), reste: longueurRestante(murEnPose.coudes, murEnPose.tailleMax) })}
            {murEnPose.coudes.length >= 2 && (
              <button
                type="button"
                className={BOUTON_PETIT}
                onClick={() => {
                  const corps = { zoneId: murEnPose.id, points: murEnPose.coudes! };
                  setMurEnPose(null);
                  void envoyer(corps);
                }}
              >
                {t("murTerminer")}
              </button>
            )}
          </p>
        )}
        {ventEnPose && (
          <p className="text-ink-soft" data-testid="plan-vent-consigne">
            {t(ventEnPose.lanterneDe ? "lanterneConsigne" : ventEnPose.tourner ? "ventConsigneTourner" : "ventConsigne", { nom: ventEnPose.label })}
          </p>
        )}
        {murEnPose && !(murEnPose.coudes && murEnPose.coudes.length > 0) && (
          <p className="text-ink-soft" data-testid="plan-mur-consigne">
            {t(murEnPose.forme === "anneau" ? (murEnPose.a ? "murEtape.bord" : "murEtape.centre") : murEnPose.a ? "murEtape.fin" : "murEtape.debut", { nom: murEnPose.label })}
          </p>
        )}
        {zone && (
          <p className="text-ink-soft">
            {zone.consigne ?? (zone.etape ? t(`etape.${zone.etape}`) : t("zonePosee"))}
            {!zone.consigne && etapesZoneListe.length === 0 && ` ${t("zoneDepuisSoi")}`}
          </p>
        )}
      </div>
      {erreur && (
        <p role="alert" className="text-xs text-danger">
          {erreur}
        </p>
      )}

      {reserve.length > 0 && (
        <section className="flex flex-col gap-1" aria-label={t("reserveTitre")}>
          <span className="text-xs font-bold uppercase tracking-widest text-ink-muted">{t("reserveTitre")}</span>
          <div className="flex flex-wrap gap-1.5">
            {reserve.map((j) =>
              onDeplacer && !outilActif && deplacables(j.id) ? (
                <button
                  key={j.id}
                  type="button"
                  className={BOUTON_PETIT}
                  onClick={() => void poser(j.id, caseLibre(vue.centre, casesPrises(j.id)))}
                  aria-label={t("poserAuCentre", { nom: j.label })}
                >
                  {j.label}
                </button>
              ) : (
                <span key={j.id} className="rounded-full border border-edge px-2.5 py-1 text-xs text-ink-muted">
                  {j.label}
                </span>
              )
            )}
          </div>
        </section>
      )}
    </div>
  );
}

/**
 * V4-181 (esquisse A) — la carte d'un mur en couches (Mur prismatique) : chaque couche en pastille, les tombées
 * barrées, celle du dessus en tête avec ce qui la défait ; « Attaquer la couche » la met en tête des cibles de
 * l'outil de dés. Le MJ peut la défaire à la main (le sort qui la défait n'a pas de jet ciblé : Passe-muraille,
 * Lumière du jour, Dissipation de la magie).
 */
function CarteDeCouches({ pan, couches, onViser, onDefaire }: { pan: PanDeMurTouche; couches: NonNullable<PanDeMurTouche["couches"]>; onViser: () => void; onDefaire: (() => void) | null }) {
  const t = useTranslations("planCombat");
  const dessus = couches[pan.rang];
  if (!dessus) return null;
  const nomDuMur = pan.label.replace(/, couche [^,]+$/, "");
  const type = (k: string) => (t.has(`coucheType.${k}`) ? t(`coucheType.${k}`) : k);
  const sort = (k: string) => (t.has(`coucheSort.${k}`) ? t(`coucheSort.${k}`) : k);
  const comment = dessus.typeDeDegats ? t("coucheDegats", { restants: pan.restants, type: type(dessus.typeDeDegats) }) : dessus.sorts.map(sort).join(", ");
  return (
    <div className="flex flex-wrap items-center gap-2" data-testid="plan-couches">
      <span className="text-ink">{t("coucheCarte", { nom: nomDuMur, ca: pan.ca ?? 0 })}</span>
      <span className="flex flex-wrap items-center gap-1">
        {couches.map((c, i) => (
          <span
            key={c.id}
            className={c.tombee ? "text-ink-soft line-through" : i === pan.rang ? "rounded border border-accent px-1 font-semibold text-ink" : "text-ink-soft"}
            data-testid={`plan-couche-${c.id}`}
          >
            {c.tombee ? `✕ ${c.label}` : i === pan.rang ? `${c.label} (${comment})` : c.label}
          </span>
        ))}
      </span>
      <button type="button" className={BOUTON_PETIT} onClick={onViser}>
        {t(dessus.typeDeDegats ? "attaquerLaCouche" : "viserLaCouche", { c: dessus.label })}
      </button>
      {onDefaire && (
        <button type="button" className={BOUTON_PETIT} onClick={onDefaire}>
          {t("defaireLaCouche", { c: dessus.label })}
        </button>
      )}
    </div>
  );
}
