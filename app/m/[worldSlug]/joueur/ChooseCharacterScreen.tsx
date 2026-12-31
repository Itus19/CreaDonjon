"use client";

import { useEffect, useRef, useState, useTransition, type KeyboardEvent, type PointerEvent } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { claimCharacterAction } from "./actions";
import type { ChooseStart } from "@/src/core/campaigns/claimable";
import type { CartePersonnage } from "@/src/server/services/choixPersonnage";
import ContenuCartePersonnage from "@/components/shell/ContenuCartePersonnage";
import ContenuCartePersonnageTire from "@/components/shell/ContenuCartePersonnageTire";
import type { CartePersonnageTire } from "@/src/server/services/personnagesTires";
import { jouerPersonnageTireAction, retirerPersonnageAction } from "./personnagesTiresActions";
import {
  decalage,
  directionGlisse,
  indexDepart,
  indexPrecedent,
  indexSuivant,
  prenom,
  rolePosition,
} from "@/lib/ui/carrousel";

/**
 * Écran « Choisis ton personnage » (V3.1-82, C2) : un carrousel. Les cartes
 * et la carte de départ viennent du serveur (V3.1-100 : lien nominatif → ce
 * PJ seul) ; ce composant ne filtre rien. « Nouveau personnage » est la
 * dernière carte. Un seul bouton : jouer le PJ centré, ou créer le sien.
 *
 * V3.1-83 : un PJ sans fiche (`identite: null`) ne se réclame pas au clic.
 * Le bouton ouvre l'assistant sur lui, et la réclamation se fait à la
 * validation : annuler ne laisse aucune réclamation orpheline.
 *
 * V3.2-206 (esquisse A) : en partie solo, un personnage tiré au sort par
 * classe suit la carte « Nouveau personnage » ; le carrousel étant circulaire,
 * « Nouveau » s'ouvre entre le dernier et le premier. Sans barre latérale
 * (V3.2-205), deux voisines de chaque côté. « Retirer au sort » change la
 * carte centrée ; « Jouer » crée sa fiche côté serveur.
 */
type Item = { kind: "pj"; carte: CartePersonnage } | { kind: "nouveau" } | { kind: "tire"; carte: CartePersonnageTire };

