import { describe, expect, it } from "vitest";
import {
  REGLES_DU_MILIEU,
  avancerLeMilieu,
  basculerLeDanger,
  dangersEnJeu,
  dangersDuLieu,
  entreeDansLEau,
  estAcclimate,
  glaceFineCede,
  glaceFineDansLeTexte,
  minutesDeMarcheEnAltitude,
  poidsSurLaGlace,
  protectionsDuSac,
  sortieDeLEau,
  tempeteDeSable,
  verglasAuTour,
  ventFortSurLeVol,
  ventFortSurLaScene,
  type LieuDuMilieu,
  type ProtectionsDuMilieu,
} from "./milieu";
import { degatsDeChute, souffleSousLEau } from "./survival";
import { porteeDuTir } from "./armesEtArmures";

const lieu = (l: Partial<LieuDuMilieu>): LieuDuMilieu => ({
  temperatureC: 15,
  precipitation: "none",
  wind: "calm",
  exposure: "outdoor",
  elevationM: null,
  biome: null,
  dansLEau: false,
  eauProfonde: false,
  motsDuLieu: "",
  ...l,
});

const sansRien: ProtectionsDuMilieu = {
  resistances: [],
  dort: false,
  sacDeCouchage: false,
  couverture: false,
  vetementsDHiver: false,
  eauPotable: false,
  armure: "none",
  vitesseDeNage: false,
  conScore: 10,
};

/** Un dé truqué : chaque jet rend le total demandé, et note l'avantage reçu. */
function jets(totaux: number[]) {
  const vus: { carac: string; avantage: string }[] = [];
  let i = 0;
  return {
    vus,
    jet: (carac: "con" | "dex", avantage: "normal" | "advantage" | "disadvantage") => {
      vus.push({ carac, avantage });
      return totaux[i++] ?? 1;
    },
  };
}

describe("les données du milieu", () => {
  it("se lisent et gardent les chiffres du SRD 5.2.1", () => {
    expect(REGLES_DU_MILIEU.froidExtreme.seuilC).toBe(-18);
    expect(REGLES_DU_MILIEU.chaleurExtreme.seuilC).toBe(38);
    expect(REGLES_DU_MILIEU.hauteAltitude.metres).toBe(3000);
    expect(REGLES_DU_MILIEU.profondeurs.metres).toBe(30);
  });
});

describe("la chute et le souffle (V4-110, critères de V4-92)", () => {
  it("une chute de 9 m fait 3d6 et laisse à terre ; au-delà de 60 m, 20d6", () => {
    expect(degatsDeChute({ metres: 9 })).toEqual({ des: 3, aTerre: true, lente: false });
    expect(degatsDeChute({ metres: 90 }).des).toBe(20);
  });
  it("Constitution 14 tient 3 minutes sous l'eau, puis un niveau d'Épuisement par tour", () => {
    const tient = souffleSousLEau({ etat: null, texte: "je plonge", nom: "Ilse", modCon: 2, minutes: 3 });
    expect(tient.gagne).toBe(0);
    const tour = souffleSousLEau({ etat: tient.etat, texte: "je nage vers le fond", nom: "Ilse", modCon: 2, minutes: 0.1 });
    expect(tour.gagne).toBe(1);
  });
});

