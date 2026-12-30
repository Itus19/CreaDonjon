import { describe, expect, it } from "vitest";
import { zSettlementHistoryPresent, type SettlementBlockData } from "../schemas/blocks/settlement";
import { assembleeDesEtats, cleDuCorps, corpsDeLInstitution, direLeCorpsPresent, enFederation, exempteDePeage, lieuxDesPactes, pacteDontOnParle, phraseDeLaDiplomatie, rendLesFugitifs, zDiplomatiePresente, type DiplomatiePresente } from "./diplomatieEnVille";
import { eventsOfWeek, villeDEvenements } from "./events";
import { REGIME_AGGREGATES, type RegimeValues } from "./regime";
import { infoboxDuLieuOrdinaire, lieuxOrdinaires, lieuxQuiManquent } from "./lieuxOrdinaires";
import { placeTypeOf } from "./placePresence";

const E = (id: string) => ({ id, name: `Royaume ${id}` });
const ici = (x: Partial<DiplomatiePresente> = {}): DiplomatiePresente => zDiplomatiePresente.parse({ year: 1200, state: E("Mirval"), capital: true, pacts: [], bodies: [], ...x });
const pacte = (pact: DiplomatiePresente["pacts"][number]["pact"], avec: string, since = 1150) => ({ pact, states: [E("Mirval"), E(avec)], against: null, since });
const corps = (body: DiplomatiePresente["bodies"][number]["body"], role: "seat" | "house" | "realm", x: object = {}) => ({ body, seat: { id: "Port-Salin", name: "Port-Salin" }, since: 1150, role, ...x });

const CALME = Object.fromEntries(REGIME_AGGREGATES.map((a) => [a, 0])) as RegimeValues;
const ville = (d?: DiplomatiePresente): SettlementBlockData => ({ __v: 1, seed: 7, population: 9_000, zone: "capitale", wealth: "correcte", biome: "grassland", peoples: [], trades: [], siteId: "v-1", ...(d ? { history_present: zSettlementHistoryPresent.parse({ stability: 0.6, famine: null, epidemic: null, refugees: 0, war: null, diplomacy: d }) } : {}) }) as SettlementBlockData;

