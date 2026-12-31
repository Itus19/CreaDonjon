/**
 * V5-12 (esquisse A, specs/generation-du-monde.md §12.7) — le fil d'Ariane de
 * l'onglet Carte : des noms de lieux, pas des noms de paliers. Toucher un cran
 * remonte ; le dernier dit ce qu'on regarde. Sur un écran étroit, il se replie
 * par la gauche (« … › Paignter »).
 */
export default function FilDesPaliers({ crans, onRemonter, ouJeSuis, libelles }: { crans: readonly { cle: string; nom: string }[]; onRemonter: (rang: number) => void; ouJeSuis: (() => void) | null; libelles: { fil: string; ouJeSuis: string } }) {
  // Les deux derniers noms restent toujours : où l'on est, et ce qui l'entoure.
  const replies = Math.max(0, crans.length - 2);
  return (
    <div className="flex items-center gap-2">
      <nav aria-label={libelles.fil} className="@container min-w-0 flex-1">
        <ol className="flex min-w-0 items-center gap-1 text-sm">
          {replies > 0 && (
            <li className="shrink-0 @md:hidden">
              <button type="button" onClick={() => onRemonter(replies - 1)} title={crans[replies - 1]!.nom} aria-label={crans[replies - 1]!.nom} className="min-h-8 px-1 text-ink-soft transition-colors hover:text-ink">
                …
              </button>
            </li>
          )}
          {crans.map((c, k) => (
            <li key={c.cle} className={`min-w-0 items-center gap-1 ${k < replies ? "hidden @md:flex" : "flex"}`}>
              {k > 0 && (
                <span aria-hidden="true" className="text-ink-muted">
                  ›
                </span>
              )}
              {k === crans.length - 1 ? (
                <span aria-current="location" className="truncate font-medium text-ink">
                  {c.nom}
                </span>
              ) : (
                <button type="button" onClick={() => onRemonter(k)} className="min-h-8 min-w-0 truncate text-ink-soft transition-colors hover:text-ink hover:underline">
                  {c.nom}
                </button>
              )}
            </li>
          ))}
        </ol>
      </nav>
      {ouJeSuis && (
        <button type="button" onClick={ouJeSuis} className="min-h-8 shrink-0 rounded-full border border-edge-strong px-3 py-1 text-xs text-ink transition-colors hover:bg-panel-raised">
          {libelles.ouJeSuis}
        </button>
      )}
    </div>
  );
}
