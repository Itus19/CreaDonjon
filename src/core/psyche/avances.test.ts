import { describe, expect, it } from "vitest";
import { estAdulteDIntimite } from "../worldgen/intimeEnVille";
import { admetPlusieurs, avanceDUnPnj, AVANCES, dernierRefus, etapeDemandee, ETAPES_DE_LA_NUIT, GESTES_DE_LA_COUR, INTIME_VIDE, intimeQuiTient, noter, repondreALAvance, repondreEnsemble, zIntimeEnScene, type Avance, type Demandee } from "./avances";
import { lireLIntime } from "./gestesIntimes";

const EPRISE: Omit<Demandee, "geste"> = {
  adultes: true, penchants: { sexual: "any", romantic: "any" }, memeGenre: false, style: null, uni: false, ensemble: false, usages: { couple: "one", modesty: "reserved" },
  amitie: 60, attirance: 60, pudeur: 0, engagement: 0, temoins: false, refuse: null, ralentis: [],
};
const TOUS = AVANCES.filter((g): g is Exclude<Avance, "matin"> => g !== "matin");
const dire = (geste: Demandee["geste"], plus: Partial<Demandee> = {}) => {
  const r = repondreALAvance({ ...EPRISE, ...plus, geste });
  return r && `${r.issue}:${r.motif}`;
};

