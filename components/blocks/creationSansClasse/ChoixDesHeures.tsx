"use client";

import { useTranslations } from "next-intl";
import Dropdown from "@/components/shared/Dropdown";
import type { JeuDeNaissance } from "@/src/core/rules/naitre";
import { repartitionConseillee } from "@/src/core/rules/naissanceChoisie";
import { familleFr, heuresFr } from "@/src/i18n/pratiqueFr";
import { BOUTON, Champ } from "./commun";

/** L'apprentissage de la jeunesse, puis les heures libres, compétence par compétence. */
export default function ChoixDesHeures({
  jeu,
  temps,
  jeunesse,
  libres,
  aPlacer,
  niveaux,
  onJeunesse,
  onLibres,
}: {
  jeu: JeuDeNaissance;
  temps: { total: number; enfance: number; jeunesse: number };
  jeunesse: string | null;
  libres: Record<string, number>;
  /** Tout ce qui se répartit librement, placé ou non. */
  aPlacer: number;
  /** Les niveaux de départ, quand la naissance se tient. */
  niveaux: Readonly<Record<string, number>> | null;
  onJeunesse: (cle: string | null) => void;
  onLibres: (l: Record<string, number>) => void;
}) {
  const t = useTranslations("naissance");
  const options = (l: typeof jeu.competences) =>
    l.map((c) => ({ value: c.key, label: c.name, groupe: familleFr(c.family) })).sort((a, b) => a.groupe.localeCompare(b.groupe, "fr") || a.label.localeCompare(b.label, "fr"));
  const place = Object.values(libres).reduce((s, h) => s + h, 0);
  const choisies = Object.keys(libres).flatMap((k) => jeu.competences.find((c) => c.key === k) ?? []);
  const detail = { total: heuresFr(temps.total), enfance: heuresFr(temps.enfance), libres: heuresFr(aPlacer) };

  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-ink-soft">{jeunesse === null ? t("partageSans", detail) : t("partage", { ...detail, jeunesse: heuresFr(temps.jeunesse) })}</p>
      <Champ titre={t("apprentissage")}>
        <Dropdown
          size="md"
          className="w-full max-w-80"
          aria-label={t("apprentissage")}
          value={jeunesse ?? ""}
          options={[{ value: "", label: t("sansApprentissage") }, ...options(jeu.competences.filter((c) => !c.core))]}
          onChange={(v) => onJeunesse(v || null)}
        />
      </Champ>
      {choisies.map((c) => {
        const h = libres[c.key] ?? 0;
        const max = Math.max(h, h + aPlacer - place);
        const poser = (v: number) => onLibres({ ...libres, [c.key]: Math.max(0, Math.min(max, Math.round(v) || 0)) });
        return (
          <div key={c.key} className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
            <span className="w-36 truncate text-ink">{c.name}</span>
            <input type="range" min={0} max={max} step={1} value={h} aria-label={t("heuresDe", { nom: c.name })} onChange={(e) => poser(Number(e.target.value))} className="min-w-24 flex-1 accent-[var(--accent)]" />
            <input type="number" min={0} max={max} value={h} aria-label={t("heuresDe", { nom: c.name })} onChange={(e) => poser(Number(e.target.value))} className="w-24 rounded-md border border-edge bg-transparent px-2 py-1 text-right text-sm text-ink outline-none" />
            <span className="w-20 text-xs text-ink-muted">{niveaux ? t("niveau", { n: niveaux[c.key] ?? 0 }) : ""}</span>
            <button
              type="button"
              className={BOUTON}
              aria-label={t("enlever", { nom: c.name })}
              onClick={() => onLibres(Object.fromEntries(Object.entries(libres).filter(([k]) => k !== c.key)))}
            >
              {t("retirer")}
            </button>
          </div>
        );
      })}
      <div className="flex flex-wrap items-center gap-2">
        <Dropdown aria-label={t("ajouter")} value="" options={[{ value: "", label: t("ajouter") }, ...options(jeu.competences.filter((c) => !(c.key in libres)))]} onChange={(v) => v && onLibres({ ...libres, [v]: 0 })} />
        <button type="button" className={BOUTON} onClick={() => onLibres(repartitionConseillee(jeu, aPlacer, jeunesse))}>
          {t("repartir")}
        </button>
        {place > 0 && (
          <button type="button" className={BOUTON} onClick={() => onLibres({})}>
            {t("vider")}
          </button>
        )}
      </div>
    </div>
  );
}