describe("dangersDuLieu : les seuils lus dans la météo calculée", () => {
  it("le froid extrême dehors à −18 °C, pas dedans", () => {
    expect(dangersDuLieu(lieu({ temperatureC: -18 }))).toContain("froid_extreme");
    expect(dangersDuLieu(lieu({ temperatureC: -17 }))).not.toContain("froid_extreme");
    expect(dangersDuLieu(lieu({ temperatureC: -30, exposure: "indoor" }))).not.toContain("froid_extreme");
  });
  it("la chaleur extrême à 38 °C", () => {
    expect(dangersDuLieu(lieu({ temperatureC: 38 }))).toContain("chaleur_extreme");
    expect(dangersDuLieu(lieu({ temperatureC: 37 }))).not.toContain("chaleur_extreme");
  });
  it("la haute altitude à 3 000 m, même dedans", () => {
    expect(dangersDuLieu(lieu({ elevationM: 3000, exposure: "indoor" }))).toContain("haute_altitude");
    expect(dangersDuLieu(lieu({ elevationM: 2999 }))).not.toContain("haute_altitude");
  });
  it("l'eau glacée et les profondeurs seulement dans l'eau", () => {
    expect(dangersDuLieu(lieu({ temperatureC: 3 }))).not.toContain("eau_glacee");
    expect(dangersDuLieu(lieu({ temperatureC: 3, dansLEau: true }))).toContain("eau_glacee");
    expect(dangersDuLieu(lieu({ temperatureC: 20, dansLEau: true, eauProfonde: true }))).toEqual(["profondeurs"]);
  });
  it("le vent fort et les fortes précipitations dehors ; la précipitation ne tombe pas à l'abri", () => {
    expect(dangersDuLieu(lieu({ wind: "gale" }))).toContain("vent_fort");
    expect(dangersDuLieu(lieu({ wind: "wind" }))).not.toContain("vent_fort");
    expect(dangersDuLieu(lieu({ precipitation: "downpour" }))).toContain("fortes_precipitations");
    expect(dangersDuLieu(lieu({ precipitation: "downpour", exposure: "sheltered" }))).not.toContain("fortes_precipitations");
  });
  it("le verglas : pluie sous zéro dehors, ou un lieu gelé ; la glace fine d'un lac gelé", () => {
    expect(dangersDuLieu(lieu({ temperatureC: -2, precipitation: "rain" }))).toContain("verglas");
    expect(dangersDuLieu(lieu({ temperatureC: -2 }))).not.toContain("verglas");
    expect(dangersDuLieu(lieu({ temperatureC: 5, motsDuLieu: "La patinoire" }))).toContain("verglas");
    expect(dangersDuLieu(lieu({ temperatureC: -5, motsDuLieu: "Le lac gelé" }))).toContain("glace_fine");
  });
});

