import { describe, expect, it } from "vitest";
import { azgaarToAbstractWorld, zAzgaarExport } from "../worldgen/azgaar/import";
import { petiteCarte } from "../worldgen/azgaar/petiteCarte";
import { itineraire } from "./itineraire";
import { avancerLaRoute, cielDeLaRoute, kmRestants, ouvrirVoyage, villeAPortee, zVoyage, type Voyage } from "./route";
import { departEcrit, marcheForcee, merEcrite, moyenEcrit, repriseEcrite, rythmeEcrit } from "./depart";

const world = azgaarToAbstractWorld(zAzgaarExport.parse(petiteCarte()));
const names = new Map(world.sites.map((s) => [s.id, s.name]));

function voyage(from: string, to: string, mer = false, moyen: "pied" | "monture" = "pied"): Voyage {
  const it = itineraire(world, from, to, { rythme: "normal", moyen, mer });
  if (!it.ok) throw new Error(it.raison);
  return ouvrirVoyage({ itineraire: it, originSiteId: from, destinationName: names.get(to) ?? to, names, moyen });
}
const matin = { day: 3, hour: 8, minute: 0 };

describe("le départ écrit", () => {
  it("lit un départ, pas une réplique ni une négation", () => {
    expect(departEcrit("Je pars pour Ostral.")).toBe(true);
    expect(departEcrit("Je me mets en route vers Gué-Salé")).toBe(true);
    expect(departEcrit("je prends la route d'Ostral à l'aube")).toBe(true);
    expect(departEcrit("Je lui dis « je pars pour Ostral demain »")).toBe(false);
    expect(departEcrit("Je ne pars pas encore")).toBe(false);
    expect(departEcrit("Je bois une bière")).toBe(false);
  });

  it("lit la reprise, la marche forcée, le rythme, le moyen et la mer", () => {
    expect(repriseEcrite("Je reprends la route.")).toBe(true);
    expect(repriseEcrite("On repart !")).toBe(true);
    expect(repriseEcrite("Je regarde la route")).toBe(false);
    expect(marcheForcee("Je force la marche jusqu'au village")).toBe(true);
    expect(marcheForcee("je continue de nuit")).toBe(true);
    expect(rythmeEcrit("je pars d'un bon pas")).toBe("fast");
    expect(rythmeEcrit("j'avance prudemment")).toBe("slow");
    expect(moyenEcrit("je pars à cheval pour Ostral")).toBe("monture");
    expect(merEcrite("je prends la mer pour Ostral")).toBe(true);
    expect(merEcrite("je pars à pied pour Ostral")).toBe(false);
    expect(merEcrite("je pars pour Ostral")).toBeNull();
  });
});

