import { describe, expect, it } from "vitest";
import { apprendreLeCercle, cerclesDeDepart, compterLeTempsEnVille, distancesParLesRoutes, familiariteDuLieu, issueDeTeleportation, JOURS_D_OBJET_LIE, JOURS_DE_GRANDE_FAMILIARITE, lieuAPlantes, lieuLePlusProche, lieuNomme, marquerLaProvenance, objetLie, phraseDeTeleportation, pointDeDeviation, resoudreTeleportation, veutApprendreLeCercle, villeACercle, VILLES_SUIVIES } from "./voyageLointain";

/** Un Rng qui rend les faces données dans l'ordre (face 1 à N). */
const des = (...faces: number[]) => {
  let k = 0;
  return { nextInt: (max: number) => Math.min(max - 1, (faces[k++] ?? 1) - 1) };
};

describe("V4-116 (G3) — le voyage lointain", () => {
  it("la table de Téléportation du SRD 5.2.1", () => {
    expect(issueDeTeleportation("very_familiar", 5)).toBe("mishap");
    expect(issueDeTeleportation("very_familiar", 13)).toBe("similar_area");
    expect(issueDeTeleportation("very_familiar", 24)).toBe("off_target");
    expect(issueDeTeleportation("very_familiar", 25)).toBe("on_target");
    expect(issueDeTeleportation("seen_casually", 33)).toBe("mishap");
    expect(issueDeTeleportation("seen_casually", 54)).toBe("on_target");
    expect(issueDeTeleportation("viewed_once", 73)).toBe("off_target");
    expect(issueDeTeleportation("viewed_once", 74)).toBe("on_target");
    expect(issueDeTeleportation("false_destination", 50)).toBe("mishap");
    expect(issueDeTeleportation("false_destination", 100)).toBe("similar_area");
    expect(issueDeTeleportation("permanent_circle", 1)).toBe("on_target");
    expect(issueDeTeleportation("linked_object", 1)).toBe("on_target");
  });

  it("la familiarité d'après ce que le moteur sait", () => {
    expect(familiariteDuLieu({ existe: true, visible: true, visites: 0 })).toBe("very_familiar");
    expect(familiariteDuLieu({ existe: true, visible: false, visites: 1 })).toBe("seen_casually");
    expect(familiariteDuLieu({ existe: true, visible: false, visites: 0 })).toBe("viewed_once");
    expect(familiariteDuLieu({ existe: false, visible: false, visites: 0 })).toBe("false_destination");
  });

  it("Téléportation : un incident blesse de 3d10 puis on relance ; la déviation donne 2d12 × 1,5 km et une direction", () => {
    // d100 3 (incident), 3d10 = 4+5+6, puis d100 30 (déviation pour « vu plusieurs fois » ? non : incident jusqu'à 33)
    const r = resoudreTeleportation("viewed_once", des(3, 4, 5, 6, 60, 2, 3, 7));
    expect(r.etapes[0]).toEqual({ d100: 3, issue: "mishap", degats: 15 });
    expect(r.issue).toBe("off_target");
    expect(r.degats).toBe(15);
    expect(r.deviation).toEqual({ km: 7.5, direction: "nord", angle: 270 });
  });

  it("Téléportation sur place dès le premier d100", () => {
    const r = resoudreTeleportation("very_familiar", des(80));
    expect(r).toEqual({ etapes: [{ d100: 80, issue: "on_target" }], issue: "on_target", degats: 0 });
    expect(phraseDeTeleportation(r, { sort: "Téléportation", destination: "Ostral", arrivee: "Ostral", voyageurs: 1 })).toEqual(["Téléportation : d100 80, sur place ; le personnage arrive à Ostral."]);
  });

  it("la déviation pose l'arrivée près du lieu le plus proche du point", () => {
    const p = pointDeDeviation({ x: 0, y: 0 }, { km: 10, angle: 0 });
    expect(p.x).toBeCloseTo(10);
    const lieux = [{ id: "a", km: { x: 0, y: 0 } }, { id: "b", km: { x: 9, y: 1 } }];
    expect(lieuLePlusProche(lieux, p)?.id).toBe("b");
    expect(lieuLePlusProche(lieux, { x: 0, y: 0 }, "a")?.id).toBe("b");
  });
});

