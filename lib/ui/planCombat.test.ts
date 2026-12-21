import { describe, expect, it } from "vitest";
import {
  casesBruleesDuPlan,
  VUE_DEPART,
  apercuZone,
  CASE_M,
  arrondiDemi,
  casesEntre,
  casesRestantes,
  caseLibre,
  centreDeCase,
  arrondiPose,
  ciblesAEnvoyer,
  contourZone,
  ligneDeVent,
  coneDeLanterne,
  deplacerVue,
  distanceAffichee,
  echelleBarre,
  ecranVersMetres,
  etapeSuivante,
  etapesZone,
  initiales,
  discretionDe,
  jetonsDepuisLignes,
  jetonsDepuisVue,
  metresVersEcran,
  pixelsParMetre,
  positionAffichee,
  repartir,
  resumeMouvement,
  vueQuiCadre,
  voileLumiere,
  zoomerAutour,
  zonesPeintes,
  ZOOM_MAX,
  ZOOM_MIN,
  type JetonPlan,
  type MurDurable,
  boutsDUnMur,
  murPeint,
} from "@/lib/ui/planCombat";

const CADRE = { largeur: 400, hauteur: 300 };

function jeton(id: string, pos: { x: number; y: number } | null, camp: JetonPlan["camp"] = "enemy"): JetonPlan {
  return { id, label: id, pos, camp, abattu: false, actif: false };
}

describe("conversions écran / mètres", () => {
  it("le centre de la vue tombe au milieu du cadre", () => {
    const s = metresVersEcran({ x: 0, y: 0 }, VUE_DEPART, CADRE);
    expect(s).toEqual({ x: 200, y: 150 });
  });

  it("aller-retour : mètres -> écran -> mètres", () => {
    const vue = { zoom: 2.5, centre: { x: 3, y: -4 } };
    const m = { x: 7.25, y: 1.5 };
    const retour = ecranVersMetres(metresVersEcran(m, vue, CADRE), vue, CADRE);
    expect(retour.x).toBeCloseTo(m.x, 9);
    expect(retour.y).toBeCloseTo(m.y, 9);
  });

  it("le zoom agrandit : un mètre fait plus de pixels", () => {
    expect(pixelsParMetre({ ...VUE_DEPART, zoom: 2 })).toBe(2 * pixelsParMetre(VUE_DEPART));
  });

  it("glisser la vue de 40 px vers la droite recentre vers la gauche du plan", () => {
    const vue = deplacerVue(VUE_DEPART, 40, 0);
    expect(vue.centre.x).toBeCloseTo(-40 / pixelsParMetre(VUE_DEPART), 9);
    expect(vue.centre.y).toBe(0);
  });
});

describe("zoom autour d'un point", () => {
  it("le point sous le doigt ne bouge pas à l'écran", () => {
    const vue = { zoom: 1, centre: { x: 2, y: 3 } };
    const doigt = { x: 310, y: 90 };
    const avant = ecranVersMetres(doigt, vue, CADRE);
    const apres = zoomerAutour(vue, CADRE, doigt, 1.8);
    const encore = ecranVersMetres(doigt, apres, CADRE);
    expect(apres.zoom).toBeCloseTo(1.8, 9);
    expect(encore.x).toBeCloseTo(avant.x, 9);
    expect(encore.y).toBeCloseTo(avant.y, 9);
  });

  it("le zoom reste dans ses bornes", () => {
    expect(zoomerAutour(VUE_DEPART, CADRE, { x: 0, y: 0 }, 1000).zoom).toBe(ZOOM_MAX);
    expect(zoomerAutour(VUE_DEPART, CADRE, { x: 0, y: 0 }, 0.0001).zoom).toBe(ZOOM_MIN);
  });
});

