"use client";

import { useCallback, useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import type { PlayerCombatParticipant } from "@/src/core/rules/combatPlayerView";
import {
  basculerCase,
  cleBlessure,
  cleDuCycle,
  economieAffichee,
  invitationOuverte,
  modeCombat,
  monParticipant,
  type EconomieAction,
  type EconomieDuTour,
  type InfosCombatJoueur,
  type VueCombatJoueur,
} from "@/lib/ui/combatJoueur";
import { budgetAffiche } from "@/lib/ui/budgetTour";
import type { TurnBudget } from "@/src/core/rules/turnBudget";
import InvitationInitiative from "./InvitationInitiative";
import { useCombatJoueur } from "./useCombatJoueur";
import { useSavoirDuChasseur } from "./useSavoirDuChasseur";
import { conditionLabel } from "@/src/core/rules/weaponMastery";
import PlanAvecZones from "./PlanAvecZones";
import OffreOpportunite from "./OffreOpportunite";
import OffreReaction from "./OffreReaction";
import SeLibererDeZone from "./SeLibererDeZone";
import SeTenirPret from "./SeTenirPret";
import { jetonsDepuisVue, type Point } from "@/lib/ui/planCombat";
import { deplacerJeton } from "@/lib/ui/planCombatApi";
import { jouerActionCommune, seCacher, type ActionCommune, type ReponseActionCommune, type ReponseSeCacher } from "@/lib/ui/initiativeApi";
import { ACTIONS_SANS_CIBLE, CLE_ACTION, resultatActionCommune } from "@/lib/ui/actionsCommunes";
import Dropdown from "@/components/shared/Dropdown";
import CreaturePilotee from "./CreaturePilotee";

const CARTE = "rounded-[18px] border border-edge bg-panel backdrop-blur-[var(--blur)]";
/** Les gestes de la rangée « Se cacher », Esquiver, Se désengager, Foncer (V4-66) : la même pastille. */
const BOUTON_GESTE = "min-h-11 rounded-full border border-edge px-4 py-1 text-sm text-ink transition-colors hover:bg-panel-raised disabled:opacity-50";

/**
 * V3.1-38 — l'initiative côté joueuse, autour de la fiche de Perso.
 * - jets demandés (`rolling`) et initiative vide : l'invitation au premier plan ;
 * - combat en cours (`running`) : l'ordre du tour et l'économie d'action
 *   AU-DESSUS de la fiche, qui ne change pas (`children`) ;
 * - sinon (aucun combat, suspendu, terminé) : la fiche seule.
 * La vue arrive avec la page (C1) puis suit les changements de la table `combats`.
 */
export default function CombatJoueur({
  campaignId,
  entityId,
  vueInitiale,
  attaquesParAction = null,
  savoirDuChasseur = false,
  children,
}: {
  campaignId: string;
  /** La fiche réclamée : elle désigne le participant de la joueuse dans l'ordre du tour. */
  entityId: string;
  vueInitiale: VueCombatJoueur;
  /** V3.1-166 : les attaques par action de la fiche, tirées de la fiche que la page calcule déjà (promesse, ADR 0056). */
  attaquesParAction?: Promise<number | null> | null;
  /** V4-173 (esquisse 4A) : la fiche porte le Savoir du chasseur ; les lignes des proies marquées disent alors ce qu'on en sait. */
  savoirDuChasseur?: boolean;
  children: React.ReactNode;
}) {
  const { vue, relire } = useCombatJoueur(campaignId, vueInitiale);
  // Garde la fenêtre ouverte pendant le résultat et le décompte, même si la vue dit déjà « initiative écrite ».
  const [enValidation, setEnValidation] = useState(false);
  const fermer = useCallback(() => setEnValidation(false), []);
  const ouvrir = useCallback(() => setEnValidation(true), []);
  const reliree = useCallback(() => void relire(), [relire]);

  const afficheInvitation = vue.kind === "ok" && (invitationOuverte(vue, entityId) || enValidation);

  return (
    <div className="flex flex-col gap-4">
      {vue.kind === "ok" && afficheInvitation && (
        <InvitationInitiative campaignId={campaignId} combatId={vue.combat.id} onValidation={ouvrir} onTermine={fermer} onEnvoyee={reliree} />
      )}
      {vue.kind === "ok" && modeCombat(vue) && <ModeCombat campaignId={campaignId} combat={vue.combat} participants={vue.participants} entityId={entityId} attaquesParAction={attaquesParAction} savoirDuChasseur={savoirDuChasseur} onApresAction={reliree} />}
      {children}
    </div>
  );
}

function ModeCombat({
  campaignId,
  combat,
  participants,
  entityId,
  attaquesParAction,
  savoirDuChasseur,
  onApresAction,
}: {
  campaignId: string;
  combat: InfosCombatJoueur;
  participants: PlayerCombatParticipant[];
  entityId: string;
  attaquesParAction: Promise<number | null> | null;
  savoirDuChasseur: boolean;
  /** V4-66 : relire la vue après une action commune (le budget et les états viennent du serveur). */
  onApresAction: () => void;
}) {
  const t = useTranslations("combatJoueur");
  const moi = monParticipant(participants, entityId);
  const moiId = moi?.id ?? null;
  const savoir = useSavoirDuChasseur(campaignId, savoirDuChasseur && combat.status === "running", combat.updatedAt);
  const [discretion, setDiscretion] = useState<ReponseSeCacher | null>(null);
  const [erreurCacher, setErreurCacher] = useState<string | null>(null);
  const [occupe, setOccupe] = useState(false);
  /** V4-108 : les zones qui durent, relues au changement de tour, de jetons, ou après son propre pas. */
  const [pas, setPas] = useState(0);
  // V4-108 : la vue d'une joueuse ne montre pas les gestes datés ; un combat redaté (un sort de zone lancé ailleurs, un pas) relit les zones du plan, plan ouvert seulement.
  /** V3.1-184 : Se cacher avec son PJ ; le serveur lance le test, une seule requête par geste. */
  async function cacher() {
    if (!moiId) return;
    setOccupe(true);
    setErreurCacher(null);
    try {
      setDiscretion(await seCacher(campaignId, combat.id, moiId, t("erreurSeCacher")));
    } catch (e) {
      console.error("Se cacher en échec", e);
      setErreurCacher(e instanceof Error ? e.message : t("erreurSeCacher"));
    } finally {
      setOccupe(false);
    }
  }
  const [actionJouee, setActionJouee] = useState<ReponseActionCommune | null>(null);
  /** V4-66 (esquisse A) : Esquiver, Se désengager, Foncer, Aider un allié ; le serveur paie le tour et pose les marques. */
  async function agir(action: ActionCommune, allyParticipantId?: string) {
    if (!moiId) return;
    setOccupe(true);
    setErreurCacher(null);
    try {
      setActionJouee(await jouerActionCommune(campaignId, combat.id, { participantId: moiId, action, ...(allyParticipantId ? { allyParticipantId } : {}) }, t("erreurActionCommune")));
      onApresAction();
    } catch (e) {
      console.error("Action commune en échec", e);
      setErreurCacher(e instanceof Error ? e.message : t("erreurActionCommune"));
    } finally {
      setOccupe(false);
    }
  }
  const allies = participants.filter((p) => p.side === "ally" && p.id !== moiId);
  /** V3.1-170 : la joueuse ne déplace que SON jeton ; la route le revérifie (`set_own_position`). */
  const deplacer = moiId
    ? async (id: string, position: Point | null) => {
        const r = await deplacerJeton(campaignId, combat.id, id, position, t("planErreurDeplacement"));
        setPas((n) => n + 1);
        return r.movement;
      }
    : undefined;
  return (
    <section className="@container flex flex-col gap-3" data-testid="combat-joueur">
      <OrdreDuTour combat={combat} participants={participants} moiId={moiId} savoir={savoir} />
      <div className={`${CARTE} p-3`}>
        <h2 className="mb-2 font-chrome text-sm font-semibold text-ink">{t("planTitre")}</h2>
        <PlanAvecZones campaignId={campaignId} combatId={combat.id} cle={`${combat.round}:${combat.turnIndex}:${participants.length}:${pas}:${combat.updatedAt}`} jetons={jetonsDepuisVue(participants)} lumiere={combat.lighting} deplacables={(id) => id === moiId || participants.some((p) => p.id === id && p.mine)} onDeplacer={deplacer} moiId={moiId} opaquesParDessus />
      </div>
      {/* V4-65 (esquisse A) : l'attaque d'opportunité offerte à son personnage, ou à la créature qu'elle pilote. */}
      {combat.status === "running" &&
        participants
          .filter((p) => p.id === moiId || p.mine)
          .flatMap((p) => p.opportunites.map((moverId) => ({ p, moverId, partant: participants.find((q) => q.id === moverId)?.label })))
          .flatMap(({ p, moverId, partant }) =>
            partant === undefined
              ? []
              : [<OffreOpportunite key={`${p.id}:${moverId}`} campaignId={campaignId} combatId={combat.id} reactorId={p.id} moverId={moverId} attaquant={p.label} partant={partant} vue="joueuse" />]
          )}
      {/* V4-109 (esquisse A) : la réaction offerte à son personnage (Représailles, après un coup reçu au contact). */}
      {combat.status === "running" &&
        participants
          .filter((p) => p.id === moiId)
          .flatMap((p) => (p.reactions ?? []).map((r) => ({ p, r, source: participants.find((q) => q.id === r.sourceId)?.label })))
          .flatMap(({ p, r, source }) =>
            source === undefined
              ? []
              : [<OffreReaction key={`${p.id}:${r.regle}:${r.sourceId}`} campaignId={campaignId} combatId={combat.id} reactorId={p.id} sourceId={r.sourceId} regle={r.regle} reacteur={p.label} source={source} vue="joueuse" />]
          )}
      {moi && combat.status === "running" && (
        <div className={`${CARTE} flex flex-wrap items-center gap-3 p-3`}>
          <button
            type="button"
            disabled={occupe}
            onClick={() => void cacher()}
            className={BOUTON_GESTE}
          >
            {t("seCacher")}
          </button>
          {ACTIONS_SANS_CIBLE.map((a) => (
            <button key={a} type="button" disabled={occupe} onClick={() => void agir(a)} className={BOUTON_GESTE}>
              {t(CLE_ACTION[a])}
            </button>
          ))}
          {/* V4-67 (esquisse A) : Se tenir prêt, deux listes fermées ; le MJ reçoit le rappel au bon moment. */}
          <SeTenirPret campaignId={campaignId} combatId={combat.id} participantId={moi.id} nom={moi.label} taille="md" classeBouton={BOUTON_GESTE} onPrepare={onApresAction} />
          {/* V4-108 (esquisse A) : se libérer d'une zone qui entrave (la Toile), seulement quand on y est pris. */}
          <SeLibererDeZone campaignId={campaignId} combatId={combat.id} participantId={moi.id} etats={moi.conditions} cle={`${combat.round}:${combat.turnIndex}:${moi.conditions.join(",")}`} classeBouton={BOUTON_GESTE} onFait={onApresAction} />
          {allies.length > 0 && (
            <Dropdown
              value=""
              size="md"
              disabled={occupe}
              onChange={(id) => id && void agir("help", id)}
              aria-label={t("aiderMenu")}
              options={[{ value: "", label: t("aiderMenu") }, ...allies.map((a) => ({ value: a.id, label: t("aiderNom", { nom: a.label }) }))]}
            />
          )}
          {discretion && (
            <span role="status" className="text-xs text-ink-soft">
              {t(discretion.hidden ? "discretionCache" : "discretionRate", { total: discretion.total })}
            </span>
          )}
          {actionJouee && (
            <span role="status" className="text-xs text-ink-soft">
              {t(resultatActionCommune(actionJouee).cle, { action: t(CLE_ACTION[actionJouee.action]), etat: resultatActionCommune(actionJouee).etat ?? "" })}
            </span>
          )}
          {erreurCacher && (
            <span role="alert" className="text-xs text-danger">
              {erreurCacher}
            </span>
          )}
        </div>
      )}
      {combat.status === "running" &&
        participants
          .filter((p) => p.mine)
          .map((p) => (
            <div key={p.id} className={`${CARTE} p-3`}>
              <CreaturePilotee campaignId={campaignId} combatId={combat.id} creature={p} participants={participants} />
            </div>
          ))}
      {moi && <Economie combat={combat} rang={moi.order} budget={moi.budget} attaquesParAction={attaquesParAction} />}
    </section>
  );
}

function OrdreDuTour({ combat, participants, moiId, savoir }: { combat: InfosCombatJoueur; participants: PlayerCombatParticipant[]; moiId: string | null; savoir: Readonly<Record<string, string>> }) {
  const t = useTranslations("combatJoueur");
  return (
    <div className={`${CARTE} p-3`}>
      <div className="mb-2 flex items-baseline justify-between gap-2">
        <h2 className="font-chrome text-sm font-semibold text-ink">{t("ordreTitre")}</h2>
        <span className="font-mech text-xs text-ink-muted">{t("round", { numero: combat.round })}</span>
      </div>
      <ol className="flex flex-col gap-1">
        {participants.map((p) => (
          <LigneParticipant key={p.id} participant={p} moi={p.id === moiId} participants={participants} savoir={savoir[p.id]} />
        ))}
      </ol>
    </div>
  );
}

function LigneParticipant({ participant: p, moi, participants, savoir }: { participant: PlayerCombatParticipant; moi: boolean; participants: readonly PlayerCombatParticipant[]; savoir?: string }) {
  const t = useTranslations("combatJoueur");
  const cleEtat = cleBlessure(p.wound);
  // V4-146 (esquisse A) : les auras dites par le MJ, sans plan ; lecture seule.
  const auras = (p.dansLAuraDe ?? []).map((id) => participants.find((q) => q.id === id)?.label).filter((n): n is string => !!n);
  return (
    <li
      aria-current={p.isCurrent ? "step" : undefined}
      className={`flex flex-wrap items-center gap-x-2 gap-y-0.5 rounded-xl border px-2.5 py-1.5 ${
        p.isCurrent ? "border-accent bg-accent/10" : "border-transparent"
      }`}
    >
      <span className="w-4 shrink-0 text-center font-mech text-xs text-accent" aria-hidden="true">
        {p.isCurrent ? "▶" : ""}
      </span>
      {p.isCurrent && <span className="sr-only">{t("tourEnCours")}</span>}
      <span className="w-7 shrink-0 text-right font-mech text-xs text-ink-muted">{p.initiative ?? "…"}</span>
      <span className={`min-w-0 flex-1 truncate text-sm ${p.isCurrent ? "font-semibold text-ink" : "text-ink-soft"}`}>
        {p.label}
        {moi && <span className="ml-1.5 rounded-full border border-accent/60 px-1.5 py-px text-xs font-semibold text-accent">{t("vous")}</span>}
        {p.mine && <span className="ml-1.5 rounded-full border border-accent/60 px-1.5 py-px text-xs font-semibold text-accent">{t("aToi")}</span>}
        {p.formLabel && (
          <span title={t("forme", { nom: p.formLabel })} className="ml-1.5 rounded-full border border-edge px-1.5 py-px text-xs text-ink-soft">
            {p.formLabel}
          </span>
        )}
      </span>
      {p.side === "ally" && p.hp ? (
        <span className="shrink-0 font-mech text-xs text-ink">{t("pv", { courant: p.hp.current ?? "—", max: p.hp.max ?? "—" })}</span>
      ) : (
        cleEtat && <span className={`shrink-0 text-xs ${p.wound === "down" ? "text-danger" : "text-ink-soft"}`}>{t(cleEtat)}</span>
      )}
      {/* V4-173 (esquisse 4A) : le Savoir du chasseur, en petite étiquette sous le nom de la proie. */}
      {savoir && (
        <span className="w-full pl-[3.75rem]">
          <span className="rounded-full border border-edge bg-panel-raised px-1.5 py-px text-xs text-ink-soft">{savoir}</span>
        </span>
      )}
      {(p.conditions.length > 0 || auras.length > 0) && (
        <span className="flex w-full flex-wrap gap-1 pl-[3.75rem]">
          {p.conditions.map((c) => (
            <span key={c} className="rounded-full border border-edge bg-panel-raised px-1.5 py-px text-xs text-ink-soft">
              {conditionLabel(c)}
            </span>
          ))}
          {auras.map((nom) => (
            <span key={nom} className="rounded-full border border-accent/60 px-1.5 py-px text-xs text-accent">
              {t("dansLAuraDe", { nom })}
            </span>
          ))}
        </span>
      )}
    </li>
  );
}

const CASES: { quelle: keyof EconomieAction; cle: string }[] = [
  { quelle: "action", cle: "action" },
  { quelle: "bonus", cle: "actionBonus" },
  { quelle: "reaction", cle: "reaction" },
];

/** Trois cases locales (rien n'est enregistré) : remises à zéro quand le tour revient à la joueuse. */
function Economie({
  combat,
  rang,
  budget,
  attaquesParAction,
}: {
  combat: InfosCombatJoueur;
  rang: number;
  budget: TurnBudget | null;
  attaquesParAction: Promise<number | null> | null;
}) {
  const t = useTranslations("combatJoueur");
  const [etat, setEtat] = useState<EconomieDuTour | null>(null);
  // Le total arrive avec la fiche (promesse lancée par la page) ; d'ici là, on montre les attaques restantes seules.
  const [parAction, setParAction] = useState<number | null>(null);
  useEffect(() => {
    let vivant = true;
    void attaquesParAction?.then((n) => {
      if (vivant) setParAction(n);
    });
    return () => {
      vivant = false;
    };
  }, [attaquesParAction]);
  const cle = cleDuCycle(combat, rang);
  const utilisee = economieAffichee(etat, cle);
  // V3.1-166 : ce que le serveur a compté ce tour-ci, sur le total d'attaques de la fiche.
  const reste = budgetAffiche({ budget, combat, rang, attaquesParAction: parAction });
  return (
    <div className={`${CARTE} p-3`}>
      <h2 className="mb-2 font-chrome text-sm font-semibold text-ink">{t("economieTitre")}</h2>
      <div className="grid grid-cols-3 gap-2">
        {CASES.map(({ quelle, cle: cleLibelle }) => (
          <button
            key={quelle}
            type="button"
            aria-pressed={utilisee[quelle]}
            onClick={() => setEtat((e) => basculerCase(e, cle, quelle))}
            className={`rounded-xl border px-2 py-2 text-xs font-semibold transition-colors ${
              utilisee[quelle] ? "border-edge bg-panel-sunken text-ink-muted line-through" : "border-accent bg-panel-raised text-ink hover:bg-accent/10"
            }`}
          >
            {t(cleLibelle)}
          </button>
        ))}
      </div>
      <p className="mt-2 text-xs text-ink-muted" data-testid="budget-tour">
        {t("budgetReste", { action: reste.action, bonus: reste.bonus })}
        {reste.attaques &&
          ` · ${reste.attaques.total !== null ? t("budgetAttaquesSur", { restantes: reste.attaques.restantes, total: reste.attaques.total }) : t("budgetAttaques", { restantes: reste.attaques.restantes })}`}
      </p>
      {reste.depasse && (
        <p role="status" className="mt-1 text-xs text-accent">
          {t("budgetDepasse")}
        </p>
      )}
    </div>
  );
}
