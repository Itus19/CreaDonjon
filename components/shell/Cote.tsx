"use client";

import { createContext, useContext, useSyncExternalStore, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import type { Cote } from "@/lib/poste/cote";

/**
 * V5-72 (ADR 0238) — de quel côté se trouve cette page : la table en ligne, ou
 * la base de cette machine. `null` partout où il n'y a qu'un côté (le portail,
 * ou une app dont la base n'est pas ouverte) : rien ne s'affiche.
 */
export type CoteAffiche = { readonly cote: Cote; /** L'adresse de l'autre côté. */ readonly porte: string };

const Contexte = createContext<CoteAffiche | null>(null);

export function FournisseurCote({ valeur, children }: { valeur: CoteAffiche | null; children: ReactNode }) {
  return <Contexte.Provider value={valeur}>{children}</Contexte.Provider>;
}

export const useCote = () => useContext(Contexte);
/** Cette page lit la base de la machine. */
export const useSurLaMachine = () => useCote()?.cote === "machine";

function abonner(rappel: () => void) {
  window.addEventListener("online", rappel);
  window.addEventListener("offline", rappel);
  return () => {
    window.removeEventListener("online", rappel);
    window.removeEventListener("offline", rappel);
  };
}
export const useEnLigne = () => useSyncExternalStore(abonner, () => navigator.onLine, () => true);

/** La même chose en une ligne, là où le rail n'existe pas (fenêtre étroite). */
export function BandeDuCote() {
  const t = useTranslations("cote");
  const ici = useCote();
  const enLigne = useEnLigne();
  if (!ici) return null;
  const versLaTable = ici.cote === "machine";
  return (
    <p className="mb-3 flex items-center justify-between gap-3 text-xs text-ink-muted md:hidden">
      <span>{t(ici.cote)}</span>
      {versLaTable && !enLigne ? <span>{t("horsLigne")}</span> : <a href={ici.porte} className="text-accent hover:text-accent-hover">{t(versLaTable ? "versTable" : "versMachine")}</a>}
    </p>
  );
}

/** À la place d'un écran qui n'a de sens qu'en ligne (partager, inviter). */
export function SeFaitEnLigne({ children }: { children: ReactNode }) {
  const t = useTranslations("cote");
  return useSurLaMachine() ? <p className="text-sm text-ink-muted">{t("seFaitEnLigne")}</p> : children;
}
