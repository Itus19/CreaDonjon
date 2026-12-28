"use client";

import { Children, useState, type ReactNode } from "react";
import FicheCourte, { BoutonInfo, useAppuiLong, type ReglePourFiche } from "@/components/rules/FicheCourte";

/** La pilule d'un bouton de rangée ; le « Annuler » du choix déplié la reprend. Au doigt, 44 px de haut (V4-206). */
export const BOUTON_DE_RANGEE =
  "rounded-full border border-edge px-2.5 py-1 text-xs text-ink [@media(pointer:coarse)]:min-h-11 transition-colors hover:border-accent hover:text-accent disabled:opacity-40 disabled:hover:border-edge disabled:hover:text-ink";
/** Le bouton qui valide un choix déplié (« Lancer sur 2 », « Préparer »). */
export const BOUTON_DE_VALIDATION = "rounded-full [@media(pointer:coarse)]:min-h-11 bg-accent px-3 py-1 text-xs font-semibold text-accent-ink transition-colors hover:bg-accent-hover disabled:opacity-50";
/** Une réponse du choix déplié, jouée d'un toucher (une cible, une compétence, un allié). */
export const PASTILLE_DE_CHOIX = "rounded-full [@media(pointer:coarse)]:min-h-11 border border-edge px-2 py-0.5 text-xs text-ink transition-colors hover:border-accent hover:text-accent disabled:opacity-50";

export interface BoutonDeRangee {
  libelle: ReactNode;
  onClick: () => void;
  /** Grisé : la rangée reste visible, elle ne disparaît pas. */
  inactif?: boolean;
  /** Pourquoi il est grisé, au survol. */
  raison?: string;
  /** Présent quand le bouton déplie un choix sous la rangée. */
  deplie?: boolean;
  /** Ce que lit un lecteur d'écran, quand le verbe seul ne dit pas de qui il s'agit. */
  aria?: string;
}

/** V4-164, V4-206 : la fiche courte de l'action, ouverte par le petit « i » ou un appui long. */
export interface FicheDeRangee {
  regle: ReglePourFiche;
  onLancer?: (() => void) | undefined;
  lancerDesactive?: boolean;
}

/**
 * V4-205, V4-206 — la rangée d'action de `specs/grammaire-des-mecaniques.md` §2.2 : le nom, la puce, les boutons
 * « Verbe ▸ », le choix déplié (`children`) puis le résultat, dans les mots du journal. Elle ne charge rien
 * et n'appelle pas le serveur : chaque famille de rangées garde ses lectures et ses gestes.
 */
export default function RangeeDAction({
  nom,
  puce,
  detail,
  detailEnErreur = false,
  detailEntier = false,
  boutons = [],
  commandes,
  titreDuChoix,
  children,
  resultat,
  fiche,
}: {
  nom: string;
  /** La puce à côté du nom (qui empoigne, coût). */
  puce?: ReactNode;
  detail?: string;
  detailEnErreur?: boolean;
  /** Une phrase de règle : elle s'écrit en entier, sur plusieurs lignes. */
  detailEntier?: boolean;
  boutons?: BoutonDeRangee[];
  /** Ce qu'un bouton simple ne dit pas : une liste déroulante, un état de lecture. */
  commandes?: ReactNode;
  /** Le titre du choix déplié ; `children` n'est montré qu'avec lui. */
  titreDuChoix?: string;
  children?: ReactNode;
  resultat?: { faits: string[]; erreur: boolean } | null;
  fiche?: FicheDeRangee;
}) {
  const [ficheOuverte, setFicheOuverte] = useState(false);
  const appui = useAppuiLong(fiche !== undefined, () => setFicheOuverte(true));
  const titre = <b className={`text-sm font-semibold text-ink ${detailEntier ? "" : "line-clamp-2"}`}>{nom}</b>;
  return (
    <li data-rangee-d-action className={`flex flex-col gap-1 ${fiche ? "relative select-none" : ""}`} {...(fiche ? appui : {})}>
      <div className={`flex flex-wrap items-center gap-2 rounded-xl border border-edge bg-panel-sunken px-2.5 py-1.5 ${fiche ? "pr-11" : ""}`}>
        {/* V4-166 : une phrase entière garde une largeur plancher ; les boutons passent dessous au lieu de l'écraser. */}
        <span className={`flex flex-1 flex-col ${detailEntier ? "min-w-36 gap-0.5" : "min-w-0"}`}>
          {puce ? (
            <span className="flex flex-wrap items-center gap-1.5">
              {titre}
              <span className="rounded-full border border-edge px-2 text-xs text-ink-muted">{puce}</span>
            </span>
          ) : (
            titre
          )}
          {detail && <small className={`text-xs ${detailEntier ? "leading-relaxed" : "line-clamp-2"} ${detailEnErreur ? "text-danger" : "text-ink-muted"}`}>{detail}</small>}
        </span>
        {boutons.map((b, i) => (
          <button key={i} type="button" disabled={b.inactif} title={b.raison} onClick={b.onClick} className={BOUTON_DE_RANGEE} aria-expanded={b.deplie} aria-label={b.aria}>
            {b.libelle}
          </button>
        ))}
        {commandes}
      </div>
      {fiche && <BoutonInfo nom={fiche.regle.nom} onOuvrir={() => setFicheOuverte(true)} />}
      {/* `toArray` écarte `false` et `null` : une rangée repliée n'a pas de choix, même avec plusieurs enfants. */}
      {titreDuChoix !== undefined && Children.toArray(children).length > 0 && (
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
      {fiche && ficheOuverte && <FicheCourte regle={fiche.regle} {...(fiche.onLancer ? { onLancer: fiche.onLancer } : {})} lancerDesactive={fiche.lancerDesactive ?? false} onFermer={() => setFicheOuverte(false)} />}
    </li>
  );
}