describe("le pas de route", () => {
  it("le voyage tient dans la scène (schéma)", () => {
    expect(zVoyage.safeParse(voyage("b-1", "b-3")).success).toBe(true);
  });

  it("s'arrête au soir après 8 heures de marche", () => {
    const pas = avancerLaRoute(voyage("b-1", "b-3"), matin, { forcer: false });
    expect(pas.arret).toBe("soir");
    expect(pas.minutes).toBe(8 * 60);
    expect(pas.fin).toEqual({ day: 3, hour: 16, minute: 0 });
    expect(pas.heuresProlongees).toEqual([]);
    expect(kmRestants(pas.voyage)).toBeCloseTo(240 - 8 * 3 * 1.609, 1);
  });

  it("s'arrête à la nuit sans marche forcée, et repart le lendemain d'une journée neuve", () => {
    const soir = avancerLaRoute(voyage("b-1", "b-3"), { day: 3, hour: 19, minute: 0 }, { forcer: false });
    expect(soir.arret).toBe("nuit");
    expect(soir.fin.hour).toBe(22);
    const lendemain = avancerLaRoute(soir.voyage, { day: 4, hour: 7, minute: 0 }, { forcer: false });
    expect(lendemain.minutes).toBe(8 * 60);
  });

  it("la marche forcée passe les 8 heures et demande un JS par heure en trop", () => {
    const pas = avancerLaRoute(voyage("b-1", "b-3"), matin, { forcer: true, maxMinutes: 11 * 60 });
    expect(pas.heuresProlongees).toEqual([
      { heure: 9, dd: 11 },
      { heure: 10, dd: 12 },
      { heure: 11, dd: 13 },
    ]);
  });

  it("traverse la ville du milieu et arrive", () => {
    let v = voyage("b-1", "b-3");
    let t = matin;
    const vues: string[] = [];
    for (let jour = 0; jour < 10; jour++) {
      const pas = avancerLaRoute(v, t, { forcer: false });
      vues.push(...pas.traversees);
      v = pas.voyage;
      if (pas.arret === "arrivee") break;
      t = { day: pas.fin.day + 1, hour: 7, minute: 0 };
    }
    expect(vues).toEqual(["b-2"]);
    expect(kmRestants(v)).toBe(0);
  });

  it("un imprévu arrête la route à l'heure où il tombe", () => {
    const pas = avancerLaRoute(voyage("b-1", "b-3"), matin, { forcer: false, imprevu: (fin) => (fin.hour === 11 ? { arret: true } : null) });
    expect(pas.arret).toBe("imprevu");
    expect(pas.minutes).toBe(3 * 60);
  });

  it("un détour retarde la route sans la faire avancer", () => {
    const sans = avancerLaRoute(voyage("b-1", "b-3"), matin, { forcer: false });
    const avec = avancerLaRoute(voyage("b-1", "b-3"), matin, { forcer: false, imprevu: (fin) => (fin.hour === 9 ? { retardMinutes: 120 } : null) });
    expect(avec.arret).toBe("soir");
    expect(avec.minutes).toBe(8 * 60);
    expect(kmRestants(avec.voyage)).toBeGreaterThan(kmRestants(sans.voyage));
  });

  it("en mer, le navire vogue jour et nuit jusqu'au port", () => {
    const v = voyage("b-1", "b-2", true);
    expect(v.troncons[0].kind).toBe("sea");
    const pas = avancerLaRoute(v, { day: 3, hour: 20, minute: 0 }, { forcer: false });
    expect(pas.arret).toBe("arrivee");
    expect(pas.minutes).toBe(Math.ceil((120 / (2 * 1.609)) * 60));
  });

  it("à cheval, on va plus loin dans la journée", () => {
    const pied = avancerLaRoute(voyage("b-1", "b-3"), matin, { forcer: false });
    const cheval = avancerLaRoute(voyage("b-1", "b-3", false, "monture"), matin, { forcer: false });
    expect(kmRestants(cheval.voyage)).toBeLessThan(kmRestants(pied.voyage));
  });

  it("la météo de la route est celle de la ville la plus proche", () => {
    const it2 = itineraire(world, "b-1", "b-3", { rythme: "normal", moyen: "pied", mer: false });
    if (!it2.ok) throw new Error();
    const ciels = new Map(world.sites.map((s) => [s.id, { biome: s.settlement.biome, seed: s.settlement.seed }]));
    const v = ouvrirVoyage({ itineraire: it2, originSiteId: "b-1", destinationName: "Gué-Salé", names, moyen: "pied", ciels });
    expect(cielDeLaRoute(v)?.seed).toBe(ciels.get("b-1")?.seed);
    expect(cielDeLaRoute({ ...v, kmFaits: 100 })?.seed).toBe(ciels.get("b-2")?.seed);
    expect(cielDeLaRoute(voyage("b-1", "b-3"))).toBeNull();
  });

  it("une ville à moins d'une heure de route est à portée", () => {
    const v = voyage("b-1", "b-3");
    expect(villeAPortee(v)).toBeNull();
    expect(villeAPortee({ ...v, kmFaits: 117 })).toEqual({ siteId: "b-2", name: "Ostral", km: 3 });
  });
});

describe("V4-92 — la haute altitude", () => {
  it("chaque heure de marche compte double : la journée s'arrête après 4 heures", () => {
    const long = voyage("b-1", "b-3");
    const pas = avancerLaRoute(long, matin, { forcer: false, facteurDeMarche: () => 2 });
    expect(pas.arret).toBe("soir");
    expect(pas.minutes).toBe(4 * 60);
    expect(pas.voyage.minutesCeJour).toBe(8 * 60);
  });
});
