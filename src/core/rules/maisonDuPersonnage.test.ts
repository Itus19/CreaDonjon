import { describe, expect, it } from "vitest";
import { avecLaDette, avecLeToit, maisonVide, ouvrirUnToit, paroleDeMaison, passerLesJours, payerUneDette, repondreALaMaison, toitDIci, nourriSousCeToit, zMaisonDuPersonnage, type Dette, type MaisonDuPersonnage } from "./maisonDuPersonnage";
import { SERVICES_SRD } from "./servicesSrd";
import { finirLesJoursDeVie, trainDeVieDuJour } from "./trainDeVie";

const toit = (p: Partial<{ residence: "his" | "longhouse"; palier: "modeste" | "riche"; par: string }> = {}) =>
  ouvrirUnToit({ cityId: "ville", par: p.par ?? "mira", nom: "Mira", palier: p.palier ?? "modeste", parente: { residence: p.residence ?? "his", authority: "father" }, jour: 10 });
const dette = (p: Partial<Dette> = {}): Dette => ({ avec: "mira", nom: "Mira", cityId: "ville", cause: "bridewealth", due: true, resteCp: 1_000, depuis: 10, parMoisCp: 0, ...p });
const avancer = (m: MaisonDuPersonnage, jour: number, cityId: string | null = "ville") => passerLesJours(m, { jour, cityId, joursParAn: 360 });

