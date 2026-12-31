import { describe, expect, it } from "vitest";
import { clesDeLEnigme, faitEnMots, indicesDuJet, reponseEnMots, rumeurDeLEnigme, vueDeLEnigme } from "@/src/i18n/enigmesFr";
import { piecesDuNiveau } from "@/src/i18n/donjonsFr";
import { essayer, estPret, estResolue, etatInitial, MECANISMES, zEtatDeMecanisme, type EtatDeMecanisme, type Mecanisme, type Solution } from "../../../rules/mecanismes";
import { piegeSrd } from "../../../rules/piegesSrd";
import srd from "../../../../../data/srd/srd-2014.json";
import type { HistorySummary } from "../../../schemas/blocks/historySummary";
import { MOTIFS } from "../../culture/peuple";
import type { AbstractWorld } from "../../world";
import { autresChemins, enigmeDuNiveau, OFFRANDE_DU_MOTIF, solutionDe, SORT_DE_TRADUCTION, SORTS_DE_PASSAGE, type Enigme } from "./enigmes";
import { lieux as base, profond, resume as brut } from "./essai";
import { niveauDe, type Niveau } from "./niveau";
import { profondeurDe } from "./profondeur";
import { alentourDe } from "./retour";
import { niveauVivant } from "./vie";

/** V4-358 (`specs/histoire-du-monde.md` §32.5) — les énigmes, tirées des faits du monde. */

/** Le petit monde vide ses lieux dès sa première année : ici, chacun s'est vidé tard, et sa ville a eu quatre maîtres. */
const lieux = base.map((l) => ({ ...l, year: 1150 }));
const resume: HistorySummary = {
  ...brut,
  towns: brut.towns.map((t, k): HistorySummary["towns"][number] => {
    const maitres = [1, 2, 3, 4].map((i): [number, string] => [700 + 110 * (i - 1) + (k % 20), `s-${((i + k) % 4) + 1}`]);
    return [t[0], 700, maitres, t[3], t[4], t[5], t[6], t[7], t[8]];
  }),
};
const plein: AbstractWorld = { ...profond, enigmes: "nombreuses" };
const nomDEtat = (id: string) => resume.states.find((s) => s[0] === id)?.[1] ?? null;
/** Plusieurs graines : plus de mille niveaux. */
const tires = Array.from({ length: 12 }, (_, g) => ({ ...plein, seed: plein.seed + g })).flatMap((world) =>
  lieux.flatMap((lieu) =>
    Array.from({ length: profondeurDe(lieu, world, resume) }, (_, k) => {
      const n = niveauDe(lieu, k + 1, { world, resume })!;
      return { world, lieu, n, e: enigmeDuNiveau(lieu, n, { world, resume }) };
    }),
  ),
).filter((x) => x.n.liens.length > 0);
const poses = tires.flatMap((x) => (x.e ? [{ ...x, e: x.e }] : []));

/** L'état qui répond exactement cette solution. */
function repondre(s: Solution): EtatDeMecanisme {
  switch (s.of) {
    case "key_lock": return { of: s.of, key: s.key };
    case "lever_order": return { of: s.of, pulled: s.order };
    case "weight_plate": return { of: s.of, weight: (s.min + s.max) / 2 };
    case "symbol_match": return { of: s.of, wheels: s.wheels };
    case "light_beam": return { of: s.of, lit: s.lit, mirror: s.mirror };
    case "water_level": return { of: s.of, open: ([[1], [2], [3], [1, 3], [2, 3], [1, 2, 3]] as const)[s.level - 1]!.slice() };
    case "password": return { of: s.of, word: s.name };
    case "offering": return { of: s.of, family: s.families[0]! };
  }
}

