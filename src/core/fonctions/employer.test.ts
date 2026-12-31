import { describe, expect, it } from "vitest";
import { zSettlementBlockData } from "../schemas/blocks/settlement";
import { conditionDe } from "../worldgen/condition";
import type { VieSuivie } from "../worldgen/filDeVieEtat";
import { MORES_AXES } from "../worldgen/moeurs";
import { NOUVELLES_VALEURS } from "../worldgen/valeurs";
import { accorder, candidat, embaucher, employeNomme, equipeDUnPnj, fonctionDEmployeur, paroleDEmploi, refusDEmploi, reglerLEquipe, renvoyer, talentDe, vivreUneEquipe } from "./employer";
import { zFonctionTenue, type Employe, type Fonction, type FonctionTenue } from "./fonction";
import { biensEnVente, louer, PLACES_PAR_ATELIER, placesPourTravailler } from "./posseder";
import { villeDesFonctions } from "./ville";

const page = zSettlementBlockData.parse({
  __v: 1, seed: 7, population: 8_000, zone: "ville", wealth: "modeste", biome: "grassland",
  history_present: { stability: 0.5, famine: null, epidemic: null, refugees: 0, war: null, mores: MORES_AXES.map(() => 0), values: NOUVELLES_VALEURS.map(() => 0), services: { wealth: 1, food: 1, labour: 1, skilled: 1 } },
});
const ville = villeDesFonctions(page);
const patron = (decisions: Record<string, string> = {}): Fonction => ({ ...fonctionDEmployeur("cite", "Ses gens"), decisions });
const equipe = (n: number, decisions: Record<string, string> = {}, plus: Partial<Employe> = {}): FonctionTenue => {
  let t: FonctionTenue = { fonction: patron(decisions), depuis: 0, aCompter: 1, duCp: 0, coffreCp: 0 };
  for (let k = 0; k < n; k++) t = embaucher(t, { nom: `Main ${k}`, seed: 100 + k, talent: "fair", ...plus }, { saison: 0, places: 6 }) as FonctionTenue;
  return t;
};
const RIEN = { ville, page, graine: 7, bourseCp: 10_000_000, places: 6, vies: new Map<string, VieSuivie>(), amities: new Map<string, number>() };
const vivre = (t: FonctionTenue, saison: number, plus: object = {}) => vivreUneEquipe(t, { ...RIEN, saison, ...plus });
/** Saison par saison, le patron présent. */
const passer = (t: FonctionTenue, combien: number, plus: object = {}) => {
  const partis = [];
  let ici: FonctionTenue | null = t;
  let arrets = 0;
  for (let k = 0; ici && k < combien; k++) {
    const r = vivre(ici, ici.aCompter + 1, plus);
    partis.push(...r.partis);
    arrets += r.arrets;
    ici = r.tenue;
  }
  return { tenue: ici, partis, arrets };
};

