"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { BoutonPetit } from "@/components/rules/briques/ContexteBriques";
import { AU_FOND, PROFONDEUR_DU_MJ_MAX, type AuFond, type DungeonBlockData } from "@/src/core/schemas/blocks/dungeon";

const CHAMP = "rounded-md border border-edge bg-transparent px-2 py-1.5 text-sm text-ink outline-none";

/** Un numéro de niveau, ou rien : une saisie hors bornes est ignorée. */
function niveau(valeur: string): number | null {
  const n = Number(valeur);
  return Number.isInteger(n) && n >= 1 && n <= PROFONDEUR_DU_MJ_MAX ? n : null;
}

/**
 * V4-359 — le bloc « Donjon » d'un lieu, réservé au MJ : sa profondeur, ce que
 * garde son dernier niveau, et l'énigme d'une porte avec ses réponses. Tout
 * champ laissé vide reste à l'histoire du lieu.
 */
export default function DungeonBlockEditor({ data, onChange }: { data: DungeonBlockData; onChange: (d: DungeonBlockData) => void }) {
  const t = useTranslations("fiche.donjon");
  const [ajout, setAjout] = useState<{ level: string; question: string; answers: string } | null>(null);
  const libre = Array.from({ length: PROFONDEUR_DU_MJ_MAX }, (_, k) => k + 1).find((n) => !data.doors.some((d) => d.level === n));
  const answers = [...new Set((ajout?.answers ?? "").split(",").map((r) => r.trim()).filter(Boolean))].slice(0, 6);
  const level = ajout ? niveau(ajout.level) : null;
  const pris = level !== null && data.doors.some((d) => d.level === level);
  const pret = ajout !== null && level !== null && !pris && ajout.question.trim() !== "" && answers.length > 0;

  return (
    <div className="flex flex-col gap-3" data-testid="bloc-donjon">
      <p className="text-xs text-ink-muted">{t("aide")}</p>
      <div className="flex flex-wrap gap-3">
        <label className="flex flex-col gap-1">
          <span className="text-xs text-ink-muted">{t("profondeur")}</span>
          <input type="number" min={1} max={PROFONDEUR_DU_MJ_MAX} value={data.depth ?? ""} placeholder={t("auto")} onChange={(e) => onChange({ ...data, depth: niveau(e.target.value) })} className={`${CHAMP} w-32 tabular-nums`} />
        </label>
        <label className="flex min-w-48 flex-1 flex-col gap-1">
          <span className="text-xs text-ink-muted">{t("fond")}</span>
          <select value={data.bottom ?? ""} onChange={(e) => onChange({ ...data, bottom: (e.target.value || null) as AuFond | null })} className={CHAMP}>
            <option value="">{t("auto")}</option>
            {AU_FOND.map((f) => (
              <option key={f} value={f}>
                {t(`fonds.${f}`)}
              </option>
            ))}
          </select>
        </label>
      </div>

      {[...data.doors]
        .sort((a, b) => a.level - b.level)
        .map((d) => (
          <div key={d.level} className="flex items-start justify-between gap-2 rounded-md border border-edge p-2 text-sm">
            <span className="min-w-0">
              <span className="text-xs text-ink-muted">{t("niveau", { n: d.level })}</span>
              <span className="block text-ink">{d.question}</span>
              <span className="block text-xs text-ink-soft">{t("reponses", { liste: d.answers.join(", ") })}</span>
            </span>
            <BoutonPetit danger onClick={() => onChange({ ...data, doors: data.doors.filter((x) => x.level !== d.level) })}>
              {t("retirer")}
            </BoutonPetit>
          </div>
        ))}

      {ajout ? (
        <div className="flex flex-col gap-2 rounded-md border border-accent/50 p-2">
          <div className="flex flex-wrap gap-2">
            <label className="flex flex-col gap-1">
              <span className="text-xs text-ink-muted">{t("duNiveau")}</span>
              <input type="number" min={1} max={PROFONDEUR_DU_MJ_MAX} value={ajout.level} onChange={(e) => setAjout({ ...ajout, level: e.target.value })} className={`${CHAMP} w-20 tabular-nums`} />
            </label>
            <label className="flex min-w-48 flex-1 flex-col gap-1">
              <span className="text-xs text-ink-muted">{t("question")}</span>
              <input value={ajout.question} maxLength={300} onChange={(e) => setAjout({ ...ajout, question: e.target.value })} className={CHAMP} />
            </label>
          </div>
          <label className="flex flex-col gap-1">
            <span className="text-xs text-ink-muted">{t("lesReponses")}</span>
            <input value={ajout.answers} maxLength={400} onChange={(e) => setAjout({ ...ajout, answers: e.target.value })} className={CHAMP} />
          </label>
          {pris && <p className="text-xs text-danger">{t("dejaPris")}</p>}
          <div className="flex gap-2">
            <BoutonPetit
              disabled={!pret}
              onClick={() => {
                if (!pret || level === null) return;
                onChange({ ...data, doors: [...data.doors, { level, question: ajout.question.trim(), answers: answers.map((r) => r.slice(0, 80)) }] });
                setAjout(null);
              }}
            >
              {t("poser")}
            </BoutonPetit>
            <BoutonPetit onClick={() => setAjout(null)}>{t("annuler")}</BoutonPetit>
          </div>
        </div>
      ) : (
        libre !== undefined && (
          <div>
            <BoutonPetit onClick={() => setAjout({ level: String(libre), question: "", answers: "" })}>{t("ajouter")}</BoutonPetit>
          </div>
        )
      )}
    </div>
  );
}
