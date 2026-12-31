import { describe, expect, it } from "vitest";
import { conditionsDuJour, jourDeTravail, livrerLOuvrage, nouvelOuvrage, planDOuvrage, type PersoArtisan, type PlanDOuvrage } from "../rules/fabrication";
import { zInventoryBlockData, type InventoryBlockData } from "../schemas/blocks/inventory";
import { BASES } from "./bases";
import { devisDeLAtelier, etatDeLaCommande, facturePromise, lireCommandeDAtelier, niveauDeLAtelier } from "./commande";
import { direLAssemblage, factureDeLOuvrage, lireLAssemblage, matiereEnVente, matieresPour, objetFini, planAssemble, racheterLaMatiere, raterLOuvrage, traitsPour } from "./ouvrage";
import { provenanceDe, type FaitsDOrigine } from "./provenance";
import { FACTURES, type Facture } from "./recette";
import { MATIERES, TABLES_DU_BUTIN } from "./tables";

const SAC: InventoryBlockData = { __v: 1, items: [], containers: [], currency: { pp: 0, gp: 0, ep: 0, sp: 0, cp: 0 } };
const m = (cle: string) => TABLES_DU_BUTIN.matieres.get(cle)!;
const VILLE: FaitsDOrigine = { population: 5_000, richesse: 0, denrees: () => 0, savoirs: [], institutions: [], magie: null, domaines: [], terre: null, langue: null };

function epee(): PlanDOuvrage {
  const r = planDOuvrage({ genre: "objet", cle: "longsword", nom: "Épée longue", prixCp: 1500, artisanat: ["smiths-tools"], categorie: "weapon_melee" });
  if (!r.ok) throw new Error(r.raison);
  return r.plan;
}
function assemble(make: Parameters<typeof planAssemble>[1], plan = epee()): PlanDOuvrage {
  const r = planAssemble(plan, make);
  if (!r.ok) throw new Error(r.raison);
  return r.plan;
}
const forgeron = (niveau: number): PersoArtisan => ({ nom: "Ysolde", outilsMaitrises: ["smiths-tools"], competences: [], outilsPossedes: ["smiths-tools"], sortPrepare: () => false, objets: [], niveauDeMetier: () => niveau });

describe("le plan d'un objet assemblé", () => {
  it("la matière multiplie le temps et le coût, et se dit dans le nom", () => {
    const fer = assemble({ material: "iron" });
    expect(fer).toMatchObject({ nom: "Épée longue de fer", matieresCp: 750, jours: 2 });
    const mithral = assemble({ material: "mithral" });
    expect(mithral).toMatchObject({ nom: "Épée longue de mithral", matieresCp: 7500, jours: 20 });
  });
  it("une matière trouvée demande son temps, et seulement les fournitures ordinaires", () => {
    expect(assemble({ material: "star_iron" })).toMatchObject({ matieresCp: 750, jours: 60 });
  });
  it("refuse en mots une matière ou un trait qui ne va pas à la base", () => {
    expect(planAssemble(epee(), { material: "leather" })).toMatchObject({ ok: false, raison: expect.stringContaining("cuir") });
    expect(planAssemble(epee(), { material: "iron", traits: ["fitted"] })).toMatchObject({ ok: false, raison: expect.stringContaining("ajustée") });
    expect(planAssemble(epee(), { material: "inconnue" })).toMatchObject({ ok: false });
  });
  it("les choix proposés vont tous à leur base", () => {
    for (const b of BASES.values()) {
      expect(matieresPour(b.key).length, b.key).toBeGreaterThan(0);
      for (const t of traitsPour(b)) expect(t.key).not.toBe("ornate");
    }
  });
});