describe("les jours qui passent (V4-331)", () => {
  it("le service se fait jour par jour, et seulement dans la ville", () => {
    const m = { ...maisonVide(10), service: { avec: "mira", nom: "Mira", cityId: "ville", jours: 5, faits: 0 } };
    expect(avancer(m, 13, null).maison.service!.faits).toBe(0);
    const trois = avancer(m, 13);
    expect(trois.maison.service!.faits).toBe(3);
    expect(trois.suites).toEqual([]);
    const fini = avancer(trois.maison, 20);
    expect(fini.maison.service!.faits).toBe(5);
    expect(fini.suites).toEqual([{ sorte: "service_fini", nom: "Mira" }]);
    // Il ne se finit qu'une fois.
    expect(avancer(fini.maison, 21).suites).toEqual([]);
  });

  it("chaque mois la maison attend une part ; trois fois oubliée, sa porte se ferme", () => {
    let m = avecLeToit(maisonVide(10), toit());
    const sortes: string[] = [];
    for (let j = 11; j <= 200; j++) {
      const r = avancer(m, j);
      m = r.maison;
      sortes.push(...r.suites.map((s) => s.sorte));
    }
    expect(sortes).toEqual(["demande", "manquement", "manquement", "porte_fermee"]);
    expect(m.toits).toEqual([]);
  });

  it("travailler trois jours ou payer règle la part ; sans le sou, il reste le travail", () => {
    const m = avancer(avecLeToit(maisonVide(10), toit()), 40).maison;
    const prix = SERVICES_SRD.trainDeVieCp.modeste * 7;
    expect(repondreALaMaison(m, { cityId: "ville", comment: "payer", bourseCp: prix - 1 })).toMatchObject({ assez: false, payeCp: 0, maison: m });
    const paye = repondreALaMaison(m, { cityId: "ville", comment: "payer", bourseCp: prix })!;
    expect(paye.payeCp).toBe(prix);
    expect(paye.maison.toits[0]!.demande).toBeUndefined();
    const auTravail = repondreALaMaison(m, { cityId: "ville", comment: "travailler", bourseCp: 0 })!.maison;
    expect(avancer(auTravail, 42).suites).toEqual([]);
    const fini = avancer(auTravail, 43);
    expect(fini.suites.map((s) => s.sorte)).toEqual(["corvee_finie"]);
    expect(fini.maison.toits[0]!.manquements).toBe(0);
    expect(repondreALaMaison(m, { cityId: "ailleurs", comment: "travailler", bourseCp: 0 })).toBeNull();
  });

  it("loin, on ne demande rien ; une grande maison donne la place au bout d'un an", () => {
    const loin = avancer(avecLeToit(maisonVide(10), toit()), 500, null);
    expect(loin.suites).toEqual([]);
    expect(loin.maison.toits).toHaveLength(1);
    const longue = avancer(avecLeToit(maisonVide(10), toit({ residence: "longhouse" })), 500, null);
    expect(longue.suites).toMatchObject([{ sorte: "porte_fermee", cause: "absence" }]);
  });

  it("une dette d'un an se réclame une fois et ferme la porte ; une maison qui doit rend mois par mois", () => {
    const m = avecLaDette(avecLeToit(maisonVide(10), toit()), dette());
    expect(avancer(m, 369, null).suites).toEqual([]);
    const r = avancer(m, 370, null);
    expect(r.suites.map((s) => s.sorte)).toEqual(["dette_reclamee", "porte_fermee"]);
    expect(avancer(r.maison, 800, null).suites).toEqual([]);

    const due = avecLaDette(maisonVide(10), dette({ due: false, parMoisCp: 400 }));
    expect(avancer(due, 75, null).recuCp).toBe(0);
    const deux = avancer(due, 75);
    expect(deux).toMatchObject({ recuCp: 800, maison: { dettes: [{ resteCp: 200, depuis: 70 }] } });
    expect(avancer(deux.maison, 101)).toMatchObject({ recuCp: 200, maison: { dettes: [] }, suites: [{ finie: true }] });
  });

  it("payer une dette ne dépasse jamais la bourse", () => {
    const m = avecLaDette(maisonVide(10), dette());
    expect(payerUneDette(m, { bourseCp: 300 })).toMatchObject({ payeCp: 300, finie: false, maison: { dettes: [{ resteCp: 700 }] } });
    expect(payerUneDette(m, { bourseCp: 5_000 })).toMatchObject({ payeCp: 1_000, finie: true, maison: { dettes: [] } });
    expect(payerUneDette(maisonVide(1), { bourseCp: 10 })).toBeNull();
  });

  it("sous le toit d'une maison, on vit à son train de vie sans le payer", () => {
    const m = avecLeToit(maisonVide(10), toit());
    expect(toitDIci(m, "ailleurs")).toBeNull();
    const nourriCp = nourriSousCeToit(toitDIci(m, "ville"));
    const vie = (palier: "modeste" | "confortable") => finirLesJoursDeVie({ etat: trainDeVieDuJour(0, palier), jour: 7, palier, bourseCp: 100_000, nourriCp }).payeCp;
    expect(vie("modeste")).toBe(0);
    expect(vie("confortable")).toBe(7 * (SERVICES_SRD.trainDeVieCp.confortable - SERVICES_SRD.trainDeVieCp.modeste));
  });

  it("l'état se relit tel quel", () => {
    const m = avancer(avecLaDette(avecLeToit(maisonVide(10), toit()), dette()), 45).maison;
    expect(zMaisonDuPersonnage.parse(JSON.parse(JSON.stringify(m)))).toEqual(m);
  });
});

describe("ce que dit le personnage", () => {
  it.each([
    ["J'accepte l'union que Mira me propose.", "accepte"],
    ["J'accepte.", "accepte"],
    ["Je refuse l'adoption que Bran me propose.", "refuse"],
    ["Je paie ma dette à la maison de Mira.", "paie_dette"],
    ["Je rembourse ce que je leur dois", "paie_dette"],
    ["Je paie ma part à la maison de Mira.", "paie_maison"],
    ["Je travaille pour la maison de Mira.", "travaille"],
    ["Je conteste l'héritage de Bran.", "conteste"],
  ])("« %s »", (texte, attendu) => expect(paroleDeMaison(texte)).toBe(attendu));

  it.each(["J'accepte volontiers une bière de plus, merci bien.", "Oui, allons-y.", "Je marche vers la maison.", "Je donne du pain à la famille.", "Je refuse de boire ce vin avec toi", "Je regarde la maison."])("« %s » ne dit rien à la maison", (texte) => expect(paroleDeMaison(texte)).toBeNull());
});
