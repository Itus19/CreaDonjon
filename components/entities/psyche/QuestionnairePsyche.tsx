"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { CentresInteret } from "@/components/entities/psyche/CentresInteret";
import IntimiteQuestions from "@/components/entities/psyche/IntimiteQuestions";
import { intimacyFromAnswers, withDesire, type IntimacyQuestion } from "@/src/core/psyche/intimacyQuestionnaire";
import { EMPTY_ORIENTATION, type Orientation } from "@/src/core/psyche/orientation";
import { INTEREST_KEYS, INTEREST_LABELS_FR, type InterestKey } from "@/src/core/psyche/interests";
import { PERSONALITY_POLE_KEYS, WORLDVIEW_POLE_KEYS } from "@/src/core/psyche/keys";
import {
  ASPIRATION_QUESTIONS,
  interestsFromAnswers,
  MAX_DISGUSTS,
  MAX_PASSIONS,
  polesFromAnswers,
  priorityFromResult,
  DISPLAY_ORDER,
  type Dilemma,
  type DilemmaAnswer,
} from "@/src/core/psyche/questionnaire";
import type { PersonalityIntimacy } from "@/src/core/schemas/blocks/personality";
import { PERSONALITY_POLES_FR, WORLDVIEW_POLES_FR } from "@/src/i18n/fr";
import type { SuiteQuestionnaire } from "@/lib/questionnaire/suite";
import { polesMarques } from "@/lib/ui/synthesePsyche";
import { appliquerQuestionnaireAction } from "@/app/m/[worldSlug]/questionnaire/[entityId]/actions";

type Etape = { kind: "dilemme"; index: number } | { kind: "aspirations" } | { kind: "interets" } | { kind: "intimite" } | { kind: "apercu" };

const BOUTON = "rounded-full bg-accent px-4 py-2 text-sm font-medium text-accent-ink transition-colors hover:bg-accent-hover disabled:opacity-50";
const BOUTON_DISCRET = "rounded-full border border-edge px-4 py-2 text-sm text-ink transition-colors hover:bg-panel-raised";
const CHOIX = "rounded-lg border border-edge px-3 py-2 text-left text-sm text-ink transition-colors hover:border-accent hover:bg-accent/10";
const PASTILLE = "rounded-full border px-2.5 py-0.5 text-xs transition-colors";
const PASTILLE_ON = "border-accent bg-accent/10 text-accent";
const PASTILLE_OFF = "border-edge text-ink-muted hover:bg-panel-raised hover:text-ink";

/**
 * V3.2-36 — Le questionnaire de psyché à la Ultima IV : dix dilemmes, un à
 * la fois, puis les aspirations (une par horizon, propositions ou texte
 * libre), les centres d'intérêt (passions et dégoûts), l'intimité
 * facultative, et un aperçu avant d'écraser la fiche ; « Appliquer » mène à
 * la synthèse (V3.2-134). « Passer le questionnaire » reste en haut, à toute
 * étape (V3.2-133). Le calcul est celui du
 * noyau (`questionnaire.ts`) ; le serveur valide et écrit.
 */
