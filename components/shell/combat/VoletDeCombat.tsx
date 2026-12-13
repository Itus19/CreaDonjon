"use client";

import { useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import ActionsMenu from "@/components/shared/ActionsMenu";
import FicheJouableSolo, { type ContexteEnTete } from "@/components/solo/FicheJouableSolo";
import type { TurnBudget } from "@/src/core/rules/turnBudget";
import { commandesDeLaFiche, TOUTES_LES_COMMANDES } from "@/lib/ui/commandesFiche";
import { jouerActionCommune, jouerActionRestante, lireOptionsDesActions, modifierParticipant, seCacher, type ActionCommune, type ActionRestanteCorps } from "@/lib/ui/initiativeApi";
import type { OptionsDesActions } from "@/src/server/services/combatActionsRestantes";
import { resultatActionCommune } from "@/lib/ui/actionsCommunes";
import { actionsDeBaseDuVolet, capsuleDuTour, droitsDuVolet, resteAFaire, type DroitsVolet } from "@/lib/ui/voletDeCombat";
import BandeauDeCombat, { CapsuleDesEtats, CapsuleDuTour } from "./BandeauDeCombat";
import SeTenirPret from "./SeTenirPret";
import ChoixDeLActionRestante from "./ChoixDeLActionRestante";
import OrdreDesEffets from "./OrdreDesEffets";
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
  /** « ··· » : la logique des corrections rares est celle de V4-160. */
  onCorrections?: () => void;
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
}: {
  bandeau: Parameters<typeof BandeauDeCombat>[0];
  etats: Parameters<typeof CapsuleDesEtats>[0];
  tour: { capsule: ReturnType<typeof capsuleDuTour>; reactionDepensee: boolean | undefined } | null;
  /** V4-183 (esquisse A) : l'ordre des effets simultanés d'un personnage, sous la capsule du tour. */
  ordre?: ReactNode;
}) {
  return (
    <div className="flex shrink-0 flex-col gap-1.5">
      <BandeauDeCombat {...bandeau} {...(tour ? { reste: resteAFaire(tour.capsule) } : {})} />
      {tour && <CapsuleDuTour tour={tour.capsule} reactionDepensee={tour.reactionDepensee} />}
      {tour && ordre}
      <CapsuleDesEtats {...etats} />
    </div>
  );
}

function capsule(tour: TourDuVolet | null, vitesseDeLaFiche?: number) {
  // La vitesse connue après un pas (Ralenti compris) prime ; sinon celle de la fiche calculée.
  return tour
    ? { capsule: capsuleDuTour({ budget: tour.budget, combat: tour.combat, rang: tour.rang, vitesseMetres: tour.vitesseMetres > 0 ? tour.vitesseMetres : (vitesseDeLaFiche ?? 0) }), reactionDepensee: tour.reactionDepensee }
    : null;
}

function EnTetePj({ contexte, estMj, etatsDisponibles, tour, onCorrections }: { contexte: ContexteEnTete } & VoletDeCombatProps) {
  const commandes = estMj ? TOUTES_LES_COMMANDES : commandesDeLaFiche(contexte.controls);
  const droits: DroitsVolet = droitsDuVolet({ estMj, commandes });
  const { jauges } = contexte;
  return (
    <HautDuVolet
      bandeau={{
        nom: contexte.name,
        identite: contexte.identityLine,
        ca: jauges.ac,
        pv: { current: jauges.hpCurrent, max: jauges.hpMax, temp: contexte.tempHp },
        epuisement: { valeur: contexte.exhaustion, max: 6 },
        // Le plafond de 5 est celui que la fiche large applique déjà aux flèches d'inspiration.
        inspiration: { valeur: contexte.inspiration, max: 5 },
        droits,
        occupe: contexte.busy,
        onPv: (delta) => void contexte.ecrire("hp", { delta }),
        onEpuisement: (delta) => void contexte.ecrire("exhaustion", { delta }),
        onInspiration: (delta) => void contexte.ecrire("inspiration", { delta }),
        ...(tour?.onFinir ? { onFinir: tour.onFinir } : {}),
        corrections: { visible: estMj, ...(onCorrections ? { onOuvrir: onCorrections } : {}) },
      }}
      etats={{
        conditions: contexte.conditions,
        etatsDisponibles,
        permis: droits.etats,
        occupe: contexte.busy,
        onRetirer: (nom) => void contexte.ecrire("conditions", { remove: nom }),
        onAjouter: (nom) => void contexte.ecrire("conditions", { add: nom }),
      }}
      tour={capsule(tour, contexte.vitesseMetres)}
      ordre={<OrdreDesEffets valeur={contexte.ordreDesEffets} occupe={contexte.busy} permis={estMj || contexte.controls !== undefined} onChoisir={(preference) => void contexte.ecrire("effect-order", { preference })} />}
    />
  );
}

