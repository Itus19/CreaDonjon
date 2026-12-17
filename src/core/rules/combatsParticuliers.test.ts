import { describe, expect, it } from "vitest";
import {
  abriSansPlan,
  cleesSousLEau,
  actionDeMontureControlee,
  chuteDeSelle,
  defensesSousLEau,
  descendreDeSelle,
  lireSelle,
  monterEnSelle,
  montureDressee,
  marquesDeSelle,
  montureControlee,
  mouvementEnSelle,
  lireGesteDeSelle,
  MARQUE_SOUS_L_EAU,
  sousLEauParMarque,
  causeDeChute,
  porteurDeLEsquive,
  apresLaSauvegardeDeSelle,
  MARQUE_SELLE_SECOUEE,
  MARQUE_CHUTE_DEMANDEE,
  libelleDeCombatParticulier,
  sansMarquesDeSelle,
  placeDeChute,
} from "./combatsParticuliers";
import { adjustDamage } from "./turn";
import { GESTES_DE_SELLE_FR } from "../../i18n/fr";

describe("V4-188 — le feu sous l'eau", () => {
  it("une créature sous l'eau résiste au feu : une boule de feu fait la moitié des dégâts", () => {
    const d = defensesSousLEau(undefined, true);
    expect(adjustDamage(28, "fire", d)).toEqual({ amount: 14, reason: "resist" });
  });
  it("hors de l'eau, rien ne change", () => {
    expect(defensesSousLEau(undefined, false)).toBeUndefined();
    const sans = { resist: [], vulnerable: ["fire"], immune: [] };
    expect(defensesSousLEau(sans, false)).toEqual(sans);
  });
  it("garde les défenses de la fiche, sans doublon", () => {
    expect(defensesSousLEau({ resist: ["fire", "cold"], vulnerable: [], immune: [] }, true)).toEqual({ resist: ["fire", "cold"], vulnerable: [], immune: [] });
    expect(defensesSousLEau({ resist: ["cold"], vulnerable: [], immune: ["poison"] }, true)).toEqual({ resist: ["cold", "fire"], vulnerable: [], immune: ["poison"] });
  });
  it("une vulnérabilité au feu et la résistance de l'eau s'annulent", () => {
    const d = defensesSousLEau({ resist: [], vulnerable: ["fire"], immune: [] }, true);
    expect(adjustDamage(10, "fire", d)).toEqual({ amount: 10, reason: null });
  });
  it("en solo, le personnage plongé et qui se bat au contact avec lui sont sous l'eau ; à distance, seulement marqué", () => {
    const lignes = [
      { cle: "participant:pj", entityId: "e-pj", etats: [], auContactDuPj: true },
      { cle: "participant:requin", entityId: null, etats: [], auContactDuPj: true },
      { cle: "participant:archer", entityId: "e-archer", etats: [], auContactDuPj: false },
      { cle: "participant:sahuagin", entityId: "e-sah", etats: [MARQUE_SOUS_L_EAU], auContactDuPj: false },
    ];
    expect([...cleesSousLEau({ lignes, pjsPlonges: ["e-pj"] })].sort()).toEqual(["e-pj", "participant:pj", "participant:requin", "participant:sahuagin"]);
    expect([...cleesSousLEau({ lignes, pjsPlonges: [] })]).toEqual(["participant:sahuagin"]);
  });
  it("la marque sur la ligne de combat dit qui est sous l'eau", () => {
    expect(sousLEauParMarque(["prone", MARQUE_SOUS_L_EAU])).toBe(true);
    expect(sousLEauParMarque(["prone"])).toBe(false);
  });
});

describe("V4-188 — l'abri sans plan", () => {
  it("une cible derrière le comptoir d'une auberge a un abri partiel (+2)", () => {
    expect(abriSansPlan({ noms: ["Auberge du Sanglier", "Salle commune"], elements: ["le comptoir", "la cheminée"], auContact: false })).toEqual({ level: "half", bonus: 2, source: "le comptoir" });
  });
  it("au contact de l'attaquant, le mobilier n'abrite pas", () => {
    expect(abriSansPlan({ noms: ["Salle commune"], elements: ["le comptoir"], auContact: true })).toBeNull();
  });
  it("une pièce sans rien pour s'abriter ne donne rien", () => {
    expect(abriSansPlan({ noms: ["Chambre"], elements: ["un lit"], auContact: false })).toBeNull();
  });
  it("des meurtrières donnent trois quarts d'abri, le plus fort l'emporte", () => {
    expect(abriSansPlan({ noms: ["Tour de garde"], elements: ["des tonneaux", "des meurtrières"], auContact: false })).toEqual({ level: "three_quarters", bonus: 5, source: "des meurtrières" });
  });
  it("lit le mot entier, sans accents ni majuscules", () => {
    expect(abriSansPlan({ noms: ["Entrepôt aux TONNEAUX"], elements: [], auContact: false })?.level).toBe("half");
    expect(abriSansPlan({ noms: ["Comptoirerie"], elements: [], auContact: false })).toBeNull();
  });
});

