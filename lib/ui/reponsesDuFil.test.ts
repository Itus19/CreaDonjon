import { describe, expect, it } from "vitest";
import { REPONSE, type OffreDuFil } from "./demande";
import { envoiDeLaPlace, envoiDuFil, lireSuiteDuCoup } from "./reponsesDuFil";

const offre = (x: Partial<OffreDuFil> & Pick<OffreDuFil, "kind">) => ({ id: "t1", pnjParticipantId: "pnj", pnjLabel: "le gobelin", etat: "en_attente", ...x }) as OffreDuFil;

describe("les réponses aux offres du fil solo — V4-204", () => {
  it("frappe ou laisse passer, sur la route de l'attaque d'opportunité", () => {
    const o = offre({ kind: "opportunity_offer" });
    expect(envoiDuFil(o, REPONSE.agir)).toEqual({ route: "opportunite", corps: { pnjParticipantId: "pnj", frapper: true } });
    expect(envoiDuFil(o, REPONSE.passer)).toEqual({ route: "opportunite", corps: { pnjParticipantId: "pnj", frapper: false } });
    expect(envoiDeLaPlace(o, "rester")).toEqual({ route: "opportunite", corps: { pnjParticipantId: "pnj", frapper: true, place: "rester" } });
  });

  it("réagit ou passe", () => {
    const o = offre({ kind: "event_reaction_offer" });
    expect(envoiDuFil(o, REPONSE.agir).corps).toEqual({ pnjParticipantId: "pnj", reagir: true });
    expect(envoiDuFil(o, REPONSE.passer).corps).toEqual({ pnjParticipantId: "pnj", reagir: false });
  });

  it("vise la cible choisie, ou garde l'action prête", () => {
    const o = offre({ kind: "ready_offer" });
    expect(envoiDuFil(o, "chef")).toEqual({ route: "pret", corps: { pnjParticipantId: "pnj", cibleId: "chef" } });
    expect(envoiDuFil(o, REPONSE.garder).corps).toEqual({ pnjParticipantId: "pnj", cibleId: null });
  });

  it("lit les places qui suivent un coup, et rien quand il n'y en a pas", () => {
    expect(lireSuiteDuCoup({ faits: ["Touché.", 3], places: [{ cle: "rester", label: "Rester au contact" }, { cle: "x" }, null] })).toEqual({
      faits: ["Touché."],
      places: [{ cle: "rester", label: "Rester au contact", metres: 0 }],
    });
    for (const rien of [null, "x", {}, { places: [] }, { places: [{}] }]) expect(lireSuiteDuCoup(rien)).toBeNull();
  });
});