/** Un monstre : les mêmes gestes, écrits sur sa ligne du combat par la route de l'initiative (le MJ seul). */
function EnTeteMonstre({ ligne, combatId, campaignId, estMj, etatsDisponibles, tour, onCorrections, apresGeste }: VoletDeCombatProps & { ligne: LigneMonstre; combatId: string }) {
  const t = useTranslations("voletCombat");
  const [occupe, setOccupe] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const droits = droitsDuVolet({ estMj, commandes: TOUTES_LES_COMMANDES });
  const droitsMonstre: DroitsVolet = { ...droits, epuisement: false, inspiration: false };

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

  return (
    <>
      <HautDuVolet
        bandeau={{
          nom: ligne.label,
          identite: ligne.identite,
          ca: ligne.ca,
          pv: { current: ligne.hpCurrent, max: ligne.hpMax, temp: ligne.tempHp },
          epuisement: null,
          inspiration: null,
          droits: droitsMonstre,
          occupe,
          onPv: (delta) => void ecrire({ hpCurrent: Math.max(0, Math.min(ligne.hpMax, ligne.hpCurrent + delta)) }),
          onEpuisement: () => {},
          onInspiration: () => {},
          ...(tour?.onFinir ? { onFinir: tour.onFinir } : {}),
          corrections: { visible: estMj, ...(onCorrections ? { onOuvrir: onCorrections } : {}) },
        }}
        etats={{
          conditions: ligne.conditions,
          etatsDisponibles,
          permis: droits.etats,
          occupe,
          onRetirer: (nom) => void ecrire({ conditions: ligne.conditions.filter((c) => c !== nom) }),
          onAjouter: (nom) => void ecrire({ conditions: [...ligne.conditions, nom] }),
        }}
        tour={capsule(tour)}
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
 * V4-164 : une ligne d'action de base avec son petit « i » et son appui long.
 * Les actions de base n'ont pas de fiche de règle propre dans le ruleset : la
 * fiche courte montre la phrase de `messages/`. « Lancer » n'y est que pour
 * celles que la ligne sait jouer d'un geste (Esquiver, Foncer, Se désengager,
 * Se cacher) ; Aider et Se tenir prêt demandent un choix, qui reste sur la ligne.
 */
function LigneActionDeBase({
  regle,
  onLancer,
  lancerDesactive,
  children,
}: {
  regle: ReglePourFiche;
  onLancer: (() => void) | undefined;
  lancerDesactive: boolean;
  children: ReactNode;
}) {
  const [ouverte, setOuverte] = useState(false);
  const appui = useAppuiLong(true, () => setOuverte(true));
  return (
    <li className="relative flex select-none items-start gap-2 border-b border-edge/40 pb-2 pr-11 last:border-b-0" {...appui}>
      {children}
      <BoutonInfo nom={regle.nom} onOuvrir={() => setOuverte(true)} />
      {ouverte && <FicheCourte regle={regle} {...(onLancer ? { onLancer } : {})} lancerDesactive={lancerDesactive} onFermer={() => setOuverte(false)} />}
    </li>
  );
}

/**
 * Les actions de base, l'une sous l'autre, chacune avec sa phrase. Celles que
 * le code sait jouer (Esquiver, Foncer, Se désengager, Aider, Se cacher, Se
 * tenir prêt ; V4-90 : Étudier, Influencer, Utiliser) ont leur bouton, par
 * les routes du combat ; les autres n'affichent que leur phrase.
 */
function ActionsDeBase(props: VoletDeCombatProps) {
  const { campaignId, tour, allies = [], apresGeste } = props;
  const t = useTranslations("voletCombat");
  const [occupe, setOccupe] = useState(false);
  const [retour, setRetour] = useState<{ texte: string; erreur: boolean } | null>(null);
  // V4-90 : les options des menus (créatures, outils), lues à la première ouverture d'un menu, pour la créature affichée.
  const [options, setOptions] = useState<{ participantId: string; valeur: OptionsDesActions } | null>(null);
  const optionsDuTour = tour && options?.participantId === tour.participantId ? options.valeur : null;

  async function chargerOptions() {
    if (!tour) return;
    const participantId = tour.participantId;
    try {
      const r = await lireOptionsDesActions(campaignId, tour.combatId, participantId, t("restantes.erreur"));
      setOptions({ participantId, valeur: r.options });
    } catch (e) {
      console.error("Options des actions qui restent en échec", e);
      setRetour({ texte: e instanceof Error ? e.message : t("restantes.erreur"), erreur: true });
    }
  }

  async function jouerRestante(action: ActionRestanteCorps) {
    if (!tour) return;
    setOccupe(true);
    setRetour(null);
    try {
      const r = await jouerActionRestante(campaignId, tour.combatId, tour.participantId, action, t("restantes.erreur"));
      setRetour({ texte: r.interdit ? t("actionInterdite", { nom: t("restantes.nomInteraction"), etat: r.interdit }) : r.over ? `${r.texte} ${t("restantes.horsBudget")}` : r.texte, erreur: r.interdit !== null });
      apresGeste?.();
    } catch (e) {
      console.error("Action qui reste en échec", e);
      setRetour({ texte: e instanceof Error ? e.message : t("restantes.erreur"), erreur: true });
    } finally {
      setOccupe(false);
    }
  }

  async function jouer(action: ActionCommune, allie?: { id: string; label: string }) {
    if (!tour) return;
    setOccupe(true);
    setRetour(null);
    try {
      const r = await jouerActionCommune(campaignId, tour.combatId, { participantId: tour.participantId, action, ...(allie ? { allyParticipantId: allie.id } : {}) }, t("erreurActionCommune"));
      const nom = t(`base.${action}.nom`);
      const res = resultatActionCommune(r);
      setRetour({ texte: res.cle === "actionInterdite" ? t("actionInterdite", { nom, etat: res.etat ?? "" }) : res.cle === "actionHorsBudget" ? t("actionHorsBudget", { nom }) : t("actionJouee", { nom }), erreur: res.cle === "actionInterdite" });
      apresGeste?.();
    } catch (e) {
      console.error("Action commune en échec", e);
      setRetour({ texte: e instanceof Error ? e.message : t("erreurActionCommune"), erreur: true });
    } finally {
      setOccupe(false);
    }
  }

  async function cacher() {
    if (!tour) return;
    setOccupe(true);
    setRetour(null);
    try {
      const r = await seCacher(campaignId, tour.combatId, tour.participantId, t("erreurCacher"));
      const cout = r.enBonus ? ` ${t("restantes.cacherEnBonus")}` : r.over ? ` ${t("restantes.horsBudget")}` : "";
      setRetour({ texte: `${t("discretion", { total: r.total })}${cout}`, erreur: false });
      apresGeste?.();
    } catch (e) {
      console.error("Se cacher en échec", e);
      setRetour({ texte: e instanceof Error ? e.message : t("erreurCacher"), erreur: true });
    } finally {
      setOccupe(false);
    }
  }

  return (
    <section className="mt-3 flex flex-col gap-2" aria-label={t("actionsDeBase")}>
      <h3 className="text-xs font-bold uppercase tracking-wide text-accent">{t("actionsDeBase")}</h3>
      <ul className="flex flex-col gap-2">
        {actionsDeBaseDuVolet({ enCombat: tour !== null }).map(({ cle, branche }) => (
          <LigneActionDeBase
            key={cle}
            regle={{ worldSlug: props.worldSlug, nom: t(`base.${cle}.nom`), texte: t(`base.${cle}.texte`) }}
            onLancer={tour && branche === "commune" ? () => void jouer(cle as ActionCommune) : tour && branche === "cacher" ? () => void cacher() : undefined}
            lancerDesactive={occupe}
          >
            <span className="flex min-w-0 flex-1 flex-col gap-0.5">
              <b className="text-sm text-ink">{t(`base.${cle}.nom`)}</b>
              <span className="text-xs leading-relaxed text-ink-muted">{t(`base.${cle}.texte`)}</span>
            </span>
            {tour && branche === "commune" && (
              <button type="button" disabled={occupe} onClick={() => void jouer(cle as ActionCommune)} className={BOUTON_ACTION}>
                {t(`base.${cle}.nom`)}
              </button>
            )}
            {tour && branche === "aide" && (
              <ActionsMenu
                label={t("aider")}
                aria-label={t("base.help.nom")}
                triggerClassName={BOUTON_ACTION}
                items={allies.map((a) => ({ label: t("aiderQui", { nom: a.label }), onSelect: () => void jouer("help", a) }))}
              />
            )}
            {tour && branche === "cacher" && (
              <button type="button" disabled={occupe} onClick={() => void cacher()} className={BOUTON_ACTION}>
                {t("base.hide.nom")}
              </button>
            )}
            {tour && (branche === "influencer" || branche === "etudier" || branche === "utiliser") && (
              <ChoixDeLActionRestante
                branche={branche}
                nom={t(`base.${cle}.nom`)}
                estMj={props.estMj}
                occupe={occupe}
                classeBouton={BOUTON_ACTION}
                options={optionsDuTour}
                onOuvrir={() => void chargerOptions()}
                onJouer={(action) => void jouerRestante(action)}
              />
            )}
            {tour && branche === "pret" && (
              <SeTenirPret campaignId={campaignId} combatId={tour.combatId} participantId={tour.participantId} nom={t("base.ready.nom")} taille="sm" classeBouton={BOUTON_ACTION} {...(apresGeste ? { onPrepare: apresGeste } : {})} />
            )}
          </LigneActionDeBase>
        ))}
      </ul>
      {retour && (
        <p role={retour.erreur ? "alert" : "status"} className={`text-xs ${retour.erreur ? "text-danger" : "text-ink-muted"}`}>
          {retour.texte}
        </p>
      )}
    </section>
  );
}
