import { describe, expect, it } from "vitest";
import { LUTTE_FR } from "../../i18n/fr";
import {
  coutPourSeRelever,
  ddDeLutte,
  doitSeDegager,
  empoignadePossible,
  empoignadeRompue,
  lireGesteDeLutte,
  maitriseDuFp,
  meilleurJet,
  cibleDeLutte,
  tactiqueDeLutte,
  tailleDe,
  vitesseEnTrainant,
  aDesMains,
  ddDeLaFiche,
} from "./lutte";
import { SRD_CONDITION_EFFECTS, profilDEtats, interditParEtats, ECARTS_DES_ETATS } from "./etats";
import { EMPTY_TURN_BUDGET } from "./turnBudget";

const lire = (t: string) => lireGesteDeLutte(t, LUTTE_FR);

describe("V4-68 — le lexique de la lutte (sans modèle)", () => {
  it("reconnaît les six gestes", () => {
    expect(lire("Je l'empoigne !")?.geste).toBe("grapple");
    expect(lire("je saisis le garde par le col")?.geste).toBe("grapple");
    expect(lire("je le pousse à terre")?.geste).toBe("shove_prone");
    expect(lire("Je le fais tomber d'un croc-en-jambe")?.geste).toBe("shove_prone");
    expect(lire("je le repousse")?.geste).toBe("shove_away");
    expect(lire("je me dégage de son étreinte")?.geste).toBe("escape");
    expect(lire("je me relève")?.geste).toBe("stand");
    expect(lire("je le lâche")?.geste).toBe("release");
  });
  it("à la même place, la tournure la plus longue l'emporte", () => {
    expect(lire("je le pousse a terre")?.geste).toBe("shove_prone");
  });
  it("ignore une hypothèse et une phrase sans geste de lutte", () => {
    expect(lire("si je l'empoigne, il criera")).toBeNull();
    expect(lire("je frappe le garde")).toBeNull();
  });
  it("rend ce qui suit, pour trouver la cible", () => {
    expect(lire("j'empoigne Garin par le bras")?.reste).toBe("garin par le bras");
  });
});

describe("V4-68 — qui est visé", () => {
  const noms = ["Garin le garde", "Brute"];
  it("le nom qui suit", () => {
    expect(cibleDeLutte("garin par le bras", noms, 0)).toBe(0);
    expect(cibleDeLutte("la brute", noms, 0)).toBe(1);
  });
  it("sans nom (« je l'empoigne »), le seul ennemi au contact", () => {
    expect(cibleDeLutte("", noms, 1)).toBe(1);
    expect(cibleDeLutte("par le col", noms, 0)).toBe(0);
  });
  it("sans nom et sans ennemi au contact : personne", () => {
    expect(cibleDeLutte("", noms, null)).toBeNull();
  });
  it("un objet nommé n'est pas une cible (« je saisis mon épée », « je pousse la porte »)", () => {
    expect(cibleDeLutte("mon epee", noms, 0)).toBeNull();
    expect(cibleDeLutte("la porte", noms, 0)).toBeNull();
  });
});

describe("V4-68 — tailles, DD et maîtrise", () => {
  it("lit la taille d'une fiche, en anglais ou en français", () => {
    expect(tailleDe("Medium")).toBe("medium");
    expect(tailleDe("Très petite")).toBe("tiny");
    expect(tailleDe("Grand")).toBe("large");
    expect(tailleDe("TG")).toBe("huge");
    expect(tailleDe("Medium or Small")).toBe("medium");
    expect(tailleDe("Gargantuesque")).toBe("gargantuan");
    expect(tailleDe("")).toBeNull();
  });
  it("DD = 8 + Force + maîtrise", () => {
    expect(ddDeLutte({ forMod: 3, maitrise: 2 })).toBe(13);
    expect(ddDeLutte({ forMod: -1, maitrise: 2 })).toBe(9);
  });
  it("la maîtrise d'après le FP (SRD), 2 sans FP", () => {
    expect(maitriseDuFp("1/4")).toBe(2);
    expect(maitriseDuFp("5")).toBe(3);
    expect(maitriseDuFp(9)).toBe(4);
    expect(maitriseDuFp("17")).toBe(6);
    expect(maitriseDuFp(undefined)).toBe(2);
  });
  it("les créatures qui ont des mains (humanoïdes, géants…), pas les bêtes", () => {
    expect(aDesMains("Humanoid")).toBe(true);
    expect(aDesMains("humanoïde (gobelinoïde)")).toBe(true);
    expect(aDesMains("Giant")).toBe(true);
    expect(aDesMains("Beast")).toBe(false);
  });
});

