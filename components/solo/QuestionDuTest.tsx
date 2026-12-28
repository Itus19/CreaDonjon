"use client";

import type { RefObject } from "react";
import { useTranslations } from "next-intl";
import type { IntentAction } from "@/src/core/rules/intent";
import type { QuestionDuMoteur } from "@/src/core/rules/testsProbables";

/** Même dessin que les pastilles de l'en-tête de la barre ; sur téléphone, 44 px de haut pour le doigt (charte §4). */
const PASTILLE =
  "relative inline-flex shrink-0 items-center rounded-full border px-2.5 text-xs leading-[18px] transition-colors hover:bg-panel-raised disabled:opacity-50 max-md:min-h-11 max-md:px-3 max-md:text-sm md:before:absolute md:before:inset-x-0 md:before:-inset-y-1 md:before:content-['']";

/**
 * V4-25 (esquisse B) — « Quel test ? » : à la place de l'état de l'IA, dans la
 * dernière rangée de la barre. Chaque pastille joue le tour en un geste ;
 * « Sans jet » le joue tel quel. Sans test à proposer, la première pastille
 * ouvre la liste complète (la correction).
 */
export default function QuestionDuTest({
  question,
  premier,
  occupe,
  onTest,
  onSansJet,
  onListe,
}: {
  question: QuestionDuMoteur;
  /** La première pastille : « Jouer » et Entrée y mènent tant que la question est ouverte. */
  premier: RefObject<HTMLButtonElement | null>;
  occupe: boolean;
  onTest: (test: IntentAction) => void;
  onSansJet: () => void;
  onListe: () => void;
}) {
  const t = useTranslations("solo.questionDuTest");
  return (
    <div role="group" aria-label={t("titre")} title={t("aide")} className="flex min-w-0 flex-1 items-center gap-1.5 max-md:flex-wrap">
      <span className="shrink-0 text-ink-soft max-md:w-full">{t("titre")}</span>
      {question.tests.map((test, i) => (
        <button key={`${test.kind}:${test.id}`} ref={i === 0 ? premier : undefined} type="button" disabled={occupe} onClick={() => onTest(test)} className={`${PASTILLE} border-accent text-accent`}>
          {test.label}
        </button>
      ))}
      {question.tests.length === 0 && (
        <button ref={premier} type="button" disabled={occupe} onClick={onListe} aria-haspopup="dialog" className={`${PASTILLE} border-accent text-accent`}>
          {t("choisir")}
        </button>
      )}
      <button type="button" disabled={occupe} onClick={onSansJet} className={`${PASTILLE} border-edge-strong text-ink`}>
        {t("sansJet")}
      </button>
    </div>
  );
}
