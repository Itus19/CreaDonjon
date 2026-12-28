"use client";

import { useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import type { CombatParticipantRow, CombatRow } from "@/src/server/repos/combats";
import { reactionAvailable, turnStamp, turnUsageOf } from "@/src/core/rules/rollWindow";
import { metresDe, vitessesDe, vitesseDeDeplacement } from "@/src/core/rules/vitessesCreature";
import { preferenceDeLaLigne } from "@/src/core/rules/effetsSimultanes";
import { concentrationDe, etatsDe } from "@/lib/ui/initiative";
import { lireObstacles } from "@/lib/ui/obstaclesPlan";
import ActionsParticipant, { type DetailsParticipant } from "@/components/shell/initiative/ActionsParticipant";
import VoletDeCombat, { type CibleDuVolet, type TourDuVolet } from "./VoletDeCombat";
import { selleDuVolet } from "@/lib/ui/selleDuVolet";
import { estObjetDeSort } from "@/src/core/rules/targeting";
import { cleDeLaLigne } from "@/lib/ui/voletDeCombat";
import ExposerAUneAffliction from "@/components/shell/afflictions/ExposerAUneAffliction";
import SeLibererDeZone from "./SeLibererDeZone";

/** V4-166 : le bouton d'un secours en haut du volet, la forme des gestes de la joueuse (`OffresDeLaJoueuse`). */
const BOUTON_SECOURS = "min-h-9 rounded-full border border-accent px-4 py-1 text-sm text-ink transition-colors hover:bg-panel-raised disabled:opacity-50";

/**
 * V4-158 — le volet de la créature sélectionnée, monté dans la colonne de
 * droite de l'écran de bataille. Il compose `VoletDeCombat` (V4-157) avec ce que
 * l'écran sait déjà : la ligne du combat, son budget de tour (`turn_usage`),
 * les états du ruleset. Un monstre reçoit ses attaques en `children`.
 *
 * Dessous, le panneau « Gestes du MJ » garde tout ce que l'ancienne ligne
 * dépliée offrait et que le volet n'a pas (corrections, état avec source,
 * renommer, relancer l'initiative, retirer, fiche complète) : `gestes` est
 * la ligne d'origine, dépliée. V4-94 y ajoute « Exposer à… » (poison,
 * contagion, peur, grand stress, remède), le même que la page Afflictions.
 */
export default function VoletDeLaSelection({
  worldSlug,
  campaignId,
  combat,
  participant: p,
  participants,
  rang,
  actif,
  etatsDisponibles,
  nomOrigine,
  details,
  vitessePjMetres,
  occupe,
  apresGeste,
  onFinir,
  gestes,
  onOuvrirGestes,
}: {
  worldSlug: string;
  campaignId: string;
  combat: CombatRow;
  participant: CombatParticipantRow;
  participants: CombatParticipantRow[];
  rang: number;
  actif: boolean;
  etatsDisponibles: string[];
  nomOrigine: string | null;
  details: DetailsParticipant | "chargement" | "erreur" | undefined;
  /** La vitesse d'un PJ, connue seulement après l'un de ses pas sur le plan ; sinon 0. */
  vitessePjMetres: number;
  occupe: boolean;
  apresGeste: () => void;
  onFinir: () => void;
  gestes: ReactNode;
  onOuvrirGestes: () => void;
}) {
  const t = useTranslations("bataille.volet");
  const [gestesOuverts, setGestesOuverts] = useState(false);
  const [faitsDAffliction, setFaitsDAffliction] = useState<string[]>([]);
  const enCours = combat.status === "running";
  const estPj = p.source_kind === "entity" && p.entity_id !== null;

  const vitesse =
    estPj || !details || details === "chargement" || details === "erreur" || details.kind !== "monstre" || details.caracteristiques.kind !== "monster"
      ? vitessePjMetres
      : vitesseDeDeplacement(vitessesDe(details.caracteristiques.statBlock.speed));
  // V4-182 : ses vitesses spéciales, pour les pastilles d'allure (connues une fois sa fiche ouverte).
  const vitessesDuMonstre =
    !estPj && details && details !== "chargement" && details !== "erreur" && details.kind === "monstre" && details.caracteristiques.kind === "monster"
      ? (() => {
          const v = vitessesDe(details.caracteristiques.statBlock.speed);
          return { climb: metresDe(v, "climb"), swim: metresDe(v, "swim"), fly: metresDe(v, "fly") };
        })()
      : null;
  const usage = turnUsageOf(p.turn_usage);
  const tour: TourDuVolet | null = enCours
    ? {
        combatId: combat.id,
        participantId: p.id,
        combat: { round: combat.round, turnIndex: combat.turn_index },
        rang,
        budget: usage.budget ?? null,
        vitesseMetres: vitesse,
        reactionDepensee: !reactionAvailable(usage, turnStamp(combat.round, combat.turn_index), rang - 1),
        ...(actif ? { onFinir } : {}),
        initiative: p.initiative,
        caDuCombat: p.ac,
      }
    : null;

  const cible: CibleDuVolet =
    estPj && p.entity_id
      ? { kind: "pj", entityId: p.entity_id, entityName: p.label, ligne: cleDeLaLigne({ pv: p.hp_current, pvTemporaires: p.temp_hp, etats: etatsDe(p) }) }
      : {
          kind: "monstre",
          combatId: combat.id,
          ligne: { id: p.id, label: p.label, identite: nomOrigine ?? "", ca: p.ac ?? 0, hpCurrent: p.hp_current ?? 0, hpMax: p.hp_max ?? 0, tempHp: p.temp_hp, conditions: etatsDe(p), concentration: concentrationDe(p), ordreDesEffets: preferenceDeLaLigne(turnUsageOf(p.turn_usage).once), ...(vitessesDuMonstre ? { vitesses: vitessesDuMonstre } : {}) },
        };

  const allies = participants.filter((x) => x.id !== p.id && x.is_ally === p.is_ally && !estObjetDeSort(x)).map((x) => ({ id: x.id, label: x.label }));

  return (
    <div className="flex min-h-full flex-col gap-2">
      {/* V4-166 : « Se libérer de la Toile », s'éteindre, retendre, ramasser, secouer : en vue, seulement quand la créature le peut (rien sinon). */}
      {enCours && (
        <div className="flex shrink-0 flex-wrap items-center gap-2 empty:hidden">
          <SeLibererDeZone key={p.id} campaignId={campaignId} combatId={combat.id} participantId={p.id} etats={etatsDe(p)} cle={`${combat.round}:${combat.turn_index}:${etatsDe(p).join(",")}`} classeBouton={BOUTON_SECOURS} sonTour={actif} onFait={apresGeste} />
        </div>
      )}
      <div className="min-h-0 flex-1">
        {/* La clé refait le volet à chaque créature : la fiche d'un PJ se recharge pour lui seul. */}
        <VoletDeCombat
          key={p.id}
          worldSlug={worldSlug}
          campaignId={campaignId}
          cible={cible}
          estMj
          etatsDisponibles={etatsDisponibles}
          tour={tour}
          allies={allies}
          apresGeste={apresGeste}
          selle={enCours ? selleDuVolet(participants.map((x) => ({ id: x.id, label: x.label, conditions: x.conditions, hpCurrent: x.hp_current, objetDeSort: estObjetDeSort(x) })), p.id) : null}
        >
          {!estPj && (
            <ActionsParticipant details={details} contexte={{ acteur: p, participants, worldSlug, campaignId, combatId: combat.id, enCours, apresJet: apresGeste, sonTour: actif, obstacles: lireObstacles(combat.obstacles) }} />
          )}
        </VoletDeCombat>
      </div>
      <details
        className="shrink-0 rounded-[14px] border border-edge bg-panel p-2"
        open={gestesOuverts}
        onToggle={(e) => {
          const ouvert = e.currentTarget.open;
          setGestesOuverts(ouvert);
          if (ouvert) onOuvrirGestes();
        }}
      >
        <summary className="cursor-pointer text-xs font-bold uppercase tracking-wide text-ink-muted">{t("gestes")}</summary>
        <p className="py-1 text-xs text-ink-muted">{t("gestesAide")}</p>
        <div className={`max-h-[45vh] overflow-y-auto ${occupe ? "opacity-70" : ""}`}>
          <ul>{gestes}</ul>
          {/* V4-94 (option C) : le même « Exposer à… » que la page Afflictions, pour cette créature seule. */}
          <div className="mt-2">
            <ExposerAUneAffliction
              key={p.id}
              campaignId={campaignId}
              cibles={[estPj && p.entity_id ? p.entity_id : `participant:${p.id}`]}
              onJoue={(faits) => {
                setFaitsDAffliction(faits);
                apresGeste();
              }}
            />
            {faitsDAffliction.length > 0 && (
              <ul className="mt-1 list-disc pl-4 text-xs text-ink">
                {faitsDAffliction.map((f, i) => (
                  <li key={i}>{f}</li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </details>
    </div>
  );
}