describe("avancerLeMilieu : une sauvegarde par heure, annoncée avant de frapper", () => {
  it("le premier tour annonce le froid sans lancer de dé", () => {
    const d = jets([]);
    const r = avancerLeMilieu({ etat: null, dangers: ["froid_extreme"], minutes: 120, nom: "Kael", protections: sansRien, jet: d.jet, epuisementAvant: 0, jour: 1 });
    expect(d.vus).toHaveLength(0);
    expect(r.epuisement).toBe(0);
    expect(r.faits[0]).toMatch(/froid extrême/i);
  });
  it("une heure dehors par froid extrême sans protection demande la sauvegarde DD 10", () => {
    const d = jets([7]);
    const debut = avancerLeMilieu({ etat: null, dangers: ["froid_extreme"], minutes: 10, nom: "Kael", protections: sansRien, jet: d.jet, epuisementAvant: 0, jour: 1 });
    const r = avancerLeMilieu({ etat: debut.etat, dangers: ["froid_extreme"], minutes: 60, nom: "Kael", protections: sansRien, jet: d.jet, epuisementAvant: 0, jour: 1 });
    expect(d.vus).toEqual([{ carac: "con", avantage: "normal" }]);
    expect(r.epuisement).toBe(1);
    expect(r.faits.join(" ")).toMatch(/DD 10/);
  });
  it("avec des vêtements d'hiver, ou une résistance au froid, pas de jet", () => {
    for (const protections of [{ ...sansRien, vetementsDHiver: true }, { ...sansRien, resistances: ["cold"] }]) {
      const d = jets([]);
      const debut = avancerLeMilieu({ etat: null, dangers: ["froid_extreme"], minutes: 0, nom: "Kael", protections, jet: d.jet, epuisementAvant: 0, jour: 1 });
      const r = avancerLeMilieu({ etat: debut.etat, dangers: ["froid_extreme"], minutes: 180, nom: "Kael", protections, jet: d.jet, epuisementAvant: 0, jour: 1 });
      expect(d.vus).toHaveLength(0);
      expect(r.epuisement).toBe(0);
    }
  });
  it("la couverture donne l'avantage ; le sac de couchage, la réussite pour qui dort", () => {
    const d = jets([12]);
    const debut = avancerLeMilieu({ etat: null, dangers: ["froid_extreme"], minutes: 0, nom: "Brann", protections: { ...sansRien, couverture: true }, jet: d.jet, epuisementAvant: 0, jour: 1 });
    avancerLeMilieu({ etat: debut.etat, dangers: ["froid_extreme"], minutes: 60, nom: "Brann", protections: { ...sansRien, couverture: true }, jet: d.jet, epuisementAvant: 0, jour: 1 });
    expect(d.vus).toEqual([{ carac: "con", avantage: "advantage" }]);
    const n = jets([]);
    const nuit = avancerLeMilieu({ etat: debut.etat, dangers: ["froid_extreme"], minutes: 480, nom: "Brann", protections: { ...sansRien, dort: true, sacDeCouchage: true }, jet: n.jet, epuisementAvant: 0, jour: 1 });
    expect(n.vus).toHaveLength(0);
    expect(nuit.epuisement).toBe(0);
  });
  it("les minutes s'additionnent d'un tour à l'autre, et le danger qui cesse remet le compte à zéro", () => {
    const d = jets([1, 1]);
    let etat = avancerLeMilieu({ etat: null, dangers: ["froid_extreme"], minutes: 0, nom: "K", protections: sansRien, jet: d.jet, epuisementAvant: 0, jour: 1 }).etat;
    etat = avancerLeMilieu({ etat, dangers: ["froid_extreme"], minutes: 40, nom: "K", protections: sansRien, jet: d.jet, epuisementAvant: 0, jour: 1 }).etat;
    expect(d.vus).toHaveLength(0);
    etat = avancerLeMilieu({ etat, dangers: ["froid_extreme"], minutes: 30, nom: "K", protections: sansRien, jet: d.jet, epuisementAvant: 0, jour: 1 }).etat;
    expect(d.vus).toHaveLength(1);
    etat = avancerLeMilieu({ etat, dangers: [], minutes: 30, nom: "K", protections: sansRien, jet: d.jet, epuisementAvant: 0, jour: 1 }).etat;
    expect(etat).toBeNull();
  });
  it("la chaleur : DD 5 la première heure, puis +1 ; désavantage en armure intermédiaire ; l'eau potable en dispense", () => {
    const d = jets([20, 20, 20]);
    const p = { ...sansRien, armure: "medium" as const };
    const debut = avancerLeMilieu({ etat: null, dangers: ["chaleur_extreme"], minutes: 0, nom: "B", protections: p, jet: d.jet, epuisementAvant: 0, jour: 1 });
    const r = avancerLeMilieu({ etat: debut.etat, dangers: ["chaleur_extreme"], minutes: 180, nom: "B", protections: p, jet: d.jet, epuisementAvant: 0, jour: 1 });
    expect(d.vus.map((v) => v.avantage)).toEqual(["disadvantage", "disadvantage", "disadvantage"]);
    expect(r.faits.join(" ")).toMatch(/DD 5.*DD 6.*DD 7/);
    const e = jets([]);
    avancerLeMilieu({ etat: debut.etat, dangers: ["chaleur_extreme"], minutes: 180, nom: "B", protections: { ...p, eauPotable: true }, jet: e.jet, epuisementAvant: 0, jour: 1 });
    expect(e.vus).toHaveLength(0);
  });
  it("l'eau glacée : Constitution 14 tient 14 minutes, puis une sauvegarde par minute", () => {
    const d = jets([1, 1, 1]);
    const p = { ...sansRien, conScore: 14 };
    const debut = avancerLeMilieu({ etat: null, dangers: ["eau_glacee"], minutes: 0, nom: "I", protections: p, jet: d.jet, epuisementAvant: 0, jour: 1 });
    const tient = avancerLeMilieu({ etat: debut.etat, dangers: ["eau_glacee"], minutes: 14, nom: "I", protections: p, jet: d.jet, epuisementAvant: 0, jour: 1 });
    expect(d.vus).toHaveLength(0);
    const r = avancerLeMilieu({ etat: tient.etat, dangers: ["eau_glacee"], minutes: 2, nom: "I", protections: p, jet: d.jet, epuisementAvant: 0, jour: 1 });
    expect(d.vus).toHaveLength(2);
    expect(r.epuisement).toBe(2);
  });
  it("les profondeurs : une sauvegarde par heure de nage, sauf avec une vitesse de nage", () => {
    const d = jets([1]);
    const debut = avancerLeMilieu({ etat: null, dangers: ["profondeurs"], minutes: 0, nom: "I", protections: sansRien, jet: d.jet, epuisementAvant: 0, jour: 1 });
    expect(avancerLeMilieu({ etat: debut.etat, dangers: ["profondeurs"], minutes: 60, nom: "I", protections: sansRien, jet: d.jet, epuisementAvant: 0, jour: 1 }).epuisement).toBe(1);
    const n = jets([]);
    avancerLeMilieu({ etat: debut.etat, dangers: ["profondeurs"], minutes: 60, nom: "I", protections: { ...sansRien, vitesseDeNage: true }, jet: n.jet, epuisementAvant: 0, jour: 1 });
    expect(n.vus).toHaveLength(0);
  });
  it("l'Épuisement s'arrête à 6", () => {
    const d = jets(Array(20).fill(1));
    const debut = avancerLeMilieu({ etat: null, dangers: ["froid_extreme"], minutes: 0, nom: "K", protections: sansRien, jet: d.jet, epuisementAvant: 4, jour: 1 });
    const r = avancerLeMilieu({ etat: debut.etat, dangers: ["froid_extreme"], minutes: 600, nom: "K", protections: sansRien, jet: d.jet, epuisementAvant: 4, jour: 1 });
    expect(r.epuisement).toBe(2);
  });
  it("le jour d'arrivée en altitude se garde, pour l'acclimatation", () => {
    const r = avancerLeMilieu({ etat: null, dangers: ["haute_altitude"], minutes: 0, nom: "K", protections: sansRien, jet: jets([]).jet, epuisementAvant: 0, jour: 12 });
    expect(r.etat?.altitudeDepuis).toBe(12);
  });
});

