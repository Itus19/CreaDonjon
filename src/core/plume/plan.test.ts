import { describe, expect, it } from "vitest";
import { accordable } from "./accord";
import { jouerLEssai } from "./partieDEssai";
import { attaqueDe, planifier, reprisesConnues, sEnchaine, suivreLesMentions, type ElementDuRecit } from "./plan";

const e = (id: string, poids: number, plus: Partial<ElementDuRecit> = {}): ElementDuRecit => ({ id, sorte: "geste", poids, ordre: 0, ...plus });
const tous = () => true;
const lire = (x: ReturnType<typeof planifier>) => x.phrases.map((p) => p.elements.map((y) => y.id).join("+"));

describe("planifier", () => {
  it("fait tenir dix faits dans la longueur visée, les plus légers partent d'abord", () => {
    const dix = Array.from({ length: 10 }, (_, i) => e(`f${i}`, i, { espece: "coup_rate" }));
    const plan = planifier(dix.slice(0, 9), { longueur: 3, seFondent: () => false });
    expect(lire(plan)).toEqual(["f6", "f7", "f8"]);
    expect(plan.resumes).toEqual([{ espece: "coup_rate", nombre: 6 }]);
    // Ce qui est indispensable se dit, même au-delà.
    expect(lire(planifier([e("mort", 10), e("parole", 9), e("pas", 1)], { longueur: 1, seFondent: () => false }))).toEqual(["mort", "parole"]);
  });

  it("ne résume pas moins de trois faits écartés", () => {
    expect(planifier([e("a", 5), e("b", 1, { espece: "x" }), e("c", 1, { espece: "x" })], { longueur: 1, seFondent: () => false }).resumes).toEqual([]);
  });

  it("ordonne par rang de lecture, puis dans l'ordre donné", () => {
    expect(lire(planifier([e("geste", 1, { ordre: 3 }), e("ici", 1, { ordre: 1 }), e("autre", 1, { ordre: 3 })], { longueur: 9, seFondent: () => false }))).toEqual(["ici", "geste", "autre"]);
  });

  it("fond le même acteur ou deux faits liés, jamais plus de deux", () => {
    const plan = planifier([e("a1", 1, { acteur: "Anna" }), e("b", 1, { acteur: "Bran" }), e("a2", 1, { acteur: "Anna" }), e("a3", 1, { acteur: "Anna" })], { longueur: 9, seFondent: tous });
    expect(lire(plan)).toEqual(["a1+a2", "b", "a3"]);
    expect(plan.phrases[0]!.liaison).toBeNull();
    expect(lire(planifier([e("coup", 1, { acteur: "Bran" }), e("chute", 1, { acteur: "Anna" })], { longueur: 9, seFondent: tous }))).toEqual(["coup", "chute"]);
  });

  it("n'écrit une cause que si le moteur la porte", () => {
    const coup = e("coup", 6, { acteur: "Bran" });
    const chute = e("chute", 1, { acteur: "Anna", ordre: 1 });
    const lie = { ...chute, lien: { vers: "coup", sorte: "cause" as const } };
    for (const seFondent of [tous, () => false]) {
      expect(planifier([coup, chute], { longueur: 9, seFondent }).phrases.map((p) => p.liaison)).toEqual([null, null]);
      expect(planifier([coup, lie], { longueur: 9, seFondent }).phrases.at(-1)!.liaison).toBe("cause");
    }
    // La cause écartée ou absente ne laisse pas une liaison dans le vide.
    expect(planifier([lie], { longueur: 9, seFondent: tous }).phrases[0]!.liaison).toBeNull();
  });

  it("fait hériter un fait lié du poids le plus fort", () => {
    const plan = planifier([e("a", 3), e("coup", 6), e("chute", 1, { lien: { vers: "coup", sorte: "cause" } })], { longueur: 2, seFondent: () => false });
    expect(lire(plan)).toEqual(["coup", "chute"]);
  });
});

