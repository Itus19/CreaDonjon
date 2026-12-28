"use client";

import { useRef, useState, type ComponentProps, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { epuisementDesEtats, etatsAvecEpuisement, sansMarqueDEpuisement } from "@/src/core/rules/epuisement";
import RangeeDAction, { PastilleDeChoix, type BoutonDeRangee } from "@/components/shell/initiative/RangeeDAction";
import FicheJouableSolo, { type ContexteEnTete } from "@/components/solo/FicheJouableSolo";
import type { TurnBudget } from "@/src/core/rules/turnBudget";
import { commandesDeLaFiche, TOUTES_LES_COMMANDES } from "@/lib/ui/commandesFiche";
import { corrigerALaMain, jouerActionCommune, jouerActionRestante, poserOrdreDesEffets, lireOptionsDesActions, modifierParticipant, seCacher, type ActionCommune, type ActionRestanteCorps } from "@/lib/ui/initiativeApi";
import type { OptionsDesActions } from "@/src/server/services/combatActionsRestantes";
import type { Correction, RenduAuTour } from "@/src/core/rules/correctionsALaMain";
import { resultatActionCommune } from "@/lib/ui/actionsCommunes";
import { secondeLameOuverteAuVolet } from "@/lib/ui/armesDAptitudeALaTable";
import { actionsDeBaseDuVolet, capsuleDuTour, correctionDepuisSaisie, droitsDuVolet, resteAFaire, valeurApresDelta, type BrancheAction, type ChampCorrection, type CleActionDeBase, type DroitsVolet } from "@/lib/ui/voletDeCombat";
import BandeauDeCombat, { CapsuleDesEtats } from "./BandeauDeCombat";
import CapsuleDuTour from "@/components/shared/CapsuleDuTour";
import SelecteurDAllure from "./SelecteurDAllure";
import { cleDuTour } from "@/lib/ui/allureDuTour";
import { changerDeHauteur } from "@/lib/ui/planCombatApi";
import { hauteurEnVol } from "@/src/core/rules/enVol";
import SeTenirPret from "./SeTenirPret";
import ChoixDeLActionRestante from "./ChoixDeLActionRestante";
import LumiereDeLaCreature from "./LumiereDeLaCreature";
import { sansMarquesDeLumiere } from "@/src/core/rules/lumieres";
import { MARQUE_SOUS_L_EAU, sansMarquesDeSelle } from "@/src/core/rules/combatsParticuliers";
import OrdreDesEffets from "./OrdreDesEffets";
import LigneDeSelle from "./LigneDeSelle";
import type { SelleDuVolet } from "@/lib/ui/selleDuVolet";
import type { PreferenceDOrdre } from "@/src/core/rules/effetsSimultanes";
import FicheCourte, { BoutonInfo, useAppuiLong, type ReglePourFiche } from "@/components/rules/FicheCourte";

/**
 * V4-157 — Le volet de combat commun : la fiche façon solo, pour l'écran de
 * bataille du MJ (V4-158) et celui des joueuses (V4-163). UN composant, pour
 * que les deux restent identiques.
 *
 * - Un PJ : `FicheJouableSolo` (qui se charge elle-même) avec le bandeau de
 *   combat à la place de son en-tête, et les actions de base sous l'onglet
 *   Actions. Aucun onglet redessiné ; chaque attaque et chaque sort ouvre
 *   l'outil de dés comme en solo.
 * - Un monstre : le même bandeau et les mêmes capsules, d'après la ligne du
 *   combat ; ses attaques (d'après son `stat_block`) sont posées par
 *   l'appelant en `children`.
 *
 * Rien n'est chargé ici que la fiche ne charge déjà (docs/QUOTAS.md) : le
 * budget du tour, la vitesse et les états disponibles arrivent en props, les
 * gestes écrivent par les routes existantes. Rien de dérivé n'est stocké (règle 16).
 */

/** Ce que le volet sait du tour de la créature affichée (le budget vient de la vue du combat, déjà lue). */
export interface TourDuVolet {
  combatId: string;
  participantId: string;
  combat: { round: number; turnIndex: number };
  /** Rang dans l'ordre, à partir de 1. */
  rang: number;
  budget: TurnBudget | null;
  vitesseMetres: number;
  /** La réaction est comptée à part du budget. Absente (la vue filtrée de la joueuse ne la porte pas) : la capsule n'affiche pas le point « Réaction » plutôt qu'un faux « disponible ». */
  reactionDepensee?: boolean;
  /** « Finir le tour » : présent seulement quand c'est son tour. */
  onFinir?: () => void;
  /** V4-170 : l'écran d'une joueuse — « Finir mon tour », puis « Fin demandée… » tant que l'écran du MJ n'a pas passé le tour. */
  finDeLaJoueuse?: { demandee: boolean };
  /** V4-160 : le rang d'initiative et la CA de la ligne de combat (celle que lit une attaque), pour les corrections du MJ. */
  initiative?: number | null;
  caDuCombat?: number | null;
}

export interface LigneMonstre {
  id: string;
  label: string;
  identite: string;
  ca: number;
  hpCurrent: number;
  hpMax: number;
  tempHp: number;
  conditions: string[];
  /** V4-166 : le sort tenu en concentration (ligne du combat), affiché dans la capsule des états. */
  concentration?: string | null;
  /** V4-182 : ses vitesses d'escalade, de nage et de vol (mètres), lues dans son bloc de statistiques ; absentes, inconnues. */
  vitesses?: { climb?: number; swim?: number; fly?: number };
  /** V4-185 : l'ordre des effets simultanés posé par le MJ sur sa ligne (absent : soins d'abord). */
  ordreDesEffets?: PreferenceDOrdre;
}

export type CibleDuVolet =
  | { kind: "pj"; entityId: string; entityName: string }
  | { kind: "monstre"; combatId: string; ligne: LigneMonstre };

export interface VoletDeCombatProps {
  worldSlug: string;
  campaignId: string;
  cible: CibleDuVolet;
  /** Le MJ a tout ; une joueuse suit `table_settings.player_can_edit` (les commandes que le serveur rend avec sa fiche). */
  estMj: boolean;
  /** Les états du ruleset, pour le « + ». */
  etatsDisponibles: string[];
  /** Hors combat (`null`) : ni capsule du tour, ni « Finir le tour », ni bouton d'action de base. */
  tour: TourDuVolet | null;
  /** Les alliés qu'on peut aider (même camp). */
  allies?: { id: string; label: string }[];
  /** Relire la vue du combat après un geste (le budget et les états viennent du serveur). */
  apresGeste?: () => void;
  /** V4-188 (esquisse 1A) : la ligne du combat monté (« Monter… », « Descendre », les ordres) ; absente hors combat. */
  selle?: SelleDuVolet | null;
  /** Monstre : ses attaques et capacités, posées sous les actions de base par l'écran qui monte le volet. */
  children?: ReactNode;
}

const BOUTON_ACTION = "shrink-0 rounded-full border border-edge px-3 py-1 text-xs text-ink transition-colors hover:border-accent hover:text-accent disabled:opacity-50";

export default function VoletDeCombat(props: VoletDeCombatProps) {
  const t = useTranslations("voletCombat");
  const { cible } = props;
  const actionsDeBase = <ActionsDeBase {...props} />;

  if (cible.kind === "pj") {
    return (
      <div className="flex h-full min-h-0 flex-col" aria-label={t("aria", { nom: cible.entityName })}>
        <FicheJouableSolo
          worldSlug={props.worldSlug}
          entityId={cible.entityId}
          campaignId={props.campaignId}
          entityName={cible.entityName}
          enTete={(contexte) => <EnTetePj contexte={contexte} {...props} />}
          apresActions={actionsDeBase}
          jetsALaTable={{ estMj: props.estMj, ...(props.apresGeste ? { apres: props.apresGeste } : {}), secondeLameOuverte: secondeLameOuverteAuVolet(props.tour) }}
        />
      </div>
    );
  }
  return (
    <div className="flex h-full min-h-0 flex-col gap-2 overflow-y-auto" aria-label={t("aria", { nom: cible.ligne.label })}>
      <EnTeteMonstre {...props} ligne={cible.ligne} combatId={cible.combatId} />
      {props.children}
      {actionsDeBase}
    </div>
  );
}

/** Le bandeau, la capsule du tour et celle des états, rassemblés : le haut du volet. */
function HautDuVolet({
  bandeau,
  etats,
  tour,
  ordre,
  lumiere,
  corrections,
  mourant,
  allure,
}: {
  corrections?: ReactNode;
  /** V4-182 (esquisse A) : sous la capsule du tour d'un PJ, comment son jeton bouge. */
  allure?: ReactNode;
  /** V4-166 : à 0 PV, le bloc des jets contre la mort, en tête du volet. */
  mourant?: ReactNode;
  bandeau: Parameters<typeof BandeauDeCombat>[0];
  etats: Parameters<typeof CapsuleDesEtats>[0];
  tour: { capsule: ReturnType<typeof capsuleDuTour>; reactionDepensee: boolean | undefined } | null;
  /** V4-183 (esquisse A) : l'ordre des effets simultanés d'un personnage, sous la capsule du tour. */
  ordre?: ReactNode;
  /** V4-187 (esquisse A) : la lumière que tient une créature sans fiche, sous ses états. */
  lumiere?: ReactNode;
}) {
  return (
    <div className="flex shrink-0 flex-col gap-1.5">
      <BandeauDeCombat {...bandeau} {...(tour ? { reste: resteAFaire(tour.capsule) } : {})} />
      {corrections}
      {mourant}
      {tour && <CapsuleDuTour tour={tour.capsule} reactionDepensee={tour.reactionDepensee} />}
      {tour && allure}
      {tour && ordre}
      <CapsuleDesEtats {...etats} />
      {lumiere}
    </div>
  );
}

/**
 * V4-160 — les corrections à la main du MJ : une route, un état « en cours »,
 * l'erreur lisible, la note du journal. Une correction écrit une valeur
 * ABSOLUE et ne joue aucune règle (le serveur le garantit).
 */
function useCorrections(p: { campaignId: string; tour: TourDuVolet | null; apresGeste: (() => void) | undefined; relire?: () => Promise<void> }) {
  const t = useTranslations("voletCombat");
  const [occupe, setOccupe] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [ouvert, setOuvert] = useState(false);

  async function corriger(correction: Correction): Promise<boolean> {
    if (!p.tour) return false;
    setOccupe(true);
    setErreur(null);
    try {
      setNote(await corrigerALaMain(p.campaignId, p.tour.combatId, p.tour.participantId, correction, t("erreurCorrection")));
      p.apresGeste?.();
      await p.relire?.();
      return true;
    } catch (e) {
      console.error("Correction à la main en échec", e);
      setErreur(e instanceof Error ? e.message : t("erreurCorrection"));
      return false;
    } finally {
      setOccupe(false);
    }
  }

  return { occupe, erreur, note, ouvert, basculer: () => setOuvert((o) => !o), corriger };
}

type EtatCorrections = ReturnType<typeof useCorrections>;

const CHAMP = "w-full rounded-md border border-edge bg-panel px-2 py-1 text-sm text-ink focus:border-accent focus:outline-none disabled:opacity-50";

/** Un champ à valeur absolue : validé à Entrée, au blur ou par « OK » ; rien n'est envoyé si la valeur n'a pas changé. */
function ChampDeCorrection({ champ, libelle, valeur, occupe, onCorriger }: { champ: ChampCorrection; libelle: string; valeur: number | null; occupe: boolean; onCorriger: (c: Correction) => Promise<boolean> }) {
  const t = useTranslations("voletCombat");
  const [texte, setTexte] = useState(valeur === null ? "" : String(valeur));
  const dernier = useRef(texte);
  async function envoyer() {
    if (texte === dernier.current) return;
    const c = correctionDepuisSaisie(champ, texte);
    if (!c) return;
    dernier.current = texte;
    if (!(await onCorriger(c))) dernier.current = "";
  }
  return (
    <form
      className="flex flex-col gap-1"
      onSubmit={(e) => {
        e.preventDefault();
        void envoyer();
      }}
    >
      <label className="text-xs text-ink-muted">
        {libelle}
        <span className="mt-0.5 flex gap-1">
          <input type="text" inputMode="numeric" value={texte} disabled={occupe} onChange={(e) => setTexte(e.target.value)} onBlur={() => void envoyer()} className={CHAMP} />
          <button type="submit" disabled={occupe} className={BOUTON_ACTION}>
            {t("correctionOk")}
          </button>
        </span>
      </label>
    </form>
  );
}

/** Section repliée : une erreur de flèche ne doit pas se perdre. */
function ErreurCorrection({ etat }: { etat: EtatCorrections }) {
  return etat.erreur ? (
    <p role="alert" className="text-xs text-danger">
      {etat.erreur}
    </p>
  ) : null;
}

/** La section de la maquette : CA du combat, PV temporaires, rang d'initiative, puis rendre un morceau du tour. */
function SectionCorrections({ etat, ca, tempHp, initiative }: { etat: EtatCorrections; ca: number; tempHp: number; initiative: number | null }) {
  const t = useTranslations("voletCombat");
  const rendre: RenduAuTour[] = ["action", "bonus", "reaction", "movement"];
  return (
    <section aria-label={t("correctionsSection")} className="flex shrink-0 flex-col gap-2 rounded-lg border border-edge bg-panel-sunken px-3 py-2">
      <h3 className="text-xs font-bold uppercase tracking-wide text-accent">{t("correctionsSection")}</h3>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        <ChampDeCorrection key={`ac-${ca}`} champ="ac" libelle={t("correctionCa")} valeur={ca} occupe={etat.occupe} onCorriger={etat.corriger} />
        <ChampDeCorrection key={`pv-${tempHp}`} champ="temp_hp" libelle={t("correctionPvTemp")} valeur={tempHp} occupe={etat.occupe} onCorriger={etat.corriger} />
        <ChampDeCorrection key={`ini-${initiative}`} champ="initiative" libelle={t("correctionInitiative")} valeur={initiative} occupe={etat.occupe} onCorriger={etat.corriger} />
      </div>
      <div className="flex flex-wrap gap-1.5">
        {rendre.map((what) => (
          <button key={what} type="button" disabled={etat.occupe} onClick={() => void etat.corriger({ kind: "restore", what })} className={BOUTON_ACTION}>
            {t(`rendre.${what}`)}
          </button>
        ))}
      </div>
      <p className="text-xs leading-relaxed text-ink-muted">{t("correctionsAide")}</p>
      {etat.erreur && (
        <p role="alert" className="text-xs text-danger">
          {etat.erreur}
        </p>
      )}
      {etat.note && !etat.erreur && (
        <p role="status" className="text-xs text-ink-muted">
          {etat.note}
        </p>
      )}
    </section>
  );
}

/**
 * V4-182 (esquisse A) — monter, descendre ou se poser (▲▼ de la capsule) : un geste, une requête,
 * puis la vue se relit (les états et le budget viennent du serveur).
 */
function useHauteur({ campaignId, tour, apres }: { campaignId: string; tour: TourDuVolet | null; apres: () => void }) {
  const t = useTranslations("voletCombat");
  const [occupe, setOccupe] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  async function changer(metres: number) {
    if (!tour) return;
    setOccupe(true);
    setErreur(null);
    try {
      await changerDeHauteur(campaignId, tour.combatId, tour.participantId, metres, t("erreurGeste"));
      apres();
    } catch (e) {
      console.error("Changement de hauteur en échec", e);
      setErreur(e instanceof Error ? e.message : t("erreurGeste"));
    } finally {
      setOccupe(false);
    }
  }
  return { occupe, erreur, changer };
}

function ErreurHauteur({ erreur }: { erreur: string | null }) {
  return erreur ? (
    <p role="alert" className="px-3 text-xs text-danger">
      {erreur}
    </p>
  ) : null;
}

function capsule(tour: TourDuVolet | null, vitesseDeLaFiche?: number) {
  // La vitesse connue après un pas (Ralenti compris) prime ; sinon celle de la fiche calculée.
  return tour
    ? { capsule: capsuleDuTour({ budget: tour.budget, combat: tour.combat, rang: tour.rang, vitesseMetres: tour.vitesseMetres > 0 ? tour.vitesseMetres : (vitesseDeLaFiche ?? 0) }), reactionDepensee: tour.reactionDepensee }
    : null;
}

function EnTetePj({ contexte, estMj, etatsDisponibles, tour, campaignId, apresGeste }: { contexte: ContexteEnTete } & VoletDeCombatProps) {
  const commandes = estMj ? TOUTES_LES_COMMANDES : commandesDeLaFiche(contexte.controls);
  const droits: DroitsVolet = droitsDuVolet({ estMj, commandes });
  const { jauges } = contexte;
  const t = useTranslations("voletCombat");
  const corr = useCorrections({ campaignId, tour, apresGeste, relire: contexte.relire });
  // Le MJ en combat écrit par la route de correction (valeur absolue, « À la main » au journal) ; sinon, les routes de la fiche.
  const parCorrection = estMj && tour !== null;
  const occupe = contexte.busy || corr.occupe;
  const capsuleDuPj = capsule(tour, contexte.vitesseMetres);
  const hauteur = useHauteur({
    campaignId,
    tour,
    apres: () => {
      void contexte.relire();
      apresGeste?.();
    },
  });
  return (
    <HautDuVolet
      allure={
        tour && capsuleDuPj ? (
          <>
            <SelecteurDAllure
              participantId={tour.participantId}
              cle={cleDuTour(tour.combat)}
              vitesses={contexte.vitesses}
              saut={contexte.saut}
              dejaParcouru={Math.max(0, capsuleDuPj.capsule.metresTotal - capsuleDuPj.capsule.metresRestants)}
              hauteur={hauteurEnVol(contexte.conditions)}
              onHauteur={(m) => void hauteur.changer(m)}
              occupe={occupe || hauteur.occupe}
            />
            <ErreurHauteur erreur={hauteur.erreur} />
          </>
        ) : undefined
      }
      corrections={parCorrection && corr.ouvert ? <SectionCorrections etat={corr} ca={tour?.caDuCombat ?? jauges.ac} tempHp={contexte.tempHp} initiative={tour?.initiative ?? null} /> : <ErreurCorrection etat={corr} />}
      bandeau={{
        nom: contexte.name,
        identite: contexte.identityLine,
        ca: jauges.ac,
        pv: { current: jauges.hpCurrent, max: jauges.hpMax, temp: contexte.tempHp },
        epuisement: { valeur: contexte.exhaustion, max: 6 },
        // Le plafond de 5 est celui que la fiche large applique déjà aux flèches d'inspiration.
        inspiration: { valeur: contexte.inspiration, max: 5 },
        droits,
        occupe,
        onPv: (delta) => void (parCorrection ? corr.corriger({ kind: "hp", value: valeurApresDelta(jauges.hpCurrent, delta, jauges.hpMax) }) : contexte.ecrire("hp", { delta })),
        onEpuisement: (delta) => void (parCorrection ? corr.corriger({ kind: "exhaustion", value: valeurApresDelta(contexte.exhaustion, delta, 6) }) : contexte.ecrire("exhaustion", { delta })),
        onInspiration: (delta) => void (parCorrection ? corr.corriger({ kind: "inspiration", value: valeurApresDelta(contexte.inspiration, delta, 5) }) : contexte.ecrire("inspiration", { delta })),
        ...(tour?.onFinir ? { onFinir: tour.onFinir } : {}),
        ...(tour?.finDeLaJoueuse ? { finirMonTour: true, finDemandee: tour.finDeLaJoueuse.demandee } : {}),
        corrections: { visible: parCorrection, onOuvrir: corr.basculer },
      }}
      etats={{
        // V4-188 : les marques de selle ont leur ligne (« Monter… ») ; le MJ pose « Sous l'eau » comme un état (esquisse 3A).
        conditions: sansMarquesDeSelle(contexte.conditions),
        etatsDisponibles,
        ...(estMj ? { marques: [{ cle: MARQUE_SOUS_L_EAU, libelle: t("sousLEau") }] } : {}),
        permis: droits.etats,
        occupe: contexte.busy,
        onRetirer: (nom) => void contexte.ecrire("conditions", { remove: nom }),
        onAjouter: (nom) => void contexte.ecrire("conditions", { add: nom }),
        concentration: contexte.concentration ? { sort: contexte.concentration, ...(droits.etats ? { onRompre: () => void contexte.rompreConcentration() } : {}) } : null,
      }}
      tour={capsuleDuPj}
      ordre={<OrdreDesEffets valeur={contexte.ordreDesEffets} occupe={contexte.busy} permis={estMj || contexte.controls !== undefined} onChoisir={(preference) => void contexte.ecrire("effect-order", { preference })} />}
      mourant={contexte.mourant}
    />
  );
}

/** Un monstre : les mêmes gestes, écrits sur sa ligne du combat par la route de l'initiative (le MJ seul). */
function EnTeteMonstre({ ligne, combatId, campaignId, estMj, etatsDisponibles, tour, apresGeste }: VoletDeCombatProps & { ligne: LigneMonstre; combatId: string }) {
  const t = useTranslations("voletCombat");
  const [occupe, setOccupe] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const droits = droitsDuVolet({ estMj, commandes: TOUTES_LES_COMMANDES });
  // V4-94 (esquisse A) : son Épuisement, tenu sur sa ligne, se corrige comme celui d'un personnage.
  const droitsMonstre: DroitsVolet = { ...droits, inspiration: false };
  const epuisement = epuisementDesEtats(ligne.conditions);
  const corr = useCorrections({ campaignId, tour, apresGeste });
  const parCorrection = estMj && tour !== null;
  const hauteur = useHauteur({ campaignId, tour, apres: () => apresGeste?.() });

  async function ecrire(correctif: { hpCurrent: number } | { conditions: string[] }) {
    setOccupe(true);
    setErreur(null);
    try {
      await modifierParticipant(campaignId, combatId, ligne.id, correctif, t("noteVolet"), t("erreurGeste"));
      apresGeste?.();
    } catch (e) {
      console.error("Geste du volet de combat en échec", e);
      setErreur(e instanceof Error ? e.message : t("erreurGeste"));
    } finally {
      setOccupe(false);
    }
  }

  /** V4-185 : l'ordre des effets simultanés du monstre, posé par le MJ sur sa ligne. */
  async function poserOrdre(preference: PreferenceDOrdre) {
    setOccupe(true);
    setErreur(null);
    try {
      await poserOrdreDesEffets(campaignId, combatId, ligne.id, preference, t("erreurGeste"));
      apresGeste?.();
    } catch (e) {
      console.error("Ordre des effets du monstre non posé", e);
      setErreur(e instanceof Error ? e.message : t("erreurGeste"));
    } finally {
      setOccupe(false);
    }
  }

  return (
    <>
      <HautDuVolet
        corrections={parCorrection && corr.ouvert ? <SectionCorrections etat={corr} ca={ligne.ca} tempHp={ligne.tempHp} initiative={tour?.initiative ?? null} /> : <ErreurCorrection etat={corr} />}
        bandeau={{
          nom: ligne.label,
          identite: ligne.identite,
          ca: ligne.ca,
          pv: { current: ligne.hpCurrent, max: ligne.hpMax, temp: ligne.tempHp },
          epuisement: { valeur: epuisement, max: 6 },
          inspiration: null,
          droits: droitsMonstre,
          occupe: occupe || corr.occupe,
          onPv: (delta) => {
            const valeur = valeurApresDelta(ligne.hpCurrent, delta, ligne.hpMax);
            void (parCorrection ? corr.corriger({ kind: "hp", value: valeur }) : ecrire({ hpCurrent: valeur }));
          },
          onEpuisement: (delta) => {
            const valeur = valeurApresDelta(epuisement, delta, 6);
            void (parCorrection ? corr.corriger({ kind: "exhaustion", value: valeur }) : ecrire({ conditions: etatsAvecEpuisement(ligne.conditions, valeur) }));
          },
          onInspiration: () => {},
          ...(tour?.onFinir ? { onFinir: tour.onFinir } : {}),
          ...(tour?.finDeLaJoueuse ? { finirMonTour: true, finDemandee: tour.finDeLaJoueuse.demandee } : {}),
          corrections: { visible: parCorrection, onOuvrir: corr.basculer },
        }}
        etats={{
          // V4-187 : la marque de lumière a sa propre ligne ; celle d'Épuisement se lit sur sa jauge : ni l'une ni l'autre parmi les états.
          conditions: sansMarquesDeSelle(sansMarquesDeLumiere(sansMarqueDEpuisement(ligne.conditions))),
          etatsDisponibles,
          ...(estMj ? { marques: [{ cle: MARQUE_SOUS_L_EAU, libelle: t("sousLEau") }] } : {}),
          permis: droits.etats,
          occupe,
          onRetirer: (nom) => void ecrire({ conditions: ligne.conditions.filter((c) => c !== nom) }),
          onAjouter: (nom) => void ecrire({ conditions: [...ligne.conditions, nom] }),
          concentration: ligne.concentration ? { sort: ligne.concentration } : null,
        }}
        tour={capsule(tour)}
        allure={
          tour && ligne.vitesses ? (
            // V4-182 : à la table, le mouvement d'un monstre n'est pas compté ; l'allure va au journal, sans saut.
            <>
              <SelecteurDAllure
                participantId={tour.participantId}
                cle={cleDuTour(tour.combat)}
                vitesses={ligne.vitesses}
                hauteur={hauteurEnVol(ligne.conditions)}
                onHauteur={(m) => void hauteur.changer(m)}
                occupe={occupe || hauteur.occupe}
              />
              <ErreurHauteur erreur={hauteur.erreur} />
            </>
          ) : undefined
        }
        ordre={estMj ? <OrdreDesEffets valeur={ligne.ordreDesEffets} occupe={occupe} permis onChoisir={(preference) => void poserOrdre(preference)} /> : undefined}
        lumiere={estMj ? <LumiereDeLaCreature conditions={ligne.conditions} occupe={occupe} permis={droits.etats} onChanger={(conditions) => void ecrire({ conditions })} /> : undefined}
      />
      {erreur && (
        <p role="alert" className="text-xs text-danger">
          {erreur}
        </p>
      )}
    </>
  );
}

/**
 * V4-164 : une action de base sur la rangée commune (V4-206), avec son petit « i » et son appui long. Les actions
 * de base n'ont pas de fiche de règle propre dans le ruleset : la fiche courte montre la phrase de `messages/`.
 * « Lancer » n'y est que pour celles qui se jouent d'un geste (Esquiver, Foncer, Se désengager, Se cacher).
 */
function RangeeDeBase({
  regle,
  onLancer,
  lancerDesactive,
  rendre,
}: {
  regle: ReglePourFiche & { texte: string };
  onLancer: (() => void) | undefined;
  lancerDesactive: boolean;
  rendre: (commun: Pick<ComponentProps<typeof RangeeDAction>, "nom" | "texte" | "info" | "appui">) => ReactNode;
}) {
  const [ouverte, setOuverte] = useState(false);
  const appui = useAppuiLong(true, () => setOuverte(true));
  const info = (
    <>
      <BoutonInfo nom={regle.nom} onOuvrir={() => setOuverte(true)} />
      {ouverte && <FicheCourte regle={regle} {...(onLancer ? { onLancer } : {})} lancerDesactive={lancerDesactive} onFermer={() => setOuverte(false)} />}
    </>
  );
  return rendre({ nom: regle.nom, texte: regle.texte, info, appui });
}

/**
 * Les actions de base, l'une sous l'autre, chacune avec sa phrase. Celles que
 * le code sait jouer (Esquiver, Foncer, Se désengager, Aider, Se cacher, Se
 * tenir prêt ; V4-90 : Étudier, Influencer, Utiliser) ont leur bouton, par
 * les routes du combat ; les autres n'affichent que leur phrase. Un seul choix
 * déplié à la fois, et le résultat sous la rangée jouée (V4-206).
 */
function ActionsDeBase(props: VoletDeCombatProps) {
  const { campaignId, tour, allies = [], apresGeste } = props;
  const t = useTranslations("voletCombat");
  const [occupe, setOccupe] = useState(false);
  const [retour, setRetour] = useState<{ cle: CleActionDeBase; faits: string[]; erreur: boolean } | null>(null);
  const [ouverte, setOuverte] = useState<CleActionDeBase | null>(null);
  // V4-90 : les options des menus (créatures, outils), lues à la première ouverture d'un menu, pour la créature affichée.
  const [options, setOptions] = useState<{ participantId: string; valeur: OptionsDesActions } | null>(null);
  const optionsDuTour = tour && options?.participantId === tour.participantId ? options.valeur : null;

  /** Un geste : la rangée se replie, le résultat s'écrit dessous, la vue du combat se relit. */
  async function faire(cle: CleActionDeBase, parDefaut: string, geste: (tour: TourDuVolet) => Promise<{ fait: string; erreur?: boolean }>) {
    if (!tour) return;
    setOccupe(true);
    setRetour(null);
    setOuverte(null);
    try {
      const r = await geste(tour);
      setRetour({ cle, faits: [r.fait], erreur: r.erreur === true });
      apresGeste?.();
    } catch (e) {
      console.error("Action de base en échec", cle, e);
      setRetour({ cle, faits: [e instanceof Error ? e.message : parDefaut], erreur: true });
    } finally {
      setOccupe(false);
    }
  }

  async function chargerOptions(cle: CleActionDeBase) {
    if (!tour) return;
    const participantId = tour.participantId;
    try {
      const r = await lireOptionsDesActions(campaignId, tour.combatId, participantId, t("restantes.erreur"));
      setOptions({ participantId, valeur: r.options });
    } catch (e) {
      console.error("Options des actions qui restent en échec", e);
      setOuverte(null);
      setRetour({ cle, faits: [e instanceof Error ? e.message : t("restantes.erreur")], erreur: true });
    }
  }

  function basculer(cle: CleActionDeBase, avecOptions: boolean) {
    if (avecOptions && ouverte !== cle && optionsDuTour === null) void chargerOptions(cle);
    setOuverte((o) => (o === cle ? null : cle));
  }

  const jouerRestante = (cle: CleActionDeBase, action: ActionRestanteCorps) =>
    faire(cle, t("restantes.erreur"), async (tour) => {
      const r = await jouerActionRestante(campaignId, tour.combatId, tour.participantId, action, t("restantes.erreur"));
      if (r.interdit) return { fait: t("actionInterdite", { nom: t("restantes.nomInteraction"), etat: r.interdit }), erreur: true };
      return { fait: r.over ? `${r.texte} ${t("restantes.horsBudget")}` : r.texte };
    });

  const jouer = (action: ActionCommune, allie?: { id: string }) =>
    faire(action, t("erreurActionCommune"), async (tour) => {
      const r = await jouerActionCommune(campaignId, tour.combatId, { participantId: tour.participantId, action, ...(allie ? { allyParticipantId: allie.id } : {}) }, t("erreurActionCommune"));
      const nom = t(`base.${action}.nom`);
      const res = resultatActionCommune(r);
      if (res.cle === "actionInterdite") return { fait: t("actionInterdite", { nom, etat: res.etat ?? "" }), erreur: true };
      return { fait: t(res.cle === "actionHorsBudget" ? "actionHorsBudget" : "actionJouee", { nom }) };
    });

  const cacher = () =>
    faire("hide", t("erreurCacher"), async (tour) => {
      const r = await seCacher(campaignId, tour.combatId, tour.participantId, t("erreurCacher"));
      const cout = r.enBonus ? ` ${t("restantes.cacherEnBonus")}` : r.over ? ` ${t("restantes.horsBudget")}` : "";
      return { fait: `${t("discretion", { total: r.total })}${cout}` };
    });

  /** Les boutons et le choix d'une rangée : « Verbe » joue aussitôt, « Verbe ▸ » déplie son choix. */
  function gesteDe(cle: CleActionDeBase, branche: BrancheAction): { direct?: () => void; boutons: BoutonDeRangee[]; titre?: string; choix?: ReactNode } {
    if (!tour) return { boutons: [] };
    const deplie = ouverte === cle;
    if (branche === "commune" || branche === "cacher") {
      const direct = () => void (branche === "cacher" ? cacher() : jouer(cle as ActionCommune));
      return { direct, boutons: [{ libelle: t(`base.${cle}.nom`), onClick: direct, inactif: occupe }] };
    }
    if (branche === "aide") {
      const seul = allies.length === 0;
      return {
        boutons: [{ libelle: <>{t("aider")} ▸</>, onClick: () => basculer(cle, false), inactif: occupe || seul, raison: seul ? t("aucunAllie") : undefined, deplie }],
        titre: t("aiderQui"),
        choix: deplie && (
          <div className="flex flex-wrap gap-1.5">
            {allies.map((a) => (
              <PastilleDeChoix key={a.id} inactif={occupe} onClick={() => void jouer("help", a)}>
                {a.label}
              </PastilleDeChoix>
            ))}
          </div>
        ),
      };
    }
    if (branche === "influencer" || branche === "etudier" || branche === "utiliser") {
      return {
        boutons: [{ libelle: <>{t(`restantes.verbe.${branche}`)} ▸</>, onClick: () => basculer(cle, true), inactif: occupe, deplie }],
        titre: t(`restantes.titre.${branche}`),
        choix: deplie && <ChoixDeLActionRestante branche={branche} estMj={props.estMj} occupe={occupe} options={optionsDuTour} onJouer={(action) => void jouerRestante(cle, action)} />,
      };
    }
    return { boutons: [] };
  }

  return (
    <section className="mt-3 flex flex-col gap-2" aria-label={t("actionsDeBase")}>
      <h3 className="text-xs font-bold uppercase tracking-wide text-accent">{t("actionsDeBase")}</h3>
      <ul className="flex flex-col gap-1.5">
        {actionsDeBaseDuVolet({ enCombat: tour !== null }).map(({ cle, branche }) => {
          const { direct, boutons, titre, choix } = gesteDe(cle, branche);
          return (
            <RangeeDeBase
              key={cle}
              regle={{ worldSlug: props.worldSlug, nom: t(`base.${cle}.nom`), texte: t(`base.${cle}.texte`) }}
              onLancer={direct}
              lancerDesactive={occupe}
              rendre={(commun) =>
                tour && branche === "pret" ? (
                  <SeTenirPret {...commun} campaignId={campaignId} combatId={tour.combatId} participantId={tour.participantId} {...(apresGeste ? { onPrepare: apresGeste } : {})} />
                ) : (
                  <RangeeDAction {...commun} boutons={boutons} titreDuChoix={titre} resultat={retour?.cle === cle ? retour : null}>
                    {choix}
                  </RangeeDAction>
                )
              }
            />
          );
        })}
        {tour && props.selle && (
          <LigneDeSelle campaignId={campaignId} combatId={tour.combatId} participantId={tour.participantId} selle={props.selle} estMj={props.estMj} {...(apresGeste ? { apresGeste } : {})} />
        )}
      </ul>
    </section>
  );
}
