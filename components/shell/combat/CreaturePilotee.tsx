"use client";

import RangeeDAction from "@/components/shell/initiative/RangeeDAction";
import { useState } from "react";
import { useTranslations } from "next-intl";
import { useDiceRoll } from "@/components/shell/DiceRollPanel";
import { useTextesJetCible } from "@/components/shell/useTextesJetCible";
import type { PlayerCombatParticipant } from "@/src/core/rules/combatPlayerView";
import { actionsDeMonstre, type ActionAffichee } from "@/lib/ui/initiative";
import { jouerActionCommune, lireMaCreature } from "@/lib/ui/initiativeApi";
import type { ActionCommune } from "@/src/core/rules/actionsCommunes";
import { demanderFinDeTour } from "@/lib/ui/finDeTourApi";
import FouleeDeLEsprit from "./FouleeDeLEsprit";
import SoinDeLaCreature from "./SoinDeLaCreature";
import { preReglageCible } from "@/lib/ui/jetCibleOutil";
import { porteursDuBouclierDuCombat, type PorteurDuBouclierUi } from "@/lib/ui/boucliersMaudits";
import { actionDeMonstre, CHOIX_FAMILIER_PAR_DEFAUT, choixValide, familierPeutAttaquer, paiementsProposes, typesProposes, type ChoixFamilier, type FamilierDuPacte } from "@/lib/ui/pacteDeLaChaine";

const NOM_COMMUNE: Record<Exclude<ActionCommune, "help">, "actionEsquiver" | "actionDesengager" | "actionFoncer"> = { dodge: "actionEsquiver", disengage: "actionDesengager", dash: "actionFoncer" };

const BOUTON =
  "min-h-11 rounded-full border border-edge px-4 py-1 text-sm text-ink transition-colors hover:border-accent hover:text-accent disabled:opacity-50";

/**
 * V3.1-184 (ADR 0078) — la joueuse fait agir la créature qu'elle pilote.
 * « Faire agir » lit son bloc de stats (une requête, au geste, jamais au
 * montage) ; chaque attaque ouvre l'outil de dés pré-rempli, et « Lancer »
 * passe par `player-targeted-roll` avec l'acteur `participant` : le serveur
 * revérifie qu'elle pilote la créature, lance et applique (règle 8). Les
 * dégâts suivent une touche, par le jeton signé.
 */
