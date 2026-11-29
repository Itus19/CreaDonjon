"use client";

import { useTranslations } from "next-intl";
import type { ParagrapheDescription } from "@/src/core/entities/descriptionPersonnage";

/** La difficulté proposée quand on dissimule un paragraphe : celle d'un signe bien caché sans être introuvable. */
const DD_PAR_DEFAUT = 15;

/**
 * V3.2-104 — Étape « Description » de l'assistant, juste après Identité : la
 * personne qui joue écrit l'apparence de son personnage. Chaque paragraphe
 * devient un paragraphe du bloc Texte de la fiche (`descriptionEnBlocTexte`),
 * et peut se marquer « Dissimulé » avec sa difficulté, comme dans l'éditeur
 * de texte (V3.2-81) : un tatouage sous un bandage, que les PNJ ne voient pas.
 * Obligatoire en solo (une phrase suffit) : c'est là que l'IA lit à quoi
 * ressemble le personnage qu'elle raconte.
 */
export default function DescriptionStep({
  paragraphes,
  onChange,
  obligatoire,
}: {
  paragraphes: ParagrapheDescription[];
  onChange: (paragraphes: ParagrapheDescription[]) => void;
  obligatoire: boolean;
}) {
  const t = useTranslations("creation.descr");
  const lignes = paragraphes.length > 0 ? paragraphes : [{ text: "", concealedDc: null }];

  function modifier(index: number, champ: Partial<ParagrapheDescription>) {
    onChange(lignes.map((p, i) => (i === index ? { ...p, ...champ } : p)));
  }

  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-ink-muted">{obligatoire ? t("introObligatoire") : t("intro")}</p>
      {lignes.map((p, i) => (
        <div key={i} className="flex flex-col gap-1.5">
          <label className="flex flex-col gap-1 text-xs uppercase tracking-wide text-ink-muted">
            {i === 0 ? t("premier") : t("suivant", { n: i + 1 })}
            <textarea
              value={p.text}
              onChange={(e) => modifier(i, { text: e.target.value })}
              rows={i === 0 ? 4 : 3}
              maxLength={2000}
              placeholder={i === 0 ? t("pistes") : t("pistesSuivant")}
              className="w-full rounded-md border border-edge bg-transparent px-2 py-1.5 text-sm normal-case tracking-normal text-ink outline-none placeholder:text-ink-muted"
            />
          </label>
          <div className="flex flex-wrap items-center gap-3 text-xs text-ink-muted">
            <label className="flex items-center gap-1.5">
              <input type="checkbox" checked={p.concealedDc !== null} onChange={(e) => modifier(i, { concealedDc: e.target.checked ? DD_PAR_DEFAUT : null })} />
              {t("dissimule")}
            </label>
            {p.concealedDc !== null && (
              <label className="flex items-center gap-1.5">
                {t("dd")}
                <input
                  type="number"
                  min={5}
                  max={30}
                  value={p.concealedDc}
                  onChange={(e) => modifier(i, { concealedDc: Math.min(30, Math.max(5, Number(e.target.value) || DD_PAR_DEFAUT)) })}
                  className="w-14 rounded-md border border-edge bg-transparent px-1.5 py-0.5 text-sm text-ink outline-none"
                />
              </label>
            )}
            {p.concealedDc !== null && <span>{t("dissimuleNote")}</span>}
            {lignes.length > 1 && (
              <button type="button" onClick={() => onChange(lignes.filter((_, j) => j !== i))} className="ml-auto rounded-full px-2 py-0.5 hover:bg-panel-raised hover:text-ink">
                {t("retirer")}
              </button>
            )}
          </div>
        </div>
      ))}
      {lignes.length < 12 && (
        <button
          type="button"
          onClick={() => onChange([...lignes, { text: "", concealedDc: null }])}
          className="w-fit rounded-full border border-edge px-3 py-1 text-xs text-ink transition-colors hover:bg-panel-raised"
        >
          {t("ajouter")}
        </button>
      )}
    </div>
  );
}
