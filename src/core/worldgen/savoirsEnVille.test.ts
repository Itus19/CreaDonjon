import { describe, expect, it } from "vitest";
import { zSettlementBlockData } from "../schemas/blocks/settlement";
import { matieresDisponibles } from "../rules/fabrication";
import { interditsDe } from "./envers";
import { villeDeLEnversDeLaPage } from "./enversEnVille";
import { TRACES_MAX } from "./reponses";
import { ceQuiManque, issueDuPassage, peutTenir } from "./savoirs";
import { avecLesSavoirsPortes, savoirsDeLaPage, seTraduitIci, villeDuSavoirDeLaPage } from "./savoirsEnVille";

const trace = (key: string, borrowed = false) => ({ key, since: 900, crisis: "defeat", borrowed });
const ville = (traces: ReturnType<typeof trace>[], plus: object = {}, present: object = {}) =>
  zSettlementBlockData.parse({ __v: 1, seed: 7, population: 4_000, zone: "ville", wealth: "correcte", biome: "grassland", resources: ["metal", "timber"], history_present: { stability: 0.6, famine: null, epidemic: null, war: null, refugees: 0, knowledge: 1, traces, ...present }, ...plus });
const GUILDE = { labour: [{ sector: "workshops", owner: "guild", bond: "apprenticeship", wage_setter: "guild", entry: "guild_closed" }] };
const TEMPLE = { society: { classes: [0, 0, 0, 0, 0], institutions: [{ key: "temple_order", since: 900, force: 8, origin: "custom" }] } };
const carte = { riviere: false, villesDeLEtat: 1 };

describe("les savoirs lus sur la page d'une ville (V4-345)", () => {
  it("un monde simple n'en dit rien ; un secret de guilde, un savoir de clergé se lisent sur la page", () => {
    expect(savoirsDeLaPage(ville([trace("fine_metal")], {}, { knowledge: undefined }))).toBeNull();
    expect(savoirsDeLaPage(ville([trace("fine_metal")], {}, GUILDE))!.savoirs).toEqual([{ savoir: "fine_metal", keeper: "guild_secret" }]);
    const temple = savoirsDeLaPage(ville([trace("medicine"), trace("writing")], {}, TEMPLE))!;
    expect(temple.savoirs.map((s) => s.keeper)).toEqual(["clergy", "clergy"]);
    expect([temple.lettres, temple.langue, seTraduitIci(temple)]).toEqual(["few", "faith", true]);
    expect(seTraduitIci(savoirsDeLaPage(ville([]))!)).toBe(false);
  });
  it("un savoir gardé est un interdit de la ville ; tenu par un métier, il n'en est pas un", () => {
    const interdits = (present: object) => interditsDe(villeDeLEnversDeLaPage(ville([trace("fine_metal")], {}, { mores: [0, 0, 0, 0, 0, 0], ...present }))).filter((i) => i.genre === "knowledge").length;
    expect(interdits(GUILDE)).toBe(1);
    expect(interdits({})).toBe(0);
  });
  it("un savoir porté s'ajoute aux traces, venu d'ailleurs, une seule fois ; une ville pleine cède la moins vive", () => {
    const porte = [{ savoir: "shipwrights" as const, an: 1200 }];
    const une = avecLesSavoirsPortes(ville([trace("fine_metal")]), porte);
    expect(une.history_present!.traces).toMatchObject([{ key: "fine_metal" }, { key: "shipwrights", since: 1200, borrowed: true }]);
    expect(avecLesSavoirsPortes(une, porte)).toBe(une);
    expect(zSettlementBlockData.parse(une)).toEqual(une);
    const pleine = ville(["medicine", "crop_rotation", "irrigation", "sturdy_building", "fortification", "new_trades", "terraces", "fine_metal"].map((k) => trace(k)));
    expect(pleine.history_present!.traces).toHaveLength(TRACES_MAX);
    const apres = avecLesSavoirsPortes(pleine, porte).history_present!.traces!;
    expect(apres).toHaveLength(TRACES_MAX);
    expect(apres.at(-1)!.key).toBe("shipwrights");
  });
});

describe("un savoir arrive dans une ville : la même règle pour un exil et pour le personnage (V4-345)", () => {
  const admise = (s: ReturnType<typeof ville>, savoir: "fine_metal" | "shipwrights") => () => peutTenir(villeDuSavoirDeLaPage(s, carte), savoir);
  it("les gens chassés et le personnage portent le secret à une ville qui réunit ce qu'il exige, et à elle seule", () => {
    for (const porteur of ["exile", "person", "book"] as const) {
      expect(issueDuPassage({ porteur, keeper: "guild_secret", deja: false, admise: admise(ville([]), "fine_metal") }), porteur).toBe("prend");
      expect(issueDuPassage({ porteur, keeper: "guild_secret", deja: false, admise: admise(ville([]), "shipwrights") }), porteur).toBe("manque");
      expect(issueDuPassage({ porteur, keeper: "guild_secret", deja: true, admise: () => true }), porteur).toBe("deja");
    }
  });
  it("on sait dire ce qui manque", () => {
    expect(ceQuiManque(villeDuSavoirDeLaPage(ville([]), carte), "shipwrights")).toBe("port");
    expect(ceQuiManque(villeDuSavoirDeLaPage(ville([], { resources: ["timber"] }), carte), "fine_metal")).toBe("ressources");
    expect(ceQuiManque(villeDuSavoirDeLaPage(ville([], { townFeatures: { port: true } }), carte), "shipwrights")).toBeNull();
  });
});

describe("fabriquer là où l'on sait (V4-345)", () => {
  const p = { graine: "g", lieuId: "l", taille: "ville" as const, cle: "longsword", essais: [] };
  const trouve = (savoirFaire?: "present" | "absent") => Array.from({ length: 200 }, (_, jour) => matieresDisponibles({ ...p, jour, ...(savoirFaire ? { savoirFaire } : {}) }).ok).filter(Boolean).length;
  it("le beau métal ouvre les matières ; où personne ne le sait, une ville est moins pourvue", () => {
    expect(trouve("present")).toBe(200);
    expect(trouve("absent")).toBeLessThan(trouve());
  });
});