export default function QuestionnairePsyche({
  worldSlug,
  entityId,
  entityName,
  dilemmas,
  questionsIntimes,
  sexualite,
  suite,
  passerHref,
}: {
  worldSlug: string;
  entityId: string;
  entityName: string;
  dilemmas: Dilemma[];
  /** V3.2-135 : les dilemmes d'intimité tirés pour ce passage (désir compris si la sexualité a lieu d'être). */
  questionsIntimes: IntimacyQuestion[];
  /** La sexualité peut-elle être proposée (romances, scènes intimes, âge) ? */
  sexualite: boolean;
  suite: SuiteQuestionnaire;
  passerHref: string;
}) {
  const t = useTranslations("fiche.psyche.questionnaire");
  const [etape, setEtape] = useState<Etape>({ kind: "dilemme", index: 0 });
  const [reponses, setReponses] = useState<Record<string, DilemmaAnswer>>({});
  const [aspirations, setAspirations] = useState<Record<string, string>>({});
  const [passions, setPassions] = useState<InterestKey[]>([]);
  const [degouts, setDegouts] = useState<InterestKey[]>([]);
  const [intimiteFaite, setIntimiteFaite] = useState(false);
  const [situation, setSituation] = useState<PersonalityIntimacy["situation"]>(null);
  const [orientation, setOrientation] = useState<Orientation>(EMPTY_ORIENTATION);
  const [reponsesIntimes, setReponsesIntimes] = useState<Record<string, 0 | 1 | 2>>({});
  const [manque, setManque] = useState<number | null>(null);
  const [envoi, setEnvoi] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);

  const exclure: InterestKey[] = sexualite ? [] : ["sexuality"];
  const listeInterets = INTEREST_KEYS.filter((k) => !exclure.includes(k));
  const poles = useMemo(() => polesFromAnswers(dilemmas, reponses), [dilemmas, reponses]);
  const penchants = intimacyFromAnswers(questionsIntimes, reponsesIntimes, sexualite ? manque : null);
  // V3.2-135 : le désir répondu remplace l'intérêt « sexualité » choisi plus tôt.
  const interets = withDesire(interestsFromAnswers(passions, degouts, exclure), intimiteFaite ? penchants.desire : null);
  const intimite: PersonalityIntimacy | null = intimiteFaite ? { orientation, situation, modesty: penchants.modesty ?? 0, commitment: penchants.commitment ?? 0, nudity_self: penchants.nudity_self ?? 0, nudity_seen: penchants.nudity_seen ?? 0 } : null;

  function repondre(index: number, choix: DilemmaAnswer) {
    setReponses((r) => ({ ...r, [dilemmas[index].id]: choix }));
    setEtape(index + 1 < dilemmas.length ? { kind: "dilemme", index: index + 1 } : { kind: "aspirations" });
  }

  function basculer(liste: InterestKey[], setListe: (l: InterestKey[]) => void, key: InterestKey, max: number) {
    if (liste.includes(key)) setListe(liste.filter((k) => k !== key));
    else if (liste.length < max) setListe([...liste, key]);
  }

  function sauterIntimite() {
    setIntimiteFaite(false);
    setEtape({ kind: "apercu" });
  }

  async function appliquer() {
    setEnvoi(true);
    setErreur(null);
    const res = await appliquerQuestionnaireAction(worldSlug, entityId, suite, {
      personality: poles.personality,
      worldview: poles.worldview,
      priority: priorityFromResult(poles.personality),
      aspirations: ASPIRATION_QUESTIONS.flatMap((q) => (aspirations[q.horizon]?.trim() ? [{ horizon: q.horizon, text: aspirations[q.horizon].trim() }] : [])),
      interests: interets,
      intimacy: intimite,
    });
    // Une redirection ne rend rien : seul un refus revient ici.
    if (res?.error) {
      setErreur(res.error);
      setEnvoi(false);
    }
  }

  const progression = etape.kind === "dilemme" ? t("progression", { n: etape.index + 1, total: dilemmas.length }) : null;

  return (
    <section className="flex flex-col gap-4 rounded-lg border border-edge bg-panel p-6">
      <div className="flex items-start gap-3">
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <h1 className="text-base font-semibold text-ink">{t("titre", { nom: entityName })}</h1>
          <p className="text-sm text-ink-soft">{t("intro")}</p>
          {progression && <p className="text-xs text-ink-muted">{progression}</p>}
        </div>
        {/* V3.2-133 : toujours passable, à toute étape, sans rien écrire. */}
        <Link href={passerHref} className={`shrink-0 ${BOUTON_DISCRET}`}>
          {t("passer")}
        </Link>
      </div>

      {etape.kind === "dilemme" && (
        <div className="flex flex-col gap-3">
          <p className="text-sm text-ink">{dilemmas[etape.index].text}</p>
          {/* V3.2-136 : le compromis s'affiche entre les deux valeurs opposées. */}
          {DISPLAY_ORDER.map((i) => (
            <button key={i} type="button" onClick={() => repondre(etape.index, i)} className={CHOIX}>
              {dilemmas[etape.index].choices[i].text}
            </button>
          ))}
          {etape.index > 0 && (
            <button type="button" onClick={() => setEtape({ kind: "dilemme", index: etape.index - 1 })} className="self-start text-xs text-accent hover:underline">
              {t("precedent")}
            </button>
          )}
        </div>
      )}

      {etape.kind === "aspirations" && (
        <div className="flex flex-col gap-4">
          {ASPIRATION_QUESTIONS.map((q) => (
            <div key={q.horizon} className="flex flex-col gap-1.5">
              <span className="text-sm font-medium text-ink">{q.text}</span>
              <div className="flex flex-wrap gap-1">
                {q.options.map((o) => (
                  <button key={o} type="button" aria-pressed={aspirations[q.horizon] === o} onClick={() => setAspirations((a) => ({ ...a, [q.horizon]: o }))} className={`${PASTILLE} ${aspirations[q.horizon] === o ? PASTILLE_ON : PASTILLE_OFF}`}>
                    {o}
                  </button>
                ))}
              </div>
              <input
                value={aspirations[q.horizon] ?? ""}
                onChange={(e) => setAspirations((a) => ({ ...a, [q.horizon]: e.target.value }))}
                placeholder={t("aspirationLibre")}
                aria-label={q.text}
                maxLength={200}
                className="rounded-md border border-edge bg-transparent px-2 py-1.5 text-sm text-ink outline-none focus:border-accent"
              />
            </div>
          ))}
          <div className="flex gap-2">
            <button type="button" onClick={() => setEtape({ kind: "interets" })} className={BOUTON}>
              {t("suivant")}
            </button>
          </div>
        </div>
      )}

      {etape.kind === "interets" && (
        <div className="flex flex-col gap-4">
          {(
            [
              { titre: t("passions", { max: MAX_PASSIONS }), liste: passions, setListe: setPassions, max: MAX_PASSIONS },
              { titre: t("degouts", { max: MAX_DISGUSTS }), liste: degouts, setListe: setDegouts, max: MAX_DISGUSTS },
            ] as const
          ).map(({ titre, liste, setListe, max }) => (
            <div key={titre} role="group" aria-label={titre} className="flex flex-col gap-1.5">
              <span className="text-sm font-medium text-ink">{titre}</span>
              <div className="flex flex-wrap gap-1">
                {listeInterets.map((k) => (
                  <button key={k} type="button" aria-pressed={liste.includes(k)} onClick={() => basculer(liste, setListe, k, max)} className={`${PASTILLE} ${liste.includes(k) ? PASTILLE_ON : PASTILLE_OFF}`}>
                    {INTEREST_LABELS_FR[k]}
                  </button>
                ))}
              </div>
            </div>
          ))}
          <div className="flex gap-2">
            <button type="button" onClick={() => setEtape({ kind: "intimite" })} className={BOUTON}>
              {t("suivant")}
            </button>
          </div>
        </div>
      )}

      {etape.kind === "intimite" && (
        <div className="flex flex-col gap-3">
          {/* La partie intime se passe seule, en haut : le reste du questionnaire est gardé. */}
          <div className="flex flex-wrap items-center gap-3">
            <p className="min-w-0 flex-1 text-sm text-ink-soft">{t("intimiteIntro")}</p>
            <button type="button" onClick={sauterIntimite} className={`shrink-0 ${BOUTON_DISCRET}`}>
              {t("sauterIntimite")}
            </button>
          </div>
          <IntimiteQuestions
            situation={situation}
            onSituation={setSituation}
            orientation={orientation}
            onOrientation={setOrientation}
            questions={questionsIntimes}
            reponses={reponsesIntimes}
            onRepondre={(id, choix) => setReponsesIntimes((r) => ({ ...r, [id]: choix }))}
            echelle={sexualite}
            manque={manque}
            onManque={setManque}
          />
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => {
                setIntimiteFaite(true);
                setEtape({ kind: "apercu" });
              }}
              className={BOUTON}
            >
              {t("suivant")}
            </button>
            <button type="button" onClick={sauterIntimite} className={BOUTON_DISCRET}>
              {t("sauterIntimite")}
            </button>
          </div>
        </div>
      )}

      {etape.kind === "apercu" && (
        <div className="flex flex-col gap-3">
          <p className="text-sm text-ink-soft">{t("apercuIntro")}</p>
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
            <dt className="text-xs font-semibold uppercase tracking-wide text-ink-muted">{t("temperament")}</dt>
            <dd className="text-ink">{polesMarques(PERSONALITY_POLE_KEYS, PERSONALITY_POLES_FR, poles.personality).join(", ") || t("rienDeMarque")}</dd>
            <dt className="text-xs font-semibold uppercase tracking-wide text-ink-muted">{t("convictions")}</dt>
            <dd className="text-ink">{polesMarques(WORLDVIEW_POLE_KEYS, WORLDVIEW_POLES_FR, poles.worldview).join(", ") || t("rienDeMarque")}</dd>
            <dt className="text-xs font-semibold uppercase tracking-wide text-ink-muted">{t("aspirations")}</dt>
            <dd className="text-ink">
              {ASPIRATION_QUESTIONS.map((q) => aspirations[q.horizon]?.trim())
                .filter(Boolean)
                .join(" · ") || t("rienDeMarque")}
            </dd>
          </dl>
          <CentresInteret entries={interets} />
          <p className="text-xs text-ink-muted">{t("ecrase")}</p>
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" onClick={appliquer} disabled={envoi} className={BOUTON}>
              {t("appliquer")}
            </button>
            <button type="button" onClick={() => setEtape({ kind: "dilemme", index: 0 })} disabled={envoi} className={BOUTON_DISCRET}>
              {t("recommencer")}
            </button>
            {envoi && <span className="text-xs text-ink-muted">{t("attente")}</span>}
          </div>
        </div>
      )}

      {erreur && <p className="text-sm text-danger">{erreur}</p>}
    </section>
  );
}