describe("cadrer la vue", () => {
  it("sans jeton, la vue de départ", () => {
    expect(vueQuiCadre([], CADRE)).toEqual(VUE_DEPART);
  });

  it("deux jetons éloignés tiennent dans le cadre", () => {
    const pts = [
      { x: -20, y: 0 },
      { x: 20, y: 10 },
    ];
    const vue = vueQuiCadre(pts, CADRE);
    for (const p of pts) {
      const s = metresVersEcran(p, vue, CADRE);
      expect(s.x).toBeGreaterThanOrEqual(0);
      expect(s.x).toBeLessThanOrEqual(CADRE.largeur);
      expect(s.y).toBeGreaterThanOrEqual(0);
      expect(s.y).toBeLessThanOrEqual(CADRE.hauteur);
    }
  });
});

describe("affichage des mètres", () => {
  it("arrondit au demi-mètre", () => {
    expect(arrondiDemi(4.24)).toBe(4);
    expect(arrondiDemi(4.26)).toBe(4.5);
    expect(arrondiDemi(4.8)).toBe(5);
  });

  it("la distance affichée est celle de la géométrie, arrondie", () => {
    expect(distanceAffichee({ x: 0, y: 0 }, { x: 3, y: 4 })).toBe(5);
    expect(distanceAffichee({ x: 0, y: 0 }, { x: 1, y: 1 })).toBe(1.5);
  });

  it("une position posée est au centimètre et dans les bornes du serveur", () => {
    expect(arrondiPose({ x: 1.23456, y: -2.0049 })).toEqual({ x: 1.23, y: -2 });
    expect(arrondiPose({ x: 5000, y: -5000 })).toEqual({ x: 1000, y: -1000 });
  });

  it("l'échelle choisit une longueur ronde d'au plus 120 px", () => {
    for (const zoom of [0.25, 0.5, 1, 2, 4, 8]) {
      const e = echelleBarre({ zoom, centre: { x: 0, y: 0 } });
      expect(e.px).toBeLessThanOrEqual(120 + 1e-9);
      expect([0.1, 0.2, 0.5, 1, 2, 5, 10, 20, 50, 100, 200, 500]).toContain(e.metres);
    }
  });
});

describe("jetons", () => {
  it("les jetons sans position vont dans la réserve", () => {
    const { poses, reserve } = repartir([jeton("a", { x: 1, y: 1 }), jeton("b", null), jeton("c", { x: 0, y: 0 })]);
    expect(poses.map((j) => j.id)).toEqual(["a", "c"]);
    expect(reserve.map((j) => j.id)).toEqual(["b"]);
  });

  it("les initiales : deux lettres au plus", () => {
    expect(initiales("Gobelin archer")).toBe("GA");
    expect(initiales("Thorin")).toBe("TH");
    expect(initiales("  ")).toBe("?");
  });

  it("depuis les lignes du MJ : camp, position, abattu, actif", () => {
    const jetons = jetonsDepuisLignes(
      [
        { id: "p1", label: "Aela", is_ally: true, source_kind: "statblock", pos_x: 1, pos_y: 2, hp_max: 10, hp_current: 4 },
        { id: "m1", label: "Gobelin", is_ally: false, source_kind: "statblock", pos_x: null, pos_y: null, hp_max: 7, hp_current: 0 },
        { id: "m2", label: "Orc", is_ally: false, source_kind: "statblock", pos_x: 3, pos_y: null, hp_max: null, hp_current: null },
        // Un PJ n'a pas `is_ally` : il est allié par nature (même règle que `estUnPj` de l'écran du MJ).
        { id: "pj", label: "Brunhild", is_ally: false, source_kind: "entity", pos_x: 0, pos_y: 0, hp_max: 20, hp_current: 20 },
      ],
      "p1"
    );
    expect(jetons[0]).toMatchObject({ id: "p1", camp: "ally", pos: { x: 1, y: 2 }, abattu: false, actif: true });
    expect(jetons[1]).toMatchObject({ id: "m1", camp: "enemy", pos: null, abattu: true, actif: false });
    // Une moitié de position ne pose pas de jeton.
    expect(jetons[2].pos).toBeNull();
    expect(jetons[3].camp).toBe("ally");
  });

  it("depuis la vue de la joueuse", () => {
    const jetons = jetonsDepuisVue([
      { id: "p1", label: "Aela", side: "ally", position: { x: 1, y: 1 }, wound: "unhurt", isCurrent: true },
      { id: "m1", label: "Gobelin", side: "enemy", position: { x: 4, y: 1 }, wound: "down", isCurrent: false },
      { id: "m2", label: "Quelqu'un", side: "enemy", position: null, wound: null, isCurrent: false },
      { id: "p2", label: "Chouette", side: "ally", position: null, wound: null, isCurrent: false },
    ]);
    expect(jetons[0]).toMatchObject({ camp: "ally", actif: true, pos: { x: 1, y: 1 } });
    expect(jetons[1]).toMatchObject({ camp: "enemy", abattu: true, pos: { x: 4, y: 1 } });
    // V3.1-184 : un adversaire sans position (masqué ou pas encore posé) n'entre pas dans la réserve de la joueuse ; un allié, si.
    expect(jetons.map((j) => j.id)).toEqual(["p1", "m1", "p2"]);
  });
});

