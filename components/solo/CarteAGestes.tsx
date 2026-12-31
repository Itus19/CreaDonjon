"use client";

import { proposerUnePhrase } from "@/components/solo/phraseProposee";

/**
 * Une carte du volet « Ta réputation » : des lignes qui attendent, ou non, une
 * réponse du personnage. « Ta maison » (V4-331), « Tes milieux » (V4-339) et
 * « Tes devoirs » (V4-342) ont cette même forme. Un geste s'écrit dans « Que
 * fais-tu ? », à relire avant d'envoyer : il joue un tour, comme si on l'avait
 * tapé. Le serveur n'envoie jamais ce que le personnage ignore (règle 5).
 */
export default function CarteAGestes<C extends string>({ titre, lignes, geste }: { titre: string; lignes: readonly { ville?: string; texte: string; gestes: readonly { cle: C; phrase: string }[] }[]; geste: (cle: C) => string }) {
  if (lignes.length === 0) return null;
  return (
    <section className="flex flex-col gap-2 rounded-xl border border-edge bg-panel p-3" aria-label={titre}>
      <h3 className="text-sm font-semibold text-ink">{titre}</h3>
      <ul className="flex flex-col gap-3 text-sm text-ink-soft">
        {lignes.map((l, i) => (
          <li key={i} className="flex flex-col gap-1.5">
            {l.ville !== undefined && <span className="text-xs font-semibold uppercase tracking-wide text-ink-muted">{l.ville}</span>}
            <span className={l.gestes.length > 0 ? "text-ink" : undefined}>{l.texte}</span>
            {l.gestes.length > 0 && (
              <span className="flex flex-wrap gap-2">
                {l.gestes.map((g) => (
                  <button key={g.cle} type="button" onClick={() => proposerUnePhrase(g.phrase)} className="rounded-full border border-edge px-3 py-1 text-xs text-ink transition-colors hover:bg-panel-raised disabled:opacity-50">
                    {geste(g.cle)}
                  </button>
                ))}
              </span>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