describe("V4-188 — le combat monté", () => {
  const cheval = { taille: "large" as const, distanceM: 1.5 };
  it("un personnage monte un cheval pour la moitié de sa vitesse", () => {
    expect(monterEnSelle({ vitesseM: 9, restantM: 9, cavalier: "medium", monture: cheval })).toEqual({ cout: 4.5 });
    // 25 pieds (7,5 m) : la moitié arrondie à l'inférieur, en pieds (12 pieds, 3,6 m).
    expect(monterEnSelle({ vitesseM: 7.5, restantM: 7.5, cavalier: "medium", monture: cheval })).toEqual({ cout: 3.6 });
  });
  it("refuse une monture trop loin, trop petite, ou faute de déplacement", () => {
    expect(monterEnSelle({ vitesseM: 9, restantM: 9, cavalier: "medium", monture: { taille: "large", distanceM: 3 } })).toEqual({ refus: "mount_too_far" });
    expect(monterEnSelle({ vitesseM: 9, restantM: 9, cavalier: "medium", monture: { taille: "medium", distanceM: 1.5 } })).toEqual({ refus: "mount_too_small" });
    expect(monterEnSelle({ vitesseM: 9, restantM: 4, cavalier: "medium", monture: cheval })).toEqual({ refus: "not_enough_movement" });
  });
  it("sans plan, la monture au contact suffit", () => {
    expect(monterEnSelle({ vitesseM: 9, restantM: 9, cavalier: "small", monture: { taille: "medium", distanceM: null, auContact: true } })).toEqual({ cout: 4.5 });
    expect(monterEnSelle({ vitesseM: 9, restantM: 9, cavalier: "small", monture: { taille: "medium", distanceM: null, auContact: false } })).toEqual({ refus: "mount_too_far" });
  });
  it("descendre coûte aussi la moitié de la vitesse", () => {
    expect(descendreDeSelle({ vitesseM: 9, restantM: 9 })).toEqual({ cout: 4.5 });
    expect(descendreDeSelle({ vitesseM: 9, restantM: 2 })).toEqual({ refus: "not_enough_movement" });
  });
  it("le cheval contrôlé ne prend que Foncer, Se désengager ou Esquiver", () => {
    expect(actionDeMontureControlee("dash")).toBe(true);
    expect(actionDeMontureControlee("disengage")).toBe(true);
    expect(actionDeMontureControlee("dodge")).toBe(true);
    expect(actionDeMontureControlee("attack")).toBe(false);
    expect(actionDeMontureControlee("help")).toBe(false);
  });
  it("un cheval, une mule sont dressés ; un loup ne l'est pas", () => {
    expect(montureDressee("Cheval de selle")).toBe(true);
    expect(montureDressee("Riding Horse")).toBe(true);
    expect(montureDressee("Mule")).toBe(true);
    expect(montureDressee("Loup sanguinaire")).toBe(false);
  });
  it("les marques lient le cavalier et sa monture, et se relisent", () => {
    const m = marquesDeSelle({ cavalierId: "c1", montureId: "m1", controlee: true });
    expect(m).toEqual({ cavalier: "en_selle_sur:m1", monture: "monture_de:c1:controlee" });
    expect(lireSelle([m.cavalier, "prone"])).toMatchObject({ role: "cavalier", autreId: "m1", bonusM: 0 });
    expect(lireSelle([m.monture])).toMatchObject({ role: "monture", autreId: "c1", controlee: true });
    expect(montureControlee([m.monture])).toBe(true);
    const libre = marquesDeSelle({ cavalierId: "c1", montureId: "m1", controlee: false, bonusM: 9 });
    expect(lireSelle([libre.monture])).toMatchObject({ role: "monture", autreId: "c1", controlee: false });
    expect(montureControlee([libre.monture])).toBe(false);
    expect(libre.cavalier).toBe("en_selle_sur:m1");
    expect(lireSelle(["prone"])).toBeNull();
  });
  it("à chaque tour neuf, le cavalier d'un cheval contrôlé se déplace à la vitesse du cheval", () => {
    const { cavalier } = marquesDeSelle({ cavalierId: "c1", montureId: "m1", controlee: true, bonusM: 9 });
    expect(lireSelle([cavalier])).toMatchObject({ bonusM: 9 });
    const neuf: { moved: number; extraMovement?: number } = { moved: 0 };
    const entame: { moved: number; extraMovement?: number } = { moved: 3, extraMovement: 9 };
    expect(mouvementEnSelle(neuf, [cavalier], true)).toEqual({ moved: 0, extraMovement: 9 });
    expect(mouvementEnSelle(entame, [cavalier], false)).toEqual(entame);
    expect(mouvementEnSelle(neuf, [], true)).toEqual(neuf);
  });
  it("lit les gestes de selle de la phrase, et les ordres à la monture", () => {
    expect(lireGesteDeSelle("Je saute en selle sur mon cheval", GESTES_DE_SELLE_FR)?.geste).toBe("monter");
    expect(lireGesteDeSelle("J'enfourche le cheval de selle", GESTES_DE_SELLE_FR)?.geste).toBe("monter");
    expect(lireGesteDeSelle("je mets pied à terre", GESTES_DE_SELLE_FR)?.geste).toBe("descendre");
    expect(lireGesteDeSelle("Je lance mon cheval au galop vers le pont", GESTES_DE_SELLE_FR)?.geste).toBe("dash");
    expect(lireGesteDeSelle("ma monture esquive", GESTES_DE_SELLE_FR)?.geste).toBe("dodge");
    expect(lireGesteDeSelle("mon cheval se désengage", GESTES_DE_SELLE_FR)?.geste).toBe("disengage");
    expect(lireGesteDeSelle("mon cheval rue contre le bandit", GESTES_DE_SELLE_FR)?.geste).toBe("autre");
    expect(lireGesteDeSelle("je monte l'escalier", GESTES_DE_SELLE_FR)).toBeNull();
    expect(lireGesteDeSelle("je fonce sur le bandit", GESTES_DE_SELLE_FR)).toBeNull();
  });
  it("une sauvegarde de Dextérité DD 10 quand la monture est poussée, ou que l'un des deux tombe À terre", () => {
    expect(chuteDeSelle("monture_deplacee")).toMatchObject({ dd: 10, caracteristique: "dex" });
    expect(chuteDeSelle("monture_a_terre")).toMatchObject({ dd: 10, caracteristique: "dex" });
    expect(chuteDeSelle("cavalier_a_terre")).toMatchObject({ dd: 10, caracteristique: "dex" });
  });
  it("à la table : la cause d'une chute se lit sur les deux lignes, une seule fois tant que la demande attend", () => {
    expect(causeDeChute([], [MARQUE_SELLE_SECOUEE])).toBe("monture_deplacee");
    expect(causeDeChute([], ["prone", MARQUE_SELLE_SECOUEE])).toBe("monture_a_terre");
    expect(causeDeChute(["prone"], [])).toBe("cavalier_a_terre");
    expect(causeDeChute([], [])).toBeNull();
    expect(causeDeChute(["prone", MARQUE_CHUTE_DEMANDEE], [])).toBeNull();
  });
  it("l'esquive d'une monture contrôlée tombe au début du tour de son cavalier", () => {
    const { monture } = marquesDeSelle({ cavalierId: "c1", montureId: "m1", controlee: true });
    expect(porteurDeLEsquive("m1", [monture])).toBe("c1");
    const libre = marquesDeSelle({ cavalierId: "c1", montureId: "m1", controlee: false });
    expect(porteurDeLEsquive("m1", [libre.monture])).toBe("m1");
    expect(porteurDeLEsquive("x", [])).toBe("x");
  });
  it("après la sauvegarde : ratée il quitte la selle À terre ; réussie il reste, sauf si sa monture tombe", () => {
    expect(apresLaSauvegardeDeSelle("monture_deplacee", false)).toEqual({ quitte: true, aTerre: true });
    expect(apresLaSauvegardeDeSelle("cavalier_a_terre", true)).toEqual({ quitte: false, aTerre: false });
    expect(apresLaSauvegardeDeSelle("monture_deplacee", true)).toEqual({ quitte: false, aTerre: false });
    expect(apresLaSauvegardeDeSelle("monture_a_terre", true)).toEqual({ quitte: true, aTerre: false });
  });
  it("les marques se lisent en français sur la ligne", () => {
    expect(libelleDeCombatParticulier("sous_l_eau")).toBe("Sous l'eau");
    expect(libelleDeCombatParticulier("en_selle_sur:m1:9")).toBe("En selle");
    expect(libelleDeCombatParticulier("monture_de:c1:controlee")).toBe("Monture contrôlée");
    expect(libelleDeCombatParticulier("prone")).toBeNull();
  });
  it("les marques de selle ne sont pas des états à montrer ; Sous l'eau, si", () => {
    expect(sansMarquesDeSelle(["en_selle_sur:m1", "selle_en_peril", "prone", "sous_l_eau"])).toEqual(["prone", "sous_l_eau"]);
  });
  it("le cavalier qui quitte la selle retombe à 1,5 m de sa monture, sur une case libre", () => {
    expect(placeDeChute({ x: 3, y: 3 }, [])).toEqual({ x: 4.5, y: 3 });
    expect(placeDeChute({ x: 3, y: 3 }, [{ x: 4.5, y: 3 }])).toEqual({ x: 3, y: 4.5 });
    expect(placeDeChute({ x: 0, y: 0 }, [{ x: 1.5, y: 0 }])).toEqual({ x: 0, y: 1.5 });
  });
});