describe("la réponse à une avance (V4-388)", () => {
  it("jamais avec une personne mineure, ou d'âge inconnu, dans un sens comme dans l'autre", () => {
    for (const age of [null, undefined, 9, 17]) {
      const adultes = estAdulteDIntimite(age, 18);
      for (const g of TOUS) expect(dire(g, { adultes })).toBeNull();
      expect(avanceDUnPnj({ ...EPRISE, adultes }, [])).toBeNull();
    }
    // Un elfe de trente ans dont l'espèce est adulte à cent.
    expect(dire("regard", { adultes: estAdulteDIntimite(30, 100) })).toBeNull();
  });

  it("qui aime accueille chaque geste, et la même situation donne toujours la même réponse", () => {
    for (const g of TOUS) for (let i = 0; i < 5; i++) expect(dire(g)).toBe("welcome:free");
  });

  it("chaque geste demande plus que le précédent : d'abord non, puis pas encore, puis oui", () => {
    const issues = [0, 12, 25, 40].map((x) => dire("baiser", { attirance: x, amitie: x }));
    expect(issues).toEqual(["refuses:not_enough", "tempers:not_yet", "welcome:free", "welcome:free"]);
    expect(dire("regard", { attirance: 0, amitie: 0 })).toBe("welcome:free");
    for (const x of [0, 10, 20, 30]) {
      const accueillis = (["regard", "cour", "contact", "baiser", "nuit"] as const).map((g) => dire(g, { attirance: x, amitie: x }) === "welcome:free");
      expect(accueillis, String(x)).toEqual([...accueillis].sort((a, b) => Number(b) - Number(a)));
    }
  });

  it("l'orientation, l'union et le style décident avant le sentiment", () => {
    expect(dire("baiser", { penchants: { sexual: "same", romantic: "same" } })).toBe("refuses:not_attracted");
    // Un genre inconnu ne se juge pas.
    expect(dire("baiser", { penchants: { sexual: "same", romantic: "same" }, memeGenre: null })).toBe("welcome:free");
    expect(dire("nuit", { penchants: { sexual: "none", romantic: "any" } })).toBe("refuses:not_attracted");
    expect(dire("declaration", { penchants: { sexual: "any", romantic: "none" } })).toBe("refuses:not_attracted");
    expect(dire("baiser", { uni: true })).toBe("refuses:taken");
    expect(dire("regard", { uni: true })).toBe("welcome:free");
    expect(dire("baiser", { uni: true, style: "open" })).toBe("welcome:free");
    expect(dire("baiser", { uni: true, usages: { couple: "free", modesty: "open" } })).toBe("welcome:free");
    expect(dire("baiser", { uni: true, usages: null })).toBe("refuses:taken");
    expect(dire("declaration", { style: "solitary" })).toBe("refuses:solitary");
  });

  it("devant des gens, une personne pudique remet le baiser ; la nuit se remet toujours", () => {
    expect(dire("baiser", { temoins: true })).toBe("welcome:free");
    expect(dire("baiser", { temoins: true, pudeur: -60 })).toBe("tempers:not_here");
    expect(dire("contact", { temoins: true, usages: { couple: "one", modesty: "strict" } })).toBe("tempers:not_here");
    expect(dire("nuit", { temoins: true })).toBe("tempers:not_here");
    for (const e of ETAPES_DE_LA_NUIT) expect(dire(e, { temoins: true })).toBe("tempers:not_here");
  });

  it("une étape se ralentit une fois, ou se détourne, sans conséquence", () => {
    expect(dire("devetir", { pudeur: -60 })).toBe("tempers:slows");
    expect(dire("devetir", { pudeur: -60, ralentis: ["devetir"] })).toBe("welcome:free");
    expect(dire("actes", { amitie: 30, engagement: -10 })).toBe("tempers:offers_else");
    expect(dire("actes", { amitie: 30, engagement: -10, ralentis: ["actes"] })).toBe("welcome:free");
  });

  it("insister après un refus offense ; un regard plus léger que le refus reste permis", () => {
    for (const g of ["baiser", "nuit", "contact", "caresses"] as const) expect(dire(g, { refuse: "baiser" })).toBe("offended:insists");
    expect(dire("regard", { refuse: "baiser" })).toBe("welcome:free");
    expect(dire("regard", { refuse: "regard" })).toBe("offended:insists");
    expect(dire("regard", { amitie: -50 })).toBe("offended:hostile");
  });

  it("à plusieurs, la réponse la plus réservée l'emporte, et chacun doit l'admettre", () => {
    expect(repondreEnsemble([{ id: "a", issue: "welcome", motif: "free" }, { id: "b", issue: "refuses", motif: "taken" }])).toMatchObject({ id: "b", issue: "refuses" });
    expect(admetPlusieurs({ style: null, usages: null })).toBe(false);
    expect(admetPlusieurs({ style: "monogamous", usages: { couple: "free", modesty: "open" } })).toBe(false);
    expect(admetPlusieurs({ style: "polyamorous", usages: null })).toBe(true);
  });

  it("un PNJ ne propose que ce qu'il accepterait, et une fois chaque geste", () => {
    for (const attirance of [0, 10, 20, 30, 45, 80]) {
      const osees: Avance[] = [];
      for (let g = avanceDUnPnj({ ...EPRISE, attirance }, osees); g !== null; g = avanceDUnPnj({ ...EPRISE, attirance }, osees)) {
        expect(osees).not.toContain(g);
        expect(GESTES_DE_LA_COUR).toContain(g);
        expect(dire(g, { attirance })).toBe("welcome:free");
        osees.push(g);
      }
    }
    expect(avanceDUnPnj({ ...EPRISE, attirance: 0 }, [])).toBeNull();
    expect(avanceDUnPnj({ ...EPRISE, refuse: "regard" }, [])).toBeNull();
  });
});

