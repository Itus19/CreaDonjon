"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import EmptyState from "@/components/shell/EmptyState";
import CarteDuMonde from "@/components/carte/CarteDuMonde";
import Contree from "@/components/carte/Contree";
import FilDesPaliers from "@/components/carte/FilDesPaliers";
import PiecesDuLieu from "@/components/carte/PiecesDuLieu";
import PlanDeVille from "@/components/carte/PlanDeVille";
import OngletPlan from "@/components/solo/OngletPlan";
import { proposerUnePhrase } from "@/components/solo/phraseProposee";
import { adresseDuCran, cleDuCran, type Cran } from "@/lib/carte/filDesPaliers";
import type { MapView } from "@/src/core/worldgen/mapView";
import type { VueDeContree } from "@/src/core/worldgen/contree/vueDeContree";
import type { VueDeVille } from "@/src/core/worldgen/ville/vueDeVille";
import type { Calques } from "@/lib/carte/calques";

/**
 * V5-12 (esquisse A, specs/generation-du-monde.md §12.7) — l'onglet Carte, du
 * monde à la pièce : un fil d'Ariane de lieux nommés, et la carte du dernier.
 * On descend en touchant ce qui s'ouvre ou à la molette sous le curseur, on
 * remonte par le fil ou à la molette ; « Où je suis » revient au personnage.
 *
 * Une lecture à l'ouverture (le fil et la contrée), une par palier qu'on ouvre,
 * puis rien : jamais de sondage (docs/CABLAGE.md C1). Un changement de lieu
 * relit le fil ; le plan de la pièce suit les tours joués (V3.2-140).
 */

interface ContreeRecue {
  view: VueDeContree;
  pages: Record<string, string>;
  ici: { i: number; j: number } | null;
}
interface PaliersRecus {
  fil: Cran[];
  contree: ContreeRecue | null;
}
interface VilleRecue {
  town: { id: string; name: string };
  view: VueDeVille;
}
interface LieuRecu {
  nom: string;
  pieces: { nom: string; ici: boolean; etage?: number }[];
}
type Lu = { kind: "ok"; corps: unknown } | { kind: "vide"; message: string | null } | { kind: "erreur" };

async function lire(adresse: string): Promise<Lu> {
  try {
    const res = await fetch(adresse);
    const corps: unknown = await res.json().catch(() => null);
    if (res.ok) return { kind: "ok", corps };
    if (res.status !== 404 && res.status !== 409) return { kind: "erreur" };
    return { kind: "vide", message: corps && typeof corps === "object" && "error" in corps && typeof corps.error === "string" ? corps.error : null };
  } catch (e) {
    console.error("Lecture d'un palier de la carte en échec", adresse, e);
    return { kind: "erreur" };
  }
}

