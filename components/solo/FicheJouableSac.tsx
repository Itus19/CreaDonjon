"use client";

import { CompteDesLiens, PastilleDuLien, type ReglesDesLiens } from "@/components/blocks/LiensDuSac";
import PlanteDuSac from "@/components/blocks/PlanteDuSac";
import PastilleObjetInconnu, { type GesteDIdentification } from "@/components/blocks/PastilleObjetInconnu";
import { estNonIdentifie, potionInconnueVue } from "@/src/core/rules/identification";

import type { InventoryBlockData, InventoryItem } from "@/src/core/schemas/blocks/inventory";
import { contenancesDuSac, lbToKg, type EncumbranceResult } from "@/src/core/rules/encumbrance";
import ConfirmDialog from "@/components/shared/ConfirmDialog";
import NomDeButin from "@/components/blocks/CarteDeButin";
import { carteDeLaLigne, type DonneesDuSac } from "@/lib/ui/carteDeButin";
import { itemLabel, itemRef, nomDeLigne, nomsDeLaCarte } from "@/components/blocks/inventoryItem";
import { refIdentity, useReferenceChips, type ResolvedChipView } from "@/components/blocks/useReferenceChips";
import { ChampChoixRecu, PuceChoixRecu } from "@/components/blocks/ChoixRecu";
import { ligneAvecLeRecu, recuDeLaLigne } from "@/lib/blocks/objetRecu";
import type { BlockReference } from "@/src/core/schemas/blocks/reference";
import type { ItemReceives } from "@/src/core/schemas/rule-blocks/blocks";
import { useMemo, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import type { CurrencySystem } from "@/src/core/rules/currency";
import { piecesAffichees } from "@/lib/ui/monnaie";
import Checkbox from "@/components/shared/Checkbox";
import { JaugeCirculaire } from "./FicheJouableEnTete";
import { flasqueDHuile, lumiereDeLObjet, peutAllumer, type LumiereDObjet } from "@/src/core/rules/lumieres";

/** V4-187 (esquisse A) : les lumières allumées du sac, par ligne, et le geste qui les change. */
export interface LumieresDuSac {
  allumees: Readonly<Record<string, { minutes: number | null; capuchonBaisse: boolean }>>;
  /** Rend le message d'un refus, ou `null`. */
  onGeste: (ligneId: string, geste: "allumer" | "eteindre" | "capuchon") => Promise<string | null>;
  occupe?: boolean;
}

/**
 * V4-196 (esquisse A, choisie par l'auteur le 18 décembre 2026) : « Ranger »
 * dans un Sac sans fond et « Sortir » ; le serveur joue le noyau
 * (`contenants.ts`). `contenantId` `null` : sortir. Un geste qui perdrait le
 * sac rend `aConfirmer` sans rien écrire ; il se rejoue avec `confirmer`.
 */
export interface RangementDuSac {
  /** Le poids unitaire (lb) par clé de règle, pour la jauge du sac. */
  poidsParCle: Readonly<Record<string, number | null>>;
  onGeste: (itemId: string, contenantId: string | null, confirmer: boolean) => Promise<{ fait?: string; aConfirmer?: string; erreur?: string }>;
  occupe?: boolean;
}

/** La clé de règle d'une ligne du sac, pour savoir si elle s'allume. */
function cleDeRegle(item: InventoryItem): string | null {
  const ref = itemRef(item);
  return ref?.kind === "rule" ? ref.key : null;
}

/** V4-187 (esquisse A) : la pastille de flamme d'une lumière du sac. */
function PastilleDeFlamme({ lumiere, allumee, manque, occupe, onGeste }: { lumiere: LumiereDObjet; allumee: { minutes: number | null; capuchonBaisse: boolean } | undefined; /** Ce qui manque pour l'allumer (boîte d'allume-feu, huile) ; `null` : rien. */ manque: string | null; occupe: boolean; onGeste: (geste: "allumer" | "eteindre" | "capuchon") => void }) {
  if (!allumee) {
    return (
      <button
        type="button"
        disabled={manque !== null || occupe}
        title={manque ?? (lumiere.huile ? "Allumer (action Bonus en combat, une flasque d'huile)" : "Allumer (action Bonus en combat)")}
        onClick={() => onGeste("allumer")}
        className="rounded-full border border-accent/60 px-2 py-0.5 text-xs text-accent disabled:cursor-not-allowed disabled:opacity-40"
      >
        Allumer
      </button>
    );
  }
  return (
    <span className="flex items-center gap-1">
      {lumiere.capuchon && (
        <button type="button" disabled={occupe} onClick={() => onGeste("capuchon")} className="rounded-full border border-edge px-2 py-0.5 text-xs text-ink-soft disabled:opacity-40" title="Action Bonus en combat">
          {allumee.capuchonBaisse ? "Relever le capuchon" : "Baisser le capuchon"}
        </button>
      )}
      <button
        type="button"
        disabled={occupe}
        title="Éteindre"
        onClick={() => onGeste("eteindre")}
        className="rounded-full border border-accent bg-accent/15 px-2 py-0.5 text-xs font-semibold text-accent disabled:opacity-40"
      >
        Allumée{allumee.minutes !== null ? ` · ${allumee.minutes} min` : ""} <span aria-hidden="true">✕</span>
      </button>
    </span>
  );
}

/**
 * V3-D5 — L'onglet Sac de la fiche jouable étroite.
 *
 * Aucun composant existant à réutiliser ici : contrairement à Actions et
 * Magie, le ticket ne demande pas `InventoryPanel` tel quel (718 lignes
 * d'édition complète — ajout d'objets, conteneurs, dépense de monnaie —
 * pensées pour la fiche complète, pas pour 280 px). Il demande une
 * ouverture précise (bourse + charge sur une ligne) que rien n'a
 * aujourd'hui ; le reste — équiper — reste la même mutation que
 * `InventoryPanel.updateInventoryItem`, recopiée à l'identique plutôt que
 * réimportée : un composant de 718 lignes pour une seule fonction de dix.
 */

function displayName(item: InventoryItem, itemChips: Map<string, ResolvedChipView>): string {
  const ref = itemRef(item);
  return nomDeLigne(item, ref ? itemChips.get(refIdentity(ref)) : undefined) || itemLabel(item) || "Objet";
}

export default function FicheJouableSac({
  worldSlug,
  objetsMagiques,
  inventory,
  onUpdateInventory,
  itemChips,
  encumbrance,
  currencySystem,
  lumieres,
  identification,
  rangement,
  onPhrase,
  donnees,
  force,
  liens,
}: {
  worldSlug: string;
  /** V4-59 (esquisse B) : ce que reçoit chaque fiche magique du sac, pour la puce « Choisir le sort » ; V4-196 : ses modificateurs (contenance). */
  objetsMagiques: Readonly<Record<string, { receives?: ItemReceives; modifiers?: readonly { target: string; op?: string; value?: unknown }[] }>>;
  inventory: InventoryBlockData | undefined;
  onUpdateInventory: (data: InventoryBlockData) => void;
  itemChips: Map<string, ResolvedChipView>;
  encumbrance: EncumbranceResult;
  /** V3.1-219 (ADR 0102) : le système monétaire du monde. */
  currencySystem: CurrencySystem;
  /** V4-187 (esquisse A) : la pastille de flamme ; absente, aucune (fiche sans partie). */
  lumieres?: LumieresDuSac;
  /** V4-95 (esquisse A) : « Étudier » et « Goûter » un objet non identifié ; rend le fait (ou le refus) à afficher. */
  identification?: { occupe: boolean; onGeste: (itemId: string, geste: GesteDIdentification) => Promise<string> };
  /** V4-196 (esquisse A) : ranger dans un Sac sans fond et en sortir ; absent, aucun bouton. */
  rangement?: RangementDuSac;
  /** V4-77 : écrit une phrase dans le champ du tour (goûter, étudier une plante) ; absent, aucun bouton. */
  onPhrase?: (phrase: string) => void;
  /** V4-406 : ce que la fiche a chargé du ruleset, pour la carte de butin d'un objet assemblé ; la Force, pour ses prérequis. */
  donnees: DonneesDuSac;
  force: number;
  /** V5-51 : les objets qui demandent un lien, la limite et le temps d'un lien ; le geste passe par le serveur (limite, repos, malédictions) et rend le fait ou le refus. */
  liens?: ReglesDesLiens & { objets: ReadonlySet<string>; occupe: boolean; onGeste: (itemId: string, geste: { attuned: boolean } | { equipped: boolean }) => Promise<string | null> };
}) {
  const items = useMemo(() => inventory?.items ?? [], [inventory]);
  const tm = useTranslations("fiche.monnaie");
  const tButin = useTranslations("butin");
  const pieces = piecesAffichees(inventory?.currency ?? { pp: 0, gp: 0, ep: 0, sp: 0, cp: 0 }, currencySystem, useLocale());

  const [choixOuvert, setChoixOuvert] = useState<string | null>(null);
  const [faitDeLien, setFaitDeLien] = useState<string | null>(null);
  const [refusDeLumiere, setRefusDeLumiere] = useState<string | null>(null);
  const [faitDIdentification, setFaitDIdentification] = useState<{ itemId: string; texte: string } | null>(null);
  // V4-196 : les contenants (Sac sans fond) du sac, ce qu'ils contiennent, lesquels sont dépliés, et le geste à confirmer.
  const contenances = useMemo(() => contenancesDuSac(items, Object.fromEntries(Object.entries(objetsMagiques).map(([k, v]) => [k, { modifiers: v.modifiers ?? [] }]))), [items, objetsMagiques]);
  const contenus = useMemo(() => {
    const m = new Map<string, string[]>();
    for (const c of inventory?.containers ?? []) if (contenances[c.id] !== undefined) m.set(c.id, c.contains.filter((id) => items.some((i) => i.id === id)));
    return m;
  }, [inventory, contenances, items]);
  const rangesDansUnSac = useMemo(() => new Set([...contenus.values()].flat()), [contenus]);
  const [deplies, setDeplies] = useState<ReadonlySet<string>>(new Set());
  const [aConfirmer, setAConfirmer] = useState<{ itemId: string; contenantId: string | null; texte: string } | null>(null);
  const [faitDeRangement, setFaitDeRangement] = useState<string | null>(null);

  function poidsDeLaLigne(item: InventoryItem): number {
    const ref = itemRef(item);
    const unitaire = ref?.kind === "rule" ? (rangement?.poidsParCle[ref.key] ?? 0) : ((item as { weight?: { value: number } }).weight?.value ?? 0);
    return unitaire * item.qty;
  }

  async function ranger(itemId: string, contenantId: string | null, confirmer = false) {
    if (!rangement) return;
    setFaitDeRangement(null);
    const r = await rangement.onGeste(itemId, contenantId, confirmer);
    if (r.aConfirmer) {
      setAConfirmer({ itemId, contenantId, texte: r.aConfirmer });
      return;
    }
    setAConfirmer(null);
    setFaitDeRangement(r.erreur ?? r.fait ?? null);
    if (contenantId) setDeplies((d) => new Set(d).add(contenantId));
  }
  const allumeFeu = useMemo(() => peutAllumer(items.map((i) => ({ ref: cleDeRegle(i) }))), [items]);
  const huile = useMemo(() => items.map((i) => ({ id: i.id, ref: cleDeRegle(i), qty: i.qty })), [items]);
  // V4-59 : le sort inscrit et la fiche magique posée sur la base se nomment entre parenthèses.
  const precisions = useMemo(() => items.flatMap((it) => [it.spell, it.magic]).filter((r): r is BlockReference => r !== undefined), [items]);
  const chipsPrecision = useReferenceChips(worldSlug, precisions);

  function patchItem(itemId: string, patch: Partial<InventoryItem>) {
    const base = inventory ?? { __v: 1 as const, items: [], containers: [], currency: { pp: 0, gp: 0, ep: 0, sp: 0, cp: 0 } };
    onUpdateInventory({
      ...base,
      items: base.items.map((it) => (it.id === itemId ? ({ ...it, ...patch } as InventoryItem) : it)),
    });
  }

  async function changerLeLien(itemId: string, geste: { attuned: boolean } | { equipped: boolean }) {
    if (liens) setFaitDeLien(await liens.onGeste(itemId, geste));
  }

  function toggleEquipped(itemId: string) {
    const item = items.find((it) => it.id === itemId);
    // Sans lien à nouer, c'est le port qui réveille une malédiction : le serveur doit le voir.
    if (liens?.limite === null && liens.objets.has(itemId)) return void changerLeLien(itemId, { equipped: !item?.equipped });
    patchItem(itemId, { equipped: !item?.equipped });
  }

  function precisionDe(item: InventoryItem): string | null {
    const r = item.spell ?? item.magic;
    if (!r) return null;
    const chip = chipsPrecision.get(refIdentity(r));
    return chip?.found ? chip.name : r.kind === "rule" ? r.key : null;
  }

  const pctCharge = encumbrance.capacity > 0 ? Math.round((encumbrance.carried / encumbrance.capacity) * 100) : 0;
  // Le moteur compte en livres (unité du SRD) ; l'écran affiche des kg, comme l'onglet Inventaire.
  const porteKg = lbToKg(encumbrance.carried);
  const capaciteKg = lbToKg(encumbrance.capacity);

  return (
    <div className="flex flex-col gap-2">
      {/* La bourse et la charge, sur une seule ligne : les deux choses
          qu'on vient y vérifier en jouant (auteur, 23 septembre). */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1">
          {pieces.map((p) => (
            <span
              key={p.key}
              title={p.status === "outside" ? tm("horsSysteme") : p.status === "unknown" ? tm("inconnue") : p.label}
              className={`rounded-full border border-edge px-2 py-0.5 text-xs ${p.amount > 0 ? "text-ink" : "text-ink-muted"} ${p.status !== "known" ? "italic" : ""}`}
            >
              {p.amount} {p.abbr}
              {p.status !== "known" && <span aria-hidden="true"> ?</span>}
            </span>
          ))}
        </div>

        {/* Le poids arrondi au kilo pour l'affichage : `23,5` mesure 25 px
            dans l'anneau, `24` en mesure 14 — la valeur exacte reste dans
            l'infobulle. */}
        <JaugeCirculaire
          petite
          valeur={
            <span className="flex flex-col items-center leading-none">
              <span>{Math.round(porteKg)}</span>
              <span className="w-3.5 border-t border-ink-muted" />
              <span className="text-ink-muted">{Math.round(capaciteKg)}</span>
            </span>
          }
          pct={pctCharge}
          ton={encumbrance.tier === "none" ? "accent" : "danger"}
          titre={`Charge : ${porteKg.toLocaleString("fr-FR")} / ${capaciteKg.toLocaleString("fr-FR")} kg${encumbrance.tier !== "none" ? " — encombré" : ""}`}
        />
      </div>

      {liens && <CompteDesLiens items={items} limite={liens.limite} />}
      {faitDeLien && <p role="status" className="text-xs text-ink-soft">{faitDeLien}</p>}
      {items.length === 0 && <p className="text-sm text-ink-muted">Le sac est vide.</p>}
      {items.filter((item) => !rangesDansUnSac.has(item.id)).map((item) => {
        const recu = recuDeLaLigne(item, objetsMagiques);
        const contenance = contenances[item.id];
        const dedans = contenus.get(item.id) ?? [];
        const deplie = deplies.has(item.id);
        const sacs = Object.keys(contenances).filter((id) => id !== item.id);
        const ref = itemRef(item);
        const precision = precisionDe(item);
        const butin = carteDeLaLigne(item, items, donnees, (i) => nomsDeLaCarte(i, itemChips));
        return (
          <div key={item.id} className="flex flex-col gap-1.5 rounded-md border border-edge p-2">
            <div className="flex items-start justify-between gap-2">
              <div className="flex min-w-0 flex-col">
                {contenance !== undefined ? (
                  <button
                    type="button"
                    aria-expanded={deplie}
                    onClick={() => setDeplies((d) => { const n = new Set(d); if (n.has(item.id)) n.delete(item.id); else n.add(item.id); return n; })}
                    className="flex items-center gap-1 truncate text-left text-sm text-ink"
                  >
                    <span aria-hidden="true" className="text-ink-muted">{deplie ? "▾" : "▸"}</span>
                    <span className="truncate font-semibold">{displayName(item, itemChips)}</span>
                  </button>
                ) : butin ? (
                  <NomDeButin worldSlug={worldSlug} carte={butin.carte} portee={butin.portee} cleDeBase={ref?.kind === "rule" ? ref.key : null} libelle={displayName(item, itemChips)} force={force} />
                ) : (
                  <span className="truncate text-sm text-ink">{displayName(item, itemChips)}</span>
                )}
                {precision && <span className="truncate text-xs text-ink-muted">({precision})</span>}
                {item.qty !== 1 && <span className="text-xs text-ink-muted">× {item.qty}</span>}
                <PlanteDuSac item={item} onPhrase={onPhrase} />
                {item.made?.read === false && onPhrase && (
                  <button type="button" onClick={() => onPhrase(tButin("lirePhrase", { nom: displayName(item, itemChips) }))} className="w-fit rounded-full border border-accent/50 bg-accent/10 px-2 py-0.5 text-xs text-accent transition-colors hover:bg-accent/20">
                    {tButin("lire")}
                  </button>
                )}
                {(estNonIdentifie(item) || item.curse_known) && (
                  <PastilleObjetInconnu
                    inconnu={estNonIdentifie(item)}
                    maudit={item.curse_known === true}
                    peutGouter={potionInconnueVue(item)}
                    {...(identification ? { occupe: identification.occupe, onGeste: (g: GesteDIdentification) => void identification.onGeste(item.id, g).then((texte) => setFaitDIdentification({ itemId: item.id, texte })) } : {})}
                  />
                )}
                {faitDIdentification?.itemId === item.id && <span className="text-xs text-ink-soft">{faitDIdentification.texte}</span>}
              </div>
              <div className="flex shrink-0 items-center gap-2">
                {(() => {
                  const lumiere = lumieres ? lumiereDeLObjet(cleDeRegle(item)) : null;
                  if (!lumiere || !lumieres) return null;
                  return (
                    <PastilleDeFlamme
                      lumiere={lumiere}
                      allumee={lumieres.allumees[item.id]}
                      manque={!allumeFeu ? "Il faut une boîte d'allume-feu" : flasqueDHuile(lumiere, huile) === undefined ? "Il faut une flasque d'huile" : null}
                      occupe={lumieres.occupe ?? false}
                      onGeste={(geste) => {
                        setRefusDeLumiere(null);
                        void lumieres.onGeste(item.id, geste).then(setRefusDeLumiere);
                      }}
                    />
                  );
                })()}
                {rangement && sacs.length === 1 && (
                  <button type="button" disabled={rangement.occupe} onClick={() => void ranger(item.id, sacs[0]!)} title={`Ranger dans ${displayName(items.find((i) => i.id === sacs[0])!, itemChips)}`} className="rounded-full border border-accent/60 px-2 py-0.5 text-xs text-accent disabled:opacity-40">
                    Ranger
                  </button>
                )}
                {liens && liens.limite !== null && liens.objets.has(item.id) && (
                  <PastilleDuLien item={item} temps={liens.temps} occupe={liens.occupe} onBasculer={() => void changerLeLien(item.id, { attuned: !(item.attuned || item.bonding) })} />
                )}
                {recu && <PuceChoixRecu recoit={recu} ouvert={choixOuvert === item.id} onBasculer={() => setChoixOuvert((o) => (o === item.id ? null : item.id))} />}
                <Checkbox aria-label={`Équiper ${displayName(item, itemChips)}`} checked={item.equipped ?? false} onChange={() => toggleEquipped(item.id)} />
              </div>
            </div>
            {rangement && sacs.length > 1 && (
              <div className="flex flex-wrap gap-1">
                {sacs.map((sacId) => (
                  <button key={sacId} type="button" disabled={rangement.occupe} onClick={() => void ranger(item.id, sacId)} className="rounded-full border border-accent/60 px-2 py-0.5 text-xs text-accent disabled:opacity-40">
                    Ranger dans {displayName(items.find((i) => i.id === sacId)!, itemChips)}
                  </button>
                ))}
              </div>
            )}
            {contenance !== undefined && (() => {
              const poidsDedans = dedans.reduce((t, id) => t + poidsDeLaLigne(items.find((i) => i.id === id)!), 0);
              const pct = Math.min(100, Math.round((poidsDedans / contenance) * 100));
              return (
                <div className="flex flex-col gap-1">
                  <div className="flex items-center justify-between text-xs text-ink-muted">
                    <span>{dedans.length === 0 ? "Vide" : `${dedans.length} objet${dedans.length > 1 ? "s" : ""} dedans`}</span>
                    <span title={`${poidsDedans} / ${contenance} lb`}>
                      {Math.round(lbToKg(poidsDedans))} / {Math.round(lbToKg(contenance))} kg
                    </span>
                  </div>
                  <div className="h-1.5 overflow-hidden rounded-full bg-panel-sunken" aria-hidden="true">
                    <div className={`h-full ${pct >= 100 ? "bg-danger" : "bg-accent"}`} style={{ width: `${pct}%` }} />
                  </div>
                  {deplie &&
                    dedans.map((id) => {
                      const dedansItem = items.find((i) => i.id === id)!;
                      return (
                        <div key={id} className="flex items-center justify-between gap-2 border-t border-edge pl-4 pt-1 text-xs">
                          <span className="truncate text-ink-soft">
                            {displayName(dedansItem, itemChips)}
                            {dedansItem.qty !== 1 && <span className="text-ink-muted"> × {dedansItem.qty}</span>}
                          </span>
                          {rangement && (
                            <button type="button" disabled={rangement.occupe} onClick={() => void ranger(id, null)} title="En combat, sortir un objet du sac demande l'action Utilisation" className="shrink-0 rounded-full border border-edge px-2 py-0.5 text-ink-soft disabled:opacity-40">
                              Sortir
                            </button>
                          )}
                        </div>
                      );
                    })}
                </div>
              );
            })()}
            {recu && ref && choixOuvert === item.id && (
              <ChampChoixRecu
                worldSlug={worldSlug}
                recoit={recu}
                onChoisir={(cle) => {
                  setChoixOuvert(null);
                  patchItem(item.id, ligneAvecLeRecu(recu, ref, cle));
                }}
              />
            )}
          </div>
        );
      })}
      {faitDeRangement && <p className="text-xs text-ink-soft">{faitDeRangement}</p>}
      <ConfirmDialog
        open={aConfirmer !== null}
        title="Le sac serait perdu"
        message={aConfirmer ? `Si le geste se fait : ${aConfirmer.texte}` : ""}
        confirmLabel="Le faire quand même"
        cancelLabel="Renoncer"
        danger
        onConfirm={() => aConfirmer && void ranger(aConfirmer.itemId, aConfirmer.contenantId, true)}
        onCancel={() => setAConfirmer(null)}
      />
      {refusDeLumiere && (
        <p role="alert" className="text-xs text-danger">
          {refusDeLumiere}
        </p>
      )}
      {items.length > 0 && <p className="text-xs text-ink-muted">La case équipe l&apos;objet — une arme équipée entre dans Actions.</p>}
    </div>
  );
}
