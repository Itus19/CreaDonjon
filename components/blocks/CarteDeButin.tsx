"use client";

import { useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import Link from "@/components/shared/Lien";
import { useTranslations } from "next-intl";
import { refIdentity, useReferenceChips } from "./useReferenceChips";
import { useOpenRuleLink } from "@/components/shell/useOpenRuleLink";
import { useModalKeyboard } from "@/components/shared/useModalKeyboard";
import type { PanopliePortee } from "@/src/core/butin/panoplies";
import type { LigneDeMagie, VueDObjet } from "@/src/core/butin/vue";
import { chiffresDeLArme, chiffresDeLArmure, COULEUR_DE_RARETE, detailDeLArme, direLeBonus, kilos, type CarteDuSac } from "@/lib/ui/carteDeButin";
import { FACTURE_LABELS_FR, HAUTS_FAITS_FR } from "@/src/i18n/butinFr";
import { formatCpFr } from "@/src/i18n/fr";

/**
 * V4-406 (esquisses B et A, `butin-procedural/esquisses.html`) — un objet assemblé à l'écran : la carte de butin (le nom à
 * la couleur de la rareté, les chiffres en gros, une ligne par propriété, prérequis et provenance en bas), et la fiche en
 * strates, qui dit d'où vient chaque chiffre. Les deux lisent la même vue du noyau (`src/core/butin/vue.ts`).
 */

const COULEUR_DE_LIGNE: Record<LigneDeMagie["genre"], string> = { magie: "var(--rarity-rare)", gemme: "var(--rarity-very-rare)", eveil: "var(--rarity-legendary)", defaut: "var(--danger)" };
type T = ReturnType<typeof useTranslations<"butin">>;

function motDeRarete(v: VueDObjet, t: T): string {
  const mot = t(`rarete.${v.rarete ?? "ordinary"}`);
  if (!v.inconnu) return mot;
  return v.rarete ? t("auMoins", { rarete: mot }) : t("aReconnaitre");
}

const couleurDuNom = (v: VueDObjet): string => COULEUR_DE_RARETE[v.artefact ? "artifact" : (v.rarete ?? "ordinary")];

/** V4-411 : un artefact se dit artefact, puis sa force. */
const motsDeRarete = (v: VueDObjet, t: T): string => (v.artefact ? `${t("artefact")} · ${motDeRarete(v, t)}` : motDeRarete(v, t));

/** « Legs d'Ostral : 2 pièces sur 3 », et ce que donne chaque pièce de plus : gagné, ou à gagner. */
function Panoplie({ p, t }: { p: PanopliePortee; t: T }) {
  return (
    <>
      <span>{t("panoplie", { nom: p.nom, n: p.portees, total: p.taille })}</span>
      {p.paliers.map((x) => {
        const acquis = x.pieces === Math.min(p.portees, p.taille);
        return <span key={x.pieces} className={acquis ? "" : "text-ink-muted"} style={acquis ? { color: "var(--rarity-artifact)" } : undefined}>{t("palier", { n: x.pieces, texte: x.texte })}</span>;
      })}
    </>
  );
}

/** « Orsenne, an 412 » ; `null` quand l'objet ne le dit pas. Une ville qu'on ne connaît pas se tait. */
function useProvenance(worldSlug: string, v: VueDObjet, t: T): string | null {
  const ref = v.origine?.ville ? { kind: "entity" as const, id: v.origine.ville } : null;
  const puces = useReferenceChips(worldSlug, ref ? [ref] : []);
  if (!v.origine) return null;
  const puce = ref ? puces.get(refIdentity(ref)) : undefined;
  const { annee } = v.origine;
  if (puce?.found) return annee === null ? t("provenanceSansAnnee", { ville: puce.name }) : t("provenance", { ville: puce.name, annee });
  return annee === null ? null : t("provenanceSansVille", { annee });
}

/** Le prérequis de Force d'une armure, comparé à la personne qui la regarde. */
function Prerequis({ v, force, t }: { v: VueDObjet; force?: number; t: T }) {
  const min = v.armure?.forceMinimale ?? null;
  if (min === null) return null;
  const manque = force !== undefined && force < min;
  return (
    <span className={manque ? "text-danger" : "text-ink"}>
      {t("force", { n: min })}
      {force !== undefined && <span className={manque ? "" : "text-ink-muted"}> {t("tuAs", { n: force })}</span>}
    </span>
  );
}

const Groupe = ({ children }: { children: ReactNode }) => <div className="flex flex-col gap-0.5 border-t border-edge pt-2">{children}</div>;

/** B — la carte de butin. `enTete` : « Porté », au-dessus de l'objet comparé. */
export function CarteDeButin({ worldSlug, carte, enTete, force }: { worldSlug: string; carte: CarteDuSac; enTete?: string; force?: number }) {
  const t = useTranslations("butin");
  const { vue: v } = carte;
  const provenance = useProvenance(worldSlug, v, t);
  const chiffres = v.arme ? chiffresDeLArme(v.arme) : null;
  const detail = v.arme ? detailDeLArme(v.arme) : v.armure?.discretionGenee ? t("discretion") : "";
  const bas = [...(v.valeurCp !== null ? [formatCpFr(v.valeurCp)] : []), ...(v.poidsLb ? [kilos(v.poidsLb)] : [])].join(" · ");
  return (
    <article className="flex w-full max-w-xs flex-col gap-2 rounded-lg border border-edge-strong bg-panel-sunken p-3 text-center text-sm">
      <header>
        {enTete && <span className="block text-xs font-semibold uppercase tracking-wide text-ink-muted">{enTete}</span>}
        <h3 className="text-base font-bold leading-tight" style={{ color: couleurDuNom(v) }}>{carte.nom}</h3>
        <span className="block text-xs text-ink-muted">{carte.base} · {v.matiere.nom} · {FACTURE_LABELS_FR[v.facture]}</span>
      </header>
      {(chiffres || v.armure) && (
        <Groupe>
          <span className="mech text-ink" style={{ fontSize: "1rem" }}>
            {chiffres ? chiffres.principal : chiffresDeLArmure(v.armure!)}
            {chiffres?.enPlus.map((d) => <span key={d} style={{ color: COULEUR_DE_LIGNE.magie }}> {d}</span>)}
          </span>
          {detail && <span className="text-xs text-ink-muted">{detail}</span>}
        </Groupe>
      )}
      {(v.traits.length > 0 || v.magie.length > 0 || v.inconnu || v.inscription) && (
        <Groupe>
          {v.traits.length > 0 && <span className="text-ink">{v.traits.map((x) => x.nom).join(" · ")}</span>}
          {v.magie.map((l) => <span key={`${l.genre}-${l.nom}`} style={{ color: COULEUR_DE_LIGNE[l.genre] }}>{l.texte}</span>)}
          {v.chaton && <span className="text-ink-muted">{v.chaton.gemme ? t("chatonPris", { gemme: v.chaton.gemme }) : t("chatonVide")}</span>}
          {v.inconnu && <span className="italic text-ink-muted">{t("peutEtre")}</span>}
          {v.inscription && <span className="italic text-ink-muted">{t("inscription")}</span>}
        </Groupe>
      )}
      <Groupe>
        <Prerequis v={v} force={force} t={t} />
        <span className="text-xs text-ink-muted">{[...(v.liens > 0 ? [t("liens", { n: v.liens })] : []), motsDeRarete(v, t)].join(" · ")}</span>
        {bas && <span className="text-xs text-ink-muted">{bas}</span>}
        {carte.panoplie && <span className="text-xs" style={{ color: "var(--rarity-artifact)" }}>{t("panoplie", { nom: carte.panoplie.nom, n: carte.panoplie.portees, total: carte.panoplie.taille })}</span>}
        {provenance && <span className="text-xs italic text-ink-muted">{provenance}</span>}
      </Groupe>
    </article>
  );
}

function Strate({ titre, children }: { titre: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[6rem_minmax(0,1fr)] gap-3 border-t border-edge py-2">
      <dt className="pt-0.5 text-xs font-semibold uppercase tracking-wide text-ink-muted">{titre}</dt>
      <dd className="flex flex-col gap-0.5 text-sm text-ink">{children}</dd>
    </div>
  );
}

/** V4-410 (esquisse C) — les hauts faits d'un objet, un point par fait sur un trait vertical. */
function Frise({ faits, t }: { faits: VueDObjet["histoire"]; t: T }) {
  return (
    <ol className="flex flex-col gap-1.5 border-l border-edge-strong pl-3">
      {faits.map((f, i) => (
        <li key={`${f.genre}-${f.annee}-${i}`} className="relative">
          <span aria-hidden="true" className="absolute -left-[1.02rem] top-1.5 h-2 w-2 rounded-full bg-accent" />
          <span className="text-xs text-ink-muted">{t("an", { annee: f.annee })}</span> {HAUTS_FAITS_FR.titre(f.genre, f.de ?? undefined)}
        </li>
      ))}
    </ol>
  );
}

function PageDeLObjet({ worldSlug, id, t }: { worldSlug: string; id: string; t: T }) {
  const ref = { kind: "entity" as const, id };
  const puce = useReferenceChips(worldSlug, [ref]).get(refIdentity(ref));
  if (!puce?.found) return null;
  return <Link href={puce.href} className="text-xs underline-offset-2 hover:underline" style={{ color: "var(--link-entity)" }}>{t("page")}</Link>;
}

/** A — la fiche en strates : une ligne par étage de l'assemblage, dans l'ordre où l'objet s'est fait. */
export function FicheEnStrates({ worldSlug, carte, force }: { worldSlug: string; carte: CarteDuSac; force?: number }) {
  const t = useTranslations("butin");
  const { vue: v } = carte;
  const provenance = useProvenance(worldSlug, v, t);
  const eveils = v.magie.filter((l) => l.genre === "eveil").length;
  const puce = "rounded-full border px-2 py-0.5 text-xs";
  // La base seule : ce que la facture et la magie ajoutent se lit à leur étage.
  const base = v.arme ? [chiffresDeLArme({ ...v.arme, degats: 0 }).principal, detailDeLArme({ ...v.arme, attaque: 0 })].filter(Boolean).join(" · ") : v.armure ? chiffresDeLArmure({ ...v.armure, bonus: 0 }) : "";
  const matiere = [...(v.matiere.affinites.length > 0 ? [t("accord", { elements: v.matiere.affinites.map((e) => t(`element.${e}`)).join(", ") })] : []), ...v.matiere.faits.map((f) => t(`faits.${f}`))].join(" · ");
  const bonus = direLeBonus(v.bonusDeFacture);
  return (
    <article className="w-full max-w-xl rounded-lg border border-edge-strong bg-panel-sunken p-4">
      <h3 className="text-lg font-bold leading-tight" style={{ color: couleurDuNom(v) }}>{carte.nom}</h3>
      <div className="mb-3 mt-1 flex flex-wrap items-center gap-1.5">
        <span className={puce} style={{ color: couleurDuNom(v), borderColor: "currentColor" }}>{motsDeRarete(v, t)}</span>
        {eveils > 0 && <span className={puce} style={{ color: COULEUR_DE_LIGNE.eveil, borderColor: "currentColor" }}>{t("eveille")}</span>}
        {v.lie && <span className={`${puce} border-edge text-ink-soft`}>{t("harmonise")}</span>}
      </div>
      <dl>
        <Strate titre={t("strate.base")}>
          <span>{[carte.base, base].filter(Boolean).join(" : ")}</span>
        </Strate>
        <Strate titre={t("strate.matiere")}>
          <span>{v.matiere.nom}{matiere && <span className="text-ink-muted"> · {matiere}</span>}</span>
        </Strate>
        <Strate titre={t("strate.facture")}>
          <span>
            {FACTURE_LABELS_FR[v.facture]}
            {bonus && <span className="text-ink-muted"> · {bonus}</span>}
          </span>
        </Strate>
        <Strate titre={t("strate.proprietes")}>
          {v.traits.map((x) => <span key={x.nom}>{x.nom} : {x.texte}</span>)}
          {v.magie.map((l) => (
            <span key={`${l.genre}-${l.nom}`}>
              <span style={{ color: COULEUR_DE_LIGNE[l.genre] }}>{l.genre === "eveil" ? `${t("eveil")} · ` : l.genre === "gemme" ? `${t("gemme")} · ` : ""}{l.nom} : {l.texte}</span>
              <span className="text-ink-muted"> · {[...(l.intention ? [[t(`intention.${l.intention}`), ...(l.element ? [t(`element.${l.element}`)] : [])].join(" + ")] : []), l.poids < 0 ? t("rend", { n: -l.poids }) : t("points", { n: l.poids })].join(" · ")}</span>
            </span>
          ))}
          {v.inconnu && <span className="italic text-ink-muted">{t("peutEtre")}</span>}
          {v.traits.length + v.magie.length === 0 && !v.inconnu && <span className="text-ink-muted">{t("rien")}</span>}
        </Strate>
        {v.chaton && <Strate titre={t("strate.chaton")}><span className={v.chaton.gemme ? "" : "text-ink-muted"}>{v.chaton.gemme ?? t("chatonVide")}</span></Strate>}
        {(v.liens > 0 || v.armure?.forceMinimale) && (
          <Strate titre={t("strate.prerequis")}>
            <Prerequis v={v} force={force} t={t} />
            {v.liens > 0 && <span>{t("liens", { n: v.liens })}</span>}
          </Strate>
        )}
        {carte.panoplie && <Strate titre={t("strate.panoplie")}><Panoplie p={carte.panoplie} t={t} /></Strate>}
        {v.artefact ? (
          <Strate titre={t("strate.puissance")}>
            <span>{t(v.inconnu ? "pointsAuMoins" : "points", { n: v.magie.reduce((n, l) => n + Math.max(0, l.poids), 0) })}<span className="text-ink-muted"> · {t("horsCapacite")}</span></span>
          </Strate>
        ) : (
          <Strate titre={t("strate.capacite")}>
            <span>{[t(v.inconnu ? "employeeAuMoins" : "employee", { n: v.employee, total: v.capacite }), ...(eveils > 0 ? [t("plusEveils", { n: eveils })] : [])].join(", ")}</span>
            <span className="mt-1 h-1.5 w-full max-w-60 overflow-hidden rounded-full bg-edge/50" aria-hidden="true">
              <span className="block h-full" style={{ width: `${v.capacite > 0 ? Math.min(100, Math.round((v.employee / v.capacite) * 100)) : 0}%`, background: COULEUR_DE_LIGNE.magie }} />
            </span>
          </Strate>
        )}
        {(provenance || v.inscription) && <Strate titre={t("strate.provenance")}><span className={provenance ? "" : "italic text-ink-muted"}>{provenance ?? t("inscription")}</span></Strate>}
        {v.histoire.length > 0 && (
          <Strate titre={t("strate.histoire")}>
            <Frise faits={v.histoire} t={t} />
            {v.page && <PageDeLObjet worldSlug={worldSlug} id={v.page} t={t} />}
          </Strate>
        )}
        {(v.valeurCp !== null || v.poidsLb !== null) && (
          <Strate titre={t("strate.valeur")}><span>{[...(v.valeurCp !== null ? [formatCpFr(v.valeurCp)] : []), ...(v.poidsLb ? [kilos(v.poidsLb)] : [])].join(" · ")}</span></Strate>
        )}
      </dl>
    </article>
  );
}

/**
 * Le nom d'un objet assemblé dans une liste du sac : à la couleur de sa rareté, il ouvre sa carte, à côté de celle de
 * l'objet porté qui sert à la même chose ; de là, la fiche en strates et la fiche de règle de sa base.
 */
export default function NomDeButin({ worldSlug, carte, portee, cleDeBase, libelle, force }: { worldSlug: string; carte: CarteDuSac; portee: CarteDuSac | null; /** Sa fiche de règle ; `null` : une couronne, un sceau n'en ont pas. */ cleDeBase: string | null; /** Le nom de la ligne, facture comprise. */ libelle: string; force?: number }) {
  const t = useTranslations("butin");
  const [ouvert, setOuvert] = useState(false);
  const [strates, setStrates] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);
  const lien = useOpenRuleLink(worldSlug, cleDeBase ?? "");
  const fermer = () => { setOuvert(false); setStrates(false); };
  useModalKeyboard({ open: ouvert, onClose: fermer, panelRef });
  const bouton = "rounded-full border border-edge px-3 py-1 text-xs text-ink transition-colors hover:border-accent hover:text-accent";
  return (
    <>
      <button type="button" onClick={() => setOuvert(true)} title={t("ouvrir", { nom: carte.nom })} className="block max-w-full truncate text-left text-sm font-semibold underline-offset-2 hover:underline" style={{ color: couleurDuNom(carte.vue) }}>
        {libelle}
      </button>
      {ouvert &&
        createPortal(
          <div className="voile-floute fixed inset-0 z-[1100] flex items-center justify-center bg-scrim p-3" onClick={fermer} role="dialog" aria-modal="true" aria-label={carte.nom}>
            <div ref={panelRef} tabIndex={-1} onClick={(e) => e.stopPropagation()} className="flex max-h-full w-fit max-w-full flex-col gap-3 overflow-y-auto rounded-[18px] border border-edge-strong bg-panel-raised p-4 shadow-2xl outline-none backdrop-blur-[var(--blur)]">
              {strates ? (
                <FicheEnStrates worldSlug={worldSlug} carte={carte} force={force} />
              ) : (
                <div className="flex flex-wrap items-stretch justify-center gap-3">
                  <CarteDeButin worldSlug={worldSlug} carte={carte} force={force} />
                  {portee && <CarteDeButin worldSlug={worldSlug} carte={portee} enTete={t("portee")} force={force} />}
                </div>
              )}
              <div className="flex flex-wrap items-center justify-between gap-2">
                {cleDeBase === null ? <span /> : (
                  <Link href={lien.href} onClick={(e) => { lien.onClick(e); fermer(); }} className="text-xs underline-offset-2 hover:underline" style={{ color: "var(--link-rule)" }}>
                    {t("regle", { nom: carte.base })}
                  </Link>
                )}
                <span className="flex gap-2">
                  <button type="button" onClick={() => setStrates((s) => !s)} className={bouton}>{strates ? t("carte") : t("fiche")}</button>
                  <button type="button" onClick={fermer} className={bouton}>{t("fermer")}</button>
                </span>
              </div>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
