import { describe, expect, it } from "vitest";
import {
  chuteDemandee,
  remonteeDemandee,
  souffleSousLEau,
  consequencesDuMilieu,
  sousLEauDemande,
  degatsDeChute,
  milieuAquatique,
  souffleEnMinutes,
  EAU_QUOTA_L,
  NOURRITURE_QUOTA_KG,
  apportsDuTexte,
  apportDuRepos,
  apportDeLAchat,
  consommer,
  finirLesJournees,
  jaugesDeSurvie,
  phraseSurvie,
  reposRetireEpuisement,
  survieDuJour,
  type SurvieEtat,
} from "./survival";

/** Un jet de Constitution qui réussit toujours (total 20) ou rate toujours (total 1). */
const reussit = () => 20;
const rate = () => 1;

const vide = (jour: number, extra: Partial<SurvieEtat> = {}): SurvieEtat => ({ jour, eauL: 0, nourritureKg: 0, joursSansManger: 0, soifEnCours: false, ...extra });

describe("finirLesJournees — la déshydratation", () => {
  it("une journée à moins de 2 litres donne 1 niveau d'Épuisement", () => {
    const r = finirLesJournees(vide(1, { eauL: 1.5, nourritureKg: NOURRITURE_QUOTA_KG }), 2, reussit);
    expect(r.epuisement).toBe(1);
    expect(r.etat.soifEnCours).toBe(true);
    expect(r.faits.join(" ")).toMatch(/soif/i);
  });

  it("deux litres, la moitié du quota, suffisent à éviter l'Épuisement", () => {
    const r = finirLesJournees(vide(1, { eauL: 2, nourritureKg: NOURRITURE_QUOTA_KG }), 2, rate);
    expect(r.epuisement).toBe(0);
    expect(r.etat.soifEnCours).toBe(false);
  });

  it("une journée non finie ne compte pas", () => {
    const r = finirLesJournees(vide(3), 3, rate);
    expect(r.epuisement).toBe(0);
    expect(r.etat).toEqual(vide(3));
  });

  it("le lendemain repart à zéro et garde la soif en cours", () => {
    const r = finirLesJournees(vide(1, { eauL: 0, nourritureKg: NOURRITURE_QUOTA_KG }), 2, reussit);
    expect(r.etat).toEqual({ jour: 2, eauL: 0, nourritureKg: 0, joursSansManger: 0, soifEnCours: true });
  });
});

describe("finirLesJournees — la malnutrition", () => {
  it("moins de la moitié de la nourriture : sauvegarde de Constitution DD 10, l'échec coûte 1 niveau", () => {
    const sauve: number[] = [];
    const jet = () => {
      sauve.push(1);
      return 9;
    };
    const r = finirLesJournees(vide(1, { eauL: EAU_QUOTA_L, nourritureKg: 0.2 }), 2, jet);
    expect(sauve).toHaveLength(1);
    expect(r.epuisement).toBe(1);
    expect(r.faits.join(" ")).toMatch(/DD 10/);
  });

  it("une sauvegarde à 10 réussit", () => {
    const r = finirLesJournees(vide(1, { eauL: EAU_QUOTA_L, nourritureKg: 0 }), 2, () => 10);
    expect(r.epuisement).toBe(0);
    expect(r.etat.joursSansManger).toBe(1);
  });

  it("cinq jours sans manger en donnent un sans jet, puis un de plus chaque jour", () => {
    let jets = 0;
    const jet = () => {
      jets++;
      return 20;
    };
    // Chaque jour, le personnage boit son quota mais ne mange rien : seule la faim compte.
    let etat = vide(1);
    const parJour: number[] = [];
    for (let jour = 1; jour <= 6; jour++) {
      const r = finirLesJournees({ ...etat, eauL: EAU_QUOTA_L }, jour + 1, jet);
      parJour.push(r.epuisement);
      etat = r.etat;
      if (jour === 5) expect(r.faits.join(" ")).toMatch(/sans jet/);
    }
    // Quatre sauvegardes réussies, puis 1 niveau d'office le cinquième jour et le sixième.
    expect(parJour).toEqual([0, 0, 0, 0, 1, 1]);
    expect(jets).toBe(4);
  });

  it("un repas remet le compte des jours à jeun à zéro", () => {
    const r = finirLesJournees(vide(1, { eauL: EAU_QUOTA_L, nourritureKg: NOURRITURE_QUOTA_KG, joursSansManger: 4 }), 2, rate);
    expect(r.etat.joursSansManger).toBe(0);
    expect(r.epuisement).toBe(0);
  });

  it("un saut de plusieurs jours applique chaque journée", () => {
    const r = finirLesJournees(vide(1), 4, rate);
    // Trois journées sans eau ni nourriture : 3 pour la soif, 3 sauvegardes ratées.
    expect(r.epuisement).toBe(6);
    expect(r.etat.jour).toBe(4);
  });
});

