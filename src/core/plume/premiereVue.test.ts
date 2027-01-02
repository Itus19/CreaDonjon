import { describe, expect, it } from "vitest";
import { ARTICLES_DES_TRAITS } from "@/src/i18n/plume/premiereVueFr";
import { SeededRng } from "../dice/rng";
import { isFacetKey } from "../rules/facets";
import { direLaScene, type SceneADire } from "../rules/texteDeScene";
import { encadreDesTraits, lireLesTraits, repartitionDuPeuple, tirerLesTraits, VALEURS_DES_TRAITS, type TraitsPhysiques } from "../worldgen/traits";
import type { BlessureLaissee } from "./anatomie";
import { creatureVue, FACETTE_VU, sansCouleur, traitsMarquants, vueDuLieu, vuesADire, vuesDesCorps, type LieuVu, type VuDansLaPiece } from "./premiereVue";

const lus = (traits: TraitsPhysiques) => lireLesTraits(encadreDesTraits(traits).entries);
const quelquUn = (id: string, plus: Partial<VuDansLaPiece> = {}): VuDansLaPiece => ({
  id, nom: "Mabelle", connues: new Set(), portes: [], blesse: false, creature: null,
  traits: lus(tirerLesTraits({ id, texte: "", peuples: [{ repartition: repartitionDuPeuple(3, "nord"), part: 1 }] })),
  ...plus,
});
const calme: SceneADire = {
  graine: 42, tour: "t", moment: { day: 1, hour: 10, minute: 0 }, lumiere: "bright", lieu: "Le Fanal", piece: null, entre: false, ecoulees: 5, meteo: null,
  reperes: [], presences: null, mouvements: [], gestes: [], phrases: [], dejaDites: [],
};
/** Ce que le récit dit de ces gens, et la partie d'après. */
const voir = (vus: VuDansLaPiece[], plus: Partial<SceneADire> = {}, entre = false) => direLaScene({ ...calme, ...plus, entre, vues: vuesADire({ graine: 42, vus, entre, adresseId: null }) });
const apres = (v: VuDansLaPiece, dite: ReturnType<typeof direLaScene>): VuDansLaPiece => ({ ...v, connues: new Set([...v.connues, ...(dite?.decrits.find((d) => d.id === v.id)?.facettes ?? [])]) });

