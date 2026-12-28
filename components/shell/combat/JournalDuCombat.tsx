"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { useLocale, useTranslations } from "next-intl";
import type { EntreeJournal, MarqueJournal } from "@/lib/ui/ecranBataille";

/**
 * V4-158 — la liste datée des jets et des effets du combat, dans l'ordre. Au jeu à distance (V4-165), le « Fil » (`FilMele`) la remplace et réutilise
 * ses lignes. À la table elle s'appelle « Journal » et n'a pas de saisie ; avec `saisie`, une place en bas accueille
 * ce que la personne écrit. Elle ne charge rien : les entrées viennent de l'écran.
 */

const MARQUES: Record<MarqueJournal, string> = {
  jet: "border-edge text-ink-muted",
  effet: "border-accent/60 text-accent",
  main: "border-gm text-gm",
};

/** Une ligne du journal : l'heure, la marque, le texte, le total. Le fil du jeu à distance (V4-165) la réutilise. */
export function LigneDuJournal({ entree: e }: { entree: EntreeJournal }) {
  const t = useTranslations("bataille.journal");
  const locale = useLocale();
  const heure = new Date(e.quand).toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit" });
  const libelle: Record<MarqueJournal, string> = { jet: t("marqueJet"), effet: t("marqueEffet"), main: t("marqueMain") };
  return (
    <li className="flex items-baseline gap-2 border-b border-edge/40 px-1 py-1 text-xs last:border-b-0">
      <time dateTime={e.quand} className="shrink-0 font-mech text-ink-muted">
        {heure}
      </time>
      <span className={`shrink-0 rounded-full border px-1.5 text-xs ${MARQUES[e.marque]}`}>{libelle[e.marque]}</span>
      <span className="min-w-0 flex-1 text-ink">{e.texte}</span>
      {typeof e.total === "number" && <b className="shrink-0 font-mech text-ink">{t("total", { n: e.total })}</b>}
    </li>
  );
}

export interface SaisieDuFil {
  placeholder: string;
  /** Rend `true` quand le texte est parti : la zone se vide. */
  onEnvoyer: (texte: string) => Promise<boolean> | boolean;
  desactive?: boolean;
}

export default function JournalDuCombat({ entrees, erreur, saisie }: { entrees: readonly EntreeJournal[]; erreur?: string | null; saisie?: SaisieDuFil }) {
  const t = useTranslations("bataille.journal");
  const liste = useRef<HTMLOListElement>(null);
  const derniere = entrees.at(-1)?.id;

  // V4-166 : la ligne la plus récente est en bas ; sans ce défilement, ce qui vient de se passer restait hors de vue.
  useEffect(() => {
    const ol = liste.current;
    if (ol) ol.scrollTop = ol.scrollHeight;
  }, [derniere]);

  return (
    <div className="flex h-full min-h-0 flex-col gap-2">
      {erreur && (
        <p role="alert" className="text-xs text-danger">
          {erreur}
        </p>
      )}
      <ol ref={liste} className="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto" aria-label={t("saisie")}>
        {entrees.length === 0 && <li className="px-1 py-2 text-xs italic text-ink-muted">{t("vide")}</li>}
        {entrees.map((e) => (
          <LigneDuJournal key={e.id} entree={e} />
        ))}
      </ol>
      {entrees.some((e) => e.marque === "main") && <p className="shrink-0 text-xs text-ink-muted">{t("note")}</p>}
      {saisie && <ChampDeSaisie saisie={saisie} />}
    </div>
  );
}

function ChampDeSaisie({ saisie }: { saisie: SaisieDuFil }) {
  const t = useTranslations("bataille.journal");
  const [texte, setTexte] = useState("");
  async function envoyer(e: FormEvent) {
    e.preventDefault();
    const propre = texte.trim();
    if (propre === "") return;
    if (await saisie.onEnvoyer(propre)) setTexte("");
  }
  return (
    <form onSubmit={(e) => void envoyer(e)} className="flex shrink-0 gap-2">
      <input
        value={texte}
        onChange={(e) => setTexte(e.target.value)}
        placeholder={saisie.placeholder}
        aria-label={t("saisie")}
        disabled={saisie.desactive}
        className="min-w-0 flex-1 rounded-md border border-edge bg-transparent px-2 py-1 text-sm text-ink outline-none focus:border-accent"
      />
    </form>
  );
}
