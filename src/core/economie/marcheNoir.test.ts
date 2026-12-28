import { describe, expect, it } from "vitest";
import type { HistorySummary } from "../schemas/blocks/historySummary";
import { priceCp } from "../rules/priceList";
import { MONDE_ESSAI as MONDE } from "../worldgen/history/mondeEssai";
import {
  chanceDEtrePris, chanceDeFouille, chercheLeMarcheNoir, coursAuNoir, ddDeLaPorte, ddDuMarcheNoir, facteurAuNoir, facteurDeVenteAuNoir, famillesAuNoir, issueDeLaPorte, lotsDuTrafic, forceAuNoir, forceDeLaVille, interdits, objetsDuContact, passeEnDouce, personneDuMilieu,
} from "./marcheNoir";
import { REPRISE_EN_GROS, coursDeLaVille } from "./negoce";
import { POLITIQUES, type PolitiqueDuLieu } from "./politiques";
import { commerceDuMonde, commerceSousPolitiques, facteurPourQuiVend, horsDesEtals, sousLaPolitique, FACTEUR_DU_NIVEAU, type DenreeAuMarche } from "./prix";
import { NIVEAUX_D_ABONDANCE } from "./familles";

const VILLE = MONDE.sites[0]!.id;
const commerce = (politiques: PolitiqueDuLieu[]) => commerceSousPolitiques(commerceDuMonde(MONDE, undefined as HistorySummary | undefined), VILLE, politiques);
const denree = (niveau: DenreeAuMarche["niveau"]): DenreeAuMarche => ({ niveau, facteur: FACTEUR_DU_NIVEAU[niveau], raison: null });

describe("ce qui se vend au marché noir — V4-88", () => {
  it("sous un interdit, la denrée ne s'achète qu'au marché noir, à un prix plus haut", () => {
    const libre = coursDeLaVille(commerce([]), VILLE).find((c) => c.denree.cle === "sel")!;
    const c = commerce([{ policy: "ban", family: "salt" }]);
    expect(coursDeLaVille(c, VILLE).some((x) => x.denree.cle === "sel")).toBe(false);
    const auNoir = coursAuNoir(c, VILLE);
    expect(auNoir.map((x) => x.denree.famille)).toEqual(["salt"]);
    expect(priceCp(auNoir[0]!.prix)).toBeGreaterThan(priceCp(libre.prix));
  });

  it("sans politique, il n'y a pas de marché noir", () => {
    expect(coursAuNoir(commerce([]), VILLE)).toEqual([]);
    expect(forceDeLaVille(commerce([]).marche(VILLE))).toBe(0);
  });

  it("un prix fixé ou une réquisition n'y pousse que ce qui a quitté les étals, plus cher que le prix officiel", () => {
    for (const p of ["price_cap", "requisition"] as const) {
      expect(forceAuNoir(sousLaPolitique(denree("surabondant"), p))).toBe(0);
      const vide = sousLaPolitique(denree("penurie"), p);
      expect(horsDesEtals(vide)).toBe(true);
      expect(facteurAuNoir(vide)!).toBeGreaterThan(vide.facteur);
    }
  });

  it("sous une taxe, un monopole, un permis ou une régie, la fraude vend moins cher que l'officiel, plus cher qu'un commerce libre", () => {
    for (const p of ["tax", "monopoly", "licensed", "state_run"] as const) {
      const officiel = sousLaPolitique(denree("ordinaire"), p);
      const f = facteurAuNoir(officiel)!;
      expect(f).toBeLessThan(officiel.facteur);
      expect(f).toBeGreaterThan(1);
      expect(facteurDeVenteAuNoir(officiel)!, p).toBeGreaterThan(facteurPourQuiVend(officiel));
    }
  });

  it("acheter au marché et revendre au marché noir, ou l'inverse, ne rapporte jamais rien", () => {
    // Le meilleur marchandage : 10 % à l'achat, 10 % à la vente.
    for (const p of POLITIQUES)
      for (const niveau of NIVEAUX_D_ABONDANCE)
        for (const repression of [0, 0.5, 1]) {
          const d = sousLaPolitique(denree(niveau), p, repression);
          const [achat, vente] = [facteurAuNoir(d), facteurDeVenteAuNoir(d)];
          if (achat === null || vente === null) continue;
          expect(vente * REPRISE_EN_GROS * 1.1, `${p} ${niveau} au noir`).toBeLessThan(achat * 0.9 + 1e-9);
          if (!horsDesEtals(d)) {
            expect(vente * REPRISE_EN_GROS * 1.1, `${p} ${niveau} acheté au jour`).toBeLessThan(d.facteur * 0.9);
            expect(facteurPourQuiVend(d) * REPRISE_EN_GROS * 1.1, `${p} ${niveau} vendu au jour`).toBeLessThan(achat * 0.9);
          }
        }
  });

  it("une monnaie affaiblie gonfle le prix, pas ce qu'on touche", () => {
    const d = sousLaPolitique({ ...denree("ordinaire"), facteur: 1.5, monnaie: 1.5 }, "ban", 0);
    expect(facteurDeVenteAuNoir(d)).toBeCloseTo(1.5);
    expect(facteurAuNoir(d)).toBeCloseTo(2.25);
  });

  it("les familles cachées et leur force", () => {
    const m = commerce([{ policy: "ban", family: "salt" }, { policy: "tax", family: "cloth" }]).marche(VILLE);
    expect(famillesAuNoir(m)).toEqual(new Map([["salt", 1], ["cloth", 0.3]]));
    expect(forceDeLaVille(m)).toBe(1);
  });

  it("un contact a les mêmes objets tout le mois, et jamais deux fois le même", () => {
    const cles = ["a", "b", "c", "d", "e", "f"];
    expect(objetsDuContact(cles, "noir:x", 3)).toEqual(objetsDuContact([...cles].reverse(), "noir:x", 3));
    expect(new Set(objetsDuContact(cles, "noir:x", 3)).size).toBe(4);
    expect(objetsDuContact(["a"], "noir:x", 3)).toEqual(["a"]);
  });
});