describe("les mentions", () => {
  const mabelle = { nom: "Mabelle", accord: accordable("Mabelle"), reprises: ["l'aubergiste"] };
  const femme = { nom: "la femme au manteau gris", accord: accordable("la femme au manteau gris"), reprises: [] };
  const garde = { nom: "une réfugiée", accord: accordable("une réfugiée"), reprises: [] };

  it("dit le nom d'abord, puis un pronom quand le genre est connu", () => {
    const m = suivreLesMentions([femme]);
    expect(m.nommer(femme.nom)).toBe(femme.nom);
    m.phraseDite([femme.nom]);
    expect(m.nommer(femme.nom)).toBe("elle");
    m.phraseDite([]);
    expect(m.nommer(femme.nom)).toBe(femme.nom);
  });

  it("évite le pronom quand il pourrait désigner quelqu'un d'autre, ou quelqu'un dont le genre est inconnu", () => {
    for (const autre of [garde, mabelle]) {
      const m = suivreLesMentions([femme, autre]);
      m.phraseDite([femme.nom, autre.nom]);
      expect(m.nommer(femme.nom)).toBe(femme.nom);
    }
    const m = suivreLesMentions([femme]);
    m.phraseDite([femme.nom, "Alix, que personne ne suit"]);
    expect(m.nommer(femme.nom)).toBe(femme.nom);
  });

  it("sans genre connu, prend une reprise une fois, et seulement une qu'on lui a donnée", () => {
    const m = suivreLesMentions([mabelle, { ...mabelle, nom: "Anna", reprises: [] }]);
    m.phraseDite(["Mabelle", "Anna"]);
    expect([m.nommer("Mabelle"), m.nommer("Mabelle"), m.nommer("Anna")]).toEqual(["l'aubergiste", "Mabelle", "Anna"]);
  });
});

describe("ce que le personnage sait", () => {
  it("donne une reprise au seul métier montré, d'un mot, qui ne désigne qu'une personne", () => {
    const de = (...p: Parameters<typeof reprisesConnues>[0]) => [...reprisesConnues(p).values()];
    expect(de({ id: "a", nom: "Mabelle", metier: "Aubergiste" }, { id: "b", nom: "Corvin", genre: "m", metier: "forgeron" })).toEqual([["l'aubergiste"], ["le forgeron"]]);
    // Rien de su, un genre qu'il faudrait deviner, une périphrase, deux aubergistes, un nom qui le dit déjà.
    expect(de({ id: "a", nom: "Mabelle" }, { id: "b", nom: "Corvin", metier: "forgeron" }, { id: "c", nom: "Anna", metier: "espionne du duc" })).toEqual([[], [], []]);
    expect(de({ id: "a", nom: "Mabelle", metier: "Aubergiste" }, { id: "b", nom: "Odon", metier: "aubergiste" })).toEqual([[], []]);
    expect(de({ id: "a", nom: "la garde", metier: "garde" })).toEqual([[]]);
  });
});

describe("le rythme", () => {
  it("reconnaît deux attaques semblables", () => {
    expect(attaqueDe("Mabelle essuie une chope.", ["Mabelle"])).toBe(attaqueDe("Elle sourit."));
    expect(attaqueDe("Pendant ce temps, Anna dort.", ["Anna"])).toBe(attaqueDe("Au même moment, Bran sort."));
    expect(attaqueDe("L'aube est là.")).toBe(attaqueDe("La pluie tombe."));
    expect(attaqueDe("Voici le Fanal.")).not.toBe(attaqueDe("Il pleut."));
  });

  it("sur mille tours, deux phrases de suite s'ouvrent rarement pareil", () => {
    const noms = ["Mabelle", "Odon Barrique", "Anna", "un homme à la cicatrice", "Corvin", "Lise", "Hugo", "Élie", "Bertille", "Vieux Tam", "une joueuse de vielle", "Sœur Maude", "un pèlerin", "Garance", "Bran", "la femme au manteau gris", "Dame Isaure", "Pip", "Alix", "Zéphyr", "Ombeline", "une réfugiée", "Joss", "Perrine", "une personne masquée"];
    const pareilles = jouerLEssai(7, 1000).flatMap(({ phrases }) => phrases.slice(1).flatMap((p, i) => (attaqueDe(p.texte, noms) === attaqueDe(phrases[i]!.texte, noms) ? [`${phrases[i]!.texte} ${p.texte}`] : [])));
    // Il en reste quelques-unes, là où trois tournures seulement s'offrent : une neuve passe avant un beau rythme.
    expect(pareilles.length).toBeLessThan(15);
  });

  it("veut une courte après une longue", () => {
    const longue = { texte: Array.from({ length: 21 }, () => "mot").join(" "), attaque: "mot" };
    expect(sEnchaine(longue, "Il pleut.", [])).toBe(true);
    expect(sEnchaine(longue, `Il pleut ${"encore ".repeat(12)}.`, [])).toBe(false);
    expect(sEnchaine(null, "Il pleut.", [])).toBe(true);
    expect(sEnchaine(null, "C'est il, là, qui boit.", [])).toBe(false);
    expect(sEnchaine(null, "C'est elle, là, qui boit.", [])).toBe(true);
    expect(sEnchaine(null, "Pendant ce temps, Anna dort.", ["Anna"])).toBe(false);
  });
});
