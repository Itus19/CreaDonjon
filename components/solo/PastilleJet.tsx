"use client";

import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import CarteDeDemande from "@/components/shared/demande/CarteDeDemande";
import DieIcon from "@/components/shared/DieIcon";
import Dropdown from "@/components/shared/Dropdown";
import { POUR_FAIRE_PARLER } from "@/src/core/rules/conversation";
import type { IntentAction } from "@/src/core/rules/intent";
import { CarreDe, useBruit } from "@/components/shared/DeAnime";
import { DIE_SHAPES, type DieSides } from "@/src/core/dice/dieSides";
import type { EncashedTurnOutcome, EncashedTurnResponse, NarrationTourResponse, PendingRequest, PendingTurnResponse, TurnOutcome } from "@/lib/solo/types";
import { demandeDeJet, REPONSE } from "@/lib/ui/demande";
import { attenteMinimale, mouvementReduit } from "@/lib/ui/animationDe";
import { deDeLaDemande, sortieJetDepuisTour } from "@/lib/ui/solo";
import { deciderInspiration, encaisserDepuisPastille, rejouerDemande } from "@/lib/ui/soloApi";

/**
 * V3.2-20 — le jet demandé, lancé depuis le récit (option C, choisie le
 * 25 novembre). Depuis V4-204, la carte commune des demandes, posée juste sous
 * la phrase du joueur : un clic, le dé défile, puis se fige sur le naturel tiré par le SERVEUR (règle 8 :
 * le scintillement est décoratif, `useBruit`). L'outil de dés ne s'ouvre plus
 * tout seul ; il reste derrière le bouton dé de la barre.
 *
 * Réglage coupé (`montrerIssue`, défaut), la carte tait le DD et l'issue :
 * c'est le récit qui dit si l'on a réussi. Le moteur, lui, calcule toujours
 * l'issue et la donne au narrateur.
 *
 * Le résultat reste affiché un instant (`PAUSE_RESULTAT_MS`) avant que la
 * carte du jet ne prenne le relais dans le fil : sinon la carte
 * disparaîtrait au moment précis où l'on veut lire son dé.
 *
 * Coût (docs/QUOTAS.md) : un appel par clic, le même que le bouton « Lancer »
 * de l'outil de dés, qu'il remplace. Aucun sondage.
 *
 * V3.2-24 (ADR 0113) : sous un test (pas une attaque ni des dégâts), deux
 * gestes rattrapent un classement du modèle qui se trompe. « Sans jet » joue
 * la phrase sans dé ; le menu change de test, au même DD. Un appel chacun.
 *
 * V4-119 (esquisse B, choisie le 9 décembre) : quand le personnage a
 * l'Inspiration héroïque, le serveur s'arrête sur le d20 tombé ; la carte le
 * montre avec « Relancer » et « Passer », et le tour attend. Un
 * appel de plus, seulement ce jour-là : le serveur relance, jamais le client.
 * Un dé lancé depuis un bouton de la fiche ou l'outil de dés s'arrête de même :
 * la demande revient avec son offre, et c'est la carte qui la montre.
 */

const GROUPES: Partial<Record<IntentAction["kind"], string>> = {
  skill_check: "Tests de compétence",
  ability_check: "Tests de caractéristique",
  saving_throw: "Sauvegardes",
};

const PAUSE_RESULTAT_MS = 1200;

type Etat =
  | { kind: "pret" }
  | { kind: "roule" }
  | { kind: "reactions" }
  | { kind: "inspiration"; naturel: number; total: number; decide: boolean }
  | { kind: "fait"; naturel: number | null; total: number; dc: number | null; verdict: "success" | "fail" | null };

