"use client";

import { useCallback, useMemo, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import type { GeneratedWorldBlockData } from "@/src/core/schemas/blocks/generatedWorld";
import { COORD_SCALE, type MapGeometryBlockData } from "@/src/core/schemas/blocks/mapGeometry";
import type { PalierRetouche, Retouche, RetoucheDuMonde } from "@/src/core/schemas/blocks/mapEdits";
import type { AdresseDeRetouche } from "@/src/core/schemas/retoucheDemandee";
import { celluleDe } from "@/src/core/worldgen/climatDeLaCarte";
import { lieuxDuResume } from "@/src/core/worldgen/history/pagesDesLieux";
import type { MapView } from "@/src/core/worldgen/mapView";
import { retoucherLeMonde } from "@/src/core/worldgen/retouches/monde";
import type { ContreePourLeMj, VillePourLeMj } from "@/src/server/services/retouchesDeLaCarte";
import { aRetirerDeLaCase, brouillonNeuf, demandeDe, EN_GLISSANT, estEntame, PINCEAUX, pourReposer, REGLAGES, toucher, type Brouillon, type Pinceau, type Toucher } from "@/lib/carte/outilCarte";
import { creerLaPage, lireContree, lireVille, poser, retirer, type Reponse } from "@/lib/carte/retouchesApi";
import CarteDuMonde from "@/components/carte/CarteDuMonde";
import Contree from "@/components/carte/Contree";
import ListeDesRetouches from "@/components/carte/ListeDesRetouches";
import PlanDeVille from "@/components/carte/PlanDeVille";
import ReglagesDuPinceau, { pastille } from "@/components/carte/ReglagesDuPinceau";
import { Bandeau } from "@/components/shell/combat/plan/BandeauDePose";

/**
 * V5-14 (esquisse R1, ADR 0222, specs/grammaire-des-mecaniques.md §2.3) — le MJ
 * retouche la carte : il descend du monde à la contrée puis à la ville, prend un
 * pinceau, montre où, et valide. Le tirage n'est jamais modifié ; chaque
 * retouche se retire dans la liste.
 *
 * Aucune lecture avant un geste (docs/CABLAGE.md C1) : un palier se lit quand on
 * l'ouvre et après une retouche ; le monde se redessine sans rien demander.
 */
type Ouvert = { palier: "monde" } | { palier: "contree" | "ville"; siteId: string };
type Lu = { contree: ContreePourLeMj | null; ville: VillePourLeMj | null };

export default function AtelierDeLaCarte({
  worldSlug,
  geometry,
  view,
  tire,
  edits,
  orphelines,
  onEdits,
}: {
  worldSlug: string;
  /** La carte retouchée, et son dessin entier. */
  geometry: MapGeometryBlockData;
  view: MapView;
  /** Le monde tiré : il nomme encore ce qu'une retouche a renommé ou retiré. */
  tire: GeneratedWorldBlockData;
  edits: RetoucheDuMonde[];
  orphelines: readonly string[];
  onEdits: (edits: RetoucheDuMonde[]) => void;
}) {
  const t = useTranslations("retouches");
  const [ouvert, setOuvert] = useState<Ouvert>({ palier: "monde" });
  const [lu, setLu] = useState<Lu>({ contree: null, ville: null });
  const [brouillon, setBrouillon] = useState<Brouillon | null>(null);
  const [reglages, setReglages] = useState(REGLAGES);
  const [occupe, setOccupe] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const [sansPage, setSansPage] = useState(false);
  const demandee = useRef(0);

  const siteId = ouvert.palier === "monde" ? null : ouvert.siteId;
  const noms = useMemo(() => {
    const present = retoucherLeMonde(tire, edits).carte;
    return new Map([...lieuxDuResume(tire.history), ...tire.world.sites, ...lieuxDuResume(present.history), ...present.world.sites].map((x) => [x.id, x.name]));
  }, [tire, edits]);
  const nomDe = useCallback((id: string) => lu.contree?.noms[id] ?? [...(lu.contree?.lieux ?? []), ...(lu.ville?.lieux ?? [])].find((l) => l.id === id)?.nom ?? noms.get(id) ?? null, [lu, noms]);
  const nomDuPays = siteId === null ? "" : (nomDe(siteId) ?? "");

  /** Lit un palier ; seule la dernière demande compte. */
  const lire = async (o: Ouvert): Promise<void> => {
    if (o.palier === "monde") return;
    const numero = ++demandee.current;
    setOccupe(true);
    const r: Reponse<Partial<Lu>> = o.palier === "contree" ? await lireContree(worldSlug, o.siteId) : await lireVille(worldSlug, o.siteId);
    if (numero !== demandee.current) return;
    setOccupe(false);
    setSansPage(!r.ok && r.raison === "sans_page");
    setErreur(r.ok || r.raison === "sans_page" ? null : (r.message ?? t("echec")));
    setLu((avant) => ({ ...avant, [o.palier]: r.ok ? (r.corps[o.palier] ?? null) : null }));
  };
  const ouvrir = (o: Ouvert) => {
    demandee.current++;
    setOccupe(false);
    setOuvert(o);
    setBrouillon(null);
    setErreur(null);
    setSansPage(false);
    if (o.palier !== "monde") {
      setLu((avant) => ({ contree: o.palier === "contree" ? null : avant.contree, ville: null }));
      void lire(o);
    }
  };

  const prendre = (pinceau: Pinceau, remplace: AdresseDeRetouche | null = null) => {
    setErreur(null);
    setReglages((r) => ({ ...r, retirer: false, nom: "", page: "" }));
    setBrouillon(brouillonNeuf(ouvert.palier, ouvert.palier === "ville" ? ouvert.siteId : null, pinceau, remplace));
  };
  const montrer = (quoi: Toucher) => {
    if (!brouillon || occupe) return;
    setErreur(null);
    const suite = toucher(brouillon, reglages, quoi);
    setBrouillon(suite);
    // Renommer part du nom d'aujourd'hui.
    const cible = suite.cibles[0];
    if (suite.pinceau === "renommer" && cible && cible.id !== brouillon.cibles[0]?.id) setReglages((r) => ({ ...r, nom: cible.nom }));
  };

  const vueDuPays = lu.contree?.view ?? null;
  const retrait = brouillon?.palier === "contree" && brouillon.pinceau === "retirer" && brouillon.cases[0] && vueDuPays ? aRetirerDeLaCase(vueDuPays, brouillon.cases[0]) : null;
  const epingle = retrait?.genre === "epingle" ? [...(lu.contree?.retouches ?? [])].reverse().find((x) => x.retouche.op === "lieu-epingler" && x.retouche.valeur.entity.id === retrait.id) : undefined;
  const demande = brouillon && demandeDe(brouillon, reglages, retrait);

  /** Un geste envoyé, puis le palier ouvert relu. */
  const envoyer = async (geste: () => Promise<Reponse<{ monde: RetoucheDuMonde[] }>>) => {
    setOccupe(true);
    setErreur(null);
    const r = await geste();
    if (!r.ok) {
      setErreur(r.message ?? t("echec"));
      return setOccupe(false);
    }
    onEdits(r.corps.monde);
    // Le pinceau reste en main : on pose souvent plusieurs choses d'affilée.
    setBrouillon((b) => b && brouillonNeuf(b.palier, b.siteId, b.pinceau));
    setReglages((x) => ({ ...x, nom: "" }));
    if (ouvert.palier === "monde") setOccupe(false);
    else await lire(ouvert);
  };
  const valider = () => {
    if (epingle) return void envoyer(() => retirer(worldSlug, { id: epingle.retouche.id, siteId: epingle.siteId }));
    if (demande) void envoyer(() => poser(worldSlug, demande, brouillon?.remplace ?? null));
  };
  const reposer = (adresse: AdresseDeRetouche, r: Retouche) => {
    const p = pourReposer(r);
    if (!p) return;
    prendre(p.pinceau, adresse);
    setReglages((x) => ({ ...x, ...p.reglages }));
  };

  const apercu = () => {
    if (!brouillon) return null;
    if (brouillon.pinceau === "retirer" && brouillon.palier === "contree" && brouillon.cases[0]) {
      return retrait ? { texte: t(`aRetirer.${retrait.genre}`, { nom: nomDe(retrait.id) ?? "" }), refus: false } : { texte: t("aRetirer.rien"), refus: true };
    }
    const n = brouillon.cellules.length || (EN_GLISSANT.has(brouillon.pinceau) ? brouillon.cases.length : 0);
    if (n > 0) return { texte: t(brouillon.cellules.length > 0 ? "detail.cellules" : "detail.cases", { n }), refus: false };
    if (brouillon.cibles.length > 0) return { texte: brouillon.cibles.map((c) => c.nom).join(" · "), refus: false };
    return brouillon.points.length + brouillon.cases.length > 0 ? { texte: t("place"), refus: false } : null;
  };

  /** Le centre d'une cellule, en point de la carte. */
  const centre = (c: number) => ({ x: geometry.cells.center[2 * c]!, y: geometry.cells.center[2 * c + 1]! });
  const consigne = brouillon ? t(`consigne.${brouillon.palier}.${brouillon.pinceau}` as Parameters<typeof t>[0]) : "";
  const auMonde = brouillon?.palier === "monde" ? brouillon : null;
  const marquesDuMonde = useMemo(
    () => (auMonde ? [...auMonde.points, ...auMonde.cellules.map(centre), ...auMonde.cibles.flatMap((c) => geometry.sites.filter((s) => s.id === c.id).map((s) => ({ x: s.x, y: s.y })))] : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `centre` ne lit que `geometry`
    [auMonde, geometry]
  );
  const kmParPoint = geometry.kmPerUnit / COORD_SCALE;

  const liste: { siteId: string | null; retouche: Retouche }[] = ouvert.palier === "monde" ? edits.map((retouche) => ({ siteId: null, retouche })) : ((ouvert.palier === "contree" ? lu.contree : lu.ville)?.retouches ?? []);
  const perdues = new Set(ouvert.palier === "monde" ? orphelines : ((ouvert.palier === "contree" ? lu.contree : lu.ville)?.orphelines ?? []));
  const fil: { palier: PalierRetouche; nom: string }[] = [
    { palier: "monde", nom: t("fil.monde") },
    ...(ouvert.palier === "monde" ? [] : [{ palier: "contree" as const, nom: t("fil.contree", { nom: nomDuPays }) }]),
    ...(ouvert.palier === "ville" ? [{ palier: "ville" as const, nom: nomDuPays }] : []),
  ];
  const lisible = ouvert.palier === "monde" || (ouvert.palier === "contree" ? lu.contree : lu.ville) !== null;

  return (
    <div className="flex flex-col gap-2" data-testid="atelier-de-la-carte">
      <p className="text-xs text-ink-soft">{t("mode")}</p>
      <nav aria-label={t("fil.titre")} className="flex flex-wrap items-center gap-1 text-sm">
        {fil.map((c, k) => (
          <span key={c.palier} className="flex items-center gap-1">
            {k > 0 && <span aria-hidden="true" className="text-ink-muted">›</span>}
            {k === fil.length - 1 ? (
              <span aria-current="page" className="px-1 font-semibold text-ink">{c.nom}</span>
            ) : (
              <button type="button" className="min-h-8 rounded-md px-1 text-accent hover:underline" onClick={() => ouvrir(c.palier === "monde" ? { palier: "monde" } : { palier: c.palier, siteId: siteId! })}>
                {c.nom}
              </button>
            )}
          </span>
        ))}
      </nav>
      {lisible && (
        <div role="group" aria-label={t("pinceaux")} className="flex items-center gap-2 overflow-x-auto py-1" data-testid="pinceaux-de-la-carte">
          {PINCEAUX[ouvert.palier].map((p) => {
            const pris = brouillon?.pinceau === p;
            return (
              <button key={p} type="button" aria-pressed={pris} disabled={occupe} onClick={() => (pris ? setBrouillon(null) : prendre(p))} className={pastille(pris)}>
                {t(`pinceau.${p}`)}
              </button>
            );
          })}
        </div>
      )}
      <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_16rem]">
        <div className="flex min-w-0 flex-col gap-2">
          {ouvert.palier === "monde" && (
            <div className="h-[28rem]">
              <CarteDuMonde
                view={view}
                garderLaVue
                onVille={(id) => ouvrir({ palier: "contree", siteId: id })}
                pinceau={
                  auMonde
                    ? {
                        marques: marquesDuMonde,
                        glisse: EN_GLISSANT.has(auMonde.pinceau),
                        onToucher: (point, ville) => montrer({ palier: "monde", point, ville, cellule: celluleDe(geometry, point), case: { i: Math.max(0, Math.floor(point.x * kmParPoint)), j: Math.max(0, Math.floor(point.y * kmParPoint)) } }),
                      }
                    : undefined
                }
              />
            </div>
          )}
          {ouvert.palier === "contree" && lu.contree && (
            <Contree
              nom={nomDuPays}
              view={lu.contree.view}
              ici={null}
              ouvrables={new Set(lu.contree.view.villes.map((v) => v.id))}
              onOuvrir={(id) => ouvrir({ palier: "ville", siteId: id })}
              onIci={() => {}}
              onRemonter={() => ouvrir({ palier: "monde" })}
              legende={t("legende.contree")}
              pinceau={
                brouillon
                  ? {
                      consigne,
                      marques: brouillon.cases.map((c) => ({ x: c.i, y: c.j })),
                      glisse: EN_GLISSANT.has(brouillon.pinceau),
                      onToucher: (p) => {
                        const la = { i: p.x, j: p.y };
                        // Les lieux qu'on renomme ou déplace sont ceux du monde ; un lieu épinglé se repose par sa retouche.
                        const lieu = lu.contree!.view.lieux.filter((l) => l.id.startsWith("lieu:")).find((l) => Math.abs(l.i - la.i) <= 1 && Math.abs(l.j - la.j) <= 1);
                        montrer({ palier: "contree", case: la, lieu: lieu ? { id: lieu.id, nom: lieu.nom } : null });
                      },
                    }
                  : undefined
              }
            />
          )}
          {ouvert.palier === "ville" && lu.ville && (
            <PlanDeVille
              nom={nomDuPays}
              view={lu.ville.view}
              libelles={{ titre: t("legende.plan", { nom: nomDuPays }), ici: "", echelle: t("legende.echelle"), aucunLieu: t("sansLieuEnVille"), legende: t("legende.ville") }}
              onOuvrir={() => {}}
              onIci={() => {}}
              onRemonter={() => ouvrir({ palier: "contree", siteId: ouvert.siteId })}
              pinceau={brouillon ? { consigne, marques: brouillon.points, relie: brouillon.pinceau === "mur", glisse: false, onToucher: (point) => montrer({ palier: "ville", point: { x: Math.round(point.x * 10) / 10, y: Math.round(point.y * 10) / 10 } }) } : undefined}
            />
          )}
          {!lisible && !sansPage && !erreur && <p className="text-sm text-ink-soft">{t("lecture")}</p>}
          {sansPage && ouvert.palier === "ville" && (
            <div className="flex flex-col items-start gap-2 rounded-lg border border-edge p-3">
              <p className="text-sm text-ink">{t("sansPage", { nom: nomDuPays })}</p>
              <button
                type="button"
                className={pastille(false)}
                disabled={occupe}
                onClick={async () => {
                  setOccupe(true);
                  const r = await creerLaPage(worldSlug, ouvert.siteId);
                  if (r.ok) return lire(ouvert);
                  setOccupe(false);
                  setErreur(r.message ?? t("echec"));
                }}
              >
                {t("creerLaPage")}
              </button>
            </div>
          )}
          {erreur && !brouillon && (
            <p role="alert" className="text-sm text-danger">
              {erreur}
            </p>
          )}
          {brouillon && (
            // Il reste sous les yeux quand la carte est plus haute que l'écran.
            <div className="sticky bottom-2 z-10 rounded-xl bg-panel">
            <Bandeau consigne={consigne} apercu={apercu()} erreur={erreur} occupe={occupe} pret={(demande !== null || epingle !== undefined) && !occupe} onAnnuler={() => setBrouillon(estEntame(brouillon) ? brouillonNeuf(brouillon.palier, brouillon.siteId, brouillon.pinceau, brouillon.remplace) : null)} onValider={valider}>
              <ReglagesDuPinceau
                palier={brouillon.palier}
                pinceau={brouillon.pinceau}
                reglages={reglages}
                pages={(brouillon.palier === "ville" ? lu.ville : lu.contree)?.lieux ?? []}
                occupe={occupe}
                onChanger={(r) => {
                  setReglages((x) => ({ ...x, ...r }));
                  // Poser et retirer un mur ne montrent pas la même chose : on recommence.
                  if (r.retirer !== undefined) setBrouillon((b) => b && brouillonNeuf(b.palier, b.siteId, b.pinceau, b.remplace));
                }}
              />
            </Bandeau>
            </div>
          )}
        </div>
        <section aria-label={t(`liste.${ouvert.palier}`)} className="flex flex-col gap-2">
          <h4 className="text-sm font-semibold text-ink">{t(`liste.${ouvert.palier}`)}</h4>
          <ListeDesRetouches retouches={liste} orphelines={perdues} nomDe={nomDe} occupe={occupe} onRetirer={(a) => void envoyer(() => retirer(worldSlug, a))} onReposer={reposer} />
          <p className="text-xs text-ink-muted">{t("pied")}</p>
        </section>
      </div>
    </div>
  );
}