describe("où il y a une énigme", () => {
  it("aucune par défaut, ni dans un lieu d'un seul niveau", () => {
    for (const { lieu, n } of tires.slice(0, 60)) for (const enigmes of [undefined, "aucune"] as const) expect(enigmeDuNiveau(lieu, n, { world: { ...plein, enigmes }, resume })).toBeNull();
    const plat: AbstractWorld = { ...plein, profondeur: "plats" };
    for (const lieu of lieux.slice(0, 30)) expect(enigmeDuNiveau(lieu, niveauDe(lieu, 1, { world: plat, resume })!, { world: plat, resume })).toBeNull();
  });

  it("une par niveau à « nombreuses », une sur trois environ à « quelques »", () => {
    expect(tires.length).toBeGreaterThan(1000);
    expect(poses).toHaveLength(tires.length);
    const quelques = tires.filter(({ world, lieu, n }) => enigmeDuNiveau(lieu, n, { world: { ...world, enigmes: "quelques" }, resume }));
    expect(quelques.length / tires.length).toBeGreaterThan(0.25);
    expect(quelques.length / tires.length).toBeLessThan(0.42);
  });

  it("deux visites donnent la même", () => {
    for (const { world, lieu, n, e } of poses.slice(0, 50)) expect(enigmeDuNiveau(lieu, n, { world, resume })).toEqual(e);
  });

  it("elle est dans la salle de l'épreuve, et ouvre la porte fermée de ce qu'on gagne ; les clés sont devant cette porte", () => {
    for (const { n, e } of poses) {
      const salle = (id: string) => n.salles.find((s) => s.id === id)!;
      expect(salle(e.salle).role).toBe("trial");
      expect(e.porte.map((id) => salle(id).role)).toContain("reward");
      if (e.mecanisme === "key_lock") expect(["reward", "trial"]).not.toContain(salle(e.cles!).role);
      else expect(e.cles).toBeNull();
      if (e.piege) expect(piegeSrd(e.piege)).toBeTruthy();
    }
  });
});

describe("la solution sort d'un fait", () => {
  it("tous les mécanismes se tirent, et chaque énigme cite le fait qui la résout", () => {
    expect(new Set(poses.map((x) => x.e.mecanisme))).toEqual(new Set(MECANISMES));
    for (const { e } of poses) {
      expect(e.solution.of).toBe(e.mecanisme);
      expect(e.choix.of).toBe(e.mecanisme);
      const dit = faitEnMots(e.fait);
      expect(dit).not.toMatch(/undefined|null|NaN/);
      verifierLeFait(e, dit);
    }
  });

  it("la bonne réponse la résout ; ni l'état de départ, ni la réponse d'à côté", () => {
    for (const { e } of poses) {
      expect(estResolue(repondre(e.solution), e.solution)).toBe(true);
      expect(estPret(repondre(e.leurre), e.solution)).toBe(true);
      expect(estResolue(repondre(e.leurre), e.solution)).toBe(false);
      expect(estResolue(etatInitial(e.solution), e.solution)).toBe(false);
      expect(zEtatDeMecanisme.safeParse(repondre(e.solution)).success).toBe(true);
    }
  });

  it("qui l'a posée ne savait rien d'après la fin du lieu", () => {
    for (const { lieu, e } of poses) {
      const f = e.fait;
      const annees = "suite" in f ? f.suite.map((d) => d.annee) : "annee" in f ? [f.annee] : [];
      for (const a of annees) expect(a).toBeLessThanOrEqual(lieu.year);
    }
  });

  it("deux niveaux d'un même lieu ne posent pas la même question tant qu'il en reste une autre", () => {
    for (const lieu of lieux) {
      const siennes = Array.from({ length: profondeurDe(lieu, plein, resume) }, (_, k) => enigmeDuNiveau(lieu, niveauDe(lieu, k + 1, { world: plein, resume })!, { world: plein, resume })?.mecanisme);
      const possibles = MECANISMES.filter((m) => solutionDe(lieu, 1, m, { world: plein, resume })).length;
      expect(new Set(siennes).size).toBeGreaterThanOrEqual(Math.min(siennes.length, possibles));
    }
  });

  it("une eau à la bonne année est toujours possible, et une seule marque la porte", () => {
    for (const lieu of lieux) {
      const t = solutionDe(lieu, 1, "water_level", { world: plein, resume })!;
      if (t.choix.of !== "water_level" || t.solution.of !== "water_level" || t.fait.genre !== "year") throw new Error("eau");
      expect(t.choix.marks[t.solution.level - 1]).toBe(t.fait.annee);
      expect(new Set(t.choix.marks).size).toBe(6);
      expect([...t.choix.marks].sort((a, b) => a - b)).toEqual(t.choix.marks);
    }
  });

  it("chaque signe a sa famille d'offrande", () => {
    for (const m of MOTIFS) expect(OFFRANDE_DU_MOTIF[m]).toBeTruthy();
  });
});

