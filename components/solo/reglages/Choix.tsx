/** Un choix parmi quelques valeurs, en pastilles puis ce que fait celle qu'on a prise. */
export default function Choix<T extends string>({
  libelle,
  options,
  actuelle,
  aide,
  occupe,
  onChange,
}: {
  libelle: string;
  options: { valeur: T; texte: string }[];
  actuelle: T;
  aide: string;
  occupe: boolean;
  onChange: (valeur: T) => void;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-xs text-ink-muted">{libelle}</span>
      <div className="flex flex-wrap gap-2" role="radiogroup" aria-label={libelle}>
        {options.map((o) => (
          <button
            key={o.valeur}
            type="button"
            role="radio"
            aria-checked={actuelle === o.valeur}
            disabled={occupe}
            onClick={() => o.valeur !== actuelle && onChange(o.valeur)}
            className={`rounded-full border px-3 py-1.5 text-sm transition-colors disabled:opacity-50 ${actuelle === o.valeur ? "border-accent bg-accent/10 text-accent" : "border-edge text-ink hover:bg-panel-raised"}`}
          >
            {o.texte}
          </button>
        ))}
      </div>
      <p className="text-xs text-ink-muted">{aide}</p>
    </div>
  );
}