const cleItem = (item: Item) => (item.kind === "pj" ? item.carte.entityId : item.kind === "tire" ? `tire:${item.carte.classKey}` : "nouveau");
export default function ChooseCharacterScreen({
  worldSlug,
  worldName,
  campaignName,
  cartes,
  startOn,
  tires = [],
}: {
  worldSlug: string;
  worldName: string;
  campaignName: string;
  cartes: CartePersonnage[];
  startOn: ChooseStart;
  /** V3.2-206 : les personnages tirés au sort d'une partie solo (vide ailleurs). */
  tires?: CartePersonnageTire[];
}) {
  const t = useTranslations("choixPersonnage");
  const router = useRouter();
  const [index, setIndex] = useState(() =>
    indexDepart(
      startOn,
      cartes.map((c) => c.entityId)
    )
  );
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const departX = useRef<number | null>(null);
  const aGlisse = useRef(false);

  // V3.2-206 : « Retirer au sort » remplace la carte d'une classe ; la liste du serveur reste la base.
  const [retires, setRetires] = useState<Record<string, CartePersonnageTire>>({});
  const [retirage, startRetirage] = useTransition();
  const items: Item[] = [
    ...cartes.map((carte) => ({ kind: "pj" as const, carte })),
    { kind: "nouveau" as const },
    ...tires.map((carte) => ({ kind: "tire" as const, carte: retires[carte.classKey] ?? carte })),
  ];
  // La carte « Nouveau » suit les PJ ouverts : `total` = PJ + 1 (+ tirés). La liste peut raccourcir après un rechargement.
  const total = items.length;
  const courant = Math.min(index, total - 1);
  const itemCourant = items[courant] ?? { kind: "nouveau" as const };
  const carteCourante = itemCourant.kind === "pj" ? itemCourant.carte : null;
  const tireCourant = itemCourant.kind === "tire" ? itemCourant.carte : null;
  const seule = total === 1;
  const portee = tires.length > 0 ? 2 : 1;

  function aller(i: number) {
    setError(null);
    setIndex(i);
  }

  function jouerOuCreer() {
    if (pending) return;
    if (tireCourant) {
      setError(null);
      startTransition(async () => {
        const result = await jouerPersonnageTireAction(worldSlug, { classKey: tireCourant.classKey, compteur: tireCourant.compteur });
        if (result?.error) setError(result.error);
      });
      return;
    }
    if (!carteCourante) {
      router.push(`/m/${worldSlug}/joueur/nouveau-personnage`);
      return;
    }
    if (carteCourante.identite === null) {
      router.push(`/m/${worldSlug}/joueur/nouveau-personnage?pj=${carteCourante.entityId}`);
      return;
    }
    setError(null);
    startTransition(async () => {
      const result = await claimCharacterAction(worldSlug, carteCourante.entityId);
      if (result?.error) {
        setError(result.error);
        // Recharge la liste (le PJ pris n'y est plus) par une navigation vers la même page : `router.refresh()` ferait monter le cliquet du câblage (C5).
        router.replace(`/m/${worldSlug}/joueur`);
      }
    });
  }

  function retirer() {
    if (pending || retirage || !tireCourant) return;
    setError(null);
    startRetirage(async () => {
      const result = await retirerPersonnageAction(worldSlug, { classKey: tireCourant.classKey, compteur: tireCourant.compteur + 1 });
      if ("error" in result) setError(result.error);
      else setRetires((r) => ({ ...r, [result.carte.classKey]: result.carte }));
    });
  }

  /** ← → font tourner, Entrée déclenche le bouton. Rend vrai si la touche a servi. */
  function toucheCarrousel(key: string): boolean {
    if (key === "ArrowLeft" && !seule) aller(indexPrecedent(courant, total));
    else if (key === "ArrowRight" && !seule) aller(indexSuivant(courant, total));
    else if (key === "Enter") jouerOuCreer();
    else return false;
    return true;
  }

  function surTouche(e: KeyboardEvent<HTMLDivElement>) {
    if (toucheCarrousel(e.key)) e.preventDefault();
  }

  // Le clavier fonctionne aussi sans avoir mis le carrousel au point : un
  // `autoFocus` lui dessinait son anneau dès le chargement, même pour qui
  // n'utilise que la souris. Une frappe dans un champ ou sur un bouton garde
  // son sens habituel ; le carrousel au point a sa propre écoute.
  const toucheRef = useRef(toucheCarrousel);
  useEffect(() => {
    toucheRef.current = toucheCarrousel;
  });
  useEffect(() => {
    function surToucheFenetre(e: globalThis.KeyboardEvent) {
      const cible = e.target instanceof HTMLElement ? e.target : null;
      if (cible?.closest("input, textarea, select, button, a, [contenteditable='true'], [aria-roledescription='carrousel']")) return;
      if (toucheRef.current(e.key)) e.preventDefault();
    }
    window.addEventListener("keydown", surToucheFenetre);
    return () => window.removeEventListener("keydown", surToucheFenetre);
  }, []);

  function surAppui(e: PointerEvent<HTMLDivElement>) {
    departX.current = e.clientX;
    aGlisse.current = false;
  }

  function surRelache(e: PointerEvent<HTMLDivElement>) {
    if (departX.current === null || seule) return;
    const direction = directionGlisse(e.clientX - departX.current);
    departX.current = null;
    if (direction === 0) return;
    aGlisse.current = true;
    aller(direction === 1 ? indexSuivant(courant, total) : indexPrecedent(courant, total));
  }

  const fleche =
    "absolute top-1/2 z-20 hidden h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full border border-edge bg-panel text-lg text-ink-soft backdrop-blur-[var(--blur)] transition-colors hover:bg-panel-raised motion-reduce:transition-none";
  // Phones et ordinateurs : flèches ; tablettes (md à lg) : on glisse.
  const flecheVisible = "flex md:hidden lg:flex";

  return (
    <div className={`mx-auto flex w-full flex-col gap-4 ${tires.length > 0 ? "max-w-6xl" : "max-w-4xl"}`}>
      <div className="text-center">
        <h1 className="block-title text-base">{t("titre")}</h1>
        <p className="text-xs text-ink-muted">
          {tires.length > 0 ? t(tires[0]?.sansClasse ? "introSoloOrigines" : "introSolo", { monde: worldName }) : t("intro", { monde: worldName, campagne: campaignName, n: cartes.length })}
        </p>
      </div>

      <div
        role="group"
        aria-roledescription="carrousel"
        aria-label={t("carrousel")}
        tabIndex={0}
        onKeyDown={surTouche}
        onPointerDown={surAppui}
        onPointerUp={surRelache}
        onPointerCancel={() => {
          departX.current = null;
        }}
        className="relative h-[470px] touch-pan-y select-none overflow-hidden rounded-lg [--w:250px] focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent md:h-[500px] md:[--w:280px] lg:h-[540px] lg:[--w:320px]"
      >
        {!seule && (
          <button
            type="button"
            aria-label={t("precedent")}
            onClick={() => aller(indexPrecedent(courant, total))}
            className={`${fleche} ${flecheVisible} left-2`}
          >
            ‹
          </button>
        )}

        {items.map((item, i) => {
          const d = decalage(i, courant, total);
          const role = rolePosition(d, portee);
          const centre = role === "centre";
          const nom = item.kind === "pj" ? item.carte.entityName : item.kind === "tire" ? item.carte.nom : t("nouveauNom");
          return (
            <div
              key={cleItem(item)}
              aria-hidden={role === "masquee" ? true : undefined}
              aria-current={centre ? "true" : undefined}
              aria-label={role === "voisine" ? t("aller", { nom }) : undefined}
              onClick={() => {
                if (aGlisse.current) {
                  aGlisse.current = false;
                  return;
                }
                if (role === "voisine") aller(i);
              }}
              style={{
                transform: `translate(calc(-50% + ${d} * (var(--w) + 24px)), -50%) scale(${centre ? 1 : 0.8})`,
                opacity: centre ? 1 : role === "voisine" ? (Math.abs(d) === 1 ? 0.45 : 0.2) : 0,
                filter: centre ? "none" : "saturate(0.5)",
                zIndex: 10 - Math.min(Math.abs(d), 10),
              }}
              className={`absolute left-1/2 top-1/2 flex w-[var(--w)] flex-col overflow-hidden rounded-2xl border bg-panel backdrop-blur-[var(--blur)] transition-[transform,opacity,filter] duration-300 motion-reduce:transition-none ${
                item.kind === "nouveau" ? "border-dashed border-edge-strong" : "border-edge"
              } ${centre ? "border-accent shadow-[0_0_32px_-6px_var(--accent)]" : ""} ${
                role === "voisine" ? "cursor-pointer" : ""
              } ${role === "masquee" ? "pointer-events-none" : ""}`}
            >
              {item.kind === "tire" ? <ContenuCartePersonnageTire carte={item.carte} /> : <ContenuCartePersonnage carte={item.kind === "pj" ? item.carte : null} />}
            </div>
          );
        })}

        {!seule && (
          <button
            type="button"
            aria-label={t("suivant")}
            onClick={() => aller(indexSuivant(courant, total))}
            className={`${fleche} ${flecheVisible} right-2`}
          >
            ›
          </button>
        )}
      </div>

      {!seule && (
        <div className="flex items-center justify-center gap-2">
          {items.map((item, i) => (
            <button
              key={cleItem(item)}
              type="button"
              aria-label={t("aller", { nom: item.kind === "pj" ? item.carte.entityName : item.kind === "tire" ? item.carte.nom : t("nouveauNom") })}
              aria-current={i === courant ? "true" : undefined}
              onClick={() => aller(i)}
              className={`h-2 rounded-full transition-all motion-reduce:transition-none ${
                i === courant ? "w-6 bg-accent" : "w-2 bg-edge-strong hover:bg-ink-muted"
              }`}
            />
          ))}
        </div>
      )}

      {error && (
        <p role="alert" className="text-center text-sm text-danger">
          {error}
        </p>
      )}

      <button
        type="button"
        onClick={jouerOuCreer}
        disabled={pending}
        className={`mx-auto w-full rounded-full bg-accent ${tireCourant ? "mb-2" : "mb-20"} px-5 py-2.5 text-sm font-semibold text-accent-ink transition-opacity hover:opacity-90 disabled:opacity-50 md:mb-0 md:w-auto md:min-w-64`}
      >
        {pending
          ? tireCourant
            ? t("creationEnCours")
            : t("reclamationEnCours")
          : tireCourant
            ? t("jouer", { prenom: prenom(tireCourant.nom) })
            : !carteCourante
            ? t("creer")
            : carteCourante.identite === null
              ? t("jouerCreer", { prenom: prenom(carteCourante.entityName) })
              : t("jouer", { prenom: prenom(carteCourante.entityName) })}
      </button>
      {tireCourant && (
        <button
          type="button"
          onClick={retirer}
          disabled={pending || retirage}
          className="mx-auto -mt-2 mb-20 rounded-full px-3 py-1 text-sm text-accent transition-colors hover:bg-panel-raised disabled:opacity-50 md:mb-0"
        >
          {retirage ? t("retirageEnCours") : t("retirer")}
        </button>
      )}
    </div>
  );
}