function verifierLeFait(e: Enigme, dit: string): void {
  const s = e.solution;
  const f = e.fait;
  if (s.of === "lever_order" && "suite" in f) expect(s.order).toEqual([...f.suite].sort((a, b) => a.annee - b.annee).map((d) => d.id));
  else if (s.of === "key_lock" && f.genre === "last_master") expect(s.key).toBe(f.maitre.id);
  else if (s.of === "weight_plate" && f.genre === "count") expect(Math.round((s.min + s.max) / 20)).toBe(f.nombre);
  else if (s.of === "symbol_match" && f.genre === "motifs") expect(s.wheels).toEqual(f.motifs);
  else if (s.of === "light_beam" && f.genre === "feasts") expect([s.lit, s.mirror]).toEqual([f.fetes, f.motifs[0]]);
  else if (s.of === "water_level" && f.genre === "year") expect(dit).toContain(String(f.annee));
  else if (s.of === "password" && (f.genre === "figure" || f.genre === "old_name")) expect(dit).toContain(s.name);
  else if (s.of === "offering" && f.genre === "motifs") expect(new Set(s.families)).toEqual(new Set(f.motifs.map((m) => OFFRANDE_DU_MOTIF[m])));
  else throw new Error(`${s.of} ne sort pas de ${f.genre}`);
}

describe("une porte a toujours un autre chemin", () => {
  it("sur plus de mille niveaux, trois au moins, chacun avec son coût", () => {
    for (const { n, e } of poses) {
      const chemins = autresChemins(n, e);
      expect(chemins.map((c) => c.genre)).toEqual(expect.arrayContaining(["force", "pick", "magic"]));
      const detour = chemins.find((c) => c.genre === "detour");
      if (detour) expect(parVraiChemin(n, detour.par, e.porte)).toBe(true);
    }
    expect(poses.some(({ n, e }) => autresChemins(n, e).some((c) => c.genre === "detour"))).toBe(true);
  });

  it("qui vit là et pense connaît le passage, au prix de son besoin", () => {
    const { n, e } = poses[0]!;
    expect(autresChemins(n, e, [{ id: "n1-g0", besoin: "food" }, { id: "n1-g1", besoin: null }]).filter((c) => c.genre === "someone")).toEqual([{ genre: "someone", groupe: "n1-g0", besoin: "food" }]);
  });

  it("les sorts cités existent dans les règles", () => {
    const niveaux = new Map((srd.Spells as { index: string; level: number }[]).map((s) => [s.index, s.level]));
    for (const s of [...SORTS_DE_PASSAGE, SORT_DE_TRADUCTION]) expect([s.cle, niveaux.get(s.cle)]).toEqual([s.cle, s.niveau]);
  });
});

/** Le détour part de l'entrée, suit des passages, et n'emprunte pas la porte. */
function parVraiChemin(n: Niveau, par: readonly string[], porte: readonly string[]): boolean {
  const prise = n.salles.find((s) => s.role === "reward")!.id;
  const etapes = [...par, prise];
  const joints = new Set(n.liens.map((l) => l.salles.map((k) => n.salles[k]!.id).sort().join()));
  return etapes[0] === n.salles[0]!.id && etapes.slice(1).every((id, k) => joints.has([etapes[k]!, id].sort().join()) && [etapes[k]!, id].sort().join() !== [...porte].sort().join());
}

