"use client";

import dynamic from "next/dynamic";
import { reservoirDesUsages } from "@/src/core/rules/reservoir";
import { PREFIXE_VALEUR } from "@/src/core/rules/valeursAuRepos";
import { regagnerRessource } from "@/lib/ui/regainApi";
import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import Checkbox from "@/components/shared/Checkbox";
import { useTextesJetCible } from "@/components/shell/useTextesJetCible";
import type { ActiveDurableEffect } from "@/src/core/rules/durableEffects";
import { localized } from "@/src/core/rules/durableEffects";
import type { BonusActionOption, ResolvedFeature, SheetResource } from "@/src/core/rules/sheet";
import type { Activation, ActivationBlockData } from "@/src/core/schemas/rule-blocks/playable";
import {
  activationsVisibles,
  basculerCible,
  ciblesActivationJoueur,
  ciblesActivationMj,
  apercuDeReserve,
  epargnablesJoueur,
  epargnablesMj,
  ligneResultat,
  rageAProlonger,
  gesteChoisi,
  resumeActivation,
  ressourceManquante,
  ressourceRestante,
  tempsRestant,
  zoneEpargnable,
  PORTEE_SORT_MINEUR,
  type Epargnable,
} from "@/lib/ui/activationFiche";
import { activerRegle, type ReponseActivation } from "@/lib/ui/activationApi";
import { RepartirLesPv } from "@/components/blocks/RepartirLesPv";
import { emplacementsOfferts, optionsDeLancement, type SortJouable } from "@/lib/ui/lancerSort";
import { lireCombatEnCours, lireCombatEnCoursJoueur, posterActionFiche } from "@/lib/ui/ficheDesApi";
import { PAUME_VIBRATOIRE, RESSOURCE_CREDO } from "@/src/core/rules/moine";
import RangeesPaumeVibratoire from "@/components/shell/initiative/RangeesPaumeVibratoire";
import { PACTE_DE_LA_LAME } from "@/src/core/rules/pacteDeLaLame";
import { choixDesEffets } from "@/src/core/rules/convocation";
import { SEUIL_COMPTEUR } from "@/lib/ui/egaliseur";
import { ErreurLancer, type CibleDeJet } from "@/lib/ui/outilDes";
import PoseZone from "./PoseZone";
import { reglesDOrigine } from "@/src/core/rules/targeting";
import RangeeFormesSauvages from "./RangeeFormesSauvages";
import CarteArmeDePacte, { type ArmeTenue } from "./CarteArmeDePacte";
import CartePageDesNoms from "./CartePageDesNoms";
import { PRESENT_DES_SAUVEURS } from "@/src/core/rules/pacteDeLaChaine";
import { FORME_SAUVAGE, porteeDuSortMineur } from "@/src/core/rules/druide";
import PoseTeleportation from "./PoseTeleportation";
import RepartirLaReserve from "./RepartirLaReserve";
import { monParticipant } from "@/lib/ui/combatJoueur";
import { jetonsDepuisLignes, jetonsDepuisVue, type JetonPlan, type Point } from "@/lib/ui/planCombat";
import type { AnnonceDeDeplacement } from "@/src/core/rules/annonceDeDeplacement";
import { ABILITY_LABELS } from "./sheetLabels";
import { CONDITION_LABELS_FR } from "@/src/i18n/fr";
import type { Ability } from "@/src/core/rules/abilities";

const FenetreDeplacement = dynamic(() => import("@/components/shell/combat/FenetreDeplacement"));

/**
 * V3.1-131 — l'onglet Actions montre ce que les règles rendent jouable (planche
 * « En jeu — onglet Actions ») : les ressources calculées, une carte par
 * capacité avec son bouton « Utiliser », et les effets que le personnage porte.
 *
 * Aucun chargement ici (docs/CABLAGE.md) : les ressources, les capacités et les
 * effets viennent de la fiche calculée déjà chargée. Le combat se lit AU
 * TOUCHER de « Utiliser », jamais au montage. Le serveur lance les dés et
 * applique (règle 8) ; ce composant montre ce qu'il rend. Une joueuse ne voit
 * que le verdict de chaque cible, le MJ voit aussi le jet.
 */

/** V4-146 : le nom d'un état, en français d'après le libellé du SRD ; la clé, ailleurs. */
function libelleDEtat(cle: string, locale: string): string {
  const nom = cle.charAt(0).toUpperCase() + cle.slice(1);
  return locale === "fr" ? (CONDITION_LABELS_FR[nom] ?? nom) : nom;
}

const ETIQUETTE = "text-xs font-bold uppercase tracking-widest text-ink-muted";
const CARTE = "flex flex-col gap-2 rounded-md border border-edge/60 bg-panel-raised px-2.5 py-2.5";
const BOUTON_PRINCIPAL =
  "min-h-11 shrink-0 rounded-full bg-accent px-4 py-2 text-sm font-medium text-accent-ink transition-colors hover:bg-accent-hover disabled:opacity-50";
const BOUTON_SECONDAIRE = "min-h-11 rounded-full border border-edge px-3 py-1 text-xs text-ink transition-colors hover:bg-panel-raised disabled:opacity-50";

export interface ActivationsPanelProps {
  entityId: string;
  campaignId: string | null;
  /** MJ du monde : il voit les chiffres du jet de chaque cible. */
  estMj: boolean;
  ressources: readonly SheetResource[];
  features: readonly ResolvedFeature[];
  /** `runtimeState.resources` : les usages consommés. */
  utilises: Readonly<Record<string, number>>;
  /** Les nombres que lisent les formules (`nombresDeLaFiche`). */
  nombres: Readonly<Record<string, number>>;
  effets: readonly ActiveDurableEffect[];
  /** V3.1-166 : les sorts connus qui portent une activation (une carte chacun, avec le choix de l'emplacement). */
  sorts?: readonly SortJouable[];
  /** V3.1-166 : les emplacements que la fiche affiche déjà (totaux, dépensés, réserve de pacte). */
  emplacements?: {
    totaux: Readonly<Record<number, number>>;
    depenses: Readonly<Record<string, number>>;
    pacte: { count: number; slotLevel: number } | null;
    pacteDepense: number;
  };
  /** V3.1-166 : les actions permises en action bonus (`bonusActionOptions` de la fiche). */
  actionsBonus?: readonly BonusActionOption[];
  /** V4-137 : les armes tenues, pour nommer l'arme liée et proposer « Lier une arme du sac » ; absent : la liste est vide. */
  armesTenues?: readonly ArmeTenue[];
  /** V4-197 (Arme occulte) : les armes du sac, à lier ou à convoquer ; `lieeA` est l'entité à qui la ligne est liée. */
  armesDuSac?: readonly { id: string; nom: string; enMain: boolean; lieeA?: string }[];
  /** Après une activation réussie : la fiche se relit (même mécanisme que les autres actions). */
  apresActivation: () => void;
  busy: boolean;
}

