"use client";

import dynamic from "next/dynamic";
import { useEffect, useId, useState } from "react";
import { createPortal } from "react-dom";
import { useTranslations } from "next-intl";
import { abriAffiche, cleDAbri, coverDuChoix, type ChoixDAbri } from "@/lib/ui/obstaclesPlan";
import Tabs from "@/components/shared/Tabs";
import { DIE_TYPES, type DieType } from "@/src/core/dice/roll";
import { verdictTone } from "@/src/core/dice/diceTool";
import { extractDiceGroups } from "@/src/core/dice/parseRollDetail";
import type { AdvantageState } from "@/src/core/rules/action";
import {
  ajouterDe,
  avantageEffectif,
  avantagePossible,
  bandeRelanceVisible,
  carresDuJet,
  cheminAction,
  corpsAction,
  ddDepuisSaisie,
  emplacementsAttendus,
  ErreurLancer,
  formaterModificateur,
  pasDd,
  pasModificateur,
  peutLancer,
  rangeesDePastilles,
  reserveDepuis,
  reserveLibre,
  testARelancer,
  titreOutil,
  type JetAffiche,
  type OuvertureDeJet,
  type PreReglage,
  type Reserve,
  type SortieJet,
  type SuiteDeJet,
} from "@/lib/ui/outilDes";
import { messageErreur, posterJet } from "@/lib/ui/outilDesApi";
import { useMatchMedia } from "./useMatchMedia";
import { CarreDe as Carre, useBruit } from "@/components/shared/DeAnime";
import { ATTENTE_MIN_MS, PAS_FIGE_MS, REDUIT_QUERY } from "@/lib/ui/animationDe";
import { useSauvegardes } from "./SauvegardesProvider";
import SaisieDeLaTable from "./SaisieDeLaTable";
import type { DeSaisiUi } from "@/lib/ui/deDeLaTable";
import RepartirLaReserve from "@/components/blocks/RepartirLaReserve";
import type { AnnonceDeDeplacement } from "@/src/core/rules/annonceDeDeplacement";
import type { JetonPlan } from "@/lib/ui/planCombat";

const FenetreDeplacement = dynamic(() => import("./combat/FenetreDeplacement"));

/**
 * L'outil de dés unique (V3.1-33, ADR 0035) : le même corps dans la feuille du
 * bas (téléphone) et dans le panneau ancré au dé du rail (ordinateur,
 * tablette). Il décrit le jet — dés, modificateur, avantage, DD, secret — et
 * affiche ce que le SERVEUR renvoie ; il ne calcule jamais un résultat
 * (règle 8). Les chiffres qui défilent pendant l'attente sont décoratifs :
 * ils ne sont jamais présentés comme un résultat.
 */

export type { SortieJet };

const DIE_CLIP_PATH: Record<number, string> = {
  4: "polygon(50% 4%, 96% 96%, 4% 96%)",
  6: "polygon(14% 14%, 86% 14%, 86% 86%, 14% 86%)",
  8: "polygon(50% 2%, 98% 50%, 50% 98%, 2% 50%)",
  10: "polygon(50% 2%, 92% 36%, 76% 98%, 24% 98%, 8% 36%)",
  12: "polygon(50% 2%, 95% 35%, 79% 92%, 21% 92%, 5% 35%)",
  20: "polygon(50% 2%, 95% 27%, 95% 73%, 50% 98%, 5% 73%, 5% 27%)",
  100: "polygon(50% 2%, 92% 36%, 76% 98%, 24% 98%, 8% 36%)",
};

/** Durée du compte du total, durée du remplissage du verdict (le reste de l'animation — pas entre deux dés, attente minimale, bruit — est partagé : `lib/ui/animationDe.ts`). */
const COMPTE_MS = 450;
const REMPLISSAGE_MS = 450;

// ---- conteneur : panneau flottant (ordinateur et tablette) ------------------

export interface PositionPanneau {
  left?: number;
  right?: number;
  top?: number;
  bottom: number;
}

/**
 * Panneau ancré au dé du rail. `position: fixed` calculée à l'ouverture et
 * rendu dans un portail, comme le menu flottant du rail : aucun ancêtre
 * `overflow` ne peut le couper. Non modal : la fiche reste utilisable.
 */
export function PanneauFlottant({
  position,
  titre,
  onFermer,
  children,
}: {
  position: PositionPanneau;
  titre: string;
  onFermer: () => void;
  children: React.ReactNode;
}) {
  useEffect(() => {
    function surTouche(e: KeyboardEvent) {
      if (e.key === "Escape") onFermer();
    }
    document.addEventListener("keydown", surTouche);
    return () => document.removeEventListener("keydown", surTouche);
  }, [onFermer]);

  return createPortal(
    <div
      role="dialog"
      aria-label={titre}
      style={{
        left: position.left,
        right: position.right,
        top: position.top,
        bottom: position.top === undefined ? position.bottom : undefined,
        // Ancré par le bas, le panneau grandit vers le haut : sa hauteur se
        // borne à l'espace AU-DESSUS de son ancrage (marge de 8 px), sinon
        // l'en-tête (titre, Secret, ×) sortait de l'écran ; au-delà, il défile.
        maxHeight: `calc(100dvh - ${position.top ?? position.bottom}px - 8px)`,
      }}
      className="fixed z-[95] flex flex-col w-[344px] max-w-[calc(100vw-16px)] overflow-y-auto overflow-x-hidden rounded-2xl border border-edge-strong bg-panel-raised p-3 shadow-2xl backdrop-blur-[var(--blur)] print:hidden"
    >
      {children}
    </div>,
    document.body
  );
}

// ---- l'outil -------------------------------------------------------------

type EtatHistorique = "sans-campagne" | "chargement" | "erreur" | "charge";

interface ContexteJet {
  /** Le DD réellement envoyé (null pour un joueur face à un DD privé). */
  dc: number | null;
  avantage: AdvantageState;
  secret: boolean;
  ddPrive: boolean;
}

interface ResultatLocal {
  jet: JetAffiche;
  contexte: ContexteJet;
  /** Ce jet est déjà une relance payée : la bande ne se propose plus. */
  relance: boolean;
  /** V3.1-38 (suite) : le geste qui suit ce jet (« Lancer les dégâts »), tant qu'il n'est pas fait. */
  suite?: SuiteDeJet;
  /** V3.1-112 : la sauvegarde que ce jet a demandée, dont le verdict s'affiche sous le jet. */
  sauvegardeId?: string;
  /** V4-173 (esquisse 1A) : la créature Cachée que ce test a trouvée. */
  revelee?: string;
  /** V4-173 (esquisse 2A) : les attaques proposées sous le résultat (Briseur de hordes). */
  ouvertures?: OuvertureDeJet;
}