describe("V4-196 (G3) — la familiarité suivie, les plans, les cercles, les plantes", () => {
  it("le temps passé dans une ville règle la familiarité (une semaine : grande familiarité ; un jour ou deux séjours : vu plusieurs fois)", () => {
    const sept = JOURS_DE_GRANDE_FAMILIARITE * 24 * 60;
    expect(familiariteDuLieu({ existe: true, visible: false, visites: 1, tempsEnVille: { minutes: sept, sejours: 1 } })).toBe("very_familiar");
    expect(familiariteDuLieu({ existe: true, visible: false, visites: 1, tempsEnVille: { minutes: 24 * 60, sejours: 1 } })).toBe("seen_casually");
    expect(familiariteDuLieu({ existe: true, visible: false, visites: 1, tempsEnVille: { minutes: 30, sejours: 2 } })).toBe("seen_casually");
    // Une seule halte d'une heure : vu une fois (le SRD : « vu plus d'une fois » pour la colonne d'à côté).
    expect(familiariteDuLieu({ existe: true, visible: false, visites: 1, tempsEnVille: { minutes: 60, sejours: 1 } })).toBe("viewed_once");
    // Une partie d'avant V4-196 : la visite seule garde l'ancienne lecture.
    expect(familiariteDuLieu({ existe: true, visible: false, visites: 1 })).toBe("seen_casually");
  });

  it("compte le temps en ville : un séjour de plus à l'arrivée, les minutes tant qu'on y reste, rien hors des villes", () => {
    let t = compterLeTempsEnVille(undefined, { avant: null, apres: "s1", minutes: 30 });
    expect(t).toEqual({ s1: { minutes: 30, sejours: 1 } });
    t = compterLeTempsEnVille(t, { avant: "s1", apres: "s1", minutes: 90 });
    expect(t).toEqual({ s1: { minutes: 120, sejours: 1 } });
    expect(compterLeTempsEnVille(t, { avant: "s1", apres: null, minutes: 600 })).toBe(t);
    t = compterLeTempsEnVille(t, { avant: null, apres: "s1", minutes: 10 });
    expect(t?.s1).toEqual({ minutes: 130, sejours: 2 });
  });

  it("garde au plus les villes les plus fréquentées", () => {
    let t: Record<string, { minutes: number; sejours: number }> | undefined;
    for (let k = 0; k < VILLES_SUIVIES + 5; k++) t = compterLeTempsEnVille(t, { avant: null, apres: `s${k}`, minutes: k + 1 });
    expect(Object.keys(t ?? {}).length).toBe(VILLES_SUIVIES);
    expect(t?.s0).toBeUndefined();
  });

  it("un objet pris dans la destination depuis moins de six mois est un objet lié", () => {
    const items = [
      { id: "livre", qty: 1, label: "Livre", taken_from: { location_id: "biblio", site_id: "s9", day: 100 } },
      { id: "pain", qty: 1, label: "Pain" },
    ];
    expect(objetLie(items, { siteId: "s9" }, 200)).toBe("livre");
    expect(objetLie(items, { locationId: "biblio" }, 200)).toBe("livre");
    expect(objetLie(items, { siteId: "s9" }, 100 + JOURS_D_OBJET_LIE + 1)).toBeNull();
    expect(objetLie(items, { siteId: "s3" }, 200)).toBeNull();
  });

  it("marquer la provenance ne touche que les objets nouveaux", () => {
    const avant = [{ id: "a", qty: 1, label: "Corde" }];
    const apres = [...avant, { id: "b", qty: 1, label: "Livre" }];
    const r = marquerLaProvenance(avant, apres, { locationId: "biblio", siteId: "s9", jour: 12 });
    expect(r[0]).toEqual(avant[0]);
    expect(r[1]).toEqual({ id: "b", qty: 1, label: "Livre", taken_from: { location_id: "biblio", site_id: "s9", day: 12 } });
  });

  it("la phrase nomme un plan (ou un lieu) par son nom ou un alias", () => {
    const plans = [
      { id: "astral", name: "Plan astral", aliases: ["l'Astral"] },
      { id: "abysse", name: "Abysses", aliases: [] },
    ];
    expect(lieuNomme("je lance Changement de plan vers le plan astral", plans)?.id).toBe("astral");
    expect(lieuNomme("vers les Abysses !", plans)?.id).toBe("abysse");
    expect(lieuNomme("vers l'astral", plans)?.id).toBe("astral");
    expect(lieuNomme("vers ailleurs", plans)).toBeNull();
  });

  it("la phrase apprend la séquence d'un cercle ; un cercle ne s'apprend qu'une fois", () => {
    expect(veutApprendreLeCercle("je mémorise la séquence de runes du cercle")).toBe(true);
    expect(veutApprendreLeCercle("je recopie les runes du cercle de téléportation")).toBe(true);
    expect(veutApprendreLeCercle("je regarde la porte")).toBe(false);
    const connus = apprendreLeCercle(undefined, "pj", { siteId: "s1", locationId: "temple", nom: "Temple de Valrive" });
    expect(connus.pj).toEqual([{ siteId: "s1", locationId: "temple", nom: "Temple de Valrive" }]);
    expect(apprendreLeCercle(connus, "pj", { siteId: "s1", locationId: "temple", nom: "Temple de Valrive" }).pj).toHaveLength(1);
  });

  it("distance par les routes de la carte (le plus court chemin)", () => {
    const liens = [
      { a: "A", b: "B", distanceKm: 100 },
      { a: "B", b: "C", distanceKm: 100 },
      { a: "A", b: "C", distanceKm: 500 },
      { a: "C", b: "D", distanceKm: 900 },
    ];
    const d = distancesParLesRoutes(liens, "A");
    expect(d.get("C")).toBe(200);
    expect(d.get("D")).toBe(1100);
    expect(d.get("A")).toBe(0);
  });

  it("les cercles permanents viennent des agrégats : capitales, villes réputées à temple ; deux séquences de départ, les plus proches", () => {
    expect(villeACercle({ zone: "capitale", wealth: "modeste" })).toBe(true);
    expect(villeACercle({ zone: "ville", wealth: "reputee", townFeatures: { temple: true } })).toBe(true);
    expect(villeACercle({ zone: "ville", wealth: "reputee" })).toBe(false);
    expect(villeACercle({ zone: "bourg", wealth: "reputee", townFeatures: { temple: true } })).toBe(false);
    const sites = [
      { id: "A", name: "Anteau", settlement: { zone: "capitale", wealth: "correcte" } },
      { id: "B", name: "Bourgval", settlement: { zone: "bourg", wealth: "modeste" } },
      { id: "C", name: "Cirvelle", settlement: { zone: "capitale", wealth: "correcte" } },
      { id: "D", name: "Dorne", settlement: { zone: "ville", wealth: "reputee", townFeatures: { temple: true } } },
    ];
    const liens = [
      { a: "B", b: "A", distanceKm: 300 },
      { a: "B", b: "C", distanceKm: 50 },
      { a: "C", b: "D", distanceKm: 40 },
    ];
    expect(cerclesDeDepart({ sites, liens, depart: "B" })).toEqual([
      { siteId: "C", nom: "Cirvelle" },
      { siteId: "D", nom: "Dorne" },
    ]);
    // Depuis une ville à cercle, son propre cercle ne compte pas.
    expect(cerclesDeDepart({ sites, liens, depart: "C" }).map((c) => c.siteId)).toEqual(["D", "A"]);
  });

  it("Voie végétale : pas de grande plante sur la glace, la toundra, le désert ou la mer", () => {
    expect(lieuAPlantes("temperate_deciduous_forest")).toBe(true);
    expect(lieuAPlantes("grassland")).toBe(true);
    expect(lieuAPlantes("glacier")).toBe(false);
    expect(lieuAPlantes("hot_desert")).toBe(false);
  });
});
