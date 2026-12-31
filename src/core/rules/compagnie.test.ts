import { describe, expect, it } from "vitest";
import { accordDEnEtre, accordPourPostuler, accueillir, apresLaCotisation, auxCotes, compagnieDeLaReleve, cotisationDue, fonder, jugerLaQuete, jugerUnGeste, natureDeLaQuete, partagerLaPrime, partDUnDepart, perdreDesMembres, placer, pourLeComptoir, retirer, vivreEnCompagnie, zCompagnie, type Compagnie } from "./compagnie";
import type { Rang } from "./rangs";

const avec = (n: number, p: Partial<Compagnie> = {}): Compagnie => {
  let c = fonder({ nom: "Le Seuil", jour: 1, heure: 0 });
  for (let i = 0; i < n; i++) c = accueillir(c, { entityId: `m${i}`, nom: `M${i}`, rang: 1, jour: 1, amitie: 40 });
  return { ...c, ...p };
};
const loyautes = (c: Compagnie, l: number) => ({ ...c, membres: c.membres.map((m) => ({ ...m, loyaute: l })) });
const demande = { compagnie: avec(0), entityId: "x", amitie: 40, confiance: 40, pression: 0, rangDuPj: 1 as Rang, rang: 1 as Rang, prise: false };

describe("en être", () => {
  it("un lien fort suffit ; le besoin aussi, sauf si l'on se méfie du personnage", () => {
    expect(accordDEnEtre(demande)).toEqual({ ok: true, par: "lien" });
    expect(accordDEnEtre({ ...demande, confiance: 10 })).toEqual({ ok: false, raison: "lien" });
    expect(accordDEnEtre({ ...demande, amitie: 0, confiance: 0, pression: 60 })).toEqual({ ok: true, par: "besoin" });
    expect(accordDEnEtre({ ...demande, amitie: -50, confiance: 0, pression: 90 })).toEqual({ ok: false, raison: "lien" });
  });
  it("refuse à plus de deux rangs, prise ailleurs, ou déjà membre", () => {
    expect(accordDEnEtre({ ...demande, rang: 4 })).toEqual({ ok: false, raison: "rang" });
    expect(accordDEnEtre({ ...demande, prise: true })).toEqual({ ok: false, raison: "ailleurs" });
    expect(accordDEnEtre({ ...demande, compagnie: avec(1), entityId: "m0" })).toEqual({ ok: false, raison: "deja" });
  });
  it("trois au plus jouent leur tour ; la suivante prend la place laissée", () => {
    const c = avec(5);
    expect(c.membres.map((m) => m.place)).toEqual(["with", "with", "with", "following", "following"]);
    expect(auxCotes(retirer(c, "m0")).map((m) => m.entityId)).toEqual(["m1", "m2", "m3"]);
    expect(auxCotes(placer(c, "m1", "in_town")).map((m) => m.entityId)).toEqual(["m0", "m2", "m3"]);
    expect(placer(placer(c, "m1", "in_town"), "m1", "en_route").membres[1]!.place).toBe("following");
    expect(zCompagnie.parse(c)).toEqual(c);
  });
  it("le comptoir lit le deuxième rang de ceux qui partent", () => {
    const c = { ...avec(2), membres: avec(2).membres.map((m, i) => ({ ...m, rang: (i === 0 ? 4 : 2) as Rang })) };
    expect(pourLeComptoir(c, 0)).toEqual({ compagnie: 2, taille: 3 });
    expect(pourLeComptoir(null, 3)).toEqual({ compagnie: 3, taille: 1 });
    expect(pourLeComptoir(placer(c, "m0", "in_town"), 0)).toEqual({ compagnie: 0, taille: 2 });
  });
  it("postuler : le rang, que le renom rattrape, et les valeurs", () => {
    const p = { rangDuPj: 1 as Rang, rangDeLaCompagnie: 3 as Rang, renom: 0, entente: 0, place: true };
    expect(accordPourPostuler(p)).toBe("rang");
    expect(accordPourPostuler({ ...p, renom: 0.6 })).toBe("ok");
    expect(accordPourPostuler({ ...p, renom: 0.6, entente: -0.6 })).toBe("valeurs");
    expect(accordPourPostuler({ ...p, place: false })).toBe("complet");
  });
});