/** `ciel` (V3.2-143) : le lieu, l'heure et la météo de la scène, déjà chargés avec la page. */
export default function OngletCarte({ campaignId, ciel, cleScene }: { campaignId: string; ciel?: Calques; cleScene: string }) {
  const t = useTranslations("solo.carte");
  // Un objet neuf à chaque rendu de la page ne doit pas redessiner pour rien : on suit ses valeurs, par leur texte.
  const cle = ciel ? JSON.stringify(ciel) : "";
  const calques = useMemo(() => (cle ? (JSON.parse(cle) as Calques) : undefined), [cle]);
  const [lus, setLus] = useState<Record<string, Lu>>({});
  /** Le fil du personnage, tel que le serveur l'a rendu, et celui qu'on regarde. */
  const [sien, setSien] = useState<Cran[] | null>(null);
  const [fil, setFil] = useState<Cran[]>([]);
  const [echec, setEchec] = useState(false);
  const [relecture, setRelecture] = useState(0);
  const locationId = ciel?.locationId ?? null;

  useEffect(() => {
    let annule = false;
    void lire(`/api/campaigns/${campaignId}/paliers`).then((r) => {
      if (annule) return;
      if (r.kind === "erreur") return setEchec(true);
      const recu = r.kind === "ok" ? (r.corps as PaliersRecus) : { fil: [], contree: null };
      setEchec(false);
      setSien(recu.fil);
      setFil(recu.fil);
      const pays = recu.fil.find((c) => c.palier === "contree");
      // Ce qui a été lu d'un autre lieu a vieilli ; la contrée, elle, vient d'arriver.
      setLus(pays && recu.contree ? { [cleDuCran(pays)]: { kind: "ok", corps: recu } } : {});
    });
    return () => {
      annule = true;
    };
  }, [campaignId, locationId, relecture]);

  const cran = fil.at(-1) ?? null;
  const cleCran = cran ? cleDuCran(cran) : null;
  const adresse = cran ? adresseDuCran(campaignId, cran) : null;
  const demandes = useRef(new Set<string>());
  useEffect(() => {
    if (!cleCran || !adresse || lus[cleCran] || demandes.current.has(cleCran)) return;
    demandes.current.add(cleCran);
    void lire(adresse).then((r) => {
      demandes.current.delete(cleCran);
      setLus((avant) => ({ ...avant, [cleCran]: r }));
      // Le pays d'une ville voisine donne son nom au fil en arrivant.
      const nomme = r.kind === "ok" && cran?.palier === "contree" ? (r.corps as PaliersRecus).fil.find((c) => c.palier === "contree") : undefined;
      if (nomme) setFil((f) => f.map((c) => (c.palier === "contree" && cleDuCran(c) === cleCran ? { ...c, nom: nomme.nom } : c)));
    });
  }, [adresse, cleCran, cran, lus]);

  const onPiece = useCallback((nom: string | null) => {
    const renommer = (f: Cran[]) => f.map((c, k) => (c.palier !== "piece" ? c : nom ? { ...c, genre: "piece" as const, nom } : c.genre === "piece" ? { ...c, genre: f[k - 1]?.palier === "lieu" ? ("principale" as const) : ("rue" as const), nom: null } : c));
    setFil(renommer);
    setSien((f) => f && renommer(f));
  }, []);

  if (echec) return <p className="text-sm text-danger">{t("erreur")}</p>;
  if (!sien) return <p className="text-sm text-ink-muted">{t("chargement")}</p>;
  if (!cran) return <EmptyState title={t("sansCarte")} description={t("sansCarteDetail")} />;

  const nomDe = (c: Cran): string => c.nom || (c.palier === "piece" ? t(`piece.${c.genre}`) : t("alentours"));
  const remonter = fil.length > 1 ? () => setFil((f) => f.slice(0, -1)) : undefined;
  const ouvrir = (c: Cran) => {
    // Descendre vers son propre lieu reprend son fil : la suite des crans y mène jusqu'à lui.
    const rang = sien.findIndex((x) => cleDuCran(x) === cleDuCran(c));
    setFil(rang >= 0 ? sien.slice(0, rang + 1) : [...fil, c]);
  };
  const chezMoi = cleDuCran(sien.at(-1)!) === cleCran;
  const ouJeSuis = () => {
    // Sur la route, on avance sans changer de lieu : le fil se relit.
    const bout = sien.at(-1);
    if (bout?.palier === "piece" && bout.genre === "route") setRelecture((n) => n + 1);
    setFil(sien);
  };

  const lu = cleCran ? lus[cleCran] : undefined;
  const contenu = () => {
    if (cran.palier === "piece" || (cran.palier === "lieu" && cran.donjon)) {
      return <OngletPlan campaignId={campaignId} ciel={ciel} cleScene={cleScene} palier={cran.palier} onPiece={onPiece} onRemonter={remonter} />;
    }
    if (!lu) return <p className="text-sm text-ink-muted">{t("chargement")}</p>;
    if (lu.kind === "erreur") return <p className="text-sm text-danger">{t("erreur")}</p>;
    if (lu.kind === "vide") return <EmptyState title={t("paliersVide")} description={lu.message ?? t("sansCarteDetail")} />;
    if (cran.palier === "monde") {
      const view = lu.corps as MapView;
      if (view.sites.length === 0) return <EmptyState title={t("rienDeConnu")} description={t("rienDeConnuDetail")} />;
      return (
        <>
          <CarteDuMonde view={view} calques={calques} onVille={(id) => ouvrir({ palier: "contree", id, nom: null })} className="min-h-72 flex-1" />
          <p className="text-xs text-ink-muted">{t("legende")}</p>
        </>
      );
    }
    if (cran.palier === "contree") {
      const { contree } = lu.corps as PaliersRecus;
      if (!contree) return <EmptyState title={t("paliersVide")} description={t("sansCarteDetail")} />;
      return (
        <Contree
          nom={nomDe(cran)}
          view={contree.view}
          ici={contree.ici}
          ouvrables={new Set(Object.keys(contree.pages))}
          onOuvrir={(id, nom) => ouvrir({ palier: "ville", id: contree.pages[id]!, nom })}
          onIci={ouJeSuis}
          onRemonter={remonter ?? (() => undefined)}
        />
      );
    }
    if (cran.palier === "ville") {
      const { view } = lu.corps as VilleRecue;
      return (
        <PlanDeVille
          nom={cran.nom}
          view={view}
          libelles={{ titre: t("planTitre", { nom: cran.nom }), ici: t("ici"), echelle: t("echelle"), aucunLieu: t("aucunLieu"), legende: t("legendeVille") }}
          onOuvrir={(id, nom) => ouvrir({ palier: "lieu", id, nom, donjon: false })}
          onIci={ouJeSuis}
          onRemonter={remonter ?? (() => undefined)}
        />
      );
    }
    const chezLui = sien.some((c) => cleDuCran(c) === cleCran);
    return <PiecesDuLieu lieu={lu.corps as LieuRecu} onPlan={chezLui ? ouJeSuis : undefined} onAller={chezLui ? (nom) => proposerUnePhrase(t("lieu.phrase", { nom })) : undefined} onRemonter={remonter ?? (() => undefined)} />;
  };

  return (
    <div className="flex h-full min-h-80 flex-col gap-2">
      <FilDesPaliers crans={fil.map((c) => ({ cle: cleDuCran(c), nom: nomDe(c) }))} onRemonter={(rang) => setFil((f) => f.slice(0, rang + 1))} ouJeSuis={chezMoi && cran.palier === "piece" ? null : ouJeSuis} libelles={{ fil: t("fil"), ouJeSuis: t("ouJeSuis") }} />
      {contenu()}
    </div>
  );
}