export default function PastilleJet({
  demande,
  montrerIssue,
  entityId,
  campaignId,
  worldSlug,
  actions,
  onEncaisse,
  onRejoue,
  bloquee = false,
}: {
  demande: PendingRequest;
  montrerIssue: boolean;
  entityId: string;
  campaignId: string;
  worldSlug: string;
  /** Le tour est joué : le parent pose la demande chaînée (ou aucune), recharge le fil et demande le récit. */
  onEncaisse: (tour: EncashedTurnOutcome) => void;
  /** V3.2-24 : les tests de la fiche, pour « Changer ». */
  actions: IntentAction[];
  /** V3.2-24 : « Sans jet » a joué le tour, ou « Changer » a posé une autre demande. */
  onRejoue: (reponse: TurnOutcome | PendingTurnResponse, recit: Promise<NarrationTourResponse | null>) => void;
  /** V4-191 : la question de Vigilant attend sa réponse ; le jet suivant ne se lance pas avant. */
  bloquee?: boolean;
}) {
  const t = useTranslations("solo.jet");
  const tDemande = useTranslations("demande");
  // V4-119 : un dé déjà tombé qui attend sa décision (lancé depuis la fiche ou l'outil de dés, ou page rechargée).
  const [etat, setEtat] = useState<Etat>(() =>
    demande.inspiration_offer ? { kind: "inspiration", naturel: demande.inspiration_offer.natural, total: demande.inspiration_offer.total, decide: false } : { kind: "pret" }
  );
  const [erreur, setErreur] = useState<string | null>(null);
  const minuterie = useRef<ReturnType<typeof setTimeout> | null>(null);
  const faces = Number(deDeLaDemande(demande.die_max).slice(1));
  const bruit = useBruit([faces], etat.kind === "roule");
  // Un d100 n'a pas de silhouette à lui : l'icône du d20 en tient lieu, le chiffre dit le reste.
  const forme: DieSides = DIE_SHAPES.find((f) => f === faces) ?? 20;

  useEffect(
    () => () => {
      if (minuterie.current) clearTimeout(minuterie.current);
    },
    []
  );

  const attaque = demande.kind === "weapon_attack";
  const test = demande.kind === "skill_check" || demande.kind === "ability_check" || demande.kind === "saving_throw";
  const [rejoue, setRejoue] = useState(false);
  /** V4-230 : quelqu'un hésite à répondre ; l'Influence le fait parler, et renoncer ne coûte pas de tour. */
  const hesite = demande.influence?.sujet !== undefined;
  const optionsTest = actions
    .filter((a) => (hesite ? a.kind === "skill_check" && POUR_FAIRE_PARLER.has(a.id) : a.kind in GROUPES))
    .map((a) => ({ value: `${a.kind}:${a.id}`, label: a.label, groupe: GROUPES[a.kind] }));

  async function rejouer(choice: Parameters<typeof rejouerDemande>[0]["choice"]) {
    if (etat.kind !== "pret" || rejoue) return;
    setRejoue(true);
    setErreur(null);
    try {
      const { tour, recit } = await rejouerDemande({ entityId, campaignId, worldSlug, text: demande.player_action_text ?? demande.what, choice });
      onRejoue(tour, recit);
    } catch (e) {
      setErreur(e instanceof Error ? e.message : t("echec"));
    } finally {
      setRejoue(false);
    }
  }

  function changer(valeur: string) {
    const [kind, id] = valeur.split(":");
    if ((kind !== "skill_check" && kind !== "ability_check" && kind !== "saving_throw") || !id) return;
    if (kind === demande.kind && id === demande.action_id) return;
    void rejouer({ kind, actionId: id, targetId: demande.target_id, advantage: demande.advantage, dc: demande.dc });
  }

  const reduitIci = () => mouvementReduit(typeof window === "undefined" ? undefined : window.matchMedia.bind(window));

  /** Le tour joué (ou la fenêtre de réaction ouverte) : le dé se fige, puis le fil prend le relais. */
  function conclure(reponse: EncashedTurnResponse, reduit: boolean) {
    // V3.1-216 : une réaction peut intervenir ; le tour n'est pas joué, la demande reste posée.
    if ("fenetre" in reponse) {
      setEtat({ kind: "reactions" });
      return;
    }
    const sortie = sortieJetDepuisTour(demande, reponse);
    // V4-119 : après une relance, le dé gardé est le dernier de la trace.
    const relance = sortie.trace.find((pas) => pas.text.startsWith("relance"));
    const naturel = relance?.value ?? sortie.trace[0]?.value ?? null;
    setEtat({ kind: "fait", naturel, total: sortie.total, dc: sortie.dc, verdict: sortie.verdict });
    minuterie.current = setTimeout(() => onEncaisse(reponse), reduit ? 0 : PAUSE_RESULTAT_MS);
  }

  async function lancer() {
    if (etat.kind !== "pret") return;
    setErreur(null);
    setEtat({ kind: "roule" });
    const debut = Date.now();
    const reduit = reduitIci();
    try {
      // V3.2-20 : le dé d'abord, sans attendre le récit, que le parent demande ensuite.
      const reponse = await encaisserDepuisPastille({ entityId, campaignId, worldSlug });
      const reste = attenteMinimale(reduit) - (Date.now() - debut);
      if (reste > 0) await new Promise((r) => setTimeout(r, reste));
      // V4-119 : le dé est tombé, l'Inspiration héroïque peut le relancer ; le tour attend.
      if ("inspiration" in reponse) {
        setEtat({ kind: "inspiration", naturel: reponse.inspiration.natural, total: reponse.inspiration.total, decide: false });
        return;
      }
      conclure(reponse, reduit);
    } catch (e) {
      setEtat({ kind: "pret" });
      setErreur(e instanceof Error ? e.message : t("echec"));
    }
  }

  async function decider(relancer: boolean) {
    if (etat.kind !== "inspiration" || etat.decide) return;
    const avant = etat;
    setErreur(null);
    setEtat(relancer ? { kind: "roule" } : { ...etat, decide: true });
    const debut = Date.now();
    const reduit = reduitIci();
    try {
      const reponse = await deciderInspiration({ entityId, campaignId, worldSlug, relancer });
      const reste = relancer ? attenteMinimale(reduit) - (Date.now() - debut) : 0;
      if (reste > 0) await new Promise((r) => setTimeout(r, reste));
      conclure(reponse, reduit);
    } catch (e) {
      // Refusé (plus d'inspiration…) : le dé tombé reste, « Garder » aussi.
      setEtat(avant);
      setErreur(e instanceof Error ? e.message : t("echec"));
    }
  }

  const deTombe = etat.kind === "fait" || etat.kind === "inspiration" ? etat.naturel : null;
  const issue = etat.kind === "fait" && montrerIssue ? etat.verdict : null;
  const lignes = {
    pret: deDeLaDemande(demande.die_max),
    roule: t("roule"),
    reactions: t("reactions"),
    inspiration: null,
    fait: etat.kind === "fait" ? resultat(etat) : null,
  };
  const carte = demandeDeJet(etat.kind === "inspiration" ? { ...demande, inspiration_offer: { natural: etat.naturel, total: etat.total } } : { ...demande, inspiration_offer: undefined }, montrerIssue, tDemande);
  // Une fois lancé, plus rien à répondre : la carte garde sa place le temps que le dé se fige.
  const ouverte = etat.kind === "pret" || etat.kind === "inspiration";

  function resultat(fait: Extract<Etat, { kind: "fait" }>): string {
    const seuil = montrerIssue && fait.dc !== null ? tDemande(attaque ? "phrases.ca" : "phrases.dd", { dd: fait.dc }) : null;
    const mot = !montrerIssue || fait.verdict === null ? null : t(attaque ? (fait.verdict === "success" ? "touche" : "rate") : fait.verdict === "success" ? "reussite" : "echecJet");
    return [tDemande("phrases.total", { total: fait.total }), seuil, mot].filter(Boolean).join(" · ");
  }

  return (
    <CarteDeDemande
      key={carte.id}
      forme="fil"
      demande={ouverte ? carte : { ...carte, jet: etat.kind === "fait" ? null : carte.jet, reponses: [], renoncer: null }}
      occupe={rejoue || bloquee || (etat.kind === "inspiration" && etat.decide)}
      erreur={erreur}
      onRepondre={({ cle }) => {
        if (etat.kind === "inspiration") void decider(cle === REPONSE.agir);
        else if (cle === REPONSE.sansJet) void rejouer({ kind: "free", sansJet: true });
        else void lancer();
      }}
    >
      <div className="flex flex-wrap items-center gap-2">
        <p className="flex items-center gap-2 text-sm" role="status">
          {etat.kind === "pret" ? (
            <span className="grid h-7 w-7 place-items-center text-accent">
              <DieIcon sides={forme} className="h-5 w-5" />
            </span>
          ) : (
            <CarreDe faces={faces} valeur={deTombe ?? undefined} bruit={etat.kind === "roule" ? bruit[0] : undefined} petit />
          )}
          {lignes[etat.kind] && <span className={issue === "success" ? "font-semibold text-success" : issue === "fail" ? "font-semibold text-danger" : "text-ink-soft"}>{lignes[etat.kind]}</span>}
        </p>
        {test && etat.kind === "pret" && (
          <Dropdown aria-label={t("changer")} forme="pastille" className="min-w-0 max-w-[14rem]" value={`${demande.kind}:${demande.action_id}`} options={optionsTest} onChange={changer} />
        )}
        {(rejoue || (etat.kind === "inspiration" && etat.decide)) && <span className="text-xs text-ink-muted">{t("rejoue")}</span>}
      </div>
    </CarteDeDemande>
  );
}