describe("les gens qu'on emploie (V4-296)", () => {
  it("mal payée trois saisons, une personne part ou vole, et l'on sait pourquoi", () => {
    const r = passer(equipe(6, { wages: "low" }), 3);
    expect(r.tenue).toBeNull();
    expect(r.partis).toHaveLength(6);
    expect(new Set(r.partis.map((p) => p.cause))).toEqual(new Set(["low_wages"]));
    // Sur beaucoup de gens, il y en a qui volent et qui ne volent pas.
    const beaucoup = Array.from({ length: 60 }, (_, k) => passer(equipe(1, { wages: "low" }, { seed: k }), 3, { graine: k }).partis[0]!.voleCp > 0);
    expect(new Set(beaucoup)).toEqual(new Set([true, false]));
  });

  it("bien payée et ménagée, l'équipe s'attache ; au gage d'usage, elle tient", () => {
    const bien = passer(equipe(6, { wages: "high", conditions: "kind" }), 8).tenue!;
    expect(bien.employes!.every((e) => e.loyaute > 60)).toBe(true);
    const usage = Array.from({ length: 40 }, (_, graine) => passer(equipe(6), 8, { graine }).tenue?.employes?.length ?? 0);
    expect(usage.reduce((n, x) => n + x, 0) / 40).toBeGreaterThan(4);
  });

  it("sans argent pour les gages, on part plus vite encore ; personne ne travaille à crédit", () => {
    const ruine = { ...equipe(4), duCp: 500_000 };
    const r = passer(ruine, 2, { bourseCp: 0 });
    expect(r.tenue).toBeNull();
    expect(r.partis.every((p) => p.cause === "unpaid")).toBe(true);
  });

  it("on réclame avant de partir ; à plusieurs, le travail s'arrête ; accorder calme", () => {
    const r = passer(equipe(6, { conditions: "hard" }), 3);
    const t = r.tenue!;
    expect(t.employes!.some((e) => e.demande === "conditions")).toBe(true);
    expect(r.arrets).toBeGreaterThan(0);
    const calme = accorder(t)!;
    expect(calme.fonction.decisions.conditions).toBe("usual");
    expect(calme.employes!.every((e) => e.demande === undefined)).toBe(true);
    expect(accorder(calme)).toBeNull();
  });

  it("le talent monte auprès de quelqu'un de meilleur, et le compte s'en ressent", () => {
    const t = embaucher(equipe(1, { wages: "high" }, { talent: "low" }), { nom: "Maîtresse", seed: 9, talent: "high" }, { saison: 0, places: 6 }) as FonctionTenue;
    const r = passer(t, 4, { graine: 3 });
    expect(r.tenue!.employes!.find((e) => e.nom === "Main 0")!.talent).toBe("fair");
    expect([talentDe([{ talent: "low" }]), talentDe([{ talent: "low" }, { talent: "high" }]), talentDe([])]).toEqual(["low", "fair", "fair"]);
    const seul = passer(equipe(1, { wages: "high" }), 16, { graine: 3 });
    expect(seul.tenue?.employes?.[0]?.talent ?? "fair").toBe("fair");
  });

  it("sa vie l'atteint : morte, partie ou en prison, elle ne vient plus ; la place qui manque aussi", () => {
    const suivie = (depart: object) => new Map([["mira", { depart: { sante: "well", absente: null, ...depart } } as unknown as VieSuivie]]);
    const t = equipe(1, {}, { id: "mira" });
    for (const [depart, cause] of [[{ sante: "dead" }, "death"], [{ absente: "left" }, "gone"], [{ absente: "prison" }, "prison"]] as const) expect(vivre(t, 2, { vies: suivie(depart) }).partis[0]!.cause).toBe(cause);
    expect(vivre(equipe(2), 2, { places: 0 }).partis.map((p) => p.cause)).toEqual(["no_room", "no_room"]);
  });

  it("un patron PNJ perd et gagne des bras par les mêmes règles", () => {
    const du = (decisions: Record<string, string>, graine = 7) => equipeDUnPnj(patron(decisions), { saison: 4_800, places: 6, ville, page, graine, nom: (g) => `n${g}` });
    expect(du({})).toEqual(du({}));
    const partis = (d: Record<string, string>) => Array.from({ length: 30 }, (_, g) => du(d, g).partis.length).reduce((n, x) => n + x, 0);
    // Mal payer fait tourner les bras ; bien payer les garde. Et la saison d'après, d'autres viennent.
    expect(partis({ wages: "low" })).toBeGreaterThan(3 * partis({ wages: "high" }));
    const t = du({ wages: "low" }).tenue;
    expect(t.employes!.some((e) => e.depuis > 4_792)).toBe(true);
    // Le même état, tenu par le personnage, vit la même saison.
    const suite = { saison: 4_801, ville, page, graine: 7, bourseCp: 1e9, places: 6, vies: new Map(), amities: new Map() };
    expect(vivreUneEquipe(t, suite)).toEqual(vivreUneEquipe(structuredClone(t), suite));
  });

  it("qui vient : pas un enfant, pas qui n'est pas libre, pas qui a déjà mieux, sauf par amitié ou pour de bons gages", () => {
    const de = (travail: string, statut: string | null = null) => ({ ...conditionDe({ seed: 1, archetype: "artisan" }, page), travail, statut }) as ReturnType<typeof conditionDe>;
    const r = (p: object) => refusDEmploi({ condition: de("precarious"), adulte: true, amitie: null, gages: "usual", ...p });
    expect(r({})).toBeNull();
    expect([r({ adulte: false }), r({ condition: de("none", "enslaved") }), r({ amitie: -50 }), r({ condition: de("steady") })]).toEqual(["enfant", "pas_libre", "hostile", "en_place"]);
    expect([r({ condition: de("steady"), amitie: 40 }), r({ condition: de("steady"), gages: "high" })]).toEqual([null, null]);
  });

  it("une échoppe à soi, ni louée ni ailleurs, donne six places", () => {
    const f = biensEnVente({ ...ville, landlord: "houses" }, "cite", ["craftsmen"]).find((b) => b.objet === "shop")!.fonction;
    const t: FonctionTenue = { fonction: f, depuis: 0, aCompter: 1, duCp: 0, coffreCp: 0 };
    expect([placesPourTravailler([t], "cite"), placesPourTravailler([t], "loin"), placesPourTravailler([louer(t, { nom: "O", seed: 1 })], "cite")]).toEqual([6, 0, 0]);
  });
  it("l'embauche s'arrête aux places ; renvoyer inquiète les autres ; tout se garde", () => {
    const t = equipe(PLACES_PAR_ATELIER);
    expect(embaucher(t, { nom: "x", seed: 1, talent: "fair" }, { saison: 0, places: 6 })).toBe("place");
    const r = renvoyer(t, t.employes![0]!);
    expect(r.fonction.gens).toBe(5);
    expect(r.employes![0]!.loyaute).toBe(45);
    expect(zFonctionTenue.safeParse(r).success).toBe(true);
    const talents = (g: string) => Array.from({ length: 500 }, (_, k) => candidat(k * 7919, g).talent).filter((x) => x === "high").length;
    expect(talents("high")).toBeGreaterThan(2 * talents("low"));
  });
});

describe("ce que dit le personnage à ses gens", () => {
  it.each([
    ["J'embauche quelqu'un pour mon échoppe.", "embaucher"], ["J'embauche Mira à la saison.", "embaucher"], ["Je renvoie Mira.", "renvoyer"], ["J'augmente les gages de mes gens.", "augmenter"], ["Je baisse les gages de mes gens.", "baisser"],
    ["Je ménage mes gens.", "menager"], ["Je presse mes gens.", "presser"], ["J'accorde ce que demandent mes gens.", "accorder"],
    ["J'engage Mira pour la journée.", null], ["Je m'embauche à l'atelier.", null], ["Je bois une bière.", null], ["Le patron renvoie Mira.", null],
  ] as const)("%s", (texte, attendu) => expect(paroleDEmploi(texte)).toBe(attendu));
  it("la personne nommée, et les crans", () => {
    const t = equipe(2);
    expect(employeNomme("Je renvoie Main 1.", t.employes!)!.nom).toBe("Main 1");
    expect(employeNomme("Je renvoie Mainard.", t.employes!)).toBeNull();
    expect(reglerLEquipe(t, "augmenter")!.fonction.decisions.wages).toBe("high");
    expect(reglerLEquipe(reglerLEquipe(t, "augmenter")!, "augmenter")).toBeNull();
    expect(reglerLEquipe(t, "presser")!.fonction.decisions.conditions).toBe("hard");
  });
});
