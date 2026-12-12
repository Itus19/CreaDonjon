import type { FractionsAnneau, TonAnneau } from "@/lib/ui/initiative";


const TRAIT_PAR_TON: Record<TonAnneau, string> = {
  plein: "stroke-accent",
  moyen: "stroke-gm",
  bas: "stroke-danger",
  hors: "stroke-ink-muted",
};

/**
 * L'anneau de PV d'un participant : l'arc des PV (couleur selon l'état), et
 * autour, l'arc bleu des PV temporaires. Décoratif : la valeur est écrite à côté
 * (« 20/15 »), l'anneau n'est jamais la seule information.
 */
export default function AnneauPv({ fractions, taille = "h-8 w-8" }: { fractions: FractionsAnneau; /** Les classes de taille ; le volet de combat l'agrandit. */ taille?: string }) {
  return (
    <svg viewBox="0 0 44 44" className={`${taille} -rotate-90`} fill="none" aria-hidden="true">
      <circle cx="22" cy="22" r="16" strokeWidth="5" className="stroke-panel-sunken" />
      {fractions.pv > 0 && (
        <circle cx="22" cy="22" r="16" strokeWidth="5" strokeLinecap="round" pathLength="100" strokeDasharray={`${fractions.pv} 100`} className={TRAIT_PAR_TON[fractions.ton]} />
      )}
      {fractions.temp > 0 && (
        <circle cx="22" cy="22" r="20" strokeWidth="2.5" strokeLinecap="round" pathLength="100" strokeDasharray={`${fractions.temp} 100`} className="stroke-hp-temp" />
      )}
    </svg>
  );
}