describe("la haute altitude compte double pour la marche", () => {
  it("une heure à 3 200 m en vaut deux ; acclimaté après 30 jours, sauf au-dessus de 6 000 m", () => {
    expect(minutesDeMarcheEnAltitude({ minutes: 60, elevationM: 3200, acclimate: false })).toBe(120);
    expect(minutesDeMarcheEnAltitude({ minutes: 60, elevationM: 3200, acclimate: true })).toBe(60);
    expect(minutesDeMarcheEnAltitude({ minutes: 60, elevationM: 1000, acclimate: false })).toBe(60);
    expect(estAcclimate({ depuisJour: 1, jour: 31, elevationM: 3200 })).toBe(true);
    expect(estAcclimate({ depuisJour: 1, jour: 30, elevationM: 3200 })).toBe(false);
    expect(estAcclimate({ depuisJour: 1, jour: 100, elevationM: 6500 })).toBe(false);
  });
});

describe("le verglas, la glace fine, le vent fort", () => {
  it("le verglas : Dextérité DD 10 ou à terre", () => {
    expect(verglasAuTour({ nom: "B", total: 9 }).aTerre).toBe(true);
    expect(verglasAuTour({ nom: "B", total: 10 }).aTerre).toBe(false);
  });
  it("la glace fine cède quand le poids dépasse 3d10 × 5 kg", () => {
    expect(glaceFineCede({ poidsKg: 90, des: [5, 5, 5] })).toEqual({ tolerance: 75, cede: true });
    expect(glaceFineCede({ poidsKg: 70, des: [5, 5, 5] }).cede).toBe(false);
    expect(poidsSurLaGlace({ taille: "medium", chargeKg: 15 })).toBe(90);
    expect(glaceFineDansLeTexte("je traverse le lac gelé")).toBe(true);
  });
  it("le vent fort fait tomber qui vole à la fin de son tour", () => {
    expect(ventFortSurLeVol({ nom: "Aile", metres: 9 })).toMatchObject({ tombe: true });
    expect(ventFortSurLeVol({ nom: "Aile", metres: 0 }).tombe).toBe(false);
  });
});