describe("le métier", () => {
  it("une matière au-dessus de son niveau est refusée avec la raison en mots", () => {
    const plan = assemble({ material: "mithral" });
    expect(conditionsDuJour({ plan, perso: forgeron(6) })).toEqual({ ok: false, raisons: ["cette matière (mithral) demande un métier de 12, et le tien est de 6"] });
    expect(conditionsDuJour({ plan, perso: forgeron(12) }).ok).toBe(true);
  });
  it("sort une meilleure facture en moyenne quand le métier monte", () => {
    const rang = (f: Facture | null) => (f === null ? -1 : FACTURES.indexOf(f));
    const moyenne = (niveau: number) => Array.from({ length: 20 }, (_, i) => rang(factureDeLOuvrage(i + 1, niveau))).reduce((a, b) => a + b, 0) / 20;
    const moyennes = [2, 5, 8, 12, 16].map(moyenne);
    for (let i = 1; i < moyennes.length; i++) expect(moyennes[i]).toBeGreaterThan(moyennes[i - 1]!);
  });
  it("la facture dit combien des traits voulus l'objet porte", () => {
    const make = { material: "steel", traits: ["keen", "balanced", "reinforced"] };
    expect(objetFini({ make, craft: "common", graine: 1 }).traits).toBeUndefined();
    expect(objetFini({ make, craft: "fine", graine: 1 }).traits).toEqual(["keen"]);
    expect(objetFini({ make, craft: "masterpiece", graine: 1, artisan: "e1" })).toMatchObject({ traits: make.traits, maker: "e1", material: "steel" });
  });
});

describe("l'ouvrage", () => {
  it("livre l'objet assemblé sur sa propre ligne, et le sac reste lisible", () => {
    const plan = assemble({ material: "steel", traits: ["keen"] });
    let o = nouvelOuvrage({ id: "o1", plan, jour: 1 });
    expect(o.make).toEqual({ material: "steel", traits: ["keen"] });
    for (let j = 1; j <= plan.jours; j++) o = jourDeTravail({ ouvrage: o, plan, aides: [], jour: j }).ouvrage;
    const deja: InventoryBlockData = { ...SAC, items: [{ id: "i0", ref: { kind: "rule", key: "longsword" }, qty: 1 }], crafting: { works: [o] } };
    const sac = livrerLOuvrage({ inventaire: deja, ouvrage: o, plan, nouvelId: () => "i1", made: objetFini({ make: o.make!, craft: "careful", graine: 7 }) });
    expect(sac.items).toHaveLength(2);
    expect(sac.items[1]).toMatchObject({ id: "i1", made: { material: "steel", craft: "careful", traits: ["keen"] } });
    expect(sac.crafting?.works).toEqual([]);
    expect(zInventoryBlockData.safeParse(sac).success).toBe(true);
  });
  it("raté, il perd la moitié de la matière et se reprend du début une fois rachetée", () => {
    const o = { ...nouvelOuvrage({ id: "o1", plan: assemble({ material: "iron" }), jour: 1 }), progress: 2 };
    const rate = raterLOuvrage(o);
    expect(rate).toMatchObject({ progress: 0, materials_paid_cp: 375, to_pay_cp: 375 });
    const repris = racheterLaMatiere(rate);
    expect(repris.materials_paid_cp).toBe(750);
    expect(repris.to_pay_cp).toBeUndefined();
  });
});

describe("la matière au marché", () => {
  it("ce qui se trouve ne s'achète pas ; le métal rare, seulement où l'on sait le travailler", () => {
    const ici = provenanceDe(VILLE);
    const forge = provenanceDe({ ...VILLE, savoirs: [{ cle: "fine_metal", depuis: 1 }] });
    expect(matiereEnVente(m("steel"), ici)).toBe(true);
    expect(matiereEnVente(m("star_iron"), forge)).toBe(false);
    expect(matiereEnVente(m("beast"), forge)).toBe(false);
    expect(matiereEnVente(m("mithral"), ici)).toBe(false);
    expect(matiereEnVente(m("mithral"), forge)).toBe(true);
  });
});