describe("mise à jour optimiste", () => {
  const base = { x: 0, y: 0 };
  const posee = { x: 2, y: 2 };

  it("sans surcharge, la position du serveur", () => {
    expect(positionAffichee(base, undefined)).toEqual(base);
  });

  it("tant que le serveur n'a pas rattrapé, le jeton reste où on l'a posé", () => {
    expect(positionAffichee(base, { base, pos: posee })).toEqual(posee);
  });

  it("quand le serveur rattrape, sa position", () => {
    expect(positionAffichee(posee, { base, pos: posee })).toEqual(posee);
  });

  it("si quelqu'un d'autre l'a bougé ailleurs, le serveur gagne", () => {
    expect(positionAffichee({ x: 9, y: 9 }, { base, pos: posee })).toEqual({ x: 9, y: 9 });
  });

  it("retirer du plan : pos null tient jusqu'à ce que le serveur rattrape", () => {
    expect(positionAffichee(base, { base, pos: null })).toBeNull();
    expect(positionAffichee(null, { base, pos: null })).toBeNull();
  });
});

describe("mouvement du tour", () => {
  it("arrondi au demi-mètre, dépassement signalé", () => {
    expect(resumeMouvement({ moved: 6.26, speed: 9, over: false })).toEqual({ deplace: 6.5, vitesse: 9, depasse: false });
    expect(resumeMouvement({ moved: 10, speed: 9, over: true })?.depasse).toBe(true);
    expect(resumeMouvement(null)).toBeNull();
  });
});