describe("consommer et le repos long", () => {
  it("boire son quota permet au repos long suivant de retirer l'épuisement de la soif", () => {
    const assoiffe = finirLesJournees(vide(1, { nourritureKg: NOURRITURE_QUOTA_KG }), 2, reussit).etat;
    expect(reposRetireEpuisement(assoiffe)).toBe(false);
    const apresDeuxLitres = consommer(assoiffe, { eauL: 2 });
    expect(reposRetireEpuisement(apresDeuxLitres)).toBe(false);
    const apresQuota = consommer(apresDeuxLitres, { eauL: 2 });
    expect(apresQuota.soifEnCours).toBe(false);
    expect(reposRetireEpuisement(apresQuota)).toBe(true);
  });

  it("sans soif en cours, le repos long retire l'épuisement comme d'habitude", () => {
    expect(reposRetireEpuisement(survieDuJour(1))).toBe(true);
  });

  it("une partie commence le ventre plein et la gourde bue", () => {
    expect(survieDuJour(3)).toEqual({ jour: 3, eauL: EAU_QUOTA_L, nourritureKg: NOURRITURE_QUOTA_KG, joursSansManger: 0, soifEnCours: false });
  });

  it("au repos long, une ration et l'outre ne servent que si le quota du jour manque", () => {
    expect(apportDuRepos(vide(1), { ration: true, outre: true })).toEqual({ nourritureKg: NOURRITURE_QUOTA_KG, eauL: 2 });
    expect(apportDuRepos(survieDuJour(1), { ration: true, outre: true })).toEqual({ nourritureKg: 0, eauL: 0 });
    expect(apportDuRepos(vide(1), { ration: false, outre: false })).toEqual({ nourritureKg: 0, eauL: 0 });
  });
});

describe("apportsDuTexte — ce que le joueur écrit", () => {
  it("reconnaît manger et boire", () => {
    expect(apportsDuTexte("Je mange un morceau de pain")).toEqual({ nourritureKg: 0.25, eauL: 0 });
    expect(apportsDuTexte("je bois à la fontaine")).toEqual({ nourritureKg: 0, eauL: 1 });
    expect(apportsDuTexte("Je prends un repas et je bois une chope")).toEqual({ nourritureKg: 0.25, eauL: 1 });
    expect(apportsDuTexte("Je mange une ration de voyage")).toEqual({ nourritureKg: 0.5, eauL: 0 });
  });

  it("ne confond pas le bois et boire, ni un texte sans repas", () => {
    expect(apportsDuTexte("Je ramasse du bois pour le feu")).toBeNull();
    expect(apportsDuTexte("Je traverse le bois")).toBeNull();
    expect(apportsDuTexte("J'attaque le gobelin")).toBeNull();
  });
});

describe("apportDeLAchat — un repas acheté", () => {
  it("compte un plat et une boisson de la carte, pas une chambre", () => {
    expect(apportDeLAchat("mains")).toEqual({ nourritureKg: 0.25, eauL: 0 });
    expect(apportDeLAchat("starters")).toEqual({ nourritureKg: 0.25, eauL: 0 });
    expect(apportDeLAchat("drinks")).toEqual({ nourritureKg: 0, eauL: 1 });
    expect(apportDeLAchat("lodging")).toBeNull();
    expect(apportDeLAchat(null)).toBeNull();
  });
});