describe("ce que dit la phrase et le sac", () => {
  it("entrer dans l'eau et en sortir", () => {
    expect(entreeDansLEau("je traverse la rivière à la nage")).toBe(true);
    expect(entreeDansLEau("je saute dans le lac")).toBe(true);
    expect(entreeDansLEau("je regarde le lac")).toBe(false);
    expect(sortieDeLEau("je regagne la berge")).toBe(true);
  });
  it("le sac : couverture, sac de couchage, fourrures, outre", () => {
    const p = protectionsDuSac([
      { cle: "blanket", nom: "Couverture" },
      { cle: "bedroll", nom: "Sac de couchage" },
      { cle: null, nom: "Manteau de fourrure" },
      { cle: "waterskin", nom: "Outre" },
    ]);
    expect(p).toEqual({ couverture: true, sacDeCouchage: true, vetementsDHiver: true, eauPotable: true });
  });
});

describe("la tempête de sable", () => {
  it("un vent fort dans un désert, pas ailleurs", () => {
    expect(tempeteDeSable("gale", "hot_desert")).toBe(true);
    expect(tempeteDeSable("gale", "grassland")).toBe(false);
    expect(tempeteDeSable("breeze", "hot_desert")).toBe(false);
  });
});

describe("ce que le MJ pose à la table", () => {
  it("ajoute à la météo, ou la contredit", () => {
    const lus = ["froid_extreme", "vent_fort"] as const;
    const pose = basculerLeDanger(null, "verglas", true, [...lus]);
    expect(dangersEnJeu([...lus], pose)).toEqual(["froid_extreme", "verglas", "vent_fort"]);
    const sansVent = basculerLeDanger(pose, "vent_fort", false, [...lus]);
    expect(dangersEnJeu([...lus], sansVent)).toEqual(["froid_extreme", "verglas"]);
    expect(basculerLeDanger(sansVent, "vent_fort", true, [...lus])).toEqual({ ajoutes: ["verglas"], retires: [] });
  });
});

describe("le vent fort sur la scène", () => {
  it("en solo, les dangers annoncés au personnage ; à la table, ce que le MJ a mis en jeu", () => {
    expect(ventFortSurLaScene({ milieu: { kael: { actifs: ["vent_fort"] } } }, "kael")).toBe(true);
    expect(ventFortSurLaScene({ milieu: { kael: { actifs: ["vent_fort"] } } }, "brann")).toBe(false);
    expect(ventFortSurLaScene({ milieuPose: { enJeu: ["vent_fort"] } }, null)).toBe(true);
    expect(ventFortSurLaScene(null, "kael")).toBe(false);
  });
  it("le tir y prend le désavantage", () => {
    expect(porteeDuTir({ distanceM: 6, portee: { normale: 24, longue: 96 }, ennemiAuContact: false, ventFort: true }).desavantages).toEqual(["vent fort"]);
  });
});

describe("les natifs de la haute altitude", () => {
  it("ne voient pas le danger et sont acclimatés d'emblée, même au-dessus de 6 000 m", () => {
    expect(dangersDuLieu(lieu({ elevationM: 4000 }))).toContain("haute_altitude");
    expect(dangersDuLieu(lieu({ elevationM: 4000, natifDeLAltitude: true }))).not.toContain("haute_altitude");
    expect(estAcclimate({ depuisJour: undefined, jour: 1, elevationM: 7000 })).toBe(false);
    expect(estAcclimate({ depuisJour: undefined, jour: 1, elevationM: 7000, natif: true })).toBe(true);
  });
});