describe("l'outil de zone", () => {
  const lanceur = jeton("pj", { x: 0, y: 0 }, "ally");
  const devant1 = jeton("g1", { x: 3, y: 0.5 });
  const devant2 = jeton("g2", { x: 4, y: -1 });
  const derriere = jeton("g3", { x: -3, y: 0 });
  const loin = jeton("g4", { x: 10, y: 0 });
  const nonPose = jeton("g5", null);
  const jetons = [lanceur, devant1, devant2, derriere, loin, nonPose];
  const cone = { shape: "cone" as const, size: 4.5, origin: "self" as const };

  it("les étapes : un cône depuis soi demande une direction seulement", () => {
    expect(etapesZone(cone)).toEqual(["aim"]);
    expect(etapesZone({ shape: "sphere", size: 6, origin: "point" })).toEqual(["point"]);
    expect(etapesZone({ shape: "line", size: 9, origin: "point" })).toEqual(["point", "aim"]);
    expect(etapesZone({ shape: "sphere", size: 3, origin: "self" })).toEqual([]);
  });

  it("l'étape suivante est la première qui manque", () => {
    const ligne = { shape: "line" as const, size: 9, origin: "point" as const };
    expect(etapeSuivante(ligne, {})).toBe("point");
    expect(etapeSuivante(ligne, { point: { x: 1, y: 1 } })).toBe("aim");
    expect(etapeSuivante(ligne, { point: { x: 1, y: 1 }, aim: { x: 2, y: 1 } })).toBeNull();
  });

  it("un cône prend les deux gobelins devant et pas celui derrière", () => {
    const r = apercuZone({ zone: { spec: cone, lanceurId: "pj" }, jetons, aim: { x: 5, y: 0 } });
    expect(r).toMatchObject({ etat: "ok" });
    if (r.etat === "ok") expect(r.ids).toEqual(["g1", "g2"]);
  });

  it("sans direction, l'aperçu est incomplet", () => {
    expect(apercuZone({ zone: { spec: cone, lanceurId: "pj" }, jetons })).toEqual({ etat: "incomplet", manque: "no_aim" });
  });

  it("un lanceur non posé ne pose pas une zone qui part de lui", () => {
    const sans = jetons.map((j) => (j.id === "pj" ? { ...j, pos: null } : j));
    expect(apercuZone({ zone: { spec: cone, lanceurId: "pj" }, jetons: sans, aim: { x: 5, y: 0 } })).toEqual({ etat: "incomplet", manque: "no_position" });
  });

  it("une sphère posée à un point hors de portée est refusée", () => {
    const sphere = { shape: "sphere" as const, size: 3, origin: "point" as const };
    const zone = { spec: sphere, lanceurId: "pj", portee: 6 };
    expect(apercuZone({ zone, jetons, point: { x: 20, y: 0 } })).toEqual({ etat: "incomplet", manque: "out_of_range" });
    const ok = apercuZone({ zone, jetons, point: { x: 5, y: 0 } });
    expect(ok.etat).toBe("ok");
    if (ok.etat === "ok") expect(ok.ids).toEqual(["g1", "g2"]);
  });

  it("le contour : cercle pour une sphère, polygones pour le reste", () => {
    expect(contourZone({ shape: "sphere", size: 3, origin: "point" }, { x: 1, y: 1 })).toEqual({ type: "cercle", centre: { x: 1, y: 1 }, rayon: 3 });
    const c = contourZone(cone, { x: 0, y: 0 }, { x: 10, y: 0 });
    expect(c?.type).toBe("polygone");
    if (c?.type === "polygone") {
      expect(c.points).toHaveLength(3);
      // Le bout du cône est large comme sa longueur : demi-largeur = size / 2.
      expect(c.points[1]).toEqual({ x: 4.5, y: 2.25 });
      expect(c.points[2]).toEqual({ x: 4.5, y: -2.25 });
    }
    const cube = contourZone({ shape: "cube", size: 4, origin: "point" }, { x: 0, y: 0 });
    expect(cube?.type === "polygone" && cube.points).toHaveLength(4);
    expect(contourZone(cone, { x: 0, y: 0 })).toBeNull();
  });

  it("cibles à envoyer : toutes gardées -> rien (le serveur calcule) ; certaines retirées -> les gardées", () => {
    expect(ciblesAEnvoyer(["a", "b"], ["a", "b"])).toEqual({ ids: [], valide: true });
    expect(ciblesAEnvoyer(["a", "b"], ["a"])).toEqual({ ids: ["a"], valide: true });
    expect(ciblesAEnvoyer(["a", "b"], [])).toEqual({ ids: [], valide: false });
    expect(ciblesAEnvoyer([], [])).toEqual({ ids: [], valide: true });
  });
});