export default function ActivationsPanel(props: ActivationsPanelProps) {
  const { ressources, features, effets } = props;
  const t = useTranslations("fiche.activation");

  const capacites = features.flatMap((f) =>
    f.activation ? activationsVisibles(f.activation, effets, f.key).map((activation) => ({ feature: f, bloc: f.activation as ActivationBlockData, activation })) : []
  );

  const sorts = (props.sorts ?? []).flatMap((s) =>
    activationsVisibles(s.bloc, effets, s.cle).map((activation) => ({ sort: s, activation }))
  );
  const actionsBonus = props.actionsBonus ?? [];
  const reservoir = reservoirDesUsages(props.utilises);
  // V4-137 : la carte « Arme de pacte » remplace la carte générique de l'activation `pact-weapon`.
  const aPacte = props.campaignId !== null && features.some((f) => f.key === PACTE_DE_LA_LAME);

  // V4-138 : la page des noms du Présent des sauveurs.
  const aPageDesNoms = props.campaignId !== null && features.some((f) => f.key === PRESENT_DES_SAUVEURS);

  if (ressources.length === 0 && capacites.length === 0 && !aPacte && !aPageDesNoms && effets.length === 0 && sorts.length === 0 && actionsBonus.length === 0) return null;

  return (
    <div className="flex flex-col gap-4">
      {ressources.length > 0 && (
        <section className="flex flex-col gap-1.5" aria-label={t("ressources")}>
          <span className={ETIQUETTE}>{t("ressources")}</span>
          {ressources.map((r) => (
            <LigneRessource key={r.key} ressource={r} {...props} />
          ))}
          {/* V4-197 (Égide arcanique) : les points qui restent à sa garde magique (un état de jeu, vidé au Repos long). */}
          {reservoir && (
            <p className={`${CARTE} text-sm text-ink`} data-testid="reservoir">
              {t("reservoir", { points: reservoir.restant })}
            </p>
          )}
        </section>
      )}

      {actionsBonus.length > 0 && (
        <p className="text-xs text-ink-muted" data-testid="actions-bonus">
          {t("enActionBonus", { actions: actionsBonus.map((a) => t(`actionBonus.${a}`)).join(", ") })}
        </p>
      )}

      {(capacites.length > 0 || aPacte || aPageDesNoms) && (
        <section className="flex flex-col gap-1.5" aria-label={t("capacites")}>
          <span className={ETIQUETTE}>{t("capacites")}</span>
          {aPacte && props.campaignId !== null && (
            <CarteArmeDePacte entityId={props.entityId} campaignId={props.campaignId} armes={props.armesTenues ?? []} effets={effets} apres={props.apresActivation} busy={props.busy} />
          )}
          {aPageDesNoms && props.campaignId !== null && <CartePageDesNoms entityId={props.entityId} campaignId={props.campaignId} />}
          {props.campaignId !== null && features.some((f) => f.key === PAUME_VIBRATOIRE) && (
            <ul className="flex flex-col gap-1.5 empty:hidden">
              <RangeesPaumeVibratoire entityId={props.entityId} campaignId={props.campaignId} enCours compte={String(props.utilises[RESSOURCE_CREDO] ?? 0)} apresJet={props.apresActivation} />
            </ul>
          )}
          {capacites.map(({ feature, bloc, activation }) => (
            <CarteCapacite key={`${feature.key}:${activation.id}`} {...props} ruleKey={feature.key} nomRegle={feature.label} bloc={bloc} activation={activation} />
          ))}
        </section>
      )}

      {sorts.length > 0 && (
        <section className="flex flex-col gap-1.5" aria-label={t("sorts")}>
          <span className={ETIQUETTE}>{t("sorts")}</span>
          {sorts.map(({ sort, activation }) => (
            <CarteCapacite key={`${sort.cle}:${activation.id}`} {...props} ruleKey={sort.cle} nomRegle={sort.nom} bloc={sort.bloc} activation={activation} sort />
          ))}
        </section>
      )}

      {effets.length > 0 && (
        <section className="flex flex-col gap-1.5" aria-label={t("surLaScene")}>
          <span className={ETIQUETTE}>{t("surLaScene")}</span>
          <div className={`${CARTE} flex-row flex-wrap gap-1.5`}>
            {effets.map((e) => (
              <PastilleEffet key={e.instanceId} effet={e} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

// --- ressources -------------------------------------------------------------

function LigneRessource({ ressource, ...p }: ActivationsPanelProps & { ressource: SheetResource }) {
  const t = useTranslations("fiche.activation");
  const locale = useLocale();
  const { restants, max } = ressourceRestante(ressource, p.utilises);
  const [enCours, setEnCours] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  // ADR 0095 (V3.1-204) : une ressource entamée qui se regagne contre autre chose montre son geste, et ce qu'il coûte.
  const regain = ressource.regain;
  const cout = regain
    ? regain.kind === "resource"
      ? (() => {
          const autre = p.ressources.find((r) => r.key === regain.key);
          return { libelle: t("regainRessource", { n: regain.amount, nom: autre ? localized(autre.label, locale) : regain.key }), payable: autre ? ressourceRestante(autre, p.utilises).restants >= regain.amount : false };
        })()
      : { libelle: t("regainEmplacement", { niveau: regain.min_level }), payable: true }
    : null;

  async function regagner() {
    setEnCours(true);
    setErreur(null);
    const message = await regagnerRessource(p.entityId, { campaignId: p.campaignId, resourceKey: ressource.key });
    setEnCours(false);
    if (message) setErreur(message);
    else p.apresActivation();
  }

  return (
    <div className={`${CARTE} flex-row flex-wrap items-center gap-x-3`}>
      <span className="min-w-0 flex-1 text-sm text-ink">{localized(ressource.label, locale)}</span>
      {/* V4-197 (Présage) : le dé noté au Repos long, tant qu'il n'est pas dépensé. */}
      {ressource.rest_value && restants > 0 && (p.utilises[`${PREFIXE_VALEUR}${ressource.key}`] ?? 0) > 0 && (
        <span className="mech text-sm text-accent">{t("deNote", { valeur: p.utilises[`${PREFIXE_VALEUR}${ressource.key}`] ?? 0 })}</span>
      )}
      {max <= SEUIL_COMPTEUR && (
        <span className="flex gap-1" role="img" aria-label={t("pastilles", { restants, max })}>
          {Array.from({ length: max }, (_, i) => (
            <span key={i} className={`block h-3 w-3 rounded-full border-[1.5px] ${i < restants ? "border-accent bg-accent" : "border-accent/60 bg-transparent"}`} />
          ))}
        </span>
      )}
      <span className="mech text-xs text-ink-muted">{t("restantes", { restants, max, recharge: t(`recharge.${ressource.recharge}`) })}</span>
      {cout && restants < max && (
        <button
          type="button"
          disabled={p.busy || enCours || !cout.payable}
          onClick={() => void regagner()}
          className="rounded-full border border-accent px-3 py-1 text-xs text-accent transition-colors hover:bg-accent/10 disabled:opacity-50"
        >
          {t("regagner", { cout: cout.libelle })}
        </button>
      )}
      {erreur && <p className="basis-full text-xs text-danger">{erreur}</p>}
    </div>
  );
}

// --- une capacité -----------------------------------------------------------

function CarteCapacite(
  p: ActivationsPanelProps & { ruleKey: string; nomRegle: string; bloc: ActivationBlockData; activation: Activation; sort?: boolean }
) {
  const { activation, bloc, campaignId, estMj, nombres, ressources, utilises } = p;
  const t = useTranslations("fiche.activation");
  const locale = useLocale();
  const textes = useTextesJetCible();

  const variantes = activation.variants ?? [];
  const [varianteId, setVarianteId] = useState<string | null>(variantes[0]?.id ?? null);
  const [cibles, setCibles] = useState<CibleDeJet[] | "aucunCombat" | "lecture" | null>(null);
  const [choisies, setChoisies] = useState<string[]>([]);
  const [resultat, setResultat] = useState<ReponseActivation | null>(null);
  // V4-197 (Châtiment d'exaltation, esquisse A) : le total tiré, à répartir entre ces cibles (leurs noms gardés du choix).
  const [aRepartir, setARepartir] = useState<{ total: number; parts: Record<string, number>; noms: Record<string, string> } | null>(null);
  const partageChoisi = (variantes.find((v) => v.id === varianteId)?.effects ?? activation.effects).some((e) => (e.action === "temp_hp" || e.action === "heal") && e.split === true && e.chosen === true);
  const [erreur, setErreur] = useState<string | null>(null);
  const [envoi, setEnvoi] = useState(false);
  // V3.1-170 : l'outil de zone ; le plan se lit AU TOUCHER de « Poser la zone », comme les cibles.
  const [zone, setZone] = useState<{ jetons: JetonPlan[]; lanceurId: string; /** V4-197 (esquisse A) : son objet de sort d'où une zone peut partir. */ objetDOrigine?: string } | "lecture" | "aucunCombat" | "aucunJeton" | null>(null);
  // V4-147 : ce que l'activation a fait bouger ; le combat et le plan ne sont connus que s'ils ont déjà été lus au toucher (aucun chargement de plus).
  const [contexteCombat, setContexteCombat] = useState<{ combatId: string; jetons: JetonPlan[] | null } | null>(null);
  const [annonces, setAnnonces] = useState<AnnonceDeDeplacement[] | null>(null);
  const zoneActivation = activation.targets.kind === "area" ? activation.targets.area : undefined;
  // V4-113 (esquisse A) : une téléportation choisit son arrivée sur le plan ; le même chargement que la zone, au toucher.
  const teleportM = (variantes.find((v) => v.id === varianteId)?.effects ?? activation.effects).flatMap((e) => (e.action === "teleport" ? [e.range_m] : []))[0];

  // V3.1-166 : un sort se lance avec un emplacement (niveau de base ou plus) et, au choix, une option de lancement d'une aptitude.
  const niveauDeBase = activation.cost.slot?.level ?? 0;
  // V4-197 (Égide arcanique) : une aptitude qui dépense un emplacement au choix (`any_slot`) offre les mêmes pastilles.
  const auChoix = !p.sort && activation.cost.any_slot ? activation.cost.any_slot.min_level : null;
  const offerts = (p.sort || auChoix !== null) && p.emplacements ? emplacementsOfferts({ base: auChoix ?? niveauDeBase, ...p.emplacements }) : [];
  const options = p.sort ? optionsDeLancement(p.features, activation.cost.action, p.effets, p.ruleKey) : [];
  const [niveauChoisi, setNiveauChoisi] = useState<number | null>(null);
  const [optionChoisie, setOptionChoisie] = useState<string | null>(null);
  const niveauEffectif = offerts.some((o) => o.niveau === niveauChoisi) ? niveauChoisi : (offerts[0]?.niveau ?? null);
  const optionLancement = options.find((o) => `${o.ruleKey}:${o.optionId}` === optionChoisie);
  const sansEmplacement = (p.sort === true && niveauDeBase > 0 && niveauEffectif === null && !optionLancement?.remplaceEmplacement) || (auChoix !== null && niveauEffectif === null);
  // V4-167 (Fureur élémentaire améliorée) : un sort mineur d'au moins 3 m porte plus loin ; le serveur refait le calcul.
  const porteeDeBase = activation.targets.range?.value;
  const porteeDeLaZone = porteeDeBase !== undefined && p.sort === true && niveauDeBase === 0 ? porteeDuSortMineur(porteeDeBase, p.nombres[PORTEE_SORT_MINEUR] ?? 0) : porteeDeBase;

  // V4-122 : une convocation à formes au choix (Appel de familier) : la rangée se charge au toucher (CABLAGE §6) ; sans choix, la forme par défaut.
  const choixDeForme = choixDesEffets(variantes.find((v) => v.id === varianteId)?.effects ?? activation.effects);
  const [formes, setFormes] = useState<{ forms: { key: string; name: string }[]; others: { key: string; name: string }[] } | "chargement" | null>(null);
  const [forme, setForme] = useState<string | null>(null);
  // V4-167 (esquisse 1A) : la Forme sauvage prend la forme connue allumée ; ses variantes ne servent que sans forme connue.
  const formeSauvage = p.ruleKey === FORME_SAUVAGE && campaignId !== null;
  const [formeConnue, setFormeConnue] = useState<string | null>(null);
  const [nbConnues, setNbConnues] = useState(0);
  // V4-108 (esquisse A) : une zone qui épargne des créatures désignées (Esprits gardiens) ouvre, au toucher, la liste du combat, alliés cochés.
  const epargnable = zoneEpargnable(bloc, variantes.find((v) => v.id === varianteId)?.effects ?? activation.effects);
  const [epargne, setEpargne] = useState<{ liste: Epargnable[]; cochees: string[] } | "lecture" | null>(null);
  async function chargerFormes() {
    if (campaignId === null) return;
    setFormes("chargement");
    try {
      setFormes(await posterActionFiche(p.entityId, "summon-choices", { campaignId, ruleKey: p.ruleKey }, t("erreur")));
    } catch (e) {
      setFormes(null);
      if (e instanceof ErreurLancer) setErreur(e.message);
      else {
        console.error("Formes non lues", e);
        setErreur(t("erreur"));
      }
    }
  }

  const resume = resumeActivation(bloc, activation, nombres, varianteId);
  // V4-146 (esquisse A) : la quantité choisie (Imposition des mains) et les états retirés du même geste (Toucher réparateur).
  const aUnGeste = activation.amount !== undefined || activation.removable_conditions !== undefined;
  const [quantite, setQuantite] = useState<number | null>(null);
  const [retraits, setRetraits] = useState<string[]>([]);
  // V4-197 (Arme occulte, rangée d'action, grammaire §2.2) : l'arme à lier ou à convoquer, et celle à laquelle on renonce.
  const sac = p.armesDuSac ?? [];
  const lieesAMoi = sac.filter((a) => a.lieeA === p.entityId);
  const armesALier = activation.bond_weapon ? sac.filter((a) => a.lieeA !== p.entityId) : [];
  const armesAConvoquer = activation.summon_bonded ? lieesAMoi.filter((a) => !a.enMain) : [];
  const renoncer = activation.bond_weapon !== undefined && lieesAMoi.length >= activation.bond_weapon.max;
  const [armeChoisie, setArmeChoisie] = useState<string | null>(null);
  const [renonce, setRenonce] = useState<string | null>(null);
  const armeEffective = activation.bond_weapon ? (armeChoisie ?? armesALier[0]?.id ?? null) : activation.summon_bonded ? (armeChoisie ?? armesAConvoquer[0]?.id ?? null) : null;
  const renonceEffectif = renoncer ? (renonce ?? lieesAMoi[0]?.id ?? null) : null;
  // Le maximum se lit sur la fiche ; sinon (`class.level` d'une classe parmi d'autres), ce qui reste de la réserve payée.
  const reserve = activation.cost.resources[0] ? ressources.find((r) => r.key === activation.cost.resources[0]!.key) : undefined;
  const maxQuantite = aUnGeste && activation.amount ? (gesteChoisi(activation, nombres, 0, []).max ?? (reserve ? ressourceRestante(reserve, utilises).restants : null)) : null;
  const quantiteEffective = quantite ?? Math.min(5, maxQuantite ?? 0);
  const geste = aUnGeste ? gesteChoisi(activation, nombres, quantiteEffective, retraits) : null;
  const manquante = ressourceManquante(geste?.couts ?? resume.couts, ressources, utilises);
  const nomRessource = (cle: string) => {
    const r = ressources.find((x) => x.key === cle);
    return r ? localized(r.label, locale) : cle;
  };

  // V4-130 : la Rage déjà active se prolonge d'une action Bonus, sans dépenser d'utilisation (choix A de l'auteur).
  const prolonger = rageAProlonger(p.ruleKey, p.effets);
  const morceaux: string[] = [t(`action.${resume.action}`)];
  if (p.sort) morceaux.push(niveauDeBase > 0 ? t("emplacementDeNiveau", { niveau: niveauDeBase }) : t("sortMineur"));
  for (const c of resume.couts) morceaux.push(`${c.montant} ${nomRessource(c.cle)}`);
  if (resume.cibles && resume.cibles.max !== null) morceaux.push(t("cibles", { n: resume.cibles.max }));
  const libelleSauvegarde = resume.sauvegarde ? (ABILITY_LABELS[resume.sauvegarde.caracteristique as Ability] ?? resume.sauvegarde.caracteristique.toUpperCase()) : "";
  if (resume.sauvegarde) {
    morceaux.push(
      resume.sauvegarde.dd !== null
        ? t("sauvegarde", { caracteristique: libelleSauvegarde, dd: resume.sauvegarde.dd })
        : t("sauvegardeSansDd", { caracteristique: libelleSauvegarde })
    );
  }
  if (resume.duree) {
    const d = resume.duree;
    if (d.unit === "until_turn_end") morceaux.push(t("duree.finDeTour"));
    else if (d.unit === "until_rest") morceaux.push(t("duree.repos"));
    else if (d.unit === "permanent") morceaux.push(t("duree.permanent"));
    else morceaux.push(t(`duree.${d.unit}`, { n: d.amount }));
  }

  // V3.1-161 (ADR 0075) : une activation à déclencheur ne se joue pas au clic ; elle se propose pendant le jet (bandeau de réaction).
  const reaction = activation.trigger?.on === "roll";
  if (activation.limit) morceaux.push(t(activation.limit.per === "turn" ? "limiteTour" : "limiteRound"));

  // V4-166 : sans libellé dans la langue de l'écran (« Bless » sans `fr`), le nom de la fiche, déjà traduit, plutôt que l'anglais.
  const nomCapacite = activation.label[locale] ?? (p.nomRegle !== "" ? p.nomRegle : localized(activation.label, locale));
  const visePersonne = activation.targets.kind !== "self";
  const max = resume.cibles?.max ?? null;
  // V4-171 (Survivance, esquisse 1A) : une réserve de soins se répartit dans l'ordre coché ; l'aperçu montre la part de chacune.
  const apercu = Array.isArray(cibles)
    ? apercuDeReserve(variantes.find((v) => v.id === varianteId)?.effects ?? activation.effects, nombres, choisies.flatMap((id) => cibles.filter((c) => c.id === id)))
    : null;

  async function jouer(ciblesVisees: string[], area?: { point?: Point; aim?: Point; origin?: "own_object" }, destination?: Point, epargnees?: string[], parts?: Record<string, number>) {
    if (campaignId === null) return;
    setEnvoi(true);
    setErreur(null);
    // Les noms des cibles cochées, pour le compteur du partage (la liste se ferme au résultat).
    const noms = Object.fromEntries((Array.isArray(cibles) ? cibles : []).filter((c) => ciblesVisees.includes(c.id)).map((c) => [c.id, c.label]));
    try {
      const reponse = await activerRegle(
        p.entityId,
        { campaignId, ruleKey: p.ruleKey, activationId: activation.id,
          variantId: varianteId,
          targetParticipantIds: ciblesVisees,
          ...(area ? { area } : {}),
          ...(destination ? { destination } : {}),
          ...(choixDeForme && forme ? { creature: forme } : {}),
          ...(formeSauvage && formeConnue ? { creature: formeConnue } : {}),
          ...(geste && activation.amount ? { amount: quantiteEffective } : {}),
          ...(geste && retraits.length > 0 ? { retraits } : {}),
          ...(epargnees ? { sparedParticipantIds: epargnees } : {}),
          ...(armeEffective ? { objetDuSac: armeEffective } : {}),
          ...(renonceEffectif ? { renonce: renonceEffectif } : {}),
          ...(partageChoisi && ciblesVisees.length > 0 ? { partage: parts ? { parts } : {} } : {}),
          ...(auChoix !== null && niveauEffectif !== null ? { emplacement: niveauEffectif } : {}),
          ...(p.sort
            ? {
                spell: {
                  slotLevel: niveauDeBase > 0 ? (optionLancement?.remplaceEmplacement ? niveauDeBase : (niveauEffectif ?? niveauDeBase)) : 0,
                  ...(optionLancement ? { castOption: { ruleKey: optionLancement.ruleKey, optionId: optionLancement.optionId } } : {}),
                },
              }
            : {}),
        },
        t("erreur")
      );
      // V4-197 (esquisse A) : le jet seul — le compteur s'ouvre sous la rangée ; rien n'est dépensé avant « Répartir ».
      if (reponse.partage) {
        setARepartir({ total: reponse.partage.total, parts: reponse.partage.parts, noms: { ...(aRepartir?.noms ?? {}), ...noms } });
        setCibles(null);
        return;
      }
      setARepartir(null);
      setResultat(reponse);
      setAnnonces(reponse.annonces && reponse.annonces.length > 0 ? reponse.annonces : null);
      setCibles(null);
      setChoisies([]);
      setZone(null);
      setEpargne(null);
      p.apresActivation();
    } catch (e) {
      if (e instanceof ErreurLancer) setErreur(e.message);
      else {
        console.error("Activation non jouée", e);
        setErreur(t("erreur"));
      }
    } finally {
      setEnvoi(false);
    }
  }

  /** Le combat se lit ici, au toucher : jamais au montage de la fiche. */
  async function ouvrirChoix() {
    if (campaignId === null) return;
    setResultat(null);
    setErreur(null);
    setCibles("lecture");
    const genre = activation.targets.kind;
    const liste = estMj
      ? await lireCombatEnCours(campaignId, t("erreur")).then((c) => {
          if (c) setContexteCombat({ combatId: c.combatId, jetons: null });
          return c ? ciblesActivationMj(genre, c.participants, textes) : null;
        })
      : await lireCombatEnCoursJoueur(campaignId).then((c) => {
          if (c) setContexteCombat({ combatId: c.combatId, jetons: null });
          return c ? ciblesActivationJoueur(genre, c.participants, textes) : null;
        });
    setCibles(liste ?? "aucunCombat");
  }

  /** V4-108 : la liste des créatures à épargner, lue au toucher ; sans combat, personne à désigner : le sort se lance tout de suite. */
  async function ouvrirEpargne() {
    if (campaignId === null) return;
    setResultat(null);
    setErreur(null);
    setEpargne("lecture");
    const liste = estMj
      ? await lireCombatEnCours(campaignId, t("erreur")).then((c) => (c ? epargnablesMj(c.participants, p.entityId, textes) : null))
      : await lireCombatEnCoursJoueur(campaignId).then((c) => (c ? epargnablesJoueur(c.participants, p.entityId, textes) : null));
    if (liste === null) {
      setEpargne(null);
      await jouer([]);
      return;
    }
    setEpargne({ liste, cochees: liste.filter((x) => x.allie).map((x) => x.id) });
  }

  /** V3.1-170 : lit le combat en cours avec les positions, et retrouve le jeton du lanceur. */
  /** V4-147 : sans jetons déjà lus (activation à cibles), « Choisir sur le plan » les lit au toucher (une lecture, sur ce geste seul). */
  async function chargerJetons(): Promise<JetonPlan[] | null> {
    if (campaignId === null) return null;
    if (estMj) {
      const combat = await lireCombatEnCours(campaignId, t("erreur"));
      return combat ? jetonsDepuisLignes(combat.participants, null) : null;
    }
    const combat = await lireCombatEnCoursJoueur(campaignId);
    return combat ? jetonsDepuisVue(combat.participants) : null;
  }

  async function ouvrirZone() {
    if (campaignId === null) return;
    setResultat(null);
    setErreur(null);
    setZone("lecture");
    if (estMj) {
      const combat = await lireCombatEnCours(campaignId, t("erreur"));
      const lanceur = combat?.participants.find((x) => x.entity_id === p.entityId);
      if (!combat) setZone("aucunCombat");
      else if (!lanceur) setZone("aucunJeton");
      else {
        const jetons = jetonsDepuisLignes(combat.participants, null);
        setContexteCombat({ combatId: combat.combatId, jetons });
        // V4-197 (esquisse A) : l'objet de sort du lanceur d'où le sort peut partir (la réplique).
        const objet = reglesDOrigine(p.effets).length > 0 ? combat.participants.find((x) => x.summoned_by === lanceur.id && x.rule_key !== null && reglesDOrigine(p.effets).includes(x.rule_key) && x.pos_x !== null) : undefined;
        setZone({ jetons, lanceurId: lanceur.id, ...(objet ? { objetDOrigine: objet.id } : {}) });
      }
      return;
    }
    const combat = await lireCombatEnCoursJoueur(campaignId);
    const moi = combat ? monParticipant(combat.participants, p.entityId) : null;
    if (!combat) setZone("aucunCombat");
    else if (!moi) setZone("aucunJeton");
    else {
      const jetons = jetonsDepuisVue(combat.participants);
      setContexteCombat({ combatId: combat.combatId, jetons });
      // V4-197 (esquisse A) : la joueuse ne voit que ses objets de sort (`mine`) ; le serveur retrouve le sien.
      const objet = reglesDOrigine(p.effets).length > 0 ? combat.participants.find((x) => x.spellObject === true && x.mine && x.position !== null) : undefined;
      setZone({ jetons, lanceurId: moi.id, ...(objet ? { objetDOrigine: objet.id } : {}) });
    }
  }

  const ouvert = cibles !== null;
  const zoneOuverte = zone !== null;
  const occupe = p.busy || envoi || cibles === "lecture" || zone === "lecture" || epargne === "lecture";
  const bloque = campaignId === null || (manquante !== null && !prolonger) || sansEmplacement || (geste !== null && !geste.valide);

  return (
    <div className={CARTE}>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <div className="flex min-w-0 flex-1 flex-col">
          <span className="break-words text-sm font-semibold text-ink">{nomCapacite}</span>
          <span className="break-words text-xs text-ink-muted">{prolonger ? t("rageActive") : morceaux.join(" · ")}</span>
        </div>
        {!ouvert && !zoneOuverte && epargne === null && !reaction && (
          <button
            type="button"
            className={BOUTON_PRINCIPAL}
            disabled={occupe || bloque}
            onClick={() => (zoneActivation || teleportM !== undefined ? void ouvrirZone() : visePersonne ? void ouvrirChoix() : epargnable ? void ouvrirEpargne() : void jouer([]))}
          >
            {zoneActivation ? t("poserZone") : teleportM !== undefined ? t("teleportation.choisir") : prolonger ? t("prolonger") : t("utiliser")}
          </button>
        )}
      </div>

      {reaction && <p className="text-xs text-accent">{t("reaction")}</p>}

      {formeSauvage && campaignId !== null && (
        <RangeeFormesSauvages
          entityId={p.entityId}
          campaignId={campaignId}
          choisie={formeConnue}
          onChoisir={setFormeConnue}
          onConnues={(cles) => {
            setNbConnues(cles.length);
            setFormeConnue((avant) => (avant !== null && cles.includes(avant) ? avant : (cles[0] ?? null)));
          }}
        />
      )}

      {variantes.length > 1 && !(formeSauvage && nbConnues > 0) && (
        <div className="flex flex-wrap gap-1" role="group" aria-label={t("variante", { nom: nomCapacite })}>
          {variantes.map((v) => (
            <button
              key={v.id}
              type="button"
              aria-pressed={varianteId === v.id}
              onClick={() => setVarianteId(v.id)}
              className={`rounded-full border px-2.5 py-1 text-xs ${varianteId === v.id ? "border-accent text-accent" : "border-edge text-ink-muted"}`}
            >
              {localized(v.label, locale)}
            </button>
          ))}
        </div>
      )}

      {geste && activation.amount && (
        <label className="flex items-center gap-2 text-sm text-ink">
          {activation.amount.label ? localized(activation.amount.label, locale) : t("quantite")}
          <input
            type="number"
            inputMode="numeric"
            min={retraits.length > 0 ? 0 : 1}
            max={maxQuantite ?? undefined}
            value={quantiteEffective}
            onChange={(e) => setQuantite(Math.max(0, Math.floor(Number(e.target.value) || 0)))}
            className="min-h-11 w-20 rounded-md border border-edge bg-panel px-2 py-1 text-sm text-ink"
          />
          {maxQuantite !== null && <span className="text-xs text-ink-muted">/ {maxQuantite}</span>}
        </label>
      )}

      {geste && activation.removable_conditions && (
        <div className="flex flex-col gap-1">
          <span className={ETIQUETTE}>{activation.removable_conditions.label ? localized(activation.removable_conditions.label, locale) : t("retraits")}</span>
          <div className="flex flex-wrap gap-1" role="group" aria-label={t("retraits")}>
            {activation.removable_conditions.keys.map((cle) => (
              <button
                key={cle}
                type="button"
                aria-pressed={retraits.includes(cle)}
                onClick={() => setRetraits((r) => (r.includes(cle) ? r.filter((x) => x !== cle) : [...r, cle]))}
                className={`min-h-11 rounded-full border px-3 py-1 text-xs ${retraits.includes(cle) ? "border-accent text-accent" : "border-edge text-ink-muted"}`}
              >
                {libelleDEtat(cle, locale)}
              </button>
            ))}
          </div>
        </div>
      )}

      {(activation.bond_weapon || activation.summon_bonded) && (
        <div className="flex flex-col gap-1">
          <span className={ETIQUETTE}>{t(activation.bond_weapon ? "armeALier" : "armeAConvoquer")}</span>
          {(activation.bond_weapon ? armesALier : armesAConvoquer).length === 0 ? (
            <p className="text-xs text-ink-muted">{t(activation.bond_weapon ? "aucuneArmeALier" : "armeLieeAilleurs")}</p>
          ) : (
            <div className="flex flex-wrap gap-1" role="group" aria-label={t(activation.bond_weapon ? "armeALier" : "armeAConvoquer")}>
              {(activation.bond_weapon ? armesALier : armesAConvoquer).map((a) => (
                <button
                  key={a.id}
                  type="button"
                  aria-pressed={armeEffective === a.id}
                  onClick={() => setArmeChoisie(a.id)}
                  className={`min-h-11 rounded-full border px-3 py-1 text-xs ${armeEffective === a.id ? "border-accent text-accent" : "border-edge text-ink-muted"}`}
                >
                  {a.nom}
                </button>
              ))}
            </div>
          )}
          {renoncer && (
            <>
              <span className={ETIQUETTE}>{t("renoncerA")}</span>
              <div className="flex flex-wrap gap-1" role="group" aria-label={t("renoncerA")}>
                {lieesAMoi.map((a) => (
                  <button
                    key={a.id}
                    type="button"
                    aria-pressed={renonceEffectif === a.id}
                    onClick={() => setRenonce(a.id)}
                    className={`min-h-11 rounded-full border px-3 py-1 text-xs ${renonceEffectif === a.id ? "border-accent text-accent" : "border-edge text-ink-muted"}`}
                  >
                    {a.nom}
                  </button>
                ))}
              </div>
            </>
          )}
        </div>
      )}

      {geste && geste.couts.length > 0 && (activation.amount || retraits.length > 0) && (
        <p className="border-l-2 border-accent pl-2 text-xs text-ink-soft">
          {t(retraits.length > 0 ? "coutDuGesteAuPlus" : "coutDuGeste", { montants: geste.couts.map((c) => `${c.montant} ${nomRessource(c.cle)}`).join(", ") })}
        </p>
      )}

      {choixDeForme && campaignId !== null && (
        <div className="flex flex-col gap-1">
          <span className={ETIQUETTE}>{t("forme")}</span>
          {formes === null || formes === "chargement" ? (
            <button
              type="button"
              disabled={formes === "chargement"}
              onClick={() => void chargerFormes()}
              className="self-start rounded-full border border-edge px-3 py-1 text-xs text-ink-muted hover:bg-panel-raised disabled:opacity-50"
            >
              {t("choisirForme")}
            </button>
          ) : (
            <div className="flex flex-wrap items-center gap-1" role="group" aria-label={t("choixForme", { nom: nomCapacite })}>
              {formes.forms.map((f) => (
                <button
                  key={f.key}
                  type="button"
                  aria-pressed={(forme ?? formes.forms[0]?.key) === f.key}
                  onClick={() => setForme(f.key)}
                  className={`min-h-11 rounded-full border px-3 py-1 text-xs ${(forme ?? formes.forms[0]?.key) === f.key ? "border-accent text-accent" : "border-edge text-ink-muted"}`}
                >
                  {f.name}
                </button>
              ))}
              {formes.others.length > 0 && (
                <select
                  aria-label={t("autreForme")}
                  value={formes.others.some((o) => o.key === forme) ? (forme ?? "") : ""}
                  onChange={(e) => setForme(e.target.value === "" ? null : e.target.value)}
                  className="min-h-11 rounded-full border border-edge bg-panel px-3 py-1 text-xs text-ink-muted"
                >
                  <option value="">{t("autreForme")}</option>
                  {formes.others.map((o) => (
                    <option key={o.key} value={o.key}>
                      {o.name}
                    </option>
                  ))}
                </select>
              )}
            </div>
          )}
        </div>
      )}

      {(p.sort || auChoix !== null) && !reaction && offerts.length > 0 && (
        <div className="flex flex-col gap-1">
          <span className={ETIQUETTE}>{t("emplacement")}</span>
          <div className="flex flex-wrap gap-1" role="group" aria-label={t("choixEmplacement", { nom: nomCapacite })}>
            {offerts.map((o) => (
              <button
                key={o.niveau}
                type="button"
                aria-pressed={niveauEffectif === o.niveau}
                onClick={() => setNiveauChoisi(o.niveau)}
                className={`min-h-11 rounded-full border px-3 py-1 text-xs ${niveauEffectif === o.niveau ? "border-accent text-accent" : "border-edge text-ink-muted"}`}
              >
                {t("niveauRestants", { niveau: o.niveau, restants: o.restants })}
              </button>
            ))}
          </div>
        </div>
      )}
      {sansEmplacement && !reaction && <p className="text-xs text-ink-muted">{t("aucunEmplacement")}</p>}

      {p.sort && !reaction && options.length > 0 && (
        <div className="flex flex-col gap-1">
          <span className={ETIQUETTE}>{t("optionsLancement")}</span>
          <div className="flex flex-wrap gap-1" role="group" aria-label={t("choixOption", { nom: nomCapacite })}>
            <button
              type="button"
              aria-pressed={optionChoisie === null}
              onClick={() => setOptionChoisie(null)}
              className={`min-h-11 rounded-full border px-3 py-1 text-xs ${optionChoisie === null ? "border-accent text-accent" : "border-edge text-ink-muted"}`}
            >
              {t("sansOption")}
            </button>
            {options.map((o) => {
              const id = `${o.ruleKey}:${o.optionId}`;
              return (
                <button
                  key={id}
                  type="button"
                  aria-pressed={optionChoisie === id}
                  onClick={() => setOptionChoisie(id)}
                  className={`min-h-11 rounded-full border px-3 py-1 text-xs ${optionChoisie === id ? "border-accent text-accent" : "border-edge text-ink-muted"}`}
                >
                  {localized(o.label, locale)}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {campaignId === null && <p className="text-xs text-ink-muted">{t("sansCampagne")}</p>}
      {manquante !== null && !prolonger && <p className="text-xs text-ink-muted">{t("ressourceInsuffisante", { ressource: nomRessource(manquante) })}</p>}

      {zone === "lecture" && <p className="text-xs text-ink-muted">{t("lectureCombat")}</p>}
      {zone === "aucunCombat" && <p className="text-xs text-ink-muted">{t("aucunCombat")}</p>}
      {zone === "aucunJeton" && <p className="text-xs text-ink-muted">{t("aucunJeton")}</p>}
      {(zone === "aucunCombat" || zone === "aucunJeton") && (
        <div className="flex flex-wrap gap-2">
          {/* V4-113 : sans plan, la téléportation se joue quand même ; la place se dit au récit ou se pose à la main. */}
          {teleportM !== undefined && (
            <button type="button" className={BOUTON_PRINCIPAL} disabled={envoi} onClick={() => void jouer([])}>
              {t("teleportation.sansPlan")}
            </button>
          )}
          <button type="button" className={`${BOUTON_SECONDAIRE} w-fit`} onClick={() => setZone(null)}>
            {t("annuler")}
          </button>
        </div>
      )}
      {teleportM !== undefined && !zoneActivation && zone !== null && typeof zone === "object" && (
        <PoseTeleportation
          jetons={zone.jetons}
          lanceurId={zone.lanceurId}
          porteeM={teleportM}
          envoi={envoi}
          erreur={erreur}
          combatId={contexteCombat?.combatId ?? null}
          onValider={(destination) => void jouer([], undefined, destination)}
          onAnnuler={() => setZone(null)}
        />
      )}
      {zoneActivation && zone !== null && typeof zone === "object" && (
        <PoseZone
          jetons={zone.jetons}
          lanceurId={zone.lanceurId}
          {...(zone.objetDOrigine ? { objetDOrigine: zone.objetDOrigine } : {})}
          spec={zoneActivation}
          portee={porteeDeLaZone}
          choisir={estMj || zoneActivation.chosen === true}
          envoi={envoi}
          erreur={erreur}
          combatId={contexteCombat?.combatId ?? null}
          onValider={(area, retenues) => void jouer(retenues, area)}
          onAnnuler={() => setZone(null)}
        />
      )}

      {epargne === "lecture" && <p className="text-xs text-ink-muted">{t("lectureCombat")}</p>}
      {epargne !== null && epargne !== "lecture" && (
        <div className="flex flex-col gap-2 rounded-md bg-panel p-2.5">
          <span className={ETIQUETTE}>{t("epargne.titre")}</span>
          {epargne.liste.length === 0 && <p className="text-xs text-ink-muted">{t("aucuneCible")}</p>}
          {epargne.liste.map((c) => (
            <div key={c.id} className="flex flex-wrap items-center gap-x-2 text-sm">
              <Checkbox
                checked={epargne.cochees.includes(c.id)}
                onChange={() => setEpargne({ ...epargne, cochees: basculerCible(epargne.cochees, c.id, null) })}
                aria-label={t("epargne.cocher", { nom: c.label })}
                disabled={envoi}
              />
              <span className="min-w-0 flex-1 break-words text-ink">{c.label}</span>
              {c.info && <span className="text-xs text-ink-muted">{c.info}</span>}
            </div>
          ))}
          <div className="flex flex-wrap gap-2">
            <button type="button" className={BOUTON_PRINCIPAL} disabled={envoi} onClick={() => void jouer([], undefined, undefined, epargne.cochees)}>
              {t("epargne.lancer", { nom: nomCapacite, n: epargne.cochees.length })}
            </button>
            <button type="button" className={BOUTON_SECONDAIRE} disabled={envoi} onClick={() => setEpargne(null)}>
              {t("annuler")}
            </button>
          </div>
        </div>
      )}

      {ouvert && (
        <div className="flex flex-col gap-2 rounded-md bg-panel p-2.5">
          {cibles === "lecture" && <p className="text-xs text-ink-muted">{t("lectureCombat")}</p>}
          {cibles === "aucunCombat" && <p className="text-xs text-ink-muted">{t("aucunCombat")}</p>}
          {Array.isArray(cibles) && (
            <>
              <span className={ETIQUETTE}>
                {max !== null ? t("choisirCibles", { choisies: choisies.length, max }) : t("choisirCiblesSansMax", { choisies: choisies.length })}
              </span>
              {cibles.length === 0 && <p className="text-xs text-ink-muted">{t("aucuneCible")}</p>}
              {cibles.map((c) => (
                <div key={c.id} className="flex flex-wrap items-center gap-x-2 text-sm">
                  <Checkbox
                    checked={choisies.includes(c.id)}
                    onChange={() => setChoisies((l) => basculerCible(l, c.id, max))}
                    aria-label={t("cocherCible", { nom: c.label })}
                    disabled={envoi}
                  />
                  <span className="min-w-0 flex-1 break-words text-ink">{c.label}</span>
                  {c.info && <span className="text-xs text-ink-muted">{c.info}</span>}
                  {apercu?.parts.some((x) => x.id === c.id) && (
                    <span className="mech text-xs text-accent">
                      {(() => {
                        const part = apercu.parts.find((x) => x.id === c.id)!.soin;
                        return part === null ? t("partAuLancer") : t("partDeReserve", { n: part });
                      })()}
                    </span>
                  )}
                </div>
              ))}
              {apercu && <p className="mech text-xs text-ink-muted">{t("reserveDeSoins", { reserve: apercu.reserve, reste: apercu.reste })}</p>}
            </>
          )}
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className={BOUTON_PRINCIPAL}
              disabled={envoi || !Array.isArray(cibles) || choisies.length === 0}
              onClick={() => void jouer(choisies)}
            >
              {t("confirmer")}
            </button>
            <button
              type="button"
              className={BOUTON_SECONDAIRE}
              disabled={envoi}
              onClick={() => {
                setCibles(null);
                setChoisies([]);
              }}
            >
              {t("annuler")}
            </button>
          </div>
        </div>
      )}

      {erreur !== null && (
        <p role="alert" className="text-xs text-danger">
          {erreur}
        </p>
      )}

      {annonces !== null && campaignId !== null && (
        <FenetreDeplacement
          annonces={annonces}
          campaignId={campaignId}
          combatId={contexteCombat?.combatId ?? null}
          jetons={contexteCombat?.jetons ?? null}
          entiteId={p.entityId}
          chargerJetons={chargerJetons}
          onFermer={() => setAnnonces(null)}
        />
      )}

      {aRepartir !== null && (
        <RepartirLesPv
          key={`${aRepartir.total}:${Object.keys(aRepartir.parts).join(",")}`}
          total={aRepartir.total}
          partsInitiales={aRepartir.parts}
          noms={aRepartir.noms}
          busy={envoi}
          onRepartir={(parts) => void jouer(Object.keys(aRepartir.parts), undefined, undefined, undefined, parts)}
        />
      )}

      {resultat !== null && <ResultatActivation reponse={resultat} estMj={estMj} nom={nomCapacite} caracteristique={libelleSauvegarde} onFermer={() => setResultat(null)} />}

      {/* V4-118 (H4, esquisse A) : la réserve lancée se répartit sous la rangée ; « Infliger » applique les parts, puis la carte se referme. */}
      {resultat?.reserve && campaignId !== null && (
        <RepartirLaReserve
          key={resultat.reserve.jeton}
          entityId={p.entityId}
          campaignId={campaignId}
          nom={nomCapacite}
          reserve={resultat.reserve}
          onInflige={(changes) => {
            setResultat({ ...resultat, reserve: undefined, changes: [...resultat.changes, ...changes] });
            p.apresActivation();
          }}
        />
      )}
    </div>
  );
}

// --- résultat ---------------------------------------------------------------

function ResultatActivation({
  reponse,
  estMj,
  nom,
  caracteristique,
  onFermer,
}: {
  reponse: ReponseActivation;
  estMj: boolean;
  nom: string;
  /** L'abréviation de la sauvegarde (« SAG »), pour « SAG 6 contre DD 15 » côté MJ. */
  caracteristique: string;
  onFermer: () => void;
}) {
  const t = useTranslations("fiche.activation");
  return (
    <div className="flex flex-col gap-1.5 rounded-md bg-panel p-2.5" aria-live="polite">
      {reponse.overBudget && (
        <p role="status" className="text-xs text-accent">
          {t("depasseBudget")}
        </p>
      )}
      <div className="flex items-center gap-2">
        <span className={`${ETIQUETTE} min-w-0 flex-1`}>{t("resultat", { nom })}</span>
        <button type="button" onClick={onFermer} className="rounded-full px-2 py-0.5 text-xs text-ink-muted hover:text-ink" aria-label={t("fermerResultat")}>
          ×
        </button>
      </div>
      {/* V3.1-133 : une capacité sur soi (Second souffle, Fougue) dit ce qu'elle a changé ; sans cible, ces phrases ne parlent que du personnage. */}
      {reponse.targets.length === 0 &&
        reponse.changes.map((c, i) => (
          <p key={`c${i}`} className="text-sm text-ink">
            {c}
          </p>
        ))}
      {reponse.targets.length === 0 &&
        reponse.applied.map((a, i) => (
          <p key={i} className="text-sm text-ink">
            {t("effetPose", { effet: a.label })}
          </p>
        ))}
      {reponse.targets.map((cible) => {
        const ligne = ligneResultat(cible, estMj);
        return (
          <div key={cible.participantId} className="flex flex-wrap items-baseline gap-x-3 text-sm">
            <span className="min-w-0 flex-1 break-words text-ink">{ligne.nom}</span>
            {ligne.jet && (
              <span className="mech text-xs text-ink-muted">{t("jet", { caracteristique, total: ligne.jet.total, dd: ligne.jet.dc })}</span>
            )}
            {ligne.verdict === "reussite" && <span className="text-success">{t("reussite")}</span>}
            {ligne.verdict === "echec" && (
              <span className="text-danger">{ligne.appliques.length > 0 ? t("echecEffets", { effets: ligne.appliques.join(", ") }) : t("echec")}</span>
            )}
            {ligne.verdict === null && ligne.appliques.length > 0 && <span className="text-ink">{ligne.appliques.join(", ")}</span>}
          </div>
        );
      })}
    </div>
  );
}

// --- sur la scène -----------------------------------------------------------

function PastilleEffet({ effet }: { effet: ActiveDurableEffect }) {
  const t = useTranslations("fiche.activation.scene");
  const temps = tempsRestant(effet);
  const parties = [effet.label];
  if (temps.genre === "rounds") parties.push(t("rounds", { n: temps.rounds }));
  if (temps.genre === "minutes") parties.push(t("minutesRestantes", { n: temps.minutes }));
  if (temps.genre === "heures") parties.push(t("heuresRestantes", { n: temps.heures }));
  else if (temps.genre === "finDeTour") parties.push(t("finDeTour"));
  else if (temps.genre === "repos") parties.push(t("repos"));
  if (effet.concentration) parties.push(t("concentration"));
  if (effet.tokenGrants && effet.tokenUsesLeft > 0) parties.push(t("jeton", { n: effet.tokenUsesLeft }));
  return (
    <span className={`rounded-full border px-2.5 py-0.5 text-xs ${effet.conditions.length > 0 ? "border-danger text-danger" : "border-accent text-accent"}`}>
      {parties.join(" · ")}
    </span>
  );
}
