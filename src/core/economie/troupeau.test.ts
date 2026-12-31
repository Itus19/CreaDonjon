import { describe, expect, it } from "vitest";
import { deriveSeed } from "../worldgen/seed";
import { especeProche, especesDuPays, momentDe, patureDe, saisonDeTroupeau, tetesDe, TABLE, chargeDe, type PaysDUnTroupeau, type SaisonDeTroupeau, type SoinsDUnTroupeau } from "./troupeau";
import { ESPECES_DE_TROUPEAU, zTroupeau, type EspeceDeTroupeau, type Troupeau } from "./troupeauEtat";

/** V4-385 — le troupeau vit : naissances, fourrage, hiver, pertes, ce qu'on retire. */
const TEMPERE = { meanTempC: 9, seasonalAmplitudeC: 9, humidity: 50, latitude: 48, coastal: false };
const TROPIQUES = { meanTempC: 26, seasonalAmplitudeC: 2, humidity: 60, latitude: 8, coastal: false };
const PAYS: PaysDUnTroupeau = { climat: TEMPERE, patureUgb: 9, secheresse: false, predateurs: 1, razzias: false, graineDuPays: 7 };
const BIEN: SoinsDUnTroupeau = { conduite: "usual", garde: true, soin: false };
const bergerie = (adultes = 10, espece: EspeceDeTroupeau = "ewe"): Troupeau => ({ espece, adultes, jeunes: [] });
const AN = 1200 * 4;

function vivre(t: Troupeau, saisons: number, o: { pays?: Partial<PaysDUnTroupeau>; soins?: Partial<SoinsDUnTroupeau>; graine?: number; depart?: number } = {}): { fin: Troupeau; pas: SaisonDeTroupeau[] } {
  const pas: SaisonDeTroupeau[] = [];
  let ici = t;
  const depart = o.depart ?? AN;
  for (let s = depart; s < depart + saisons; s++) {
    const r = saisonDeTroupeau(ici, { ...PAYS, ...o.pays }, { ...BIEN, ...o.soins }, s, deriveSeed(o.graine ?? 1, s));
    pas.push(r);
    ici = r.troupeau;
  }
  return { fin: ici, pas };
}
const somme = (pas: readonly SaisonDeTroupeau[], de: (p: SaisonDeTroupeau) => number) => pas.reduce((n, p) => n + de(p), 0);