describe("V3.1-184 : lumière et discrétion", () => {
  it("le voile suit la lumière : rien en lumière vive", () => {
    expect(voileLumiere("bright")).toBeNull();
    expect(voileLumiere(undefined)).toBeNull();
    expect(voileLumiere("dim")).not.toBeNull();
    expect(voileLumiere("dark")).not.toBe(voileLumiere("dim"));
  });

  it("Caché et Invisible sont lus sous leurs noms français ou techniques, Invisible l'emporte", () => {
    expect(discretionDe(["Caché"])).toBe("cache");
    expect(discretionDe(["hidden"])).toBe("cache");
    expect(discretionDe(["Invisible", "Caché"])).toBe("invisible");
    expect(discretionDe(["Empoisonné"])).toBeNull();
    expect(discretionDe(null)).toBeNull();
  });

  it("le jeton du MJ porte la discrétion de sa ligne", () => {
    const [j] = jetonsDepuisLignes(
      [{ id: "m1", label: "Gobelin", is_ally: false, source_kind: "statblock", pos_x: 1, pos_y: 1, hp_max: 7, hp_current: 7, conditions: ["Invisible"] }],
      null
    );
    expect(j.discret).toBe("invisible");
  });
});

describe("V4-108 — les zones qui durent, peintes (esquisse A)", () => {
  const zones = [
    { id: "eg", label: "Esprits gardiens", forme: "cercle" as const, taille: 4.5, ancreId: "ilse", opaque: false },
    { id: "toile", label: "Toile d'araignée", forme: "carre" as const, taille: 6, ancreId: "objet-toile", opaque: false },
    { id: "nuit", label: "Ténèbres", forme: "cercle" as const, taille: 4.5, ancreId: "objet-nuit", opaque: true },
  ];

  it("chaque zone suit son jeton central, avec sa teinte et son nom au-dessus", () => {
    const peintes = zonesPeintes(zones, [
      { id: "ilse", pos: { x: 2, y: 3 } },
      { id: "objet-toile", pos: { x: 10, y: 10 } },
      { id: "objet-nuit", pos: { x: -5, y: 0 } },
    ]);
    expect(peintes.map((z) => z.id)).toEqual(["eg", "toile", "nuit"]);
    expect(peintes[0]!.contour).toEqual({ type: "cercle", centre: { x: 2, y: 3 }, rayon: 4.5 });
    expect(peintes[0]!.etiquette).toEqual({ x: 2, y: -1.5 });
    expect(peintes[1]!.contour).toMatchObject({ type: "polygone" });
    expect(peintes[1]!.etiquette).toEqual({ x: 10, y: 7 });
    expect(peintes[0]!.teinte).not.toEqual(peintes[1]!.teinte);
    expect(peintes[2]!).toMatchObject({ opaque: true, teinte: "fill-black/70 stroke-edge-strong" });
  });

  it("une zone dont le jeton n'est pas posé n'est nulle part", () => {
    expect(zonesPeintes(zones, [{ id: "ilse", pos: null }])).toEqual([]);
  });
});

describe("la grille de 1,50 m (V4-155)", () => {
  it("une case fait 1,5 m et un jeton s'aimante au centre de sa case", () => {
    expect(CASE_M).toBe(1.5);
    expect(centreDeCase({ x: 0, y: 0 })).toEqual({ x: 0.75, y: 0.75 });
    expect(centreDeCase({ x: 1.49, y: 1.5 })).toEqual({ x: 0.75, y: 2.25 });
    expect(centreDeCase({ x: -0.1, y: -1.6 })).toEqual({ x: -0.75, y: -2.25 });
  });

  it("la diagonale compte une case (règles 2024)", () => {
    const a = centreDeCase({ x: 0, y: 0 });
    expect(casesEntre(a, centreDeCase({ x: 3, y: 0 }))).toEqual({ cases: 2, metres: 3 });
    expect(casesEntre(a, centreDeCase({ x: 3, y: 3 }))).toEqual({ cases: 2, metres: 3 });
    expect(casesEntre(a, centreDeCase({ x: 1.6, y: 4.6 }))).toEqual({ cases: 3, metres: 4.5 });
    expect(casesEntre(a, a)).toEqual({ cases: 0, metres: 0 });
  });

  it("une case déjà occupée cède la plus proche libre, chaque jeton a sa case", () => {
    const c = centreDeCase({ x: 0, y: 0 });
    expect(caseLibre(c, [])).toEqual(c);
    const voisine = caseLibre(c, [c]);
    expect(voisine).not.toEqual(c);
    expect(casesEntre(c, voisine).cases).toBe(1);
    const huit = [...Array.from({ length: 9 }, (_, i) => centreDeCase({ x: c.x + ((i % 3) - 1) * 1.5, y: c.y + (Math.floor(i / 3) - 1) * 1.5 }))];
    expect(casesEntre(c, caseLibre(c, huit)).cases).toBe(2);
  });

  it("les cases restantes du mouvement se lisent pendant le glissé", () => {
    expect(casesRestantes(9, 0, 0)).toBe(6);
    expect(casesRestantes(9, 3, 1)).toBe(3);
    expect(casesRestantes(9, 0, 8)).toBe(-2);
    expect(casesRestantes(9, 9, 0)).toBe(0);
  });
});

