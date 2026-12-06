import type { ElementPsyche, PsycheDecouverte } from "@/src/core/psyche/psycheDecouverte";

/** Une ligne de la psyché : le texte, et « comment tu le sais » au survol (dit aussi aux lecteurs d'écran). */
function Element({ element }: { element: ElementPsyche }) {
  return (
    <li title={element.source} className="cursor-help">
      {element.texte}
      <span className="sr-only"> ({element.source})</span>
    </li>
  );
}

function Rubrique({ titre, elements }: { titre: string; elements: ElementPsyche[] }) {
  if (elements.length === 0) return null;
  return (
    <div className="mt-2 first:mt-0">
      <h4 className="text-xs font-semibold uppercase tracking-wide text-ink-muted">{titre}</h4>
      <ul className="flex flex-col gap-0.5 text-sm text-ink-soft">
        {elements.map((e, i) => (
          <Element key={`${titre}-${i}`} element={e} />
        ))}
      </ul>
    </div>
  );
}

/**
 * V3.2-63 (ADR 0120 §7) — La psyché d'un PNJ que le personnage a découverte,
 * dans le wiki d'une partie solo : seulement les éléments découverts
 * (`readNpcPsycheView` n'envoie rien d'autre), chacun avec « comment tu le
 * sais » au survol. Même titre et filet que les blocs du wiki.
 */
export default function PublicPsycheView({ view }: { view: PsycheDecouverte }) {
  return (
    <div className="border-b border-edge/60 py-4 last:border-b-0">
      <h3 className="block-title mb-2">Ce que tu sais de sa psyché</h3>
      <Rubrique titre="Tempérament" elements={view.temperament} />
      <Rubrique titre="Convictions" elements={view.convictions} />
      <Rubrique titre="Aspirations" elements={view.aspirations} />
      <Rubrique titre="Lignes à ne pas franchir" elements={view.lignes} />
      <Rubrique titre="Limites" elements={view.limites} />
      <Rubrique titre="Façon de parler" elements={view.parle ? [view.parle] : []} />
      <Rubrique titre="Ce qui a changé son attitude" elements={view.attitude ?? []} />
      <p className="mt-2 text-xs text-ink-muted">Survole un élément pour savoir comment tu le sais.</p>
    </div>
  );
}