describe("jaugesDeSurvie — des mots, pas des chiffres", () => {
  it("rassasié et désaltéré après le quota", () => {
    expect(jaugesDeSurvie(survieDuJour(1), 20)).toEqual({ faim: "apaisee", soif: "etanchee" });
  });

  it("le matin, une journée commencée sans rien n'inquiète pas encore", () => {
    expect(jaugesDeSurvie(vide(2), 8)).toEqual({ faim: "apaisee", soif: "etanchee" });
  });

  it("l'après-midi sans rien : la faim et la soif se font sentir", () => {
    expect(jaugesDeSurvie(vide(2), 15)).toEqual({ faim: "presente", soif: "presente" });
  });

  it("une veille à jeun ou une soif en cours : pressantes", () => {
    expect(jaugesDeSurvie(vide(2, { joursSansManger: 1, soifEnCours: true }), 8)).toEqual({ faim: "pressante", soif: "pressante" });
  });
});

describe("phraseSurvie", () => {
  it("dit les deux jauges en mots accordés à la faim et à la soif, pas à la personne", () => {
    expect(phraseSurvie({ faim: "presente", soif: "etanchee" })).toBe("faim présente, soif étanchée");
  });
});

describe("V4-110 — l'eau et la chute lisent les capacités de monde", () => {
  it("Cape de la raie manta (respirer sous l'eau) : sous l'eau, aucun souffle à retenir ; sans elle, le souffle", () => {
    expect(milieuAquatique({ sousLEau: true, capacites: { "breathe.water": 1 } })).toBe("rien");
    expect(milieuAquatique({ sousLEau: true })).toBe("souffle");
  });
  it("Anneau de marche sur l'eau : en surface, ni nage ni noyade", () => {
    expect(milieuAquatique({ sousLEau: false, capacites: { "walk.water": 1 } })).toBe("rien");
    expect(milieuAquatique({ sousLEau: false })).toBe("nage");
  });
  it("le souffle : 1 + Constitution minutes, 30 secondes au moins", () => {
    expect(souffleEnMinutes(2)).toBe(3);
    expect(souffleEnMinutes(-3)).toBe(0.5);
  });
  it("Anneau de feuille morte : une chute de 30 m ne blesse pas et ne met pas à terre ; sans lui, 10d6 et à terre ; 20d6 au plus", () => {
    expect(degatsDeChute({ metres: 30, capacites: { "fall.slow": 1 } })).toEqual({ des: 0, aTerre: false, lente: true });
    expect(degatsDeChute({ metres: 30 })).toEqual({ des: 10, aTerre: true, lente: false });
    expect(degatsDeChute({ metres: 9 }).des).toBe(3);
    expect(degatsDeChute({ metres: 200 }).des).toBe(20);
    expect(degatsDeChute({ metres: 2 })).toEqual({ des: 0, aTerre: false, lente: false });
  });
});

describe("V4-110 — la phrase dit la chute ou la plongée", () => {
  it("sauter ou se laisser tomber d'une hauteur chiffrée : les mètres", () => {
    expect(chuteDemandee("Je saute du toit, il y a bien 6 mètres")).toBe(6);
    expect(chuteDemandee("je me laisse tomber dans le vide, 30 m plus bas")).toBe(30);
    expect(chuteDemandee("Je bondis depuis le balcon (4,5 m)")).toBe(4.5);
  });
  it("sans hauteur, ou un saut en longueur : rien", () => {
    expect(chuteDemandee("je saute du toit")).toBeNull();
    expect(chuteDemandee("je saute par-dessus le fossé de 3 m")).toBeNull();
    expect(chuteDemandee("je marche 6 mètres vers la porte")).toBeNull();
  });
  it("plonger, nager sous l'eau, retenir son souffle", () => {
    expect(sousLEauDemande("Je plonge pour récupérer la clé")).toBe(true);
    expect(sousLEauDemande("je nage sous l'eau jusqu'à la grille")).toBe(true);
    expect(sousLEauDemande("je bois un peu d'eau")).toBe(false);
  });
});