describe("une saison de troupeau (V4-385)", () => {
  it("dix brebis bien nourries en donnent de dix à trente-cinq en trois ans, petits compris", () => {
    let total = 0;
    let combien = 0;
    for (let graine = 1; graine <= 200; graine++) {
      const { fin, pas } = vivre(bergerie(), 12, { graine });
      if (pas.some((p) => p.pertes.epizootic)) continue;
      expect(tetesDe(fin), `graine ${graine}`).toBeGreaterThanOrEqual(10);
      expect(tetesDe(fin), `graine ${graine}`).toBeLessThanOrEqual(35);
      total += tetesDe(fin);
      combien += 1;
      expect(zTroupeau.safeParse(fin).success).toBe(true);
    }
    // En moyenne, il double.
    expect(total / combien).toBeGreaterThan(18);
    expect(total / combien).toBeLessThan(27);
  });

  it("même troupeau, mêmes soins, même graine : même suite", () => {
    expect(vivre(bergerie(), 12)).toEqual(vivre(bergerie(), 12));
  });

  it("les naissances suivent le climat du lieu, jamais un calendrier fixe", () => {
    const quand = (climat: PaysDUnTroupeau["climat"], espece: EspeceDeTroupeau) => vivre(bergerie(30, espece), 4, { pays: { climat, patureUgb: 1000 } }).pas.map((p) => p.nes > 0);
    expect(quand(TEMPERE, "ewe")).toEqual([true, false, false, false]);
    // Au sud, le printemps vient six mois plus tard.
    expect(quand({ ...TEMPERE, latitude: -48 }, "ewe")).toEqual([false, false, true, false]);
    expect(quand(TEMPERE, "sow")).toEqual([true, false, true, false]);
    // Sous les tropiques, le début des pluies ; la truie met bas deux fois.
    const pluies = [0, 1, 2, 3].map((s) => momentDe(TROPIQUES, s)).map((m) => m.periode === "wet" && m.debut);
    expect(pluies.filter(Boolean)).toHaveLength(1);
    expect(quand(TROPIQUES, "ewe")).toEqual(pluies);
    expect(quand(TROPIQUES, "sow").filter(Boolean)).toHaveLength(2);
  });

  it("un hiver sans foin ni berger fait perdre des têtes, et on sait pourquoi", () => {
    const hiver = AN + 3;
    const seul = vivre(bergerie(60), 1, { depart: hiver, soins: { garde: false } });
    expect(seul.pas[0]!.pertes.winter).toBeGreaterThan(10);
    expect(vivre(bergerie(60), 1, { depart: hiver }).pas[0]!.pertes.winter).toBeUndefined();
    // Là où il ne gèle pas, l'hiver ne tue pas.
    expect(vivre(bergerie(60), 1, { depart: hiver, soins: { garde: false }, pays: { climat: TROPIQUES } }).pas[0]!.pertes.winter).toBeUndefined();
  });

  it("la pâture borne le troupeau : on vend avant l'hiver, ou l'on achète du foin", () => {
    const finir = (conduite: "usual" | "keep") => [1, 2, 3, 4, 5, 6, 7, 8].map((graine) => vivre(bergerie(20), 40, { graine, pays: { patureUgb: 3 }, soins: { conduite } }));
    const tetes = (l: ReturnType<typeof finir>) => l.reduce((n, x) => n + tetesDe(x.fin), 0);
    const usage = finir("usual");
    for (const x of usage) expect(chargeDe(x.fin)).toBeLessThan(3 * 1.3);
    const garde = finir("keep");
    expect(tetes(garde)).toBeGreaterThan(tetes(usage) * 1.2);
    expect(somme(garde.flatMap((x) => x.pas), (p) => p.fourrageCp)).toBeGreaterThan(somme(usage.flatMap((x) => x.pas), (p) => p.fourrageCp));
    // Vendre les petits garde le troupeau à sa taille.
    const vend = [1, 2, 3, 4, 5, 6, 7, 8].map((graine) => vivre(bergerie(20), 40, { graine, pays: { patureUgb: 1000, graineDuPays: graine }, soins: { conduite: "sell" } }).fin.adultes);
    const moyenne = vend.reduce((n, x) => n + x, 0) / vend.length;
    expect(moyenne).toBeGreaterThan(14);
    expect(moyenne).toBeLessThan(30);
  });

  it("la sécheresse, les prédateurs, la razzia et l'absence de berger coûtent des têtes", () => {
    const perdues = (cause: "drought" | "predators" | "raid" | "theft", o: Parameters<typeof vivre>[2]) => Array.from({ length: 30 }, (_, g) => somme(vivre(bergerie(60), 8, { ...o, graine: g + 1 }).pas, (p) => p.pertes[cause] ?? 0)).reduce((a, b) => a + b, 0);
    expect(perdues("drought", { pays: { secheresse: true, patureUgb: 7 }, soins: { garde: false } })).toBeGreaterThan(0);
    expect(perdues("predators", {})).toBe(0);
    expect(perdues("predators", { pays: { predateurs: 4 }, soins: { garde: false } })).toBeGreaterThan(perdues("predators", { pays: { predateurs: 4 } }) * 1.5);
    expect(perdues("raid", {})).toBe(0);
    expect(perdues("raid", { pays: { razzias: true } })).toBeGreaterThan(0);
    expect(perdues("theft", { soins: { garde: false } })).toBeGreaterThan(perdues("theft", {}));
  });

  it("une épizootie passe sur tous les troupeaux du pays la même saison", () => {
    const frappe = (graine: number) => vivre(bergerie(200), 800, { graine, soins: { conduite: "keep" }, pays: { patureUgb: 100_000 } }).pas.flatMap((p, k) => (p.pertes.epizootic ? [k] : []));
    expect(frappe(1).length).toBeGreaterThan(0);
    expect(frappe(1)).toEqual(frappe(2));
  });

  it("chaque espèce, tenue comme on la tient, laisse quelque chose sans rapporter dix fois son prix", () => {
    for (const espece of ESPECES_DE_TROUPEAU) {
      const net: number[] = [];
      for (let g = 1; g <= 20; g++) {
        const { fin, pas } = vivre(bergerie(espece === "hen" ? 60 : 6, espece), 40, { graine: g, pays: { graineDuPays: g } });
        const gain = somme(pas, (p) => p.betesCp + p.laitCp + p.laineCp + p.oeufsCp - p.pacageCp - p.fourrageCp - p.bergers * 90 * 20);
        net.push(gain / 10 / (TABLE[espece].prixCp * Math.max(1, fin.adultes)));
      }
      const moyen = net.reduce((a, b) => a + b, 0) / net.length;
      expect(moyen, espece).toBeGreaterThan(0);
      expect(moyen, espece).toBeLessThan(10);
    }
  });

  it("une bête du monde vit comme la plus proche par la taille, toujours la même dans un monde", () => {
    const lezard = { key: "giant-lizard", meatKg: 60 };
    expect(["ewe", "goat", "sow"]).toContain(especeProche(lezard, 5));
    expect(especeProche(lezard, 5)).toBe(especeProche(lezard, 5));
    expect(["cow", "mare"]).toContain(especeProche({ key: "camel", meatKg: 150 }, 5));
    expect(new Set(Array.from({ length: 40 }, (_, g) => especeProche(lezard, g))).size).toBeGreaterThan(1);
  });

  it("la pâture vient du pays et de ses terres", () => {
    expect(patureDe("grassland", 0)).toBeGreaterThan(patureDe("tundra", 0));
    expect(patureDe("grassland", 1)).toBeGreaterThan(patureDe("grassland", 0));
    expect(especesDuPays("glacier")).toEqual([]);
  });

  it("une saison de cent troupeaux tient en une milliseconde", () => {
    const cent = Array.from({ length: 100 }, (_, i) => vivre(bergerie(40, ESPECES_DE_TROUPEAU[i % 6]), 8, { graine: i }).fin);
    let mieux = Infinity;
    for (let k = 0; k < 200; k++) {
      const t0 = performance.now();
      for (const [i, t] of cent.entries()) saisonDeTroupeau(t, PAYS, BIEN, AN + 8 + (k % 4), i * 31 + k);
      mieux = Math.min(mieux, performance.now() - t0);
    }
    expect(mieux).toBeLessThan(1);
  });
});
