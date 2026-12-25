import { describe, expect, it } from "vitest";
import {
  aLaManifestation,
  actionDeMonstre,
  CHOIX_FAMILIER_PAR_DEFAUT,
  candidatsLibres,
  choixValide,
  cleDeRelecture,
  depuisCoche,
  familierPeutAttaquer,
  paiementsProposes,
  pastillesDepuis,
  peutInscrire,
  texteBandeauPerception,
  typesProposes,
} from "./pacteDeLaChaine";

const sansPacte = { maitre: "Vesper", pacte: false, engagement: false };
const pacte = { maitre: "Vesper", pacte: true, engagement: false };
const engage = { maitre: "Vesper", pacte: true, engagement: true };

describe("le familier piloté", () => {
  it("grise les attaques sans le pacte, pas sans familier", () => {
    expect(familierPeutAttaquer(sansPacte)).toBe(false);
    expect(familierPeutAttaquer(pacte)).toBe(true);
    expect(familierPeutAttaquer(undefined)).toBe(true);
  });

  it("propose l'action Bonus et les types seulement avec l'Engagement", () => {
    expect(paiementsProposes(pacte)).toEqual(["attaque"]);
    expect(paiementsProposes(engage)).toEqual(["attaque", "bonus"]);
    expect(typesProposes(pacte)).toEqual([null]);
    expect(typesProposes(engage)).toEqual([null, "radiant", "necrotic"]);
    // V4-197 : le compagnon primitif, ses deux paiements, et la force seulement avec la Coordination facilitée.
    expect(typesProposes({ ...engage, compagnon: { force: true } })).toEqual([null, "force"]);
    expect(typesProposes({ ...engage, compagnon: { force: false } })).toEqual([null]);
  });

  it("ne garde pas un choix qui n'est plus proposé", () => {
    expect(choixValide(pacte, { paiement: "bonus", type: "radiant" })).toEqual(CHOIX_FAMILIER_PAR_DEFAUT);
    expect(choixValide(engage, { paiement: "bonus", type: "radiant" })).toEqual({ paiement: "bonus", type: "radiant" });
  });

  it("construit l'action : rien de plus sans familier, l'attaque cédée par défaut", () => {
    expect(actionDeMonstre("Griffe", undefined, CHOIX_FAMILIER_PAR_DEFAUT)).toEqual({ kind: "monster_action", name: "Griffe" });
    expect(actionDeMonstre("Griffe", pacte, CHOIX_FAMILIER_PAR_DEFAUT)).toEqual({ kind: "monster_action", name: "Griffe", familier: { paiement: "attaque" } });
    expect(actionDeMonstre("Griffe", engage, { paiement: "bonus", type: "necrotic" })).toEqual({ kind: "monster_action", name: "Griffe", familier: { paiement: "bonus", type: "necrotic" } });
  });
});

describe("la page des noms", () => {
  const etat = { noms: [{ id: "a", name: "A" }], places: 2, disponible: true, candidats: [{ id: "a", name: "A" }, { id: "b", name: "B" }] };
  it("écarte les noms déjà inscrits des candidats", () => {
    expect(candidatsLibres(etat)).toEqual([{ id: "b", name: "B" }]);
    expect(peutInscrire(etat)).toBe(true);
  });
  it("n'inscrit plus quand la page est pleine ou sans candidat", () => {
    expect(peutInscrire({ ...etat, places: 1 })).toBe(false);
    expect(peutInscrire({ ...etat, candidats: [{ id: "a", name: "A" }] })).toBe(false);
  });
});

describe("la Perception transférée", () => {
  const lien = { participantId: "p1", label: "Grisaille" };
  it("monte la rangée Depuis seulement avec un lien", () => {
    expect(pastillesDepuis(null, "Vesper", "Depuis :")).toEqual([]);
    const rangee = pastillesDepuis(lien, "Vesper", "Depuis :");
    expect(rangee.map((p) => p.libelle)).toEqual(["Vesper", "Grisaille"]);
    expect(rangee.every((p) => p.groupe === "depuis")).toBe(true);
  });
  it("lit la ligne cochée, rien si le personnage lui-même", () => {
    expect(depuisCoche(["depuis:p1"])).toBe("p1");
    expect(depuisCoche(["depuis:moi"])).toBeUndefined();
    expect(depuisCoche(undefined)).toBeUndefined();
  });
  it("dit le bandeau et la clé de relecture", () => {
    expect(texteBandeauPerception(lien, (l) => `par les sens de ${l}`)).toBe("par les sens de Grisaille");
    expect(texteBandeauPerception(null, (l) => l)).toBeNull();
    expect(cleDeRelecture(2, 1)).toBe("2:1");
    expect(cleDeRelecture(null, null)).toBe("-:-");
  });
});

describe("la manifestation portée", () => {
  it("la lit dans les choix de la fiche", () => {
    const choix = { "warlock-eldritch-invocations.i5": ["eldritch-invocation-gaze-of-two-minds"], "warlock-eldritch-invocations.i2.x.cantrip": ["eldritch-blast"] };
    expect(aLaManifestation(choix, "eldritch-invocation-gaze-of-two-minds")).toBe(true);
    expect(aLaManifestation(choix, "eldritch-invocation-gift-of-the-protectors")).toBe(false);
    expect(aLaManifestation(undefined, "x")).toBe(false);
  });
});
