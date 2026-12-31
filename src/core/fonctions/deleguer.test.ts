import { describe, expect, it } from "vitest";
import { zSettlementBlockData } from "../schemas/blocks/settlement";
import { MORES_AXES } from "../worldgen/moeurs";
import { NOUVELLES_VALEURS } from "../worldgen/valeurs";
import { compteDeSaison, graineDeSaison, type CompteDeSaison } from "./comptes";
import { CONDUITES, conduiteDe, ddDesLivres, declinSansPersonne, delegueDe, intendantDUnPnj, paroleDeDelegation, saisonsConfiees, type PourConfier } from "./deleguer";
import { zDelegue, type Delegue, type Fonction } from "./fonction";
import { paroleDeBien } from "./posseder";
import { paroleDeCommerce } from "./tenir";
import { villeDesFonctions } from "./ville";

const page = zSettlementBlockData.parse({
  __v: 1, seed: 7, population: 8_000, zone: "ville", wealth: "modeste", biome: "grassland",
  history_present: { stability: 0.5, famine: null, epidemic: null, refugees: 0, war: null, mores: MORES_AXES.map(() => 0), values: NOUVELLES_VALEURS.map(() => 0), services: { wealth: 1, food: 1, labour: 1, skilled: 1 } },
});
const ville = villeDesFonctions(page);
const FIEF: Fonction = { id: "lord:x", genre: "lord", objet: "fief", nom: "Le Gué", cityId: "cite", quartier: "craftsmen", gens: 800, decisions: {} };
const compte = (saison: number): CompteDeSaison => compteDeSaison(FIEF, { talent: "fair", absence: 0 }, ville, graineDeSaison(7, FIEF, saison));
const comptes = (n: number) => Array.from({ length: n }, (_, k) => compte(100 + k));
const d = (plus: Partial<Delegue> = {}): Delegue => ({ nom: "Oda", seed: 5, talent: "fair", consigne: "hold", depuis: 99, loyaute: 50, tente: false, jamais: false, ambition: false, ...plus });
const POUR: PourConfier = { page, graine: 7, premiere: 100, amitie: 0, vie: undefined };