describe("V4-68 — empoigner et pousser : qui peut", () => {
  it("une cible d'une taille au plus au-dessus", () => {
    expect(empoignadePossible({ tailleSoi: "medium", tailleCible: "large", mainLibre: true, geste: "grapple" })).toEqual({ ok: true });
    expect(empoignadePossible({ tailleSoi: "medium", tailleCible: "huge", mainLibre: true, geste: "grapple" })).toEqual({ ok: false, raison: "taille" });
    expect(empoignadePossible({ tailleSoi: "medium", tailleCible: "huge", mainLibre: true, geste: "shove" })).toEqual({ ok: false, raison: "taille" });
  });
  it("empoigner demande une main libre, pousser non", () => {
    expect(empoignadePossible({ tailleSoi: "medium", tailleCible: "medium", mainLibre: false, geste: "grapple" })).toEqual({ ok: false, raison: "main" });
    expect(empoignadePossible({ tailleSoi: "medium", tailleCible: "medium", mainLibre: false, geste: "shove" })).toEqual({ ok: true });
  });
  it("une taille inconnue ne bloque pas", () => {
    expect(empoignadePossible({ tailleSoi: "medium", tailleCible: null, mainLibre: true, geste: "grapple" })).toEqual({ ok: true });
  });
});

describe("V4-68 — la sauvegarde ou le test au meilleur choix", () => {
  it("prend le meilleur bonus", () => {
    expect(meilleurJet([{ cle: "str", bonus: 1, issue: null }, { cle: "dex", bonus: 3, issue: null }]).cle).toBe("dex");
  });
  it("l'avantage vaut environ +5, le désavantage -5, l'échec d'office jamais", () => {
    expect(meilleurJet([{ cle: "str", bonus: 4, issue: "disadvantage" }, { cle: "dex", bonus: 1, issue: null }]).cle).toBe("dex");
    expect(meilleurJet([{ cle: "str", bonus: 0, issue: "advantage" }, { cle: "dex", bonus: 3, issue: null }]).cle).toBe("str");
    expect(meilleurJet([{ cle: "str", bonus: 9, issue: "fail" }, { cle: "dex", bonus: -2, issue: null }]).cle).toBe("dex");
  });
});

describe("V4-68 — l'état Empoigné et À terre", () => {
  it("Empoigné : Vitesse 0 (aucun mouvement)", () => {
    const profil = profilDEtats({ conditions: [{ key: "grappled", sourceId: "pj" }] });
    expect(interditParEtats(profil, "movement", EMPTY_TURN_BUDGET)).toBe("grappled");
    expect(SRD_CONDITION_EFFECTS.grappled!.source_link?.others_attack_disadvantage).toBe(true);
  });
  it("le relevé n'a plus de lacune pour Empoigné ni pour À terre", () => {
    expect(ECARTS_DES_ETATS.grappled).toBeUndefined();
    expect(ECARTS_DES_ETATS.prone).toBeUndefined();
  });
  it("se relever coûte la moitié de la Vitesse", () => {
    expect(coutPourSeRelever(9)).toBe(4.5);
    expect(coutPourSeRelever(0)).toBe(0);
  });
  it("traîner : à demi-vitesse, sauf une cible Très petite ou deux tailles plus petite", () => {
    expect(vitesseEnTrainant(9, "medium", "medium")).toBe(4.5);
    expect(vitesseEnTrainant(9, "medium", "large")).toBe(4.5);
    expect(vitesseEnTrainant(9, "medium", "tiny")).toBe(9);
    expect(vitesseEnTrainant(9, "large", "tiny")).toBe(9);
    expect(vitesseEnTrainant(9, "huge", "medium")).toBe(9);
    expect(vitesseEnTrainant(9, "medium", null)).toBe(4.5);
  });
  it("l'empoignade se rompt : agrippeur à 0 PV ou neutralisé, ou plus au contact", () => {
    expect(empoignadeRompue({ sourcePv: 0, sourceEtats: [], auContact: true })).toBe(true);
    expect(empoignadeRompue({ sourcePv: 5, sourceEtats: ["stunned"], auContact: true })).toBe(true);
    expect(empoignadeRompue({ sourcePv: 5, sourceEtats: [], auContact: false })).toBe(true);
    expect(empoignadeRompue({ sourcePv: 5, sourceEtats: ["prone"], auContact: true })).toBe(false);
    expect(empoignadeRompue({ sourcePv: 5, sourceEtats: [], auContact: null })).toBe(false);
  });
});

