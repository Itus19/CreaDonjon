"use client";

/**
 * V4-63 (esquisse B de la saisie des primitives) — un choix fermé en
 * pastilles : un clic, rien à dérouler. Une pastille choisie est cerclée
 * d'or. `bascule` : une pastille seule qui s'allume et s'éteint (Concentration).
 */
export function Pastilles<T extends string | number>({
  libelle,
  valeur,
  options,
  onChange,
}: {
  libelle: string;
  valeur: T | null;
  options: readonly { value: T; label: string }[];
  onChange: (v: T) => void;
}) {
  return (
    <div className="flex min-w-0 flex-col gap-1" role="radiogroup" aria-label={libelle}>
      <span className="text-xs text-ink-soft">{libelle}</span>
      <div className="flex flex-wrap gap-1.5">
        {options.map((o) => (
          <Pastille key={String(o.value)} active={o.value === valeur} onClick={() => onChange(o.value)} role="radio">
            {o.label}
          </Pastille>
        ))}
      </div>
    </div>
  );
}

export function Pastille({ active, onClick, children, role }: { active: boolean; onClick: () => void; children: React.ReactNode; role?: "radio" | "checkbox" }) {
  return (
    <button
      type="button"
      role={role ?? "checkbox"}
      aria-checked={active}
      onClick={onClick}
      className={`rounded-full border px-2.5 py-0.5 text-xs transition-colors ${
        active ? "border-accent bg-accent/15 text-ink" : "border-edge text-ink-soft hover:border-edge-strong hover:text-ink"
      }`}
    >
      {children}
    </button>
  );
}

/** Un nombre court (mètres, rounds) : virgule ou point, comme on l'écrit. */
export function ChampNombre({
  libelle,
  valeur,
  onChange,
  suffixe,
  entier,
}: {
  libelle: string;
  valeur: number | undefined;
  onChange: (n: number | undefined) => void;
  suffixe?: string;
  entier?: boolean;
}) {
  return (
    <label className="flex w-28 flex-col gap-1 text-xs text-ink-soft">
      {libelle}
      <span className="flex items-center gap-1">
        <input
          type="number"
          inputMode="decimal"
          min={entier ? 1 : 0.5}
          step={entier ? 1 : 0.5}
          value={valeur ?? ""}
          onChange={(e) => {
            const n = e.target.valueAsNumber;
            onChange(Number.isFinite(n) && n > 0 ? (entier ? Math.round(n) : n) : undefined);
          }}
          className="w-full rounded-md border border-edge bg-transparent px-2 py-1 font-mech text-sm text-ink outline-none"
        />
        {suffixe && <span className="text-ink-muted">{suffixe}</span>}
      </span>
    </label>
  );
}