describe("V4-110 — consequencesDuMilieu : la chute et la plongée de la phrase", () => {
  const base = { nom: "Ilda", modCon: 2, enCombat: true, lancerD6: (n: number) => n * 4 };
  it("V4-172 — Chute ralentie prend la Réaction en combat, et rien si elle est déjà prise", () => {
    const libre = consequencesDuMilieu({ ...base, texte: "je saute du mur, 9 m", capacites: { "fall.reduce": 20 } });
    expect(libre).toMatchObject({ degats: 0, reactionPrise: true });
    const prise = consequencesDuMilieu({ ...base, texte: "je saute du mur, 9 m", capacites: { "fall.reduce": 20 }, reactionLibre: false });
    expect(prise).toMatchObject({ degats: 12, reactionPrise: false });
  });
  it("une chute de 9 m : 3d6 lancés par le serveur, à terre en combat", () => {
    const c = consequencesDuMilieu({ ...base, texte: "je saute du mur, 9 m" });
    expect(c).toEqual({ degats: 12, aTerre: true, faits: ["Ilda tombe de 9 m : 3d6 = 12 dégâts contondants, à terre à l'arrivée."], reactionPrise: false });
  });
  it("avec Feuille morte (chute lente) : aucun dé", () => {
    const c = consequencesDuMilieu({ ...base, texte: "je saute du mur, 9 m", capacites: { "fall.slow": 1 } });
    expect(c.degats).toBeNull();
    expect(c.aTerre).toBe(false);
  });
  it("une phrase sans chute ni eau : rien", () => {
    expect(consequencesDuMilieu({ ...base, texte: "je fouille le coffre" })).toEqual({ degats: null, aTerre: false, faits: [], reactionPrise: false });
  });
});

describe("V4-110 — souffleSousLEau : le souffle se suit d'un tour à l'autre", () => {
  const base = { nom: "Ilda", modCon: 2 };
  it("plonger ouvre le suivi ; le souffle (Con +2 → 3 minutes) se dépense au temps du tour", () => {
    const t = souffleSousLEau({ ...base, etat: null, texte: "je plonge vers l'épave", minutes: 1 });
    expect(t.etat).toEqual({ minutes: 1, epuisement: 0 });
    expect(t.faits).toEqual(["Ilda retient son souffle sous l'eau : encore 2 minutes avant de suffoquer."]);
  });
  it("à bout de souffle : un niveau d'Épuisement par tour de 6 secondes, 6 au plus", () => {
    const combat = souffleSousLEau({ ...base, etat: { minutes: 3, epuisement: 0 }, texte: "je frappe le requin", minutes: 0.1 });
    expect(combat.gagne).toBe(1);
    expect(combat.etat).toEqual({ minutes: 3.1, epuisement: 1 });
    const longue = souffleSousLEau({ ...base, etat: combat.etat, texte: "je fouille l'épave", minutes: 5 });
    expect(longue.gagne).toBe(5);
    expect(longue.etat?.epuisement).toBe(6);
  });
  it("remonter efface l'Épuisement de la suffocation, et le suivi", () => {
    const t = souffleSousLEau({ ...base, etat: { minutes: 3.2, epuisement: 2 }, texte: "je remonte à la surface", minutes: 0.1 });
    expect(t).toEqual({ etat: null, gagne: 0, retire: 2, faits: ["Ilda refait surface et respire : 2 niveaux d'Épuisement de la suffocation s'effacent."] });
  });
  it("respirer sous l'eau (Cape de la raie manta) : jamais suivi", () => {
    const t = souffleSousLEau({ ...base, etat: null, texte: "je plonge", minutes: 10, capacites: { "breathe.water": 1 } });
    expect(t).toEqual({ etat: null, gagne: 0, retire: 0, faits: ["Ilda respire sous l'eau."] });
  });
  it("hors de l'eau, rien ; et la phrase de remontée se reconnaît", () => {
    expect(souffleSousLEau({ ...base, etat: null, texte: "je marche vers la porte", minutes: 1 }).faits).toEqual([]);
    expect(remonteeDemandee("je refais surface")).toBe(true);
    expect(remonteeDemandee("je sors de l'eau")).toBe(true);
  });
});
