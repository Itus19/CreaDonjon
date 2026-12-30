import { describe, expect, it } from "vitest";
import { engager, payerLesGages, tacheDuMetier, type Engagement } from "./gages";

const brann: Engagement = { entityId: "brann", nom: "Brann", tache: "porter", parJourCp: 20, depuis: 1, payeJusqua: 1 };

describe("personnes à gages (V4-97)", () => {
  it("le métier donne la tâche ; un portefaix est sans formation, une garde est qualifiée", () => {
    expect(tacheDuMetier("journalier")).toEqual({ tache: "porter", qualifiee: false });
    expect(tacheDuMetier("garde")).toEqual({ tache: "garder", qualifiee: true });
    expect(tacheDuMetier("voyageur")).toEqual({ tache: "guider", qualifiee: true });
    expect(tacheDuMetier("artisan")).toEqual({ tache: "fabriquer", qualifiee: true });
    expect(tacheDuMetier("noble")).toBeNull();
    expect(tacheDuMetier(null)).toBeNull();
  });

  it("une personne qualifiée coûte 2 po par jour, une sans formation 2 pa", () => {
    const garde = engager({ entityId: "g", nom: "Aude", archetype: "garde", amitie: 0, jour: 3, engages: [] });
    expect(garde).toMatchObject({ ok: true, engagement: { tache: "garder", parJourCp: 200, depuis: 3, payeJusqua: 3 } });
    const porteur = engager({ entityId: "b", nom: "Brann", archetype: "journalier", amitie: null, jour: 3, engages: [] });
    expect(porteur).toMatchObject({ ok: true, engagement: { parJourCp: 20 } });
  });

  it("refuse sans métier qui convienne, par hostilité, ou si déjà engagée", () => {
    expect(engager({ entityId: "n", nom: "Dame Ysolde", archetype: "noble", amitie: 0, jour: 1, engages: [] })).toEqual({ ok: false, raison: "metier" });
    expect(engager({ entityId: "b", nom: "Brann", archetype: "journalier", amitie: -60, jour: 1, engages: [] })).toEqual({ ok: false, raison: "hostile" });
    expect(engager({ entityId: "brann", nom: "Brann", archetype: "journalier", amitie: 0, jour: 1, engages: [brann] })).toEqual({ ok: false, raison: "deja" });
  });

  it("chaque jour fini se paie ; trois jours coûtent trois fois le tarif", () => {
    const r = payerLesGages({ engages: [brann], jour: 4, bourseCp: 1000, amities: new Map() });
    expect(r.payeCp).toBe(60);
    expect(r.engages).toEqual([{ ...brann, payeJusqua: 4 }]);
    expect(r.faits.map((f) => f.texte)).toEqual(["Brann reçoit ses gages : 6 pa."]);
  });

  it("des gages impayés font partir ; une hostilité aussi", () => {
    const aude: Engagement = { entityId: "aude", nom: "Aude", tache: "garder", parJourCp: 200, depuis: 1, payeJusqua: 1 };
    const court = payerLesGages({ engages: [aude], jour: 3, bourseCp: 250, amities: new Map() });
    expect(court.payeCp).toBe(200);
    expect(court.engages).toEqual([]);
    expect(court.partis).toEqual(["aude"]);
    expect(court.faits.map((f) => f.texte)).toEqual(["Aude reçoit ses gages : 2 po.", "Aude s'en va : ses gages ne sont plus payés."]);
    const fache = payerLesGages({ engages: [brann], jour: 2, bourseCp: 1000, amities: new Map([["brann", -50]]) });
    expect(fache.partis).toEqual(["brann"]);
    expect(fache.faits.map((f) => f.texte)).toEqual(["Brann s'en va : plus question de servir."]);
  });
});

describe("ce que la narration reçoit", () => {
  it("seulement les personnes à gages présentes", async () => {
    const { phrasesDesGages } = await import("./gages");
    expect(phrasesDesGages([brann], new Set(["brann"]))).toEqual(["Brann à ses gages, pour porter les bagages"]);
    expect(phrasesDesGages([brann], new Set())).toEqual([]);
  });
});

describe("ce que fait chaque tâche", () => {
  it("les porteurs additionnent leur Force ; la garde veille ; le guide donne l'avantage", async () => {
    const { forceDesPorteurs, veilleDeLaGarde, avantageAvecGuide, ficheDeGages } = await import("./gages");
    const aude: Engagement = { entityId: "aude", nom: "Aude", tache: "garder", parJourCp: 200, depuis: 1, payeJusqua: 1, perceptionPassive: 13 };
    const guide: Engagement = { entityId: "g", nom: "Iorn", tache: "guider", parJourCp: 200, depuis: 1, payeJusqua: 1 };
    expect(forceDesPorteurs([{ ...brann, force: 14 }, brann, aude])).toBe(24);
    expect(veilleDeLaGarde([brann])).toBeNull();
    expect(veilleDeLaGarde([brann, aude])).toBe(13);
    expect(avantageAvecGuide("normal", [guide])).toBe("advantage");
    expect(avantageAvecGuide("disadvantage", [guide])).toBe("normal");
    expect(avantageAvecGuide("normal", [brann])).toBe("normal");
    expect(ficheDeGages({ abilities: { str: 13, wis: 12 }, skills: { perception: 4 } })).toEqual({ force: 13, perceptionPassive: 14 });
    expect(ficheDeGages({ abilities: { str: 13, wis: 12 }, senses: "Passive Perception 12" })).toEqual({ force: 13, perceptionPassive: 12 });
  });

  it("l'engagement garde la Force et la Perception passive de la fiche", () => {
    const r = engager({ entityId: "b", nom: "Brann", archetype: "journalier", amitie: null, jour: 1, engages: [], fiche: { force: 15, perceptionPassive: 10 } });
    expect(r).toMatchObject({ ok: true, engagement: { force: 15, perceptionPassive: 10 } });
  });
});