describe("le partage", () => {
  const somme = { sommeCp: 1_000, jour: 11, gageCp: 20 };
  const total = (r: ReturnType<typeof partagerLaPrime>) => r.auPersonnageCp + r.aLaCaisseCp + r.parts.reduce((n, x) => n + x.cp, 0);
  it("les quatre modes ne perdent ni n'inventent une pièce", () => {
    for (const partage of ["equal", "leader_double", "wages", "common_chest"] as const) for (const mene of [null, "m1"]) expect(total(partagerLaPrime(avec(3, { partage, mene }), { ...somme, sommeCp: 1_003 }))).toBe(1_003);
  });
  it("à parts égales, deux parts à qui mène, des gages, ou la caisse", () => {
    expect(partagerLaPrime(avec(3), somme)).toMatchObject({ auPersonnageCp: 250, parts: [{ cp: 250 }, { cp: 250 }, { cp: 250 }] });
    expect(partagerLaPrime(avec(3, { partage: "leader_double" }), somme).auPersonnageCp).toBe(400);
    expect(partagerLaPrime(avec(3, { partage: "leader_double", mene: "m1" }), somme).parts.map((x) => x.cp)).toEqual([200, 400, 200]);
    expect(partagerLaPrime(avec(3, { partage: "wages" }), somme)).toMatchObject({ auPersonnageCp: 400, parts: [{ cp: 200 }, { cp: 200 }, { cp: 200 }] });
    expect(partagerLaPrime(avec(3, { partage: "common_chest" }), somme)).toMatchObject({ auPersonnageCp: 0, aLaCaisseCp: 1_000, compagnie: { caisseCp: 1_000 } });
  });
  it("des gages qu'on ne peut pas payer sont dus, et coûtent de la loyauté ; la prime suivante les rend", () => {
    const c = avec(2, { partage: "wages" });
    const { compagnie, parts } = partagerLaPrime(c, { ...somme, sommeCp: 250 });
    expect(parts.map((x) => x.cp)).toEqual([200, 50]);
    expect(compagnie.membres.map((m) => m.duCp)).toEqual([0, 150]);
    expect(compagnie.membres[0]!.loyaute).toBeGreaterThan(c.membres[0]!.loyaute);
    expect(compagnie.membres[1]!.loyaute).toBeLessThan(c.membres[1]!.loyaute);
    expect(partagerLaPrime(compagnie, { ...somme, sommeCp: 500 }).parts).toEqual([{ entityId: "m1", nom: "M1", cp: 150 }]);
  });
  it("qui est resté à la ville n'a pas de part", () => {
    expect(partagerLaPrime(placer(avec(1), "m0", "in_town"), somme)).toMatchObject({ auPersonnageCp: 1_000, parts: [] });
  });
  it("la cotisation tombe chaque mois, par personne inscrite", () => {
    const c = avec(3);
    expect(cotisationDue(c, 30, 100)).toBe(0);
    expect(cotisationDue(c, 31, 100)).toBe(400);
    expect(cotisationDue(c, 95, 100)).toBe(1_200);
    expect(cotisationDue(apresLaCotisation(c, 95), 95, 100)).toBe(0);
    // V4-355 : au rang S, on n'en doit plus.
    expect(cotisationDue(c, 31, 100, 5)).toBe(300);
  });
});

describe("ce qui tient, ce qui casse", () => {
  const paix = new Map([["m0", { peace_force: -80 }]]);
  it("un meurtre éloigne qui tient à la paix, et rapproche qui tient à la force", () => {
    const c = jugerUnGeste(avec(2), { kind: "meurtre", gravite: "marquant" }, new Map([["m0", { peace_force: -80 }], ["m1", { peace_force: 80 }]]));
    expect(c.membres[0]!.loyaute).toBeLessThan(avec(2).membres[0]!.loyaute);
    expect(c.membres[1]!.loyaute).toBeGreaterThan(avec(2).membres[1]!.loyaute);
  });
  it("une quête indigne : on refuse, ou l'on vient en le disant si la loyauté est haute", () => {
    const tiede = jugerLaQuete(loyautes(avec(2), 0.5), "meurtre", paix);
    expect(tiede.avis).toEqual([{ entityId: "m0", nom: "M0", avis: "refuse" }]);
    expect(tiede.compagnie.membres.map((m) => m.place)).toEqual(["in_town", "with"]);
    const loyale = jugerLaQuete(loyautes(avec(2), 0.8), "meurtre", paix);
    expect(loyale.avis[0]!.avis).toBe("desapprouve");
    expect(loyale.compagnie.membres[0]!.place).toBe("with");
  });
  it("un travail ordinaire ne se juge pas", () => {
    expect(natureDeLaQuete([undefined, { kind: "item_given", name: "un pli", entity_id: "x" }])).toBeNull();
    expect(natureDeLaQuete([{ kind: "npc_dead", entity_id: "x" }])).toBe("meurtre");
  });
  const vie = { jours: 1, enVille: true, anDeVieCp: 36_500, psyches: new Map() };
  it("sous 0,3, on part à la prochaine ville avec sa part ; en route, on attend", () => {
    const c = loyautes(avec(1, { caisseCp: 1_000 }), 0.2);
    expect(vivreEnCompagnie(c, { ...vie, enVille: false }).departs).toEqual([]);
    const { compagnie, departs } = vivreEnCompagnie(c, vie);
    expect(departs).toEqual([{ entityId: "m0", nom: "M0", comment: "part", cp: 500 }]);
    expect(compagnie).toMatchObject({ membres: [], caisseCp: 500 });
  });
  it("on ne trahit que sans loyauté, avec un appât, et pour un butin d'un an de vie", () => {
    const appat = { ...vie, enVille: false, psyches: new Map([["m0", { valeurs: { wealth_honor: -70 }, detteLourde: false }]]) };
    const riche = loyautes(avec(1, { caisseCp: 40_000 }), 0.1);
    expect(vivreEnCompagnie(riche, appat)).toMatchObject({ departs: [{ comment: "trahit", cp: 40_000 }], compagnie: { caisseCp: 0, membres: [] } });
    expect(vivreEnCompagnie({ ...riche, caisseCp: 30_000 }, appat).departs).toEqual([]);
    expect(vivreEnCompagnie(riche, { ...vie, enVille: false }).departs).toEqual([]);
    expect(vivreEnCompagnie(loyautes(riche, 0.2), appat).departs).toEqual([]);
  });
  it("la mort d'un membre rend sa part ; la relève garde la compagnie et la mène", () => {
    const c = avec(2, { caisseCp: 900, mene: "m0" });
    expect(partDUnDepart(c, "m0")).toBe(300);
    expect(perdreDesMembres(c, new Set(["m0", "inconnu"]))).toMatchObject({ perdus: [{ entityId: "m0", cp: 300 }], compagnie: { caisseCp: 600, mene: null, membres: [{ entityId: "m1" }] } });
    expect(compagnieDeLaReleve(c, "m0")).toMatchObject({ mene: null, membres: [{ entityId: "m1" }] });
    expect(compagnieDeLaReleve(c, "m1")).toMatchObject({ mene: "m0", membres: [{ entityId: "m0" }] });
  });
});