describe("ce qui s'en dit", () => {
  const vue = (x: (typeof poses)[number], lit: boolean, trouves: ("investigation" | "history")[] = []) =>
    vueDeLEnigme({ enigme: { ...x.e, chemins: autresChemins(x.n, x.e, [{ id: "g", besoin: "food" }]) }, etat: null, trouves, saitLire: () => lit, nomDEtat, rencontres: new Set(), cles: new Set() });
  const parMecanisme = MECANISMES.flatMap((m: Mecanisme) => poses.filter((x) => x.e.mecanisme === m).slice(0, 40));

  it("l'écran ne reçoit ni la réponse, ni le fait, ni le piège, ni un chemin qu'on n'a pas trouvé (règle 5)", () => {
    for (const x of parMecanisme) {
      const v = vue(x, true);
      expect(Object.keys(v).sort()).toEqual(["chemins", "choix", "dementi", "enonce", "etat", "forme", "indices", "mecanisme", "nom", "salle", "vue"]);
      const texte = JSON.stringify(v);
      expect(texte).not.toMatch(/undefined|NaN/);
      expect(texte).not.toContain(faitEnMots(x.e.fait));
      // Un mot de passe, un compte et une famille d'offrande ne sont nulle part.
      if (["password", "weight_plate", "offering", "lever_order"].includes(x.e.mecanisme)) expect(texte).not.toContain(reponseEnMots(x.e, x.e.solution, nomDEtat));
      if (x.e.solution.of === "password") expect(texte).not.toContain(x.e.solution.name);
      expect(v.chemins.join()).not.toMatch(/Demander/);
      if (autresChemins(x.n, x.e).some((c) => c.genre === "detour" && c.cache)) expect(v.chemins.join()).not.toMatch(/Faire le tour/);
    }
  });

  it("une inscription qu'on ne sait pas lire ne laisse que sa langue", () => {
    const x = poses.find((p) => p.e.langue !== null)!;
    expect(vue(x, false).enonce).toEqual({ lue: false, langue: x.e.langue });
    expect(vue(x, true).enonce).toMatchObject({ lue: true });
  });

  it("le second indice laisse deux réponses, dont la bonne ; le premier ne la donne pas", () => {
    for (const { e } of parMecanisme) {
      const [bonne, fausse] = [e.solution, e.leurre].map((s) => reponseEnMots(e, s, nomDEtat)) as [string, string];
      expect(bonne).not.toBe(fausse);
      for (const premier of ["investigation", "history"] as const) {
        const [un, deux] = indicesDuJet(e, [premier, "history"], nomDEtat);
        expect(un).not.toMatch(/undefined|NaN/);
        expect(un).not.toContain(bonne);
        expect(deux).toContain(bonne);
        expect(deux).toContain(fausse);
      }
    }
  });

  it("une légende dit la réponse d'à côté, et le lieu la dément", () => {
    const vieilles = poses.filter((x) => x.e.legende);
    expect(vieilles.length).toBeGreaterThan(0);
    for (const x of vieilles.slice(0, 60)) {
      const fausse = reponseEnMots(x.e, x.e.leurre, nomDEtat);
      expect(rumeurDeLEnigme(x.e, nomDEtat)).toContain(fausse);
      expect(vue(x, true).dementi).toMatchObject({ lue: true, dit: expect.stringContaining(fausse) });
    }
    expect(rumeurDeLEnigme(poses.find((x) => !x.e.legende)!.e, nomDEtat)).toBeNull();
  });
});

describe("dans le niveau tel qu'on le trouve", () => {
  const x = poses.find((p) => p.e.mecanisme === "key_lock" && p.e.piege !== null)!;
  const vivre = (ecarts: Parameters<typeof niveauVivant>[0]["ecarts"]) => niveauVivant({ lieu: x.lieu, rang: x.n.rang, world: x.world, resume, ecarts, jour: 10, niveaux: [3], alentour: alentourDe(x.lieu, resume, []) })!;

  it("la salle montre le mécanisme, une autre les clés, sans rien en dire de plus", () => {
    const v = vivre([]);
    expect(v.enigme).toMatchObject({ salle: x.e.salle, chemins: expect.any(Array) });
    const pieces = piecesDuNiveau(v.niveau, v);
    expect(pieces.find((p) => p.id === x.e.salle)!.description).toContain("Une seule serrure");
    expect(pieces.find((p) => p.id === x.e.cles)!.description).toContain("Des clés pendent");
    expect(clesDeLEnigme(x.e, nomDEtat).length).toBeGreaterThanOrEqual(3);
  });

  it("résolue, forcée, elle n'est plus là ; le piège ne part qu'une fois", () => {
    const juste = essayer({ etat: repondre(x.e.solution), solution: x.e.solution, salle: x.e.salle, porte: x.e.porte, piege: x.e.piege, jour: 9 });
    const faux = essayer({ etat: repondre(x.e.leurre), solution: x.e.solution, salle: x.e.salle, porte: x.e.porte, piege: x.e.piege, jour: 9 });
    if (juste.issue !== "solved" || faux.issue !== "trap") throw new Error("issue");
    const ouvert = vivre(juste.ecarts);
    expect(ouvert.enigme).toBeNull();
    expect(ouvert.niveau.liens.some((l) => l.acces === "closed")).toBe(false);
    expect(vivre([{ kind: "door", link: [...x.e.porte], how: "forced", day: 9 }]).enigme).toBeNull();
    expect(vivre(faux.ecarts).enigme).toMatchObject({ piege: null });
  });
});