describe("une personne", () => {
  it("se décrit par des traits de sa page, le plus rare d'abord", () => {
    const traits = lus({ stature: "average", build: "average", eyes: "brown" });
    const marquants = traitsMarquants(traits, new SeededRng(1)).map((t) => t.cle);
    expect(marquants).not.toContain("stature");
    expect(marquants).not.toContain("build");
    for (let i = 0; i < 40; i++) {
      const v = quelquUn(`p${i}`);
      const dits = vuesADire({ graine: 42, vus: [v], entre: false, adresseId: null })[0]!.phrases[0]!.cases;
      const page = Object.values(v.traits.mots).join(" | ");
      for (const cas of [dits.trait, dits.autre]) for (const mot of cas!.replace(/^(?:une?|des?|de) /, "").replace(/^(?:cheveux|yeux) /, "").split(", ")) expect(page).toContain(mot);
      expect(voir([v])!.texte).toContain("Mabelle");
    }
  });

  it("vue dans le noir se décrit sans aucune couleur", () => {
    const couleur = /^(?:des yeux|un teint|une peau) |\b(?:roux|blonds?|bruns?|noirs?|gris|châtains|cuivre|verts?)\b/;
    let dites = 0;
    for (let i = 0; i < 60; i++) {
      for (const { cases } of vuesADire({ graine: 42, vus: [quelquUn(`n${i}`)], entre: false, adresseId: null, gris: true })[0]?.phrases ?? []) {
        dites++;
        for (const dit of [cases.trait, cases.autre]) expect(dit ?? "").not.toMatch(couleur);
      }
    }
    expect(dites).toBeGreaterThan(50);
    expect(sansCouleur("Cape rouge à capuche verte")).toBe("Cape à capuche");
    expect(sansCouleur("Noirceau, bottes de cuir")).toBe("Noirceau, bottes de cuir");
  });

  it("dont la page ne montre rien ne se décrit pas", () => {
    expect(vuesADire({ graine: 1, vus: [quelquUn("a", { traits: lireLesTraits([]) })], entre: true, adresseId: null })).toEqual([]);
  });

  it("ne se redécrit pas la deuxième fois : seulement ce qui a changé, une fois", () => {
    const v = quelquUn("a", { portes: ["cape"] });
    const revue = apres(v, voir([v]));
    expect(voir([revue])).toBeNull();
    const vues = vuesADire({ graine: 42, vus: [{ ...revue, portes: ["cape", "epee"] }], entre: true, adresseId: null });
    expect(vues[0]!.phrases).toMatchObject([{ symbole: "revoir.porte", objets: ["epee"] }]);
    const blessee = { ...revue, blesse: true };
    const dite = voir([blessee]);
    expect(dite!.texte).toContain("Mabelle");
    expect(voir([apres(blessee, dite)])).toBeNull();
    // Déjà blessée la première fois : ce n'est pas un changement.
    const d = quelquUn("b", { blesse: true });
    expect(voir([apres(d, voir([d]))])).toBeNull();
  });

  it("dix personnes au hasard, dix moules différents, dans plusieurs parties", () => {
    for (let partie = 0; partie < 8; partie++) {
      let dejaDites: string[] = [];
      const moules = Array.from({ length: 10 }, (_, i) => {
        const dite = voir([quelquUn(`${partie}-${i}`)], { tour: `t${i}`, dejaDites })!;
        dejaDites = [...dejaDites, ...dite.tournures];
        return dite.tournures.join();
      });
      expect(new Set(moules).size).toBe(10);
    }
  });

  it("deux en entrant, une ensuite, celle à qui l'on parle d'abord", () => {
    const vus = ["a", "b", "c"].map((id) => quelquUn(id));
    expect(vuesADire({ graine: 1, vus, entre: true, adresseId: null })).toHaveLength(2);
    expect(vuesADire({ graine: 1, vus, entre: false, adresseId: "c" }).map((v) => v.id)).toEqual(["c"]);
    // Regarder quelqu'un exprès : lui seul, même déjà vu, et personne d'autre à sa place.
    expect(vuesADire({ graine: 1, vus, entre: true, adresseId: "c", regardeId: "b" }).map((v) => v.id)).toEqual(["b"]);
    const dejaVue = vus.map((v) => (v.id === "b" ? { ...v, connues: new Set([FACETTE_VU]) } : v));
    expect(vuesADire({ graine: 1, vus: dejaVue, entre: false, adresseId: null, regardeId: "b" })[0]!.phrases[0]!.symbole).toBe("vue.personne");
    expect(vuesADire({ graine: 1, vus, entre: false, adresseId: null, regardeId: "esquisse" })).toEqual([]);
  });

  it("chaque article va à une valeur de la page", () => {
    for (const [trait, articles] of Object.entries(ARTICLES_DES_TRAITS))
      for (const cle of Object.keys(articles)) expect(VALEURS_DES_TRAITS[trait as "stature"]).toHaveProperty(cle);
  });
});

describe("une créature", () => {
  it("se dit par sa sorte, sa taille et ce que son corps laisse deviner", () => {
    const creature = creatureVue({ type: "dragon", gabarit: "huge", vitesse: "12 m, vol 24 m", ca: "armure naturelle" });
    expect(creature).toEqual({ genre: "dragon", gabarit: "huge", distinctions: ["vole", "cuirasse"] });
    const v = quelquUn("d", { nom: "la bête", traits: lireLesTraits([]), creature });
    const dite = voir([v])!;
    expect(dite.decrits).toEqual([{ id: "d", facettes: ["seen"] }]);
    expect(voir([apres(v, dite)])).toBeNull();
    expect(creatureVue({ type: "chaise", gabarit: null, vitesse: "", ca: undefined })).toBeNull();
  });
});