describe("les pactes et les corps, vus d'une ville (V4-279, spec §3.10)", () => {
  it("une capitale a une ambassade par pays lié, trois au plus et les plus vieux d'abord ; une autre ville n'en a pas", () => {
    const d = ici({ pacts: [pacte("trade", "D", 1190), pacte("truce", "A", 1100), pacte("trade", "A", 1120), pacte("waters", "B", 1130), pacte("tolls", "C", 1140)] });
    expect(lieuxDesPactes(d).map((l) => l.name)).toEqual(["Ambassade : Royaume A", "Ambassade : Royaume B", "Ambassade : Royaume C"]);
    expect(lieuxDesPactes({ ...d, capital: undefined })).toEqual([]);
  });

  it("la maison d'une ligue, d'un ordre ou d'une confrérie est un lieu dont le genre se relit ; ce qui n'est que du pays n'en a pas", () => {
    const d = ici({ bodies: [corps("merchant_league", "seat"), corps("military_order", "house"), corps("brotherhood", "house"), corps("defence_league", "realm")] });
    const v = ville(d);
    const lieux = lieuxOrdinaires(v).filter((l) => l.mot !== undefined);
    expect(lieux.map((l) => l.name)).toEqual(["Comptoir de la Ligue marchande", "Commanderie de l'Ordre militaire", "Hospice de la Confrérie"]);
    for (const l of [...lieux, ...lieuxOrdinaires(ville(ici({ pacts: [pacte("trade", "A")] }))).filter((x) => x.mot)]) {
      const { entries } = infoboxDuLieuOrdinaire(l, "Mirval");
      expect(placeTypeOf(l.name, entries)).toBe(l.type);
    }
  });

  it("un lieu de pacte se reconnaît à son nom : il naît même quand la ville a déjà un marché, et une fois seulement", () => {
    const v = ville(ici({ bodies: [corps("merchant_league", "house")] }));
    const deja = lieuxOrdinaires(v).filter((l) => l.mot === undefined);
    expect(lieuxQuiManquent(v, deja).map((l) => l.name)).toEqual(["Comptoir de la Ligue marchande"]);
    expect(lieuxQuiManquent(v, lieuxOrdinaires(v))).toEqual([]);
    expect(lieuxOrdinaires(ville()).some((l) => l.mot)).toBe(false);
  });

  it("le péage tombe sous une union de péages ou une fédération ; les fugitifs sont rendus par leur propre pacte ou par la fédération", () => {
    const d = ici({ pacts: [pacte("tolls", "A"), pacte("extradition", "B"), pacte("trade", "C")] });
    expect([exempteDePeage(d, "A"), exempteDePeage(d, "B"), exempteDePeage(d, "C"), exempteDePeage(d, "Mirval"), exempteDePeage(undefined, "A")].map((x) => x !== null)).toEqual([true, false, false, false, false]);
    expect([rendLesFugitifs(d, "A"), rendLesFugitifs(d, "B")].map((x) => x !== null)).toEqual([false, true]);
    const f = ici({ bodies: [corps("federation", "realm", { states: [E("Mirval"), E("Z")] })] });
    expect(exempteDePeage(f, "Z")).toBe("Fédération de Port-Salin");
    expect(rendLesFugitifs(f, "Z")).toBe("Fédération de Port-Salin");
    expect([enFederation(f), enFederation(d)]).toEqual([true, false]);
  });

  it("un congrès se réunit tous les dix ans, une diète chaque année, dans la seule ville du siège", () => {
    const de = (body: "congress" | "diet", role: "seat" | "realm", year: number) => assembleeDesEtats(7, ici({ year, bodies: [corps(body, role)] }));
    expect([de("congress", "seat", 1200), de("congress", "seat", 1201), de("diet", "seat", 1201), de("diet", "realm", 1201)].map((x) => x !== null)).toEqual([true, false, true, false]);
    const semaines = (d?: DiplomatiePresente) => Array.from({ length: 52 }, (_, w) => w).filter((week) => eventsOfWeek(villeDEvenements(ville(d)), CALME, week).some((e) => e.key === "congres"));
    expect(semaines(ici({ bodies: [corps("diet", "seat")] }))).toHaveLength(1);
    expect(semaines(ici({ bodies: [corps("diet", "realm")] }))).toEqual([]);
    expect(semaines()).toEqual([]);
  });

  it("l'institution d'ici est la maison d'un corps, et le même corps se reconnaît d'une ville à l'autre", () => {
    const eglise = corps("church", "house");
    const d = ici({ bodies: [eglise] });
    expect(corpsDeLInstitution(d, "temple_order")).toEqual(eglise);
    expect(corpsDeLInstitution(d, "military_order")).toBeNull();
    expect(cleDuCorps({ ...eglise, body: "church" })).toBe(cleDuCorps({ ...corps("church", "seat"), body: "church" }));
  });

  it("dit ses pactes et ses corps en une phrase chacun, et un pacte frais se raconte au loin", () => {
    expect(phraseDeLaDiplomatie(undefined)).toBeNull();
    expect(phraseDeLaDiplomatie(ici())).toBeNull();
    const d = ici({ pacts: [pacte("trade", "A", 1100), pacte("truce", "B", 1199)], bodies: [corps("military_order", "house")] });
    expect(phraseDeLaDiplomatie(d)).toBe("Trêve jurée entre Royaume Mirval et Royaume B, depuis l'an 1199. Ordre militaire de Port-Salin y tient une maison : ses maisons gardent les routes d'un pays à l'autre.");
    expect(direLeCorpsPresent({ ...corps("federation", "realm"), body: "federation", states: [E("Mirval"), E("Z")] }, d.state)).toBe("Fédération de Port-Salin, avec Royaume Z");
    expect(pacteDontOnParle(d)?.pact).toBe("truce");
    expect(pacteDontOnParle({ ...d, year: 1210 })).toBeNull();
  });
});
