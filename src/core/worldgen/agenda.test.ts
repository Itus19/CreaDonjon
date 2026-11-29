import { describe, expect, it } from "vitest";
import { agendaDe, enHeures, validerRendezVous, type LigneAgenda } from "./agenda";

const maintenant = { day: 10, hour: 20 };
const contexte = { maintenant, personnes: ["ent-mabelle", "calc-42"], lieux: ["ent-marche", "ent-auberge"] };

describe("validerRendezVous", () => {
  it("« Mabelle ira au marché demain à l'aube » s'inscrit de 6 h à 9 h le lendemain", () => {
    const r = validerRendezVous({ who: "ent-mabelle", place_id: "ent-marche", day_offset: 1, hour: 6, hours: 3, reason: "acheter du poisson" }, contexte);
    expect(r).toEqual({
      ok: true,
      ligne: { who: { entityId: "ent-mabelle" }, kind: "agenda", placeId: "ent-marche", startsAt: enHeures({ day: 11, hour: 6 }), endsAt: enHeures({ day: 11, hour: 9 }), reason: "acheter du poisson" },
    });
  });

  it("une personne calculée est désignée par sa graine", () => {
    const r = validerRendezVous({ who: "calc-42", place_id: "ent-auberge", day_offset: 0, hour: 22, hours: 1, reason: "boire" }, contexte);
    expect(r.ok && r.ligne.who).toEqual({ seed: 42 });
  });

  it("refuse une personne inconnue", () => {
    expect(validerRendezVous({ who: "ent-inconnue", place_id: "ent-marche", day_offset: 1, hour: 6, hours: 2, reason: "x" }, contexte)).toEqual({ ok: false, raison: "personne_inconnue" });
  });

  it("refuse un lieu inconnu", () => {
    expect(validerRendezVous({ who: "ent-mabelle", place_id: "ent-lune", day_offset: 1, hour: 6, hours: 2, reason: "x" }, contexte)).toEqual({ ok: false, raison: "lieu_inconnu" });
  });

  it("refuse un créneau déjà commencé ou trop lointain", () => {
    expect(validerRendezVous({ who: "ent-mabelle", place_id: "ent-marche", day_offset: 0, hour: 20, hours: 2, reason: "x" }, contexte)).toEqual({ ok: false, raison: "pas_dans_le_futur" });
    expect(validerRendezVous({ who: "ent-mabelle", place_id: "ent-marche", day_offset: 15, hour: 6, hours: 2, reason: "x" }, contexte)).toEqual({ ok: false, raison: "trop_lointain" });
  });
});

describe("agendaDe", () => {
  const lignes: LigneAgenda[] = [
    { who: { entityId: "ent-mabelle" }, kind: "agenda", placeId: "ent-marche", startsAt: enHeures({ day: 11, hour: 6 }), endsAt: enHeures({ day: 11, hour: 9 }), reason: "marché" },
    { who: { seed: 42 }, kind: "prison", placeId: null, startsAt: enHeures({ day: 9, hour: 0 }), endsAt: null, reason: "vol" },
  ];

  it("range l'agenda et les états de chacun, par entité ou par graine", () => {
    expect(agendaDe(lignes, { entityId: "ent-mabelle", seed: 7 })).toEqual({
      agenda: [{ from: { day: 11, hour: 6 }, to: { day: 11, hour: 9 }, where: "ent-marche", reason: "marché" }],
      conditions: [],
    });
    expect(agendaDe(lignes, { seed: 42 })).toEqual({ agenda: [], conditions: [{ kind: "prison", from: { day: 9, hour: 0 } }] });
    expect(agendaDe(lignes, { seed: 1 })).toEqual({ agenda: [], conditions: [] });
  });
});