describe("V4-68 — la lutte dans la liste fermée des tactiques (ADR 0122)", () => {
  const base = { peutEmpoigner: true, zone: "engaged" as const, cibleEmpoigneeParSoi: false, cibleATerre: false };
  it("qui veut arrêter empoigne d'abord, puis jette à terre, puis frappe", () => {
    expect(tactiqueDeLutte({ ...base, but: "arreter" })).toBe("grapple");
    expect(tactiqueDeLutte({ ...base, but: "arreter", cibleEmpoigneeParSoi: true })).toBe("shove_prone");
    expect(tactiqueDeLutte({ ...base, but: "arreter", cibleEmpoigneeParSoi: true, cibleATerre: true })).toBeNull();
  });
  it("de loin, il s'approche d'abord (pas de lutte ce tour)", () => {
    expect(tactiqueDeLutte({ ...base, but: "arreter", zone: "far" })).toBeNull();
    expect(tactiqueDeLutte({ ...base, but: "arreter", zone: "near" })).toBe("grapple");
  });
  it("les autres buts frappent ; sans mains, pas de lutte", () => {
    expect(tactiqueDeLutte({ ...base, but: "vaincre" })).toBeNull();
    expect(tactiqueDeLutte({ ...base, but: "piller" })).toBeNull();
    expect(tactiqueDeLutte({ ...base, but: "arreter", peutEmpoigner: false })).toBeNull();
  });
});

describe("V4-68 — un PNJ empoigné se dégage-t-il ?", () => {
  it("qui fuit ou veut survivre se dégage", () => {
    expect(doitSeDegager({ but: "survivre", fuit: false, viseLAgrippeur: true, auContactDeSaCible: true })).toBe(true);
    expect(doitSeDegager({ but: "vaincre", fuit: true, viseLAgrippeur: true, auContactDeSaCible: true })).toBe(true);
  });
  it("qui vise un autre que l'agrippeur, ou ne l'atteint pas, se dégage", () => {
    expect(doitSeDegager({ but: "vaincre", fuit: false, viseLAgrippeur: false, auContactDeSaCible: true })).toBe(true);
    expect(doitSeDegager({ but: "vaincre", fuit: false, viseLAgrippeur: true, auContactDeSaCible: false })).toBe(true);
  });
  it("qui frappe son agrippeur au contact reste et frappe", () => {
    expect(doitSeDegager({ but: "vaincre", fuit: false, viseLAgrippeur: true, auContactDeSaCible: true })).toBe(false);
  });
});

describe("V4-68 — le DD de lutte d'une fiche allégée", () => {
  it("Force 16, FP 1/2 : 8 + 3 + 2 = 13 ; FP 5 : 14", () => {
    expect(ddDeLaFiche({ abilities: { str: 16 }, challenge_rating: "1/2" })).toBe(13);
    expect(ddDeLaFiche({ abilities: { str: 16 }, challenge_rating: "5" })).toBe(14);
  });
});