describe("la phrase", () => {
  it("lit la matière et les traits, sans se tromper sur les mots de la base", () => {
    expect(lireLAssemblage("Je forge une épée longue en acier, acérée et renforcée", "Épée longue")).toEqual({ material: "steel", traits: ["keen", "reinforced"] });
    expect(lireLAssemblage("Je couds une armure de cuir ajustée", "Armure de cuir")).toEqual({ traits: ["fitted"] });
    expect(lireLAssemblage("Je forge une dague en fer d'étoile", "Dague").material).toBe("star_iron");
    expect(lireLAssemblage("Je couds des vêtements de voyage", "Vêtements de voyage")).toEqual({ traits: [] });
  });
  it("relit ce que l'écran écrit, pour chaque matière et chaque trait", () => {
    for (const x of MATIERES) expect(lireLAssemblage(`Je fabrique Objet ${direLAssemblage({ material: x.key })}.`, "Objet").material, x.key).toBe(x.key);
    for (const t of TABLES_DU_BUTIN.traits.values()) if (t.key !== "ornate") expect(lireLAssemblage(`Je fabrique Objet ${direLAssemblage({ material: "iron", traits: [t.key] })}.`, "Objet").traits, t.key).toEqual([t.key]);
  });
});

describe("la commande", () => {
  const ici = provenanceDe({ ...VILLE, savoirs: [{ cle: "fine_metal", depuis: 1 }] });
  const base = BASES.get("longsword")!;
  it("le niveau d'un atelier ne change pas d'une visite à l'autre", () => {
    expect(niveauDeLAtelier(42, "smiths-tools", ici)).toBe(niveauDeLAtelier(42, "smiths-tools", ici));
  });
  it("promet la facture que l'atelier sait faire, dans un délai et à un prix qui suivent la matière", () => {
    const niveau = 12;
    const fer = devisDeLAtelier({ base, prixCp: 1500, make: { material: "iron", traits: ["keen", "balanced"] }, niveau, ici });
    expect(fer).toEqual({ ok: true, devis: { craft: facturePromise(niveau), prixCp: 3000, delai: 2, make: { material: "iron", traits: ["keen"] } } });
    const mithral = devisDeLAtelier({ base, prixCp: 1500, make: { material: "mithral" }, niveau, ici });
    expect(mithral).toMatchObject({ ok: true, devis: { prixCp: 30000, delai: 5 } });
  });
  it("refuse en mots ce que l'atelier ne sait pas, ou n'a pas", () => {
    expect(devisDeLAtelier({ base, prixCp: 1500, make: { material: "mithral" }, niveau: 8, ici })).toMatchObject({ ok: false, raison: expect.stringContaining("ne sait travailler") });
    expect(devisDeLAtelier({ base, prixCp: 1500, make: { material: "star_iron" }, niveau: 20, ici })).toMatchObject({ ok: false, raison: expect.stringContaining("ne s'y vend pas") });
  });
  it("est prête au jour dit, dans sa ville", () => {
    const c = { ready_day: 12, site_id: "v1" };
    expect(etatDeLaCommande(c, 11, "v1")).toBe("attente");
    expect(etatDeLaCommande(c, 12, "v1")).toBe("prete");
    expect(etatDeLaCommande(c, 20, "v2")).toBe("ailleurs");
  });
  it("se lit dans la phrase, sans prendre un achat pour une commande", () => {
    expect(lireCommandeDAtelier("Je commande une épée longue en acier, acérée, à la forge.")).toMatchObject({ kind: "passer", base: { key: "longsword" }, make: { material: "steel", traits: ["keen"] } });
    expect(lireCommandeDAtelier("Je fais faire une cotte de mailles")).toMatchObject({ kind: "passer", base: { key: "chain-mail" }, make: { material: "iron" } });
    expect(lireCommandeDAtelier("Je commande une dague")).toBeNull();
    expect(lireCommandeDAtelier("Je commande une bière et un repas")).toBeNull();
    expect(lireCommandeDAtelier("Je vais chercher ma commande")).toEqual({ kind: "retirer" });
  });
});