describe("ce que la scène garde", () => {
  const ici = { lieu: "l", heure: 50, presents: ["a"] };
  it("« je continue » suit les étapes dans l'ordre, et s'arrête à la dernière", () => {
    expect(etapeDemandee("continuer", null)).toBe("approche");
    expect(etapeDemandee("continuer", "caresses")).toBe("actes");
    expect(etapeDemandee("continuer", "apres")).toBeNull();
    expect(etapeDemandee("contact", null)).toBe("caresses");
    expect(etapeDemandee("contact", "jouissance")).toBe("apres");
    expect(etapeDemandee("cour", null)).toBeNull();
  });

  it("une nuit tombe quand on part, quand l'autre part, ou le lendemain ; les refus tiennent la journée", () => {
    const e = zIntimeEnScene.parse({ cours: { avec: ["a"], lieu: "l", heure: 48, etape: null }, propose: { par: "a", geste: "baiser", lieu: "l", heure: 50 }, refus: noter([], "a", "baiser", 2) });
    expect(intimeQuiTient(e, ici)).toMatchObject({ cours: { avec: ["a"] }, propose: { par: "a" }, refus: [{ geste: "baiser" }] });
    expect(intimeQuiTient(e, { ...ici, lieu: "m" })).toEqual({ ...INTIME_VIDE, refus: e.refus });
    expect(intimeQuiTient(e, { ...ici, presents: [] }).cours).toBeUndefined();
    expect(intimeQuiTient(e, { ...ici, heure: 74 })).toEqual(INTIME_VIDE);
    expect(dernierRefus(noter(e.refus, "a", "cour", 2), "a")).toBe("cour");
    expect(dernierRefus(e.refus, "b")).toBeNull();
  });
});

describe("lire l'intime dans la phrase", () => {
  const presents = [{ id: "m", noms: ["Mira"] }];
  const deux = [...presents, { id: "b", noms: ["Bran"] }];
  const lu = (phrase: string, qui = presents, precedentes: string[] = []) => {
    const r = lireLIntime({ phrase, presents: qui, precedentes });
    return r && `${r.mot}:${r.cibles.join("+")}`;
  };
  it.each([
    ["Je l'embrasse.", "baiser:m"],
    ["J'embrasse Mira.", "baiser:m"],
    ["Je lui prends la main, puis je l'embrasse.", "baiser:m"],
    ["Je lui fais la cour.", "cour:m"],
    ["Je lui dis que je l'aime.", "declaration:m"],
    ["« Je t'aime », lui dis-je.", "declaration:m"],
    ["« Puis-je vous embrasser ? »", "baiser:m"],
    ["Je lui demande si je peux l'embrasser.", "baiser:m"],
    ["Veux-tu passer la nuit avec moi ?", "nuit:m"],
    ["Je l'invite dans ma chambre.", "invitation:m"],
    ["« Viens dans ma chambre. »", "invitation:m"],
    ["Je passe la nuit avec elle.", "nuit:m"],
    ["Je caresse sa joue.", "contact:m"],
    ["Je continue.", "continuer:"],
    ["Je me déshabille.", "devetir:"],
  ])("%s", (phrase, attendu) => expect(lu(phrase)).toBe(attendu));

  it.each(["Je caresse le chat.", "J'embrasse la bague.", "Je n'embrasse pas Mira.", "Si je l'embrasse, on verra.", "Il l'embrasse.", "Je t'aime bien.", "Je lui demande le chemin.", "Je passe la nuit à l'auberge.", "Je me couche.", "Je bois un verre."])("ne lit rien de sûr : %s", (phrase) =>
    expect(lu(phrase)?.replace(/^\w+:$/, "") || null).toBeNull());

  it("à deux présents, le nom ou la phrase d'avant décide ; nommer les deux n'a de sens que pour une invitation", () => {
    expect(lu("Je l'embrasse.", deux)).toBe("baiser:");
    expect(lu("Je l'embrasse.", deux, ["Je m'assieds près de Bran."])).toBe("baiser:b");
    expect(lu("Je passe la nuit avec Mira et Bran.", deux)).toBe("nuit:m+b");
    expect(lu("J'embrasse Mira et Bran.", deux)).toBe("baiser:m");
  });

  it("un accessoire de la liste se reconnaît", () => {
    expect(lireLIntime({ phrase: "Je la caresse avec une plume.", presents, precedentes: [] })?.accessoire?.objet).toBe("une plume");
    expect(lireLIntime({ phrase: "Je la caresse avec une épée.", presents, precedentes: [] })?.accessoire).toBeNull();
  });
});