export default function OutilDes({
  preset,
  campaignId,
  isGm,
  dd,
  onDd,
  ddPrive,
  onDdPrive,
  ddDeMj,
  jets,
  etatHistorique,
  onReessayer,
  onFermer,
}: {
  preset: PreReglage | null;
  campaignId: string | null;
  isGm: boolean;
  dd: number | null;
  onDd: (valeur: number | null) => void;
  /** MJ : l'interrupteur « DD privé ». Joueur : la valeur diffusée par le MJ (il lit « contre DD ? »). */
  ddPrive: boolean;
  onDdPrive: (valeur: boolean) => void;
  /** La valeur du DD vient d'une diffusion du MJ. */
  ddDeMj: boolean;
  jets: JetAffiche[];
  etatHistorique: EtatHistorique;
  onReessayer: () => void;
  onFermer: () => void;
}) {
  const t = useTranslations("outilDes");
  const reduit = useMatchMedia(REDUIT_QUERY);
  const idTitre = useId();

  const [actif, setActif] = useState<PreReglage | null>(preset);
  const [reserve, setReserve] = useState<Reserve>(() => (preset ? reserveDepuis(preset.dice) : reserveLibre()));
  const [modificateur, setModificateur] = useState(preset?.modifier ?? 0);
  const [avantage, setAvantage] = useState<AdvantageState>(preset?.advantage ?? "normal");
  const [secret, setSecret] = useState(preset?.secret ?? false);
  const [resultat, setResultat] = useState<ResultatLocal | null>(null);
  // V4-197 (esquisse A) : la cible choisie en pastilles sous la bande de la suite, pour la suite qu'elle vise.
  const [cibleDeLaSuite, setCibleDeLaSuite] = useState<{ pour: SuiteDeJet; id: string } | null>(null);
  /** V4-197 (Foulée des fées) : la suite choisie parmi plusieurs, en pastilles sous la bande. */
  const [optionDeLaSuite, setOptionDeLaSuite] = useState<{ pour: SuiteDeJet; id: string } | null>(null);
  /** V4-147 : les déplacements annoncés par le dernier jet, jusqu'à « Compris ». */
  const [annonces, setAnnonces] = useState<{ liste: AnnonceDeDeplacement[]; combatId: string | null; entiteId: string | null; chargerJetons: (() => Promise<JetonPlan[] | null>) | null } | null>(null);
  /** V4-118 (H4, esquisse A) : la réserve de dégâts du dernier jet, à répartir avant « Infliger ». */
  const [aPartager, setAPartager] = useState<NonNullable<SortieJet["reserve"]> | null>(null);
  const [enCours, setEnCours] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  /** V3.1-38 : la cible choisie parmi `actif.cibles`, et la liste des cibles ouverte ou non. */
  const [cibleId, setCibleId] = useState<string | null>(null);
  const [listeCibles, setListeCibles] = useState(false);
  /** V4-173 (esquisse 1A) : la créature cherchée (Perception ou Survie), valable pour le préréglage qui la propose ; `null` : personne en particulier. */
  const [chercheeChoisie, setChercheeChoisie] = useState<{ pour: PreReglage | null; id: string | null }>({ pour: null, id: null });
  const chercheeId = chercheeChoisie.pour === actif ? chercheeChoisie.id : null;
  /** V4-173 (esquisse 3A) : des dégâts qui attendent leurs pastilles (Proie supérieure) ; « Lancer » les envoie avec les cochées. */
  const [suiteAttendue, setSuiteAttendue] = useState<SuiteDeJet | null>(null);
  /** V4-129 : les pastilles cochées, valables pour le préréglage qui les propose (un autre les oublie, sans effet de montage). */
  const [pastillesCochees, setPastillesCochees] = useState<{ pour: PreReglage | null; ids: string[] }>({ pour: null, ids: [] });
  const cochees = pastillesCochees.pour === actif ? pastillesCochees.ids : [];
  /** V4-144 (esquisse A) : un sort de zone se lance sur plusieurs cibles cochées, dans l'ordre (la première est la cible principale). */
  const [ciblesZone, setCiblesZone] = useState<{ pour: PreReglage | null; ids: string[] }>({ pour: null, ids: [] });
  const multiple = actif?.ciblesMultiples;
  const cocheesZone = ciblesZone.pour === actif ? ciblesZone.ids : [];
  const cibleEff = multiple ? (cocheesZone[0] ?? null) : (cibleId ?? actif?.cibleImposee ?? null);
  /** V4-161 : l'abri corrigé par le MJ, pour CE préréglage et CETTE cible ; changer de cible ou de jet reprend ce que lit le plan. */
  const [reglageAbri, setReglageAbri] = useState<{ pour: PreReglage | null; cible: string | null; choix: ChoixDAbri }>({ pour: null, cible: null, choix: "auto" });
  const choixAbri: ChoixDAbri = reglageAbri.pour === actif && reglageAbri.cible === cibleEff ? reglageAbri.choix : "auto";
  const abriLu = actif?.abri && cibleEff ? actif.abri(cibleEff) : null;
  // Pour la joueuse (aperçu figé), « aucun abri » ne s'affiche pas : il n'y a rien à corriger.
  const abriMontre = abriLu === null || (actif?.abriFige === true && abriLu === "none") ? null : abriAffiche(abriLu, choixAbri);
  const abriReglable = actif?.abriFige !== true;
  /** V4-144 (esquisse A) : les cibles cochées marquées « Épargné », quand une pastille d'épargne est cochée. */
  const [epargnees, setEpargnees] = useState<{ pour: PreReglage | null; ids: string[] }>({ pour: null, ids: [] });
  const epargnePossible = multiple !== undefined && (actif?.epargnePar ?? []).some((id) => cochees.includes(id));
  const protegees = epargnePossible && epargnees.pour === actif ? epargnees.ids.filter((id) => cocheesZone.includes(id)) : [];

  const action = actif?.action;
  const lancerFourni = actif?.lancer;
  /** Un tour solo : avantage et DD sont figés dans la demande, l'outil ne les change pas (V3.1-36). */
  const fige = lancerFourni !== undefined;
  /** Un jet ciblé d'attaque garde l'avantage au choix (V3.1-38) ; le reste de la demande reste figé. */
  const avantageFige = fige && !actif?.avantageLibre;
  const verrouille = action !== undefined || fige;
  const avantageEff = avantageEffectif(reserve, avantage);
  const peutDonnerAvantage = avantagePossible(reserve);
  const ddCache = !isGm && ddPrive;
  const jetAffiche = enCours ? null : (resultat?.jet ?? null);

  function effacer() {
    setActif(null);
    setReserve(reserveLibre());
    setModificateur(0);
    setAvantage("normal");
    setSecret(false);
    setResultat(null);
    setErreur(null);
    setCibleId(null);
    setCiblesZone({ pour: null, ids: [] });
    setEpargnees({ pour: null, ids: [] });
    setListeCibles(false);
    setChercheeChoisie({ pour: null, id: null });
    setSuiteAttendue(null);
  }

  /** V4-173 (esquisse 2A) : une pastille de Briseur de hordes ouvre l'outil sur la même arme, la nouvelle cible déjà choisie. */
  function ouvrirUneAutreAttaque(choix: OuvertureDeJet["choix"][number]) {
    if (enCours) return;
    setActif(choix.preReglage);
    setReserve(reserveDepuis(choix.preReglage.dice));
    setModificateur(choix.preReglage.modifier);
    setAvantage(choix.preReglage.advantage ?? "normal");
    setCibleId(choix.cibleId);
    setListeCibles(false);
    setResultat(null);
    setErreur(null);
    setSuiteAttendue(null);
  }

  /** V4-197 : la cible cochée sous la bande, sinon celle cochée d'avance. */
  function cibleDeSuite(suite: SuiteDeJet): string | null {
    if (!suite.cibles) return null;
    return cibleDeLaSuite?.pour === suite ? cibleDeLaSuite.id : suite.cibles.parDefaut;
  }

  /** V4-197 : l'option cochée sous la bande, sinon celle cochée d'avance. */
  function optionDeSuite(suite: SuiteDeJet) {
    if (!suite.options) return null;
    const id = optionDeLaSuite?.pour === suite ? optionDeLaSuite.id : suite.options.parDefaut;
    return suite.options.choix.find((o) => o.id === id) ?? suite.options.choix[0] ?? null;
  }

  /** V3.1-38 (suite) : le geste proposé par le jet précédent (« Lancer les dégâts »), même cible. */
  async function lancerSuite(attendue?: SuiteDeJet, desSaisis?: readonly DeSaisiUi[]) {
    const suite = attendue ?? resultat?.suite;
    if (!suite || enCours) return;
    // V3.1-106 : la grille passe aux dés des dégâts (et non plus le d20 de l'attaque) ; la cible reste.
    if (suite.preReglage && !attendue) {
      setActif(suite.preReglage);
      setReserve(reserveDepuis(suite.preReglage.dice));
      setModificateur(suite.preReglage.modifier);
      setAvantage("normal");
      // V4-173 (esquisse 3A) : des pastilles à choisir (Proie supérieure, effets du Coup brutal) : les dégâts attendent « Lancer ».
      if (suite.preReglage.pastilles && suite.preReglage.pastilles.length > 0) {
        setSuiteAttendue(suite);
        setResultat(null);
        setErreur(null);
        return;
      }
    }
    setSuiteAttendue(null);
    setResultat(null);
    setEnCours(true);
    setErreur(null);
    try {
      const attente = new Promise<void>((resolve) => setTimeout(resolve, reduit ? 0 : ATTENTE_MIN_MS));
      const [sortie] = await Promise.all([suite.lancer({ ...(desSaisis ? { des: desSaisis } : {}), ...(attendue ? { pastilles: cochees } : {}), ...(cibleDeSuite(suite) ? { cible: cibleDeSuite(suite)! } : {}), ...(optionDeSuite(suite) ? { option: optionDeSuite(suite)!.id } : {}) }), attente]);
      if (sortie === null) {
        setErreur(t("erreurJet"));
        return;
      }
      setResultat({ jet: jetDepuisSortie(sortie), contexte: { dc: sortie.dc, avantage: "normal", secret: false, ddPrive: false }, relance: false, suite: sortie.suite, sauvegardeId: sortie.sauvegardeId, ...(sortie.ouvertures ? { ouvertures: sortie.ouvertures } : {}) });
      setAnnonces(sortie.annonces && sortie.annonces.length > 0 ? { liste: sortie.annonces, combatId: sortie.combatId ?? null, entiteId: sortie.entiteId ?? null, chargerJetons: sortie.chargerJetons ?? null } : null);
      setAPartager(sortie.reserve ?? null);
    } catch (e) {
      console.error("Jet de dés non lancé", e);
      setErreur(e instanceof ErreurLancer ? e.message : t("erreurJet"));
    } finally {
      setEnCours(false);
    }
  }

  /** V3.1-106 : « Faire échouer » — le MJ refuse la touche ; le texte prend la place du résultat, rien n'est lancé ni écrit. */
  function refuserSuite() {
    const refus = resultat?.suite?.refus;
    if (!refus || enCours) return;
    setErreur(null);
    setResultat({ jet: jetDepuisSortie(refus.sortie), contexte: { dc: null, avantage: "normal", secret: false, ddPrive: false }, relance: false });
  }

  async function lancer(relance: boolean, desSaisis?: readonly DeSaisiUi[]) {
    if (enCours) return;
    if (suiteAttendue && !relance) {
      // V4-159 (limite comblée) : les dés des dégâts saisis à la table partent avec les pastilles cochées.
      await lancerSuite(suiteAttendue, desSaisis);
      return;
    }
    let url: string;
    let corps: object;
    let contexte: ContexteJet;
    if (relance) {
      const test = testARelancer(action);
      const base = resultat?.contexte;
      if (!action || !test || !base || base.dc === null || !campaignId) return;
      contexte = base;
      url = `/api/entities/${action.entityId}/actions/heroic-reroll`;
      corps = { campaignId, check: test, advantage: base.avantage, dc: base.dc, hidden: base.secret, dcPrivate: base.ddPrive };
    } else {
      contexte = { dc: ddCache ? null : dd, avantage: avantageEff, secret, ddPrive: isGm && ddPrive };
      if (lancerFourni) {
        // Pas de route de jet : le serveur lance ET encaisse, on affiche ce qu'il rend.
        setResultat(null);
        setEnCours(true);
        setErreur(null);
        try {
          const attente = new Promise<void>((resolve) => setTimeout(resolve, reduit ? 0 : ATTENTE_MIN_MS));
          const [sortie] = await Promise.all([lancerFourni(cibleEff, { avantage: avantageEff, pastilles: cochees, ...(multiple && cocheesZone.length > 1 ? { autresCibles: cocheesZone.slice(1) } : {}), ...(protegees.length > 0 ? { protegees } : {}), ...(desSaisis ? { desDeLaTable: desSaisis } : {}), ...(coverDuChoix(choixAbri) ? { cover: coverDuChoix(choixAbri) } : {}) }), attente]);
          if (sortie === null) {
            setErreur(t("erreurJet"));
            return;
          }
          setResultat({ jet: jetDepuisSortie(sortie), contexte: { dc: sortie.dc, avantage: avantageEff, secret: false, ddPrive: false }, relance: false, suite: sortie.suite, sauvegardeId: sortie.sauvegardeId, ...(sortie.ouvertures ? { ouvertures: sortie.ouvertures } : {}) });
      setAnnonces(sortie.annonces && sortie.annonces.length > 0 ? { liste: sortie.annonces, combatId: sortie.combatId ?? null, entiteId: sortie.entiteId ?? null, chargerJetons: sortie.chargerJetons ?? null } : null);
      setAPartager(sortie.reserve ?? null);
        } catch (e) {
          console.error("Jet de dés non lancé", e);
          setErreur(e instanceof ErreurLancer ? e.message : t("erreurJet"));
        } finally {
          setEnCours(false);
        }
        return;
      }
      if (action) {
        url = `/api/entities/${action.entityId}/actions/${cheminAction(action)}`;
        corps = {
          campaignId,
          ...corpsAction(action, actif?.chercher ? chercheeId : null),
          advantage: avantageEff,
          dc: contexte.dc,
          hidden: secret,
          dcPrivate: contexte.ddPrive,
        };
      } else {
        if (!peutLancer(reserve)) return;
        // Sans campagne (accueil, V3.1-35) : le serveur lance, rien n'est enregistré.
        url = campaignId ? `/api/campaigns/${campaignId}/dice-rolls` : "/api/dice-rolls";
        corps = {
          pool: reserve,
          hidden: campaignId !== null && secret,
          modifier: modificateur,
          advantage: avantageEff,
          label: actif?.label ?? null,
          dc: contexte.dc,
          dcPrivate: contexte.ddPrive,
        };
      }
      setResultat(null);
    }

    setEnCours(true);
    setErreur(null);
    try {
      const attente = new Promise<void>((resolve) => setTimeout(resolve, reduit ? 0 : ATTENTE_MIN_MS));
      const [res] = await Promise.all([
        posterJet(url, corps),
        attente,
      ]);
      if (!res.ok) {
        const message = await messageErreur(res, relance && res.status === 409 ? t("erreurInspiration") : t("erreurJet"));
        if (relance && res.status === 409) setResultat((r) => (r ? { ...r, relance: true } : r));
        setErreur(message);
        return;
      }
      const sortie = (await res.json()) as SortieJet;
      setResultat({ jet: jetDepuisSortie(sortie), contexte, relance, ...(sortie.revealed ? { revelee: sortie.revealed } : {}) });
      if (relance) actif?.apresRelance?.();
      else actif?.apresJet?.();
    } catch (e) {
      console.error("Jet de dés non lancé", e);
      setErreur(t("erreurJet"));
    } finally {
      setEnCours(false);
    }
  }

  // ---- zone de résultat ----
  const items: ItemZone[] = jetAffiche
    ? carresDuJet(jetAffiche.groups, jetAffiche.pair).map((c) =>
        c.type === "paire"
          ? { faces: [20, 20], mode: c.mode, valeurs: [...c.rolls], retenu: c.keptIndex }
          : { faces: [c.faces], valeurs: [c.valeur] }
      )
    : emplacementsAttendus(reserve, avantageEff).map((e) => (e.type === "paire" ? { faces: [20, 20], mode: e.mode } : { faces: [e.faces] }));
  const ton = jetAffiche ? verdictTone(jetAffiche.verdict, jetAffiche.naturalD20 ?? undefined) : null;
  const revelation = useRevelation(jetAffiche, items.length, ton !== null, reduit);
  const termine = jetAffiche !== null && revelation.revele >= items.length;
  const bruitActif = !reduit && (enCours || (jetAffiche !== null && !termine));
  const bruit = useBruit(items.flatMap((i) => i.faces), bruitActif);

  const afficheBande = bandeRelanceVisible({
    verdict: termine ? (jetAffiche?.verdict ?? null) : null,
    action,
    inspiration: actif?.inspiration ?? 0,
    dejaRelance: resultat?.relance ?? false,
  });

  const titre = titreOutil(actif?.label, t("titreLibre"));
  const cibles = actif?.cibles;
  const cibleChoisie = cibles?.find((c) => c.id === cibleEff) ?? null;
  const nbCibles = multiple ? cocheesZone.length : cibleChoisie ? 1 : 0;
  // V4-161 : un mur entre les deux cache la cible : on ne lance pas (le serveur refuse aussi).
  const lancerDesactive = enCours || abriMontre === "total" || (!verrouille && !peutLancer(reserve)) || (cibles !== undefined && cibleChoisie === null);

  return (
    // Planche « Outil de dés — ordinateur » : les commandes ne se coupent jamais ;
    // seul l'historique (« Derniers jets », DERNIER enfant) rétrécit quand la
    // place manque ; la zone de résultat garde ses 148 px.
    <div className="flex min-h-0 flex-col gap-3 text-ink [&>*:not(:last-child)]:shrink-0">
      {/* En-tête : titre, Secret, fermer. */}
      <div className="flex items-center gap-2">
        <h2 id={idTitre} className="min-w-0 flex-1 truncate font-chrome text-sm font-semibold text-ink">
          {titre}
        </h2>
        {/* Le secret est un jet caché aux joueurs de la campagne : sans campagne, il n'a pas de sens. */}
        {campaignId !== null && !fige && <Interrupteur actif={secret} onChange={setSecret} libelle={t("secret")} aide={t("secretAide")} />}
        <button
          type="button"
          onClick={onFermer}
          aria-label={t("fermer")}
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-lg leading-none text-ink-muted transition-colors hover:text-ink"
        >
          &times;
        </button>
      </div>

      {/* Grille d4 à d100 ; le modificateur dans la case sous le d10. */}
      <div role="group" aria-label={t("des")} title={verrouille ? t("verrouille") : undefined} className="grid grid-cols-4 gap-1.5">
        {DIE_TYPES.map((type) => (
          <CaseDe
            key={type}
            type={type}
            nombre={reserve[type]}
            desactive={verrouille}
            libelle={t("ajouterDe", { de: type })}
            onClick={() => setReserve((r) => ajouterDe(r, type))}
          />
        ))}
        <div
          className={`flex h-14 items-center justify-between rounded-lg border border-edge bg-panel-raised px-0.5 ${verrouille ? "opacity-60" : ""}`}
          role="group"
          aria-label={t("modificateur")}
        >
          <Pastille libelle={t("modificateurMoins")} desactive={verrouille} onClick={() => setModificateur((m) => pasModificateur(m, -1))}>
            ▼
          </Pastille>
          {/* V4-166 : un bonus à deux chiffres (+14) se lit en entier, jamais coupé en « +… ». */}
          <span className={`shrink-0 text-center font-mech font-semibold text-ink ${Math.abs(modificateur) > 9 ? "text-xs" : "text-sm"}`}>{formaterModificateur(modificateur)}</span>
          <Pastille libelle={t("modificateurPlus")} desactive={verrouille} onClick={() => setModificateur((m) => pasModificateur(m, 1))}>
            ▲
          </Pastille>
        </div>
      </div>

      {/* Pilule Normal / Avantage / Désavantage (pilule glissante du catalogue). */}
      <div
        className={peutDonnerAvantage && !avantageFige ? "" : "opacity-40"}
        title={avantageFige ? t("figeDansLaDemande") : peutDonnerAvantage ? undefined : t("avantageIndisponible")}
        inert={avantageFige}
      >
        <Tabs<AdvantageState>
          aria-label={t("avantageLibelle")}
          value={avantageEff}
          onChange={(valeur) => {
            if (peutDonnerAvantage) setAvantage(valeur);
          }}
          items={[
            { value: "normal", label: t("normal") },
            { value: "advantage", label: t("avantage") },
            { value: "disadvantage", label: t("desavantage") },
          ]}
        />
      </div>

      {/* DD sous la grille ; « DD privé » pour le MJ seul. */}
      <div className="flex items-center gap-2" title={fige ? t("figeDansLaDemande") : undefined}>
        <span className="text-xs font-bold uppercase tracking-wide text-ink-muted">{t("dd")}</span>
        {fige ? (
          // Le DD de la demande : lu, jamais réglé ici (le serveur l'a posé).
          <span className="font-mech text-sm font-semibold text-ink">{actif?.dc ?? "—"}</span>
        ) : ddCache ? (
          <span className="text-sm font-semibold text-ink-soft">{t("ddPriveJoueur")}</span>
        ) : (
          <>
            <Pastille libelle={t("ddMoins")} onClick={() => onDd(pasDd(dd, -1))}>
              ▼
            </Pastille>
            <input
              type="text"
              inputMode="numeric"
              autoComplete="off"
              value={dd === null ? "" : String(dd)}
              onChange={(e) => onDd(ddDepuisSaisie(e.target.value))}
              placeholder="—"
              aria-label={t("dd")}
              title={t("ddVide")}
              className="h-7 w-12 rounded-full border border-edge bg-panel-sunken px-1 text-center font-mech text-sm text-ink outline-none placeholder:text-ink-muted focus:border-accent"
            />
            <Pastille libelle={t("ddPlus")} onClick={() => onDd(pasDd(dd, 1))}>
              ▲
            </Pastille>
          </>
        )}
        {ddDeMj && !isGm && !ddPrive && dd !== null && <span className="text-xs text-ink-muted">{t("ddPartage")}</span>}
        {isGm && !fige && (
          <span className="ml-auto">
            <Interrupteur actif={ddPrive} onChange={onDdPrive} libelle={t("ddPrive")} />
          </span>
        )}
      </div>

      {/* Zone de résultat : permanente, hauteur fixe. */}
      <ZoneResultat
        items={items}
        jet={jetAffiche}
        revelation={revelation}
        termine={termine}
        ton={ton}
        bruit={bruit}
        bruitActif={bruitActif}
        reduit={reduit}
      />

      {/* Détails sous la zone : contre DD, verdict, chips, erreur. Leur place
          est réservée (pas de saut au résultat), sauf sur un écran très bas où
          la réserve vide coupait « Lancer » : là, mieux vaut un léger saut. */}
      <div className="flex min-h-[3.25rem] flex-col gap-1 text-xs text-ink-soft [@media(max-height:700px)]:min-h-0" aria-live="polite">
        {termine && jetAffiche && <DetailsJet jet={jetAffiche} ton={ton} />}
        {termine && resultat?.sauvegardeId && <VerdictSauvegarde requestId={resultat.sauvegardeId} />}
        {/* V4-173 (esquisse 1A) : la créature Cachée trouvée n'est plus Cachée. */}
        {termine && resultat?.revelee && <p className="font-semibold text-success">{t("revelee", { nom: resultat.revelee })}</p>}
        {/* V4-173 (esquisse 2A) : Briseur de hordes, une pastille par créature à 1,5 m de la cible. */}
        {termine && resultat?.ouvertures && (
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs font-bold uppercase tracking-wide text-ink-muted">{resultat.ouvertures.titre}</span>
            {resultat.ouvertures.choix.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => ouvrirUneAutreAttaque(c)}
                disabled={enCours}
                className="shrink-0 whitespace-nowrap rounded-full border border-edge px-2.5 py-1 text-xs text-ink transition-colors hover:border-accent hover:text-accent disabled:opacity-50"
              >
                {c.libelle} ▸
              </button>
            ))}
          </div>
        )}
        {erreur && (
          <p role="alert" className="text-danger">
            {erreur}
          </p>
        )}
      </div>

      {/* Bande du pied : sa hauteur est réservée, sauf sur un écran très bas (voir les détails). */}
      <div className="h-9 [@media(max-height:700px)]:h-auto">
        {afficheBande && (
          <button
            type="button"
            onClick={() => lancer(true)}
            disabled={enCours}
            className="h-9 w-full rounded-lg border border-accent bg-panel text-xs font-semibold text-accent transition-colors hover:bg-accent hover:text-accent-ink disabled:opacity-60"
          >
            {t("relancer")}
          </button>
        )}
        {!afficheBande && termine && resultat?.suite && (
          <div className="flex flex-col gap-2">
          <div className={resultat.suite.refus ? "grid grid-cols-2 gap-2" : ""}>
            <button
              type="button"
              onClick={() => void lancerSuite()}
              disabled={enCours}
              className="h-9 w-full rounded-lg border border-accent bg-panel text-xs font-semibold text-accent transition-colors hover:bg-accent hover:text-accent-ink disabled:opacity-60"
            >
              {optionDeSuite(resultat.suite)?.bouton ?? resultat.suite.libelle}
            </button>
            {resultat.suite.refus && (
              <button
                type="button"
                onClick={refuserSuite}
                disabled={enCours}
                className="h-9 w-full rounded-lg border border-accent bg-panel text-xs font-semibold text-accent transition-colors hover:bg-accent hover:text-accent-ink disabled:opacity-60"
              >
                {resultat.suite.refus.libelle}
              </button>
            )}
          </div>
          {/* V4-197 (Foulée des fées) : l'effet choisi parmi plusieurs, en pastilles, un seul coché. */}
          {resultat.suite.options && (
            <div className="flex flex-wrap items-center gap-2" data-testid="options-de-la-suite">
              {resultat.suite.options.choix.map((o) => {
                const suite = resultat.suite!;
                const on = optionDeSuite(suite)?.id === o.id;
                return (
                  <button
                    key={o.id}
                    type="button"
                    aria-pressed={on}
                    disabled={enCours}
                    onClick={() => setOptionDeLaSuite({ pour: suite, id: o.id })}
                    className={`shrink-0 whitespace-nowrap rounded-full border px-2.5 py-1 text-xs transition-colors ${on ? "border-accent bg-accent/10 text-accent" : "border-edge text-ink hover:border-edge-strong"}`}
                  >
                    {o.libelle}
                  </button>
                );
              })}
            </div>
          )}
          {/* V4-197 (Coupe de vie, esquisse A) : la créature que vise la suite, en pastilles, une seule cochée. */}
          {resultat.suite.cibles && resultat.suite.cibles.choix.length > 0 && (!resultat.suite.options || optionDeSuite(resultat.suite)?.vise === true) && (
            <div className="flex flex-wrap items-center gap-2" data-testid="cibles-de-la-suite">
              {resultat.suite.cibles.choix.map((c) => {
                const suite = resultat.suite!;
                const on = cibleDeSuite(suite) === c.id;
                return (
                  <button
                    key={c.id}
                    type="button"
                    aria-pressed={on}
                    disabled={enCours}
                    onClick={() => setCibleDeLaSuite({ pour: suite, id: c.id })}
                    className={`shrink-0 whitespace-nowrap rounded-full border px-2.5 py-1 text-xs transition-colors ${on ? "border-accent bg-accent/10 text-accent" : "border-edge text-ink hover:border-edge-strong"}`}
                  >
                    {c.libelle}
                  </button>
                );
              })}
            </div>
          )}
          {/* V4-159 : les dés des dégâts lus sur le vrai dé ; un dé laissé vide est lancé par l'app. */}
          {resultat.suite.preReglage?.saisieTable && (
            <SaisieDeLaTable saisie={resultat.suite.preReglage.saisieTable} avantage="normal" desactive={enCours} onValider={(des) => void lancerSuite(undefined, des)} />
          )}
          </div>
        )}
      </div>

      {/* V3.1-38 : la liste des participants qu'on peut viser (ouverte par « Cibler »). */}
      {cibles !== undefined && listeCibles && (
        <ul aria-label={t("ciblerChoisir")} className="flex max-h-40 flex-col gap-1 overflow-y-auto rounded-xl border border-edge bg-panel-sunken p-1">
          {cibles.length === 0 && <li className="px-2 py-1 text-xs text-ink-muted">{t("ciblerAucune")}</li>}
          {multiple && cibles.length > 0 && <li className="px-2 py-1 text-xs text-ink-muted">{actif?.ciblesMax !== undefined ? t("ciblerJusqua", { n: actif.ciblesMax }) : t("ciblerZone")}</li>}
          {multiple &&
            cibles.map((c) => (
              <li key={c.id} className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-xs text-ink transition-colors hover:bg-panel-raised">
                <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2">
                  <input
                    type="checkbox"
                    checked={cocheesZone.includes(c.id)}
                    // V4-151 : au plus `ciblesMax` cases cochées (le Verbe de la création : deux).
                    disabled={!cocheesZone.includes(c.id) && actif?.ciblesMax !== undefined && cocheesZone.length >= actif.ciblesMax}
                    onChange={(e) => {
                      // La première cochée entraîne celles que la zone couvre sur le plan (V4-127) ; ensuite, à la main.
                      const avant = cocheesZone;
                      const ids = e.target.checked ? (avant.length === 0 ? multiple(c.id) : [...avant, c.id]) : avant.filter((id) => id !== c.id);
                      setCiblesZone({ pour: actif, ids });
                    }}
                  />
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate font-semibold">{c.label}</span>
                    {c.savoir && <small className="truncate text-ink-soft">{c.savoir}</small>}
                  </span>
                  {c.info && <span className="shrink-0 text-ink-muted">{c.info}</span>}
                </label>
                {/* V4-144 (esquisse A) : « Épargné » au bout d'une ligne cochée, avec le Façonneur de sorts ou le Sort prudent. */}
                {epargnePossible && cocheesZone.includes(c.id) && (
                  <button
                    type="button"
                    aria-pressed={protegees.includes(c.id)}
                    onClick={() => setEpargnees({ pour: actif, ids: protegees.includes(c.id) ? protegees.filter((id) => id !== c.id) : [...protegees, c.id] })}
                    className={`shrink-0 rounded-full border px-2 py-0.5 text-xs transition-colors ${protegees.includes(c.id) ? "border-success bg-success/10 text-success" : "border-edge text-ink-muted hover:border-edge-strong"}`}
                  >
                    {t("epargne")}
                  </button>
                )}
              </li>
            ))}
          {!multiple && cibles.map((c) => (
            <li key={c.id}>
              <button
                type="button"
                // V4-189 (esquisse A) : une cible au-delà de la longue portée de l'arme ne se choisit pas.
                disabled={c.portee?.hors === true}
                onClick={() => {
                  setCibleId(c.id);
                  setListeCibles(false);
                }}
                aria-pressed={c.id === cibleId}
                className={`flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left text-xs transition-colors hover:bg-panel-raised disabled:cursor-not-allowed disabled:opacity-45 disabled:hover:bg-transparent ${
                  c.id === cibleId ? "border border-accent text-accent" : "border border-transparent text-ink"
                }`}
              >
                <span className="flex min-w-0 flex-col">
                  <span className="flex min-w-0 items-center gap-1.5">
                    <span className="truncate font-semibold">{c.label}</span>
                    {/* V4-175 (esquisse A) : la pastille du délai d'un sort qui relève (un aperçu, le serveur tranche). */}
                    {c.pastille && (
                      <span
                        className={`shrink-0 rounded-full border px-1.5 text-xs font-semibold leading-4 ${
                          c.pastille.ton === "ok" ? "border-success text-success" : c.pastille.ton === "ko" ? "border-danger text-danger" : "border-edge text-ink-muted"
                        }`}
                      >
                        {c.pastille.texte}
                      </span>
                    )}
                  </span>
                  {c.savoir && <small className="truncate font-normal text-ink-soft">{c.savoir}</small>}
                  {/* V4-189 (esquisse A) : la distance du tir, et son verdict (un aperçu, le serveur tranche). */}
                  {c.portee && <small className="truncate font-normal text-ink-soft">{c.portee.texte}</small>}
                </span>
                {c.info && <span className="shrink-0 text-ink-muted">{c.info}</span>}
              </button>
            </li>
          ))}
        </ul>
      )}

      {/* V4-173 (esquisse 1A) : « Qui cherchez-vous ? », seulement pour Perception ou Survie pendant un combat. */}
      {/* V4-195 (esquisse A) : la même rangée pour un test social, « Charmé par toi : <nom> ». */}
      {actif?.chercher && actif.chercher.cibles.length > 0 && (
        <div role="group" aria-label={actif.chercher.titre ?? t("chercherTitre")} className="flex flex-col gap-1.5">
          <span className="text-xs font-bold uppercase tracking-wide text-ink-muted">{actif.chercher.titre ?? t("chercherTitre")}</span>
          <div className="flex flex-wrap gap-1">
            {[{ id: null, label: actif.chercher.personne ?? t("chercherPersonne") }, ...actif.chercher.cibles].map((c) => {
              const on = chercheeId === c.id;
              return (
                <button
                  key={c.id ?? "personne"}
                  type="button"
                  aria-pressed={on}
                  onClick={() => setChercheeChoisie({ pour: actif, id: c.id })}
                  className={`shrink-0 whitespace-nowrap rounded-full border px-2.5 py-1 text-xs transition-colors ${on ? "border-accent bg-accent/10 text-accent" : "border-edge text-ink-soft hover:border-edge-strong"}`}
                >
                  {c.label}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* V4-129 : les choix à cocher avant le lancer (Surcharge, épargne du Façonneur de sorts). */}
      {/* V4-173 (esquisse 3A) : les pastilles d'un même groupe (Proie supérieure) se lisent sur une rangée sous leur titre, une seule cochée. */}
      {actif?.pastilles && actif.pastilles.length > 0 && (
        <ul className="flex flex-col gap-1.5">
          {rangeesDePastilles(actif.pastilles).map((rangee) => (
            <li key={rangee[0]!.id} className="flex flex-wrap items-center gap-2">
              {rangee[0]!.titreGroupe && <span className="text-xs font-bold uppercase tracking-wide text-ink-muted">{rangee[0]!.titreGroupe}</span>}
              {rangee.map((pa) => {
                const on = cochees.includes(pa.id);
                const memeGroupe = pa.groupe ? rangee.map((x) => x.id) : [];
                return (
                  <span key={pa.id} className="flex items-center gap-2">
                    <button
                      type="button"
                      aria-pressed={on}
                      onClick={() => setPastillesCochees({ pour: actif, ids: on ? cochees.filter((id) => id !== pa.id) : [...cochees.filter((id) => !memeGroupe.includes(id)), pa.id] })}
                      className={`shrink-0 whitespace-nowrap rounded-full border px-2.5 py-1 text-xs transition-colors ${on ? "border-accent bg-accent/10 text-accent" : "border-edge text-ink hover:border-edge-strong"}`}
                    >
                      {pa.libelle}
                    </button>
                    {pa.detail && <span className="text-xs text-ink-muted">{pa.detail}</span>}
                  </span>
                );
              })}
            </li>
          ))}
        </ul>
      )}

      {/* V4-161 : l'abri que le plan donne à la cible, que le MJ peut ignorer ou compléter ; un mur interdit le jet. */}
      {abriMontre !== null && abriLu !== null && (
        <div className="flex flex-col gap-1.5" data-testid="abri-du-plan">
          <div className="flex flex-wrap items-center gap-2">
            <span className={`rounded-full border px-2.5 py-1 text-xs font-semibold ${abriMontre === "none" ? "border-edge text-ink-soft" : "border-accent bg-accent/10 text-accent"}`}>
              {t(`abri.${cleDAbri(abriMontre)}`)}
            </span>
            {abriMontre !== "none" && <span className="text-xs text-ink-muted">{choixAbri === "auto" ? t("abri.luSurLePlan") : t("abri.aLaMain")}</span>}
            {abriReglable && abriLu !== "total" && abriLu !== "none" && choixAbri === "auto" && (
              <button type="button" onClick={() => setReglageAbri({ pour: actif ?? null, cible: cibleEff, choix: "ignorer" })} className="min-h-9 rounded-full border border-edge px-2.5 py-1 text-xs text-ink transition-colors hover:bg-panel-raised">
                {t("abri.ignorer")}
              </button>
            )}
            {abriReglable && abriLu !== "total" && abriMontre === "none" && (
              <>
                <button type="button" onClick={() => setReglageAbri({ pour: actif ?? null, cible: cibleEff, choix: "half" })} className="min-h-9 rounded-full border border-edge px-2.5 py-1 text-xs text-ink transition-colors hover:bg-panel-raised">
                  {t("abri.ajouterPartiel")}
                </button>
                <button type="button" onClick={() => setReglageAbri({ pour: actif ?? null, cible: cibleEff, choix: "three_quarters" })} className="min-h-9 rounded-full border border-edge px-2.5 py-1 text-xs text-ink transition-colors hover:bg-panel-raised">
                  {t("abri.ajouterImportant")}
                </button>
              </>
            )}
            {choixAbri !== "auto" && (
              <button type="button" onClick={() => setReglageAbri({ pour: actif ?? null, cible: cibleEff, choix: "auto" })} className="min-h-9 rounded-full border border-edge px-2.5 py-1 text-xs text-ink transition-colors hover:bg-panel-raised">
                {t("abri.reprendre")}
              </button>
            )}
          </div>
          {abriMontre === "total" && (
            <p role="alert" className="text-xs text-danger">
              {t("abri.mur")}
            </p>
          )}
        </div>
      )}

      {/* Cibler · Lancer · Effacer. */}
      <div className="flex gap-2">
        <button
          type="button"
          disabled={cibles === undefined}
          aria-expanded={cibles !== undefined ? listeCibles : undefined}
          onClick={() => setListeCibles((v) => !v)}
          title={cibles === undefined ? t("ciblerIndisponible") : undefined}
          className={`flex max-w-[45%] flex-col items-start rounded-lg border bg-panel-raised px-3 py-2 text-xs font-semibold transition-colors ${
            cibles === undefined ? "border-edge text-ink-muted opacity-50" : cibleChoisie ? "border-accent text-accent" : "border-edge text-ink hover:border-edge-strong"
          }`}
        >
          <span>{t("cibler")}</span>
          {cibleChoisie && <span className="max-w-full truncate text-xs font-medium">{nbCibles > 1 ? t("ciblesN", { n: nbCibles }) : cibleChoisie.label}</span>}
        </button>
        <button
          type="button"
          onClick={() => {
            if (lancerDesactive) return;
            void lancer(false);
          }}
          aria-disabled={lancerDesactive}
          className="flex-1 rounded-lg border border-accent bg-accent py-2 text-sm font-semibold text-accent-ink transition-colors hover:bg-accent-hover aria-disabled:opacity-50"
        >
          {nbCibles > 1 ? t("lancerSur", { n: nbCibles }) : t("lancer")}
        </button>
        <button
          type="button"
          onClick={effacer}
          className="rounded-lg border border-edge bg-panel-raised px-3 py-2 text-xs font-semibold text-ink-soft transition-colors hover:border-edge-strong hover:text-ink"
        >
          {t("effacer")}
        </button>
      </div>

      {/* V4-159 : « Dé de la table » à côté de « Lancer » : le d20 de l'attaque, lu sur le vrai dé (jamais le total). */}
      {lancerFourni && actif?.saisieTable && (
        <SaisieDeLaTable key={actif.saisieTable.faces + ":" + actif.saisieTable.nombre} saisie={actif.saisieTable} avantage={avantageEff} desactive={lancerDesactive} onValider={(des) => void lancer(false, des)} />
      )}

      {/* V4-118 (H4, esquisse A) : la réserve d'un sort de zone se répartit sous le geste ; « Infliger » applique les parts. */}
      {aPartager && campaignId && (
        <RepartirLaReserve
          key={aPartager.reserve.jeton}
          entityId={aPartager.lanceurEntityId}
          campaignId={campaignId}
          reserve={aPartager.reserve}
          onInflige={() => setAPartager(null)}
        />
      )}

      {/* Derniers jets (30), avec l'ascenseur fin de globals.css. */}
      <ListeJets jets={jets} etat={etatHistorique} onReessayer={onReessayer} />

      {/* V4-147 : ce que le jet a fait bouger s'annonce à la table ; la fenêtre sort en portail, rien ne bouge d'office. */}
      {annonces && campaignId && (
        <FenetreDeplacement annonces={annonces.liste} campaignId={campaignId} combatId={annonces.combatId} entiteId={annonces.entiteId} chargerJetons={annonces.chargerJetons} onFermer={() => setAnnonces(null)} />
      )}
    </div>
  );
}

/**
 * V3.1-38 : la zone de résultat de l'outil, seule, pour l'invitation à
 * l'initiative (même scintillement, même révélation que partout). `jet` est
 * ce que le SERVEUR a rendu ; `enCours` fait défiler les chiffres décoratifs
 * en attendant sa réponse.
 */
export function ZoneResultatDuJet({ jet, enCours }: { jet: JetAffiche | null; enCours: boolean }) {
  const reduit = useMatchMedia(REDUIT_QUERY);
  const items: ItemZone[] = jet
    ? carresDuJet(jet.groups, jet.pair).map((c) =>
        c.type === "paire"
          ? { faces: [20, 20], mode: c.mode, valeurs: [...c.rolls], retenu: c.keptIndex }
          : { faces: [c.faces], valeurs: [c.valeur] }
      )
    : [{ faces: [20] }];
  const ton = jet ? verdictTone(jet.verdict, jet.naturalD20 ?? undefined) : null;
  const revelation = useRevelation(jet, items.length, ton !== null, reduit);
  const termine = jet !== null && revelation.revele >= items.length;
  const bruitActif = !reduit && (enCours || (jet !== null && !termine));
  const bruit = useBruit(items.flatMap((i) => i.faces), bruitActif);
  return <ZoneResultat items={items} jet={jet} revelation={revelation} termine={termine} ton={ton} bruit={bruit} bruitActif={bruitActif} reduit={reduit} />;
}

// ---- pièces -------------------------------------------------------------

function jetDepuisSortie(sortie: SortieJet): JetAffiche {
  return {
    id: crypto.randomUUID(),
    who: sortie.who,
    what: sortie.what,
    chips: sortie.chips,
    total: sortie.total,
    dc: sortie.dc,
    dcPrivate: sortie.dcPrivate,
    verdict: sortie.verdict,
    naturalD20: sortie.naturalD20,
    secret: sortie.hidden,
    groups: extractDiceGroups(sortie.trace),
    pair: sortie.pair,
    createdAt: new Date().toISOString(),
    sansTotal: sortie.sansTotal || !!sortie.rollWindowId,
    enAttenteReactions: !!sortie.rollWindowId,
    ...(sortie.rollWindowId ? { verdict: null } : {}),
  };
}

function Interrupteur({
  actif,
  onChange,
  libelle,
  aide,
}: {
  actif: boolean;
  onChange: (valeur: boolean) => void;
  libelle: string;
  aide?: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={actif}
      title={aide}
      onClick={() => onChange(!actif)}
      className="flex shrink-0 items-center gap-1.5"
    >
      <span className={`relative h-4 w-7 rounded-full border transition-colors ${actif ? "border-accent bg-accent" : "border-edge-strong bg-edge"}`}>
        <span className={`absolute top-0.5 h-3 w-3 rounded-full bg-panel transition-all motion-reduce:transition-none ${actif ? "left-[13px]" : "left-0.5"}`} />
      </span>
      <span className={`text-xs ${actif ? "font-semibold text-accent" : "text-ink-muted"}`}>{libelle}</span>
    </button>
  );
}

/** Pastille ▼ / ▲ de la commande (même rendu que `CommandeE`, qui ne transmet que des écarts d'une jauge). */
function Pastille({
  libelle,
  onClick,
  desactive = false,
  children,
}: {
  libelle: string;
  onClick: () => void;
  desactive?: boolean;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={desactive}
      aria-label={libelle}
      title={libelle}
      className="relative flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-edge bg-panel-raised text-xs leading-none text-ink-muted transition-colors after:absolute after:-inset-1.5 after:content-[''] hover:border-accent hover:text-accent disabled:opacity-40 disabled:hover:border-edge disabled:hover:text-ink-muted"
    >
      {children}
    </button>
  );
}

function CaseDe({
  type,
  nombre,
  desactive,
  libelle,
  onClick,
}: {
  type: DieType;
  nombre: number;
  desactive: boolean;
  libelle: string;
  onClick: () => void;
}) {
  const choisi = nombre > 0;
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={desactive}
      aria-label={libelle}
      className={`relative flex h-14 flex-col items-center justify-center gap-1 rounded-lg border transition-colors hover:border-accent disabled:hover:border-edge ${
        choisi ? "border-accent bg-panel" : "border-edge bg-panel-raised"
      } ${desactive && !choisi ? "opacity-40" : ""}`}
    >
      {choisi && (
        <span className="absolute -right-1.5 -top-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-ink px-1 text-xs font-bold text-panel">
          {nombre}
        </span>
      )}
      <span className={`h-4 w-4 ${choisi ? "bg-accent" : "bg-ink-muted"}`} style={{ clipPath: DIE_CLIP_PATH[Number(type.slice(1))] }} aria-hidden="true" />
      <span className={`font-mech text-xs ${choisi ? "text-ink" : "text-ink-muted"}`}>{type}</span>
    </button>
  );
}

// ---- zone de résultat ---------------------------------------------------

interface ItemZone {
  /** Les faces de chaque dé du carré (deux pour une paire), pour les chiffres décoratifs. */
  faces: number[];
  mode?: "advantage" | "disadvantage";
  /** Absent avant le jet : le carré est vide. */
  valeurs?: number[];
  retenu?: 0 | 1;
}

type Teinte = "aucune" | "plein" | "posee";
interface EtatRevelation {
  pour: string;
  revele: number;
  total: number;
  teinte: Teinte;
}
const REVELATION_VIDE: EtatRevelation = { pour: "", revele: 0, total: 0, teinte: "aucune" };

/**
 * Les dés se figent un par un, le total compte jusqu'à sa valeur, puis la
 * couleur du verdict remplit la case. Mouvement réduit : tout est là
 * immédiatement, la teinte posée sans mouvement.
 */
function useRevelation(jet: JetAffiche | null, nombre: number, aTeinte: boolean, reduit: boolean): EtatRevelation {
  const [etat, setEtat] = useState<EtatRevelation>(REVELATION_VIDE);
  const id = jet?.id ?? null;
  const total = jet?.total ?? 0;

  useEffect(() => {
    if (id === null || reduit) return;
    const minuteurs: ReturnType<typeof setTimeout>[] = [];
    let image = 0;
    const maj = (partiel: Partial<EtatRevelation>) =>
      setEtat((e) => ({ ...(e.pour === id ? e : { ...REVELATION_VIDE, pour: id }), ...partiel }));

    for (let i = 1; i <= nombre; i++) minuteurs.push(setTimeout(() => maj({ revele: i }), i * PAS_FIGE_MS));
    minuteurs.push(
      setTimeout(() => {
        const debut = performance.now();
        const pas = (maintenant: number) => {
          const p = Math.min(1, (maintenant - debut) / COMPTE_MS);
          maj({ revele: nombre, total: Math.round(total * (1 - (1 - p) ** 3)) });
          if (p < 1) {
            image = requestAnimationFrame(pas);
          } else if (aTeinte) {
            maj({ teinte: "plein" });
            minuteurs.push(setTimeout(() => maj({ teinte: "posee" }), REMPLISSAGE_MS));
          }
        };
        image = requestAnimationFrame(pas);
      }, nombre * PAS_FIGE_MS)
    );
    return () => {
      minuteurs.forEach(clearTimeout);
      cancelAnimationFrame(image);
    };
  }, [id, nombre, total, aTeinte, reduit]);

  if (!jet) return REVELATION_VIDE;
  if (reduit) return { pour: jet.id, revele: nombre, total: jet.total, teinte: aTeinte ? "posee" : "aucune" };
  return etat.pour === jet.id ? etat : REVELATION_VIDE;
}

const CLASSE_TON: Record<"success" | "fail" | "critical", string> = {
  success: "bg-success",
  fail: "bg-danger",
  critical: "bg-accent-hover",
};

function ZoneResultat({
  items,
  jet,
  revelation,
  termine,
  ton,
  bruit,
  bruitActif,
  reduit,
}: {
  items: ItemZone[];
  jet: JetAffiche | null;
  revelation: EtatRevelation;
  termine: boolean;
  ton: "success" | "fail" | "critical" | null;
  bruit: number[];
  bruitActif: boolean;
  reduit: boolean;
}) {
  const t = useTranslations("outilDes");
  const nombreDes = items.reduce((n, i) => n + i.faces.length, 0);
  const petit = nombreDes > 12;
  const debuts = items.map((_, i) => items.slice(0, i).reduce((n, it) => n + it.faces.length, 0));

  return (
    <div className="relative h-[148px] overflow-hidden rounded-xl border border-edge bg-panel-sunken" aria-label={t("zoneResultat")}>
      {/* La couleur du verdict remplit la case de gauche à droite, puis reste en teinte légère. */}
      {ton && (
        <div
          aria-hidden="true"
          className={`absolute inset-0 origin-left ${CLASSE_TON[ton]}`}
          style={{
            transform: `scaleX(${revelation.teinte === "aucune" ? 0 : 1})`,
            opacity: revelation.teinte === "plein" ? 0.55 : revelation.teinte === "posee" ? 0.18 : 0,
            transition: reduit || revelation.teinte === "aucune" ? "none" : `transform ${REMPLISSAGE_MS}ms ease-out, opacity 600ms ease-out`,
          }}
        />
      )}
      <div className="relative flex h-full flex-col items-center justify-between px-2 py-2">
        <div className="flex min-h-0 w-full flex-1 flex-wrap content-center items-center justify-center gap-x-3 gap-y-2 overflow-y-auto">
          {items.map((item, index) => {
            const debut = debuts[index];
            const fige = item.valeurs !== undefined && index < revelation.revele;
            return (
              <div key={index} className="flex flex-col items-center gap-1">
                {item.mode && (
                  <span className="text-xs font-semibold uppercase tracking-wide text-ink-muted">
                    {item.mode === "advantage" ? t("paireAvantage") : t("paireDesavantage")}
                  </span>
                )}
                <div className="flex gap-1.5">
                  {item.faces.map((faces, j) => (
                    <Carre
                      key={j}
                      faces={faces}
                      valeur={fige ? item.valeurs?.[j] : undefined}
                      bruit={bruitActif ? bruit[debut + j] : undefined}
                      petit={petit}
                      retenu={item.retenu === undefined ? undefined : item.retenu === j}
                      libelleRetenu={t("conserve")}
                    />
                  ))}
                </div>
              </div>
            );
          })}
        </div>
        <div className="font-mech text-3xl font-bold leading-none text-ink">{termine && jet && !jet.sansTotal ? revelation.total : "—"}</div>
        <span className="sr-only" role="status">
          {termine && jet && !jet.sansTotal ? t("annonceTotal", { total: jet.total }) : ""}
        </span>
      </div>
    </div>
  );
}

/**
 * V3.1-112 — la sauvegarde que le jet a demandée : « En attente… » tant que la
 * cible n'a pas répondu, puis le verdict que le SERVEUR a tranché. Aucune
 * requête : l'issue arrive par le canal de `SauvegardesProvider`.
 */
function VerdictSauvegarde({ requestId }: { requestId: string }) {
  const t = useTranslations("sauvegardes");
  const issue = useSauvegardes().issue(requestId);
  if (!issue) return <p className="italic text-ink-muted">{t("enAttente")}</p>;
  return (
    <p className={`font-semibold ${issue.reussie ? "text-success" : "text-danger"}`}>
      {t("verdict", { verdict: issue.reussie ? t("reussie") : t("ratee"), total: issue.total, dd: issue.dc })}
    </p>
  );
}

function DetailsJet({ jet, ton }: { jet: JetAffiche; ton: "success" | "fail" | "critical" | null }) {
  const t = useTranslations("outilDes");
  const contre = jet.dc !== null ? t("contreDd", { dd: jet.dc }) : jet.dcPrivate ? t("contreDdInconnu") : null;
  const verdict = ton === "critical" ? t("verdictCritique") : ton === "success" ? t("verdictReussite") : ton === "fail" ? t("verdictEchec") : null;
  const couleurVerdict = ton === "fail" ? "text-danger" : ton === "success" ? "text-success" : "text-accent";
  return (
    <>
      <p className="line-clamp-2">
        <span className="text-ink">{jet.what}</span>
        {jet.enAttenteReactions && <span className="italic text-ink-muted"> · {t("enAttenteReactions")}</span>}
        {contre && !jet.enAttenteReactions && <span> · {contre}</span>}
        {verdict && <span className={`font-semibold ${couleurVerdict}`}> · {verdict}</span>}
      </p>
      {jet.chips.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {jet.chips.map((c, i) => (
            <span key={i} className="rounded-full border border-edge bg-panel-raised px-1.5 py-0.5 font-mech text-xs">
              <span className="text-ink-muted">{c.label}</span> <span className="font-semibold text-accent">{formaterModificateur(c.value)}</span>
            </span>
          ))}
        </div>
      )}
    </>
  );
}

// ---- derniers jets ------------------------------------------------------

function ListeJets({ jets, etat, onReessayer }: { jets: JetAffiche[]; etat: EtatHistorique; onReessayer: () => void }) {
  const t = useTranslations("outilDes");
  let corps: React.ReactNode;
  if (etat === "sans-campagne") {
    corps = <p className="text-xs text-ink-muted">{t("historiqueSansCampagne")}</p>;
  } else if (jets.length === 0 && etat === "chargement") {
    corps = <p className="text-xs text-ink-muted">{t("chargement")}</p>;
  } else if (jets.length === 0 && etat === "erreur") {
    corps = (
      <p className="text-xs text-danger">
        {t("historiqueIndisponible")}{" "}
        <button type="button" onClick={onReessayer} className="underline hover:text-ink">
          {t("reessayer")}
        </button>
      </p>
    );
  } else if (jets.length === 0) {
    corps = <p className="text-xs text-ink-muted">{t("aucunJet")}</p>;
  } else {
    corps = (
      <ul className="zone-defilante flex max-h-36 flex-col">
        {jets.map((jet) => (
          <li key={jet.id} className="flex items-center justify-between gap-2 border-b border-edge/60 py-1 text-xs last:border-0">
            <span className="min-w-0 truncate text-ink-soft">
              {jet.who} — {jet.what}
              {jet.dc !== null && <span className="text-ink-muted"> · {t("contreDd", { dd: jet.dc })}</span>}
              {jet.dc === null && jet.dcPrivate && <span className="text-ink-muted"> · {t("contreDdInconnu")}</span>}
              {jet.secret && <span className="italic text-ink-muted"> · {t("jetSecret")}</span>}
            </span>
            <span className={`shrink-0 font-mech font-semibold ${jet.secret ? "text-ink-muted" : "text-accent"}`}>{jet.total}</span>
          </li>
        ))}
      </ul>
    );
  }
  return (
    <div className="flex min-h-0 flex-col border-t border-edge pt-2">
      <div className="mb-1 shrink-0 text-xs font-bold uppercase tracking-widest text-ink-muted">{t("derniersJets")}</div>
      {corps}
    </div>
  );
}
