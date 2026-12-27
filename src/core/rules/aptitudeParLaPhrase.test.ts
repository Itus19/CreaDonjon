import { describe, expect, it } from "vitest";
import { activationNommee, partsDansLaPhrase, quantiteDansLaPhrase } from "./aptitudeParLaPhrase";

const ACTIVATIONS = [
  { cle: "gloire-exaltation", id: "chatiment-d-exaltation", label: "Châtiment d'exaltation" },
  { cle: "gloire-voeu", id: "voeu", label: "Vœu de gloire" },
];

describe("V4-197 — une aptitude de sous-classe jouée par la phrase du solo", () => {
  it("reconnaît une activation à son nom entier, accents et apostrophes compris", () => {
    expect(activationNommee("J'use de mon chatiment d’exaltation sur Mira", ACTIVATIONS)).toEqual(ACTIVATIONS[0]);
    expect(activationNommee("je prononce mon Vœu de gloire", ACTIVATIONS)).toEqual(ACTIVATIONS[1]);
  });

  it("ne prend jamais un mot seul du nom : « châtiment divin » n'est pas l'Exaltation", () => {
    expect(activationNommee("je frappe d'un châtiment divin", ACTIVATIONS)).toBeNull();
    expect(activationNommee("je fais un voeu", ACTIVATIONS)).toBeNull();
  });

  const CIBLES = [
    { id: "mira", nom: "Mira" },
    { id: "brann", nom: "Brann le forgeron" },
    { id: "moi", nom: "Aldric" },
  ];

  it("lit « N à X » pour chaque cible, et « le reste à moi »", () => {
    expect(partsDansLaPhrase("Châtiment d'exaltation : 8 à Mira, 3 pour Brann et le reste à moi", CIBLES, "moi", 20)).toEqual({ mira: 8, brann: 3, moi: 9 });
  });

  it("borne les parts au total, dans l'ordre de la phrase", () => {
    expect(partsDansLaPhrase("15 à Mira, 15 à Brann", CIBLES, "moi", 20)).toEqual({ mira: 15, brann: 5 });
  });

  it("« tout à X » donne le total entier", () => {
    expect(partsDansLaPhrase("tout à Brann", CIBLES, "moi", 12)).toEqual({ brann: 12 });
  });

  it("sans partage dit, rien : le moteur partage à parts égales", () => {
    expect(partsDansLaPhrase("j'exalte Mira et Brann", CIBLES, "moi", 12)).toBeNull();
  });
});

describe("V4-197 (Bastion de loi) — la quantité dite dans la phrase", () => {
  it("lit un nombre devant points, dés ou un dé, en chiffres ou en lettres", () => {
    expect(quantiteDansLaPhrase("Bastion de loi sur Mira avec 3 points")).toBe(3);
    expect(quantiteDansLaPhrase("je lance Bastion de loi, cinq points de sorcellerie")).toBe(5);
    expect(quantiteDansLaPhrase("Bastion de loi : deux d8 sur moi")).toBe(2);
    expect(quantiteDansLaPhrase("Soldat des dieux, je dépense 4 dés")).toBe(4);
  });
  it("une distance ou rien de dit : aucune quantité", () => {
    expect(quantiteDansLaPhrase("Bastion de loi sur Mira à 9 m")).toBeNull();
    expect(quantiteDansLaPhrase("Bastion de loi")).toBeNull();
  });
});
