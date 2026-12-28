import type { ReactNode } from "react";

/** La pilule d'un bouton de rangée ; le « Annuler » du choix déplié la reprend. */
export const BOUTON_DE_RANGEE =
  "rounded-full border border-edge px-2.5 py-1 text-xs text-ink transition-colors hover:border-accent hover:text-accent disabled:opacity-40 disabled:hover:border-edge disabled:hover:text-ink";

export interface BoutonDeRangee {
  libelle: ReactNode;
  onClick: () => void;
  /** Grisé : la rangée reste visible, elle ne disparaît pas. */
  inactif?: boolean;
  /** Pourquoi il est grisé, au survol. */
  raison?: string;
  /** Présent quand le bouton déplie un choix sous la rangée. */
  deplie?: boolean;
}

/**
 * V4-205 — la rangée d'action de `specs/grammaire-des-mecaniques.md` §2.2 : le nom, la puce, les boutons
 * « Verbe ▸ », le choix déplié (`children`) puis le résultat, dans les mots du journal. Elle ne charge rien
 * et n'appelle pas le serveur : chaque famille de rangées garde ses lectures et ses gestes.
 */
export default function RangeeDAction({
  nom,
  puce,
  detail,
  detailEnErreur = false,
  boutons,
  titreDuChoix,
  children,
  resultat,
}: {
  nom: string;
  /** La puce à côté du nom (qui empoigne, coût). */
  puce?: ReactNode;
  detail?: string;
  detailEnErreur?: boolean;
  boutons: BoutonDeRangee[];
  /** Le titre du choix déplié ; `children` n'est montré qu'avec lui. */
  titreDuChoix?: string;
  children?: ReactNode;
  resultat?: { faits: string[]; erreur: boolean } | null;
}) {
  const titre = <b className="line-clamp-2 text-sm font-semibold text-ink">{nom}</b>;
  return (
    <li data-rangee-d-action className="flex flex-col gap-1">
      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-edge bg-panel-sunken px-2.5 py-1.5">
        <span className="flex min-w-0 flex-1 flex-col">
          {puce ? (
            <span className="flex flex-wrap items-center gap-1.5">
              {titre}
              <span className="rounded-full border border-edge px-2 text-xs text-ink-muted">{puce}</span>
            </span>
          ) : (
            titre
          )}
          {detail && <small className={`line-clamp-2 text-xs ${detailEnErreur ? "text-danger" : "text-ink-muted"}`}>{detail}</small>}
        </span>
        {boutons.map((b, i) => (
          <button key={i} type="button" disabled={b.inactif} title={b.raison} onClick={b.onClick} className={BOUTON_DE_RANGEE} aria-expanded={b.deplie}>
            {b.libelle}
          </button>
        ))}
      </div>
      {titreDuChoix !== undefined && children && (
        <div role="group" aria-label={titreDuChoix} className="ml-3.5 flex flex-col gap-1.5 rounded-r-lg border-l-2 border-accent bg-panel-raised/60 px-2.5 py-2 text-sm">
          <p className="text-xs text-ink-muted">{titreDuChoix}</p>
          {children}
        </div>
      )}
      {resultat && (
        <p role={resultat.erreur ? "alert" : "status"} className={`ml-3.5 text-xs ${resultat.erreur ? "text-danger" : "text-ink-muted"}`}>
          {resultat.faits.join(" ")}
        </p>
      )}
    </li>
  );
}