describe("confier une fonction (V4-297)", () => {
  it("quatre conduites, chacune à sa condition", () => {
    const ici = { gene: false, absence: 0 };
    expect(conduiteDe(d({ loyaute: 70 }), ici)).toBe("well");
    expect(conduiteDe(d({ talent: "high" }), ici)).toBe("well");
    expect(conduiteDe(d(), ici)).toBe("fair");
    expect(conduiteDe(d({ talent: "low", loyaute: 90 }), ici)).toBe("badly");
    expect(conduiteDe(d({ consigne: "grow" }), ici)).toBe("badly");
    // Il faut les trois : la loyauté basse, une tentation ou une gêne, et l'occasion.
    const basse = d({ loyaute: 25, tente: true });
    expect(conduiteDe(basse, { gene: false, absence: 2 })).toBe("skims");
    expect(conduiteDe(basse, { gene: false, absence: 1 })).toBe("fair");
    expect(conduiteDe({ ...basse, tente: false }, { gene: false, absence: 2 })).toBe("fair");
    expect(conduiteDe({ ...basse, tente: false }, { gene: true, absence: 2 })).toBe("skims");
    expect(conduiteDe({ ...basse, jamais: true }, { gene: true, absence: 9 })).toBe("fair");
    expect(conduiteDe(d({ loyaute: 10, ambition: true }), { gene: false, absence: 4 })).toBe("seizes");
  });

  it("un détournement a une cause, prend d'un dixième à un tiers, et laisse une trace", () => {
    const r = saisonsConfiees(d({ loyaute: 25, tente: true }), comptes(6), POUR);
    expect(r.conduites.slice(0, 2)).toEqual(["fair", "fair"]);
    expect(r.conduites.slice(2)).toContain("skims");
    expect(r.delegue!.pris).toMatchObject({ cp: r.prisCp, cause: "greed" });
    const rentre = comptes(6).slice(2).reduce((n, c) => n + c.recettes.reduce((m, l) => m + l.cp, 0), 0);
    expect(r.prisCp / rentre).toBeGreaterThan(0.1);
    expect(r.prisCp / rentre).toBeLessThan(1 / 3);
    expect(zDelegue.safeParse(r.delegue).success).toBe(true);
    // La trace se cherche : plus il a duré, plus elle se voit.
    expect(ddDesLivres(r.delegue!)).toBeLessThan(ddDesLivres({ talent: "fair", pris: { cp: 1, saisons: 1, cause: "greed" } }));
    expect(ddDesLivres({ talent: "high" })).toBeGreaterThan(ddDesLivres({ talent: "low" }));
  });

  it("la consigne : étendre rapporte à qui sait, épargner coûte moins ; la main maladroite perd", () => {
    const gain = (plus: Partial<Delegue>) => saisonsConfiees(d(plus), comptes(4), POUR).ajustementCp;
    expect(gain({ talent: "high", consigne: "grow" })).toBeGreaterThan(gain({ talent: "high" }));
    expect(gain({ talent: "low" })).toBeLessThan(gain({}));
    expect(gain({ talent: "low", consigne: "grow" })).toBeLessThan(gain({ talent: "low" }));
  });

  it("l'usurpation arrête tout ; une mort laisse la fonction seule", () => {
    const r = saisonsConfiees(d({ loyaute: 12, ambition: true, tente: true }), comptes(8), POUR);
    expect(r.usurpeeEn).toBe(104);
    expect(saisonsConfiees(d({ id: "oda" }), comptes(2), { ...POUR, vie: { id: "oda", depart: { sante: "dead", absente: null } } as never })).toMatchObject({ delegue: null, partie: "death" });
  });

  it("la même règle pour l'intendant d'un seigneur PNJ : le maître au loin, plus de véreux", () => {
    const veut = (loin: boolean) => Array.from({ length: 60 }, (_, g) => intendantDUnPnj({ ...FIEF, id: `lord:${g}` }, { saison: 400, page, graine: g, loin, nom: () => "Oda", compte })).filter((r) => r.prisCp > 0 || r.usurpeeEn !== null).length;
    const [pres, loin] = [veut(false), veut(true)];
    expect(pres).toBe(0);
    expect(loin).toBeGreaterThan(5);
    expect(loin).toBeLessThan(45);
  });

  it("un an d'absence se rattrape en moins de dix millisecondes", () => {
    const c = comptes(4);
    const t0 = performance.now();
    for (let k = 0; k < 50; k++) saisonsConfiees(d({ seed: k }), c, POUR);
    expect((performance.now() - t0) / 50).toBeLessThan(10);
  });

  it("sans personne, chaque fonction décline à son heure", () => {
    const de = (genre: Fonction["genre"], n: number, selection: "election" | "purchase" = "election") => declinSansPersonne({ genre }, n, selection);
    expect([de("keeper", 1), de("keeper", 2)]).toEqual([null, "closed"]);
    expect([de("office", 2), de("office", 2, "purchase"), de("office", 5, "purchase")]).toEqual(["vacant", null, "vacant"]);
    expect(de("ruler", 2)).toBe("crisis");
    expect(de("company", 3)).toBe("elected");
    expect(de("owner", 40)).toBeNull();
    expect(CONDUITES).toHaveLength(5);
  });

  it("sa fiche dit ce qui la tente, et ce qu'elle ne ferait jamais", () => {
    const de = (psyche: Parameters<typeof delegueDe>[0]["psyche"], amitie: number | null = null) => delegueDe({ nom: "Oda", seed: 1, talent: "fair", consigne: "hold", saison: 1, amitie, ...(psyche ? { psyche } : {}) });
    expect(de({ poles: {}, valeurs: { wealth_honor: -60 }, lignes: ["Je ne vole jamais"] })).toMatchObject({ tente: true, jamais: true, loyaute: 40 });
    expect(de({ poles: {}, valeurs: {}, lignes: [] }, 80)).toMatchObject({ tente: false, jamais: false, loyaute: 70 });
  });

  it("les phrases, et celles qui n'en sont pas", () => {
    const dites = {
      "Je confie ma forge à Mira.": "confier", "Je confie ma maison à Mira, avec la consigne d'épargner.": "confier", "Je reprends en main ma forge.": "retirer", "Je reprends la gestion de mon échoppe.": "retirer",
      "Je vérifie les livres de ma forge.": "verifier", "Je paie quelqu'un pour vérifier les livres de ma forge.": "expertiser", "Je réclame ce qui manque dans les livres de ma forge.": "reclamer", "Je réclame ma forge devant la justice.": "plaider",
    };
    for (const [texte, geste] of Object.entries(dites)) {
      expect(paroleDeDelegation(texte)?.geste, texte).toBe(geste);
      expect(paroleDeBien(texte), texte).toBeNull();
      expect(paroleDeCommerce(texte), texte).toBeNull();
    }
    expect(paroleDeDelegation("Je confie ma maison à Mira, avec la consigne d'épargner.")!.consigne).toBe("save");
    expect(paroleDeDelegation("Je confie mon commerce à Mira, avec la consigne d'étendre.")!.consigne).toBe("grow");
    for (const texte of ["Je confie un secret à Mira.", "Je confie ma fille à Mira.", "Je vérifie la porte.", "Je reprends mon échoppe."]) expect(paroleDeDelegation(texte), texte).toBeNull();
  });
});