describe("un lieu", () => {
  const auberge: LieuVu = { id: "l", connues: new Set(), piece: null, sorte: { type: "inn", richesse: "reputee" }, surface: 120, saison: null };
  it("se décrit une fois, puis tait ses repères", () => {
    const arrivee = { ...calme, entre: true, reperes: ["le comptoir"] };
    const vue = vueDuLieu(auberge);
    const dite = direLaScene({ ...arrivee, lieuVu: vue })!;
    expect(vue.phrases.map((p) => p.symbole)).toEqual(["vue.lieu", "vue.grandeur"]);
    expect(dite.texte).toContain("comptoir");
    const revu = vueDuLieu({ ...auberge, connues: new Set(dite.decrits[0]!.facettes) });
    expect(revu).toMatchObject({ dejaVu: true, phrases: [], facettes: [] });
    expect(direLaScene({ ...arrivee, lieuVu: revu })!.texte).not.toContain("comptoir");
  });
  it("dehors, la saison qui a tourné se remarque une fois", () => {
    const place: LieuVu = { ...auberge, saison: "winter", connues: new Set(["seen", "seen:season_autumn"]) };
    expect(vueDuLieu(place)).toMatchObject({ phrases: [{ symbole: "revoir.saison" }], facettes: ["seen:season_winter"] });
    expect(vueDuLieu({ ...place, connues: new Set(["seen", "seen:season_winter"]) }).phrases).toEqual([]);
  });
  it("n'écrit que des facettes valides", () => {
    const salle = vueDuLieu({ ...auberge, piece: "L'arrière-salle, à l'étage", saison: "summer" });
    const v = quelquUn("a", { blesse: true, portes: ["pnj-1", "épée longue"] });
    for (const f of [...salle.facettes, ...vuesADire({ graine: 1, vus: [v], entre: true, adresseId: null })[0]!.facettes]) expect(isFacetKey(f), f).toBe(true);
  });
});

describe("un corps que l'on trouve (V4-390)", () => {
  const ici = { locationId: "lieu", room: null, jour: 4, enVille: false };
  const corps = (plus: Partial<BlessureLaissee> = {}): BlessureLaissee => ({ id: "e1", nom: "Bran", mort: true, type: "slashing", saigne: true, zone: "gorge", locationId: "lieu", room: null, jour: 4, ...plus });
  const trouver = (b: BlessureLaissee, cran: "modest" | "romantic" | "raw", connues: ReadonlySet<string> = new Set(), jour = 4) => {
    const vues = vuesDesCorps({ blessures: [b], ici: { ...ici, jour }, connues, cran });
    return { vues, textes: Array.from({ length: 40 }, (_, i) => direLaScene({ ...calme, tour: `t${i}`, entre: true, vues })?.texte ?? "") };
  };
  it("se décrit par ce qui l'a tué, à chaque cran", () => {
    for (const t of trouver(corps(), "raw").textes) expect(t).toMatch(/gorge tranchée/);
    for (const t of trouver(corps({ type: "bludgeoning", zone: "crane" }), "raw").textes) expect(t).toMatch(/crâne fracassé/);
    for (const t of trouver(corps(), "romantic").textes) expect(t).toMatch(/entaille à la gorge/);
    for (const t of trouver(corps(), "modest").textes) {
      expect(t).toMatch(/Bran/);
      expect(t).not.toMatch(/gorge|sang|entaille/);
    }
    // Un inconnu n'a pas de nom à dire, et son texte n'en laisse pas de trou.
    for (const t of trouver(corps({ nom: undefined }), "raw", new Set(), 12).textes) expect(t).not.toMatch(/Bran|[{}#]|undefined/);
  });
  it("une deuxième visite ne le raconte plus, et aucune facette n'est refusée", () => {
    const { vues } = trouver(corps(), "raw");
    const connues = new Set(vues.flatMap((v) => v.facettes));
    for (const f of connues) expect(isFacetKey(f)).toBe(true);
    expect(trouver(corps(), "raw", connues).vues).toEqual([]);
  });
  it("un blessé que l'on revoit porte la marque de ce qui l'a blessé", () => {
    const v = quelquUn("e2", { plaie: "l'épaule fendue jusqu'à l'os" });
    const premiere = voir([v], {}, true);
    const connu = apres(v, premiere);
    const vus = [premiere?.texte ?? "", ...Array.from({ length: 5 }, (_, i) => voir([{ ...connu, blesse: true }], { tour: `u${i}` }, true)?.texte ?? "")];
    expect(vus.join(" ")).toMatch(/l'épaule fendue jusqu'à l'os/);
  });
});