export default function CreaturePilotee({
  campaignId,
  combatId,
  creature,
  participants,
  finDeTour,
}: {
  campaignId: string;
  combatId: string;
  creature: PlayerCombatParticipant;
  participants: PlayerCombatParticipant[];
  /** V4-170 (ADR 0177) : à son tour et si la table le permet, « Finir son tour » (l'écran du MJ fait passer le tour). Absent : pas de bouton. */
  finDeTour?: { round: number; turnIndex: number; demandee: boolean };
}) {
  const t = useTranslations("combatJoueur");
  const tv = useTranslations("voletCombat");
  /** V4-170 : la demande partie pour ce tour-ci (« round:rang ») ; « Fin demandée… » s'affiche aussitôt. */
  const [finEnvoyee, setFinEnvoyee] = useState<string | null>(null);
  const ti = useTranslations("initiative");
  const textes = useTextesJetCible();
  const { openDiceTool } = useDiceRoll();
  const [actions, setActions] = useState<ActionAffichee[] | "chargement" | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  /** V4-138 : le familier d'un occultiste (lu avec la créature) et le choix de paiement et de type, valable pour toute attaque. */
  const [familier, setFamilier] = useState<FamilierDuPacte | undefined>(undefined);
  const [choix, setChoix] = useState<ChoixFamilier>(CHOIX_FAMILIER_PAR_DEFAUT);

  async function ouvrir() {
    if (actions !== null && actions !== "chargement") {
      setActions(null);
      return;
    }
    setActions("chargement");
    setErreur(null);
    try {
      const lue = await lireMaCreature(campaignId, combatId, creature.id, t("erreurCreature"));
      setFamilier(lue.familier);
      setActions(actionsDeMonstre(lue));
    } catch (e) {
      console.error("Lecture de la créature pilotée en échec", e);
      setErreur(e instanceof Error ? e.message : t("erreurCreature"));
      setActions(null);
    }
  }

  function attaquer(a: ActionAffichee) {
    // V4-95 (esquisse A) : son personnage au bouclier maudit (lu au toucher, gardé 30 s), pour la pastille du tir.
    void porteursDuBouclierDuCombat(campaignId, combatId).then((porteurs) => ouvrirLAttaque(a, porteurs));
  }

  function ouvrirLAttaque(a: ActionAffichee, porteurs: readonly PorteurDuBouclierUi[]) {
    openDiceTool(
      preReglageCible({
        titre: `${a.nom} · ${ti("touche")}`,
        titreDegats: `${a.nom} · ${ti("degats")}`,
        kind: "attack",
        action: actionDeMonstre(a.nom, familier, choix),
        acteur: { kind: "participant", participantId: creature.id },
        nomActeur: creature.label,
        formule: a.degats,
        modifier: a.touche ?? 0,
        touche: true,
        participants: [],
        joueur: participants,
        ...(porteurs.length > 0 ? { boucliers: { porteurs, libelle: (nom: string) => ti("bouclierMaudit", { nom }) } } : {}),
        campaignId,
        combatId,
        textes,
        // La vue de la joueuse se relit par le temps réel.
        apresJet: () => {},
      })
    );
  }

  async function finirSonTour(tour: { round: number; turnIndex: number }) {
    const cle = `${tour.round}:${tour.turnIndex}`;
    setFinEnvoyee(cle);
    setErreur(null);
    try {
      await demanderFinDeTour(campaignId, combatId, { participantId: creature.id, ...tour }, tv("finDemandeeErreur"));
    } catch (e) {
      console.error("Fin de tour de la créature pilotée non demandée", e);
      setFinEnvoyee(null);
      setErreur(e instanceof Error ? e.message : tv("finDemandeeErreur"));
    }
  }
  /** V4-197 (Coordination facilitée) : la bête prend une action commune par son action Bonus ; Aider vise son maître. */
  const [communeJouee, setCommuneJouee] = useState<string | null>(null);
  async function actionCommune(action: ActionCommune, maitreId: string) {
    setErreur(null);
    setCommuneJouee(null);
    try {
      const r = await jouerActionCommune(campaignId, combatId, { participantId: creature.id, action, ...(action === "help" ? { allyParticipantId: maitreId } : {}) }, ti("erreurActionCommune"));
      const nom = action === "help" ? ti("aiderNom", { nom: familier?.maitre ?? "" }) : ti(NOM_COMMUNE[action]);
      setCommuneJouee(r.interdit ? ti("actionInterdite", { action: nom, etat: r.interdit }) : ti(r.over ? "actionHorsBudget" : r.enBonus ? "actionJoueeBonus" : "actionJouee", { action: nom }));
    } catch (e) {
      console.error("Action commune de la créature pilotée en échec", e);
      setErreur(e instanceof Error ? e.message : ti("erreurActionCommune"));
    }
  }
  const finDemandee = finDeTour !== undefined && (finDeTour.demandee || finEnvoyee === `${finDeTour.round}:${finDeTour.turnIndex}`);

  const attaques = Array.isArray(actions) ? actions.filter((a) => a.touche !== null) : [];
  // V4-197 (Convocation de fée) : l'esprit féerique a sa Foulée, une action Bonus à chaque tour.
  const foulee = Array.isArray(actions) ? actions.find((a) => /^(?:foulée féerique|fey step)\b/i.test(a.nom)) : undefined;
  // V4-258 : un soin au contact, une fois, par l'action de la créature.
  const soin = Array.isArray(actions) ? actions.find((a) => a.soin) : undefined;
  const peutAttaquer = familierPeutAttaquer(familier);
  const maitre = familier?.maitre ?? "";
  const courant = familier?.pacte ? choixValide(familier, choix) : CHOIX_FAMILIER_PAR_DEFAUT;
  const pastille = (actif: boolean) =>
    `min-h-11 rounded-full border px-3 py-1 text-xs transition-colors ${actif ? "border-accent bg-accent/10 text-accent" : "border-edge text-ink-muted hover:border-edge-strong"}`;

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={() => void ouvrir()} aria-expanded={Array.isArray(actions)} disabled={actions === "chargement"} className={BOUTON}>
          {t("faireAgir", { nom: creature.label })} {Array.isArray(actions) ? "▾" : "▸"}
        </button>
        {finDeTour && finDemandee && (
          <span title={tv("finDemandeeTitre")} className="rounded-full border border-edge px-3 py-1 text-sm italic text-ink-muted">
            {tv("finDemandee")}
          </span>
        )}
        {finDeTour && !finDemandee && (
          <button type="button" onClick={() => void finirSonTour(finDeTour)} className={BOUTON}>
            {tv("finirLeTourDe", { nom: creature.label })}
          </button>
        )}
        {erreur && (
          <span role="alert" className="text-xs text-danger">
            {erreur}
          </span>
        )}
      </div>
      {Array.isArray(actions) &&
        (attaques.length === 0 ? (
          <p className="text-xs text-ink-muted">{t("creatureSansAttaque")}</p>
        ) : (
          <ul className="flex flex-col gap-1.5">
            {!peutAttaquer && (
              <li className="text-xs text-ink-muted" data-testid="familier-sans-pacte">
                {t("familierSansPacte", { maitre })}
              </li>
            )}
            {attaques.map((a) => (
              <RangeeDAction
                key={a.nom}
                nom={a.nom}
                {...(a.degats ? { detail: a.degats } : {})}
                titreDuChoix={t("familierPaiement")}
                commandes={
                  <button type="button" onClick={() => attaquer(a)} disabled={!peutAttaquer} className={BOUTON}>
                    {ti("toucheBonus", { bonus: (a.touche ?? 0) >= 0 ? `+${a.touche ?? 0}` : String(a.touche) })} ▸
                  </button>
                }
              >
                {familier?.pacte && (
                  <div className="flex w-full flex-col gap-1" data-testid="familier-paiement">
                    <div className="flex flex-wrap gap-1" role="group" aria-label={t("familierPaiement")}>
                      {paiementsProposes(familier).map((m) => (
                        <button key={m} type="button" aria-pressed={courant.paiement === m} onClick={() => setChoix({ ...courant, paiement: m })} className={pastille(courant.paiement === m)}>
                          {t(m === "attaque" ? "familierCederAttaque" : "familierActionBonus", { maitre })}
                        </button>
                      ))}
                    </div>
                    {typesProposes(familier).length > 1 && (
                      <div className="flex flex-wrap gap-1" role="group" aria-label={t("familierTypeDegats")}>
                        {typesProposes(familier).map((ty) => (
                          <button key={ty ?? "origine"} type="button" aria-pressed={courant.type === ty} onClick={() => setChoix({ ...courant, type: ty })} className={pastille(courant.type === ty)}>
                            {ty === null ? t("familierDegatsOrigine") : t(ty === "radiant" ? "familierRadiants" : ty === "force" ? "familierForce" : "familierNecrotiques")}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </RangeeDAction>
            ))}
          </ul>
        ))}
      {foulee && <FouleeDeLEsprit campaignId={campaignId} combatId={combatId} creature={creature} participants={participants} nom={foulee.nom.replace(/\s*\(.*$/, "")} />}
      {soin && <SoinDeLaCreature campaignId={campaignId} combatId={combatId} creature={creature} participants={participants} nom={soin.nom.replace(/\s*\(.*$/, "")} />}
      {Array.isArray(actions) && familier?.compagnon?.commune && (
        <div className="flex flex-col gap-1" data-testid="compagnon-action-commune">
          <div className="flex flex-wrap gap-1" role="group" aria-label={t("compagnonActionCommune")}>
            {(["dodge", "disengage", "dash", "help"] as const).map((a) => (
              <button key={a} type="button" onClick={() => void actionCommune(a, familier.compagnon!.commune!.maitreId)} className={pastille(false)}>
                {a === "help" ? ti("aiderNom", { nom: maitre }) : ti(NOM_COMMUNE[a])}
              </button>
            ))}
          </div>
          {communeJouee && <p className="text-xs text-ink-muted">{communeJouee}</p>}
        </div>
      )}
    </div>
  );
}