describe("V4-143 — les murs peints sur le plan", () => {
  const mur: MurDurable = { forme: "ligne", angle: 0, taille: 12, tailleMax: 18, epaisseur: 0.3, cote: "right", portee: 3, bloquePassage: false, bloqueVue: true, posable: true };

  it("une ligne autour de son jeton, et sa bande brûlante à droite du tracé (vers le bas du plan)", () => {
    expect(boutsDUnMur(mur, { x: 10, y: 10 })).toEqual([
      { x: 4, y: 10 },
      { x: 16, y: 10 },
    ]);
    const peint = murPeint(mur, { x: 10, y: 10 });
    expect(peint.contour.type).toBe("polygone");
    expect(peint.bande).toEqual({ type: "polygone", points: [{ x: 4, y: 10 }, { x: 16, y: 10 }, { x: 16, y: 13 }, { x: 4, y: 13 }] });
    const gauche = murPeint({ ...mur, cote: "left" }, { x: 10, y: 10 });
    expect(gauche.bande?.type === "polygone" && gauche.bande.points[2]).toEqual({ x: 16, y: 7 });
  });

  it("un anneau se peint d'un trait, sans bande sans côté actif", () => {
    const peint = murPeint({ ...mur, forme: "anneau", taille: 3, cote: null, portee: null }, { x: 0, y: 0 });
    expect(peint).toMatchObject({ contour: { type: "cercle", rayon: 3 }, traitSeul: true });
    expect(peint.bande).toBeUndefined();
  });

  it("la zone d'un mur se peint par son jeton central", () => {
    const peintes = zonesPeintes([{ id: "z", label: "Mur de feu", forme: "cercle", taille: 18, ancreId: "o", opaque: false, mur }], [{ id: "o", pos: { x: 10, y: 10 } }]);
    expect(peintes[0]?.bande).toBeDefined();
  });
});

describe("ligneDeVent (V4-187, esquisse A)", () => {
  const ligne = { longueur: 18, largeur: 3 };
  it("attend la touche tant qu'elle n'a pas de direction", () => {
    expect(ligneDeVent({ ...ligne, angle: null }, { x: 0, y: 0 })).toBeNull();
  });
  it("suit le doigt pendant la visée, puis son angle figé", () => {
    const apercu = ligneDeVent({ ...ligne, angle: null }, { x: 0, y: 0 }, { x: 5, y: 0 });
    const figee = ligneDeVent({ ...ligne, angle: 0 }, { x: 0, y: 0 });
    expect(apercu).not.toBeNull();
    expect(figee).toEqual(apercu);
    if (figee?.type !== "polygone") throw new Error("ligne attendue en polygone");
    expect(Math.max(...figee.points.map((p) => p.x))).toBeCloseTo(18);
  });
});

