import type { HTMLAttributes, ReactNode } from "react";

/** La pilule d'un bouton de rangée ; le « Annuler » du choix déplié la reprend. Au doigt, 44 px. */
export const BOUTON_DE_RANGEE =
  "min-h-11 rounded-full border border-edge px-2.5 py-1 text-xs text-ink transition-colors hover:border-accent hover:text-accent disabled:opacity-40 disabled:hover:border-edge disabled:hover:text-ink md:min-h-0";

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

export interface ResultatDeRangee {
  faits: string[];
  erreur: boolean;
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
  texte,
  info,
  appui,
  boutons,
  titreDuChoix,
  children,
  resultat,
}: {
  nom: string;
  /** La puce à côté du nom (qui empoigne, coût). */
  puce?: ReactNode;
  /** Une ligne, coupée si elle déborde. */
  detail?: string;
  detailEnErreur?: boolean;
  /** V4-206 : la phrase de la règle, en entier. */
  texte?: string;
  /** V4-206 : le petit « i » en haut à droite (`BoutonInfo`), et sa fiche. */
  info?: ReactNode;
  /** V4-206 : l'appui long qui ouvre la même fiche (`useAppuiLong`). */
  appui?: HTMLAttributes<HTMLElement>;
  boutons: BoutonDeRangee[];
  /** Le titre du choix déplié ; `children` n'est montré qu'avec lui. */
  titreDuChoix?: string;
  children?: ReactNode;
  resultat?: ResultatDeRangee | null;
}) {
  const titre = <b className={`text-sm font-semibold text-ink ${texte ? "" : "truncate"}`}>{nom}</b>;
  return (
    <li data-rangee-d-action className="flex flex-col gap-1">
      <div className={`flex flex-wrap items-center gap-2 rounded-xl border border-edge bg-panel-sunken px-2.5 py-1.5 ${info ? "relative select-none pr-11" : ""}`} {...appui}>
        <span className={`flex flex-1 flex-col ${texte ? "min-w-36" : "min-w-0"}`}>
          {puce ? (
            <span className="flex flex-wrap items-center gap-1.5">
              {titre}
              <span className="rounded-full border border-edge px-2 text-xs text-ink-muted">{puce}</span>
            </span>
          ) : (
            titre
          )}
          {detail && <small className={`truncate text-xs ${detailEnErreur ? "text-danger" : "text-ink-muted"}`}>{detail}</small>}
          {texte && <small className="text-xs leading-relaxed text-ink-muted">{texte}</small>}
        </span>
        {boutons.map((b, i) => (
          <button key={i} type="button" disabled={b.inactif} title={b.raison} onClick={b.onClick} className={BOUTON_DE_RANGEE} aria-expanded={b.deplie}>
            {b.libelle}
          </button>
        ))}
        {info}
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

/** V4-206 — une option du choix déplié. Avec `actif`, elle se coche ; sans, elle joue aussitôt. */
export function PastilleDeChoix({ actif, inactif, onClick, children }: { actif?: boolean; inactif?: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={actif}
      disabled={inactif}
      onClick={onClick}
      className={`min-h-11 rounded-full border px-2.5 py-0.5 text-xs transition-colors disabled:opacity-50 md:min-h-0 ${actif ? "border-accent bg-accent/10 text-accent" : "border-edge text-ink hover:border-accent hover:text-accent"}`}
    >
      {children}
    </button>
  );
}