describe("le trouver, et ce qu'on y risque", () => {
  const base = { force: 1, population: 5_000, milieuIci: false, humeur: null } as const;

  it("plus la répression est forte, plus il est dur à trouver et plus le risque est élevé", () => {
    const niveaux = [0.1, 0.4, 0.7, 0.95];
    for (const f of [(r: number) => ddDuMarcheNoir({ ...base, repression: r }), (r: number) => chanceDEtrePris({ repression: r, lots: 1 }), chanceDeFouille, (r: number) => ddDeLaPorte({ repression: r, lots: 1, avecDesBetes: false })]) {
      const v = niveaux.map(f);
      for (let i = 1; i < v.length; i++) expect(v[i]!).toBeGreaterThan(v[i - 1]!);
    }
  });

  it("un contact du milieu et un mauvais nom aident, une bonne réputation gêne", () => {
    const dd = ddDuMarcheNoir({ ...base, repression: 0.5 });
    expect(ddDuMarcheNoir({ ...base, repression: 0.5, milieuIci: true })).toBeLessThan(dd);
    expect(ddDuMarcheNoir({ ...base, repression: 0.5, humeur: "craint" })).toBeLessThan(dd);
    expect(ddDuMarcheNoir({ ...base, repression: 0.5, humeur: "admire" })).toBeGreaterThan(dd);
  });

  it("là où il n'y en a pas, le DD ne le trahit pas", () => {
    const dd = ddDuMarcheNoir({ ...base, force: 0, repression: 0.5 });
    expect(dd).toBeGreaterThanOrEqual(ddDuMarcheNoir({ ...base, force: 1, repression: 0.5 }));
    expect(dd).toBeLessThanOrEqual(ddDuMarcheNoir({ ...base, force: 0.2, repression: 0.5 }));
  });

  it("de gros lots se remarquent", () => {
    expect(chanceDEtrePris({ repression: 0.5, lots: 8 })).toBeGreaterThan(chanceDEtrePris({ repression: 0.5, lots: 1 }));
    expect(ddDeLaPorte({ repression: 0.5, lots: 12, avecDesBetes: true })).toBeGreaterThan(ddDeLaPorte({ repression: 0.5, lots: 1, avecDesBetes: false }));
  });

  it("la même ville a toujours la même personne du milieu", () => {
    expect(personneDuMilieu("v", 3)).toEqual(personneDuMilieu("v", 3));
    expect(personneDuMilieu("v", 3)).not.toEqual(personneDuMilieu("w", 3));
  });

  it("la garde ne cherche que ce que la ville interdit", () => {
    const lots = [{ famille: "salt" as const }, { famille: "cloth" as const }];
    expect(interdits(lots, [{ policy: "ban", family: "salt" }, { policy: "tax", family: "cloth" }])).toEqual([{ famille: "salt" }]);
  });
});

describe("la porte et l'échange", () => {
  const porte = { repression: 0.5, lotsInterdits: 2, peage: true, enDouce: true, avecDesBetes: false, tirage: 0, total: 40 };

  it("un seul jet pour la fouille et le péage ; sans rien cacher, le péage se paie", () => {
    expect(issueDeLaPorte(porte)).toEqual({ interdit: "cachee", peage: "evite" });
    expect(issueDeLaPorte({ ...porte, total: 1 })).toEqual({ interdit: "pris", peage: "trahi" });
    expect(issueDeLaPorte({ ...porte, enDouce: false })).toEqual({ interdit: "cachee", peage: "du" });
    expect(issueDeLaPorte({ ...porte, tirage: 0.99, lotsInterdits: 0, peage: false })).toEqual({ interdit: "aucun", peage: "aucun" });
  });

  it("seul un échange réglé au marché noir se risque", () => {
    expect(lotsDuTrafic({ trade: { noir: true, status: "settled", qty: 3 } })).toBe(3);
    expect(lotsDuTrafic({ trade: { noir: true, status: "settled" } })).toBe(1);
    expect(lotsDuTrafic({ trade: { noir: true, status: "short" } })).toBe(0);
    expect(lotsDuTrafic({ trade: { status: "settled" } })).toBe(0);
  });
});

describe("la phrase", () => {
  it("cherche le marché noir, en fouinant ou en parlant", () => {
    expect(chercheLeMarcheNoir("Je cherche le marché noir")).toBe("investigation");
    expect(chercheLeMarcheNoir("Je demande à l'aubergiste s'il connaît un receleur")).toBe("persuasion");
    expect(chercheLeMarcheNoir("Où puis-je trouver des contrebandiers ?")).toBe("investigation");
    expect(chercheLeMarcheNoir("Le marché noir ruine cette ville")).toBeNull();
    expect(chercheLeMarcheNoir("Je cherche le marché")).toBeNull();
  });

  it("passe une porte en douce", () => {
    for (const t of ["Je pars pour Ostral en cachant le sel", "Je cache mes marchandises sous la paille", "J'entre en ville sans payer", "Je passe la porte discrètement", "Je reprends la route, en douce"]) expect(passeEnDouce(t), t).toBe(true);
    for (const t of ["Je pars pour Ostral", "Je cache mon visage", "Je voyage discrètement", "Je paie le péage"]) expect(passeEnDouce(t), t).toBe(false);
  });
});
