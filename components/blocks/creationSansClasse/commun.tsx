import type { ReactNode } from "react";

/** Les formes partagées de l'écran de création sans classe (V5-26). */
export const CHAMP = "w-full rounded-md border border-edge bg-transparent px-2 py-1.5 text-sm text-ink outline-none";
export const ETIQUETTE = "text-xs uppercase tracking-wide text-ink-muted";
export const BOUTON = "rounded-full border border-edge px-3 py-1 text-xs text-ink transition-colors hover:border-accent hover:text-accent disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:border-edge disabled:hover:text-ink";

export function Section({ titre, children }: { titre: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3 rounded-lg border border-edge bg-panel p-4">
      <h2 className="font-display text-lg font-bold text-ink">{titre}</h2>
      {children}
    </section>
  );
}

export function Champ({ titre, children }: { titre: string; children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <span className={ETIQUETTE}>{titre}</span>
      {children}
    </div>
  );
}
