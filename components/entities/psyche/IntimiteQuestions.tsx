"use client";

import { useTranslations } from "next-intl";
import { AttiranceChamps } from "@/components/entities/psyche/CentresInteret";
import { DESIRE_SCALE, type IntimacyQuestion } from "@/src/core/psyche/intimacyQuestionnaire";
import { RELATIONAL_STYLES, type Orientation } from "@/src/core/psyche/orientation";
import { INTIMACY_SITUATIONS, type PersonalityIntimacy } from "@/src/core/schemas/blocks/personality";

const PASTILLE = "rounded-full border px-2.5 py-0.5 text-xs transition-colors";
const PASTILLE_ON = "border-accent bg-accent/10 text-accent";
const PASTILLE_OFF = "border-edge text-ink-muted hover:bg-panel-raised hover:text-ink";
const QUESTION = "text-sm font-medium text-ink";

/**
 * V3.2-135 — la partie Intimité du questionnaire : d'abord des questions
 * directes (situation, attirance, sentiments, façon de vivre le couple), puis
 * les petits dilemmes de pudeur, d'engagement et, quand la sexualité a lieu
 * d'être, de désir (`intimacyQuestionnaire.ts`), trois réponses chacun ; pour
 * finir, le manque de tendresse et de sexualité sur une échelle de 1 à 10.
 * Composant contrôlé : l'état vit dans `QuestionnairePsyche`.
 */
export default function IntimiteQuestions({
  situation,
  onSituation,
  orientation,
  onOrientation,
  questions,
  reponses,
  onRepondre,
  echelle,
  manque,
  onManque,
}: {
  situation: PersonalityIntimacy["situation"];
  onSituation: (s: PersonalityIntimacy["situation"]) => void;
  orientation: Orientation;
  onOrientation: (o: Orientation) => void;
  questions: IntimacyQuestion[];
  reponses: Record<string, 0 | 1 | 2>;
  onRepondre: (id: string, choix: 0 | 1 | 2) => void;
  /** L'échelle du désir, posée seulement quand la sexualité a lieu d'être. */
  echelle: boolean;
  manque: number | null;
  onManque: (n: number) => void;
}) {
  const t = useTranslations("fiche.psyche.questionnaire.intime");
  const ti = useTranslations("fiche.psyche.intimite");
  const to = useTranslations("fiche.psyche.intimite.orientation");
  const style = orientation.relational.style;

  return (
    <div className="flex flex-col gap-4">
      <div role="group" aria-label={t("situation")} className="flex flex-col gap-1.5">
        <span className={QUESTION}>{t("situation")}</span>
        <div className="flex flex-wrap gap-1">
          {[null, ...INTIMACY_SITUATIONS].map((s) => (
            <button key={s ?? "aucune"} type="button" aria-pressed={situation === s} onClick={() => onSituation(s)} className={`${PASTILLE} ${situation === s ? PASTILLE_ON : PASTILLE_OFF}`}>
              {s ? ti(`situations.${s}`) : ti("situationInconnue")}
            </button>
          ))}
        </div>
      </div>

      <div className="flex flex-col gap-1.5">
        <span className={QUESTION}>{t("attirance")}</span>
        <AttiranceChamps label={to("sexuelle")} value={orientation.sexual} onChange={(sexual) => onOrientation({ ...orientation, sexual })} />
      </div>
      <div className="flex flex-col gap-1.5">
        <span className={QUESTION}>{t("sentiments")}</span>
        <AttiranceChamps label={to("romantique")} value={orientation.romantic} onChange={(romantic) => onOrientation({ ...orientation, romantic })} />
      </div>
      <div role="group" aria-label={t("couple")} className="flex flex-col gap-1.5">
        <span className={QUESTION}>{t("couple")}</span>
        <div className="flex flex-wrap gap-1">
          {[null, ...RELATIONAL_STYLES].map((st) => (
            <button
              key={st ?? "aucun"}
              type="button"
              aria-pressed={style === st}
              onClick={() => onOrientation({ ...orientation, relational: { ...orientation.relational, style: st } })}
              className={`${PASTILLE} ${style === st ? PASTILLE_ON : PASTILLE_OFF}`}
            >
              {st ? to(`styles.${st}`) : to("nonPrecisee")}
            </button>
          ))}
        </div>
      </div>

      {questions.map((q) => (
        <div key={q.id} role="group" aria-label={q.text} className="flex flex-col gap-1.5">
          <span className={QUESTION}>{q.text}</span>
          <div className="flex flex-col gap-1">
            {q.choices.map((c, i) => {
              const on = reponses[q.id] === i;
              return (
                <button key={i} type="button" aria-pressed={on} onClick={() => onRepondre(q.id, i as 0 | 1 | 2)} className={`rounded-lg border px-3 py-1.5 text-left text-sm transition-colors ${on ? "border-accent bg-accent/10 text-ink" : "border-edge text-ink-soft hover:border-accent hover:text-ink"}`}>
                  {c.text}
                </button>
              );
            })}
          </div>
        </div>
      ))}

      {echelle && (
        <div role="group" aria-label={DESIRE_SCALE.text} className="flex flex-col gap-1.5">
          <span className={QUESTION}>{DESIRE_SCALE.text}</span>
          <div className="flex flex-wrap gap-1">
            {Array.from({ length: DESIRE_SCALE.max - DESIRE_SCALE.min + 1 }, (_, i) => DESIRE_SCALE.min + i).map((n) => (
              <button key={n} type="button" aria-pressed={manque === n} onClick={() => onManque(n)} className={`w-8 ${PASTILLE} ${manque === n ? PASTILLE_ON : PASTILLE_OFF}`}>
                {n}
              </button>
            ))}
          </div>
          <div className="flex justify-between text-xs text-ink-muted" style={{ maxWidth: "22rem" }}>
            <span>{t("echelleBas")}</span>
            <span>{t("echelleHaut")}</span>
          </div>
        </div>
      )}
    </div>
  );
}