describe("coneDeLanterne (V4-187, esquisse A)", () => {
  const f = { vive: 18, faible: 18 };
  it("pas encore tournée : ni cône, ni zone peinte", () => {
    expect(coneDeLanterne({ ...f, angle: null }, { x: 0, y: 0 })).toBeNull();
    const zone = { id: "l", label: "Lanterne sourde allumée", forme: "cercle" as const, taille: 36, ancreId: "j", opaque: false, faisceau: { ...f, angle: null, entityId: "e", tournable: true } };
    expect(zonesPeintes([zone], [{ id: "j", pos: { x: 0, y: 0 } }])).toEqual([]);
  });
  it("tournée : un cône de 36 m vers son angle, peint depuis son porteur", () => {
    const cone = coneDeLanterne({ ...f, angle: 90 }, { x: 0, y: 0 });
    if (cone?.type !== "polygone") throw new Error("cône attendu en polygone");
    expect(Math.max(...cone.points.map((p) => p.y))).toBeCloseTo(36);
    const apercu = coneDeLanterne({ ...f, angle: null }, { x: 0, y: 0 }, { x: 0, y: 5 });
    if (apercu?.type !== "polygone") throw new Error("aperçu attendu en polygone");
    apercu.points.forEach((p, i) => {
      expect(p.x).toBeCloseTo(cone.points[i]!.x);
      expect(p.y).toBeCloseTo(cone.points[i]!.y);
    });
    const zone = { id: "l", label: "Lanterne sourde allumée", forme: "cercle" as const, taille: 36, ancreId: "j", opaque: false, faisceau: { ...f, angle: 90, entityId: "e", tournable: false } };
    expect(zonesPeintes([zone], [{ id: "j", pos: { x: 0, y: 0 } }])[0]?.contour).toEqual(cone);
  });
});

describe("zonesPeintes : le halo des lumières (V4-187, esquisse A du halo)", () => {
  const halo = { id: "halo:g1", label: "", forme: "cercle" as const, taille: 12, ancreId: "g1", opaque: false, halo: { vive: 6, faible: 6 } };
  const jetons = [{ id: "g1", pos: { x: 3, y: 4 } }];
  it("deux cercles dorés dans la pénombre ou le noir : l'anneau faible en pointillés, le disque vif", () => {
    const peintes = zonesPeintes([halo], jetons, "dark");
    expect(peintes.map((z) => [z.id, z.contour])).toEqual([
      ["halo:g1:faible", { type: "cercle", centre: { x: 3, y: 4 }, rayon: 12 }],
      ["halo:g1:vive", { type: "cercle", centre: { x: 3, y: 4 }, rayon: 6 }],
    ]);
    expect(peintes[0]!.teinte).toContain("stroke-dasharray");
    expect(zonesPeintes([halo], jetons, "dim")).toHaveLength(2);
  });
  it("rien en pleine lumière, ni pour un jeton qui n'est pas posé", () => {
    expect(zonesPeintes([halo], jetons, "bright")).toEqual([]);
    expect(zonesPeintes([halo], jetons)).toEqual([]);
    expect(zonesPeintes([halo], [{ id: "g1", pos: null }], "dark")).toEqual([]);
  });
});

describe("casesBruleesDuPlan (V4-195)", () => {
  it("place chaque case brûlée d'une toile de 6 m en carrés de 1,50 m autour de son centre", () => {
    const z = { taille: 6, toile: { cases: 4, brulees: [{ i: 0, j: 0, enFeu: false }, { i: 3, j: 2, enFeu: true }] } };
    expect(casesBruleesDuPlan(z, { x: 10, y: 10 })).toEqual([
      { x: 7, y: 7, cote: 1.5, enFeu: false },
      { x: 11.5, y: 10, cote: 1.5, enFeu: true },
    ]);
    expect(casesBruleesDuPlan({ taille: 6 }, { x: 0, y: 0 })).toEqual([]);
  });
});
