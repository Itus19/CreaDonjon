import { describe, expect, it } from "vitest";
import { nomDuNiveau, piecesDuNiveau, SALLES_FR } from "@/src/i18n/donjonsFr";
import type { Ecart } from "../../../rules/donjonsEtat";
import { piegeSrd } from "../../../rules/piegesSrd";
import { zRoomsBlockData } from "../../../schemas/blocks/rooms";
import { SPACE_TEMPLATES } from "../../spaceTemplates";
import type { AbstractWorld } from "../../world";
import { grandMonde } from "../grandMondeEssai";
import { blocDesPieces, contenuDuLieu, lieuxDuResume } from "../pagesDesLieux";
import { GENRES_DE_LIEU, type LieuDAventure } from "../lieuxAventure";
import { simulateHistory } from "../simulate";
import { BATISSEURS, BATISSEURS_DEF, batisseursDuGenre, CHUTES, chuteDuFait } from "./batisseurs";
import { avecLesEcarts, niveauDe, ROLES_DE_SALLE, SALLES_MAX, SALLES_MIN, type Niveau } from "./niveau";
import { niveauxDeLHistoire, profondeurDe } from "./profondeur";

/** V4-356 (`specs/histoire-du-monde.md` §32.2, §32.3) — les niveaux et les salles, tirés à l'entrée. */

const base = grandMonde();
const monde: AbstractWorld = { ...base, cultures: [{ id: "c-1", name: "Skips", species: { key: "dwarf" } } as AbstractWorld["cultures"][number]], sites: base.sites.map((s) => ({ ...s, cultureId: "c-1" })) };
const resume = simulateHistory(monde, { years: 500 }).summary!;
const vrais = lieuxDuResume(resume);
/** Le petit monde d'essai n'a presque que des lazarets : chaque genre reçoit aussi six lieux, avec le fait qui le ferait naître. */
const FAIT: Record<LieuDAventure["genre"], string> = { camp: "uprising", village: "famine", lazaret: "epidemic", forteresse: "war", temple: "schism", tombeau: "state_fall", ville_morte: "ruin", mine: "economic_era", antre: "power_end" };
const lieux: LieuDAventure[] = [
  ...vrais,
  ...GENRES_DE_LIEU.flatMap((genre) => vrais.slice(0, 6).map((l, k): LieuDAventure => ({ ...l, genre, id: `${l.id}:${genre}`, factId: `${FAIT[genre]}:${l.year}:${l.anchorSiteId}${genre === "antre" ? `:${["dragon", "undead_lord", "guardian"][k % 3]}` : ""}` }))),
];
const profond: AbstractWorld = { ...monde, profondeur: "profonds", lieuxProfonds: "nombreux" };
const sources = { world: profond, resume };
const tous = lieux.flatMap((lieu) => Array.from({ length: profondeurDe(lieu, profond, resume) }, (_, k) => ({ lieu, n: niveauDe(lieu, k + 1, sources)! })));
const deProfond = tous.filter((x) => x.n.liens.length > 0);

/** Les salles qu'on atteint depuis l'entrée, par les passages qui conviennent. */
function atteintes(n: Niveau, passe: (acces: string) => boolean): Set<number> {
  const vues = new Set([0]);
  for (const k of vues) for (const l of n.liens) if (passe(l.acces) && l.salles.includes(k)) vues.add(l.salles[0] === k ? l.salles[1] : l.salles[0]);
  return vues;
}

describe("la profondeur d'un lieu", () => {
  it("au réglage « plats », et sans réglage, un lieu est exactement celui d'aujourd'hui", () => {
    for (const world of [monde, { ...monde, profondeur: "plats", lieuxProfonds: "nombreux" } as AbstractWorld]) {
      for (const lieu of lieux) {
        expect(profondeurDe(lieu, world, resume)).toBe(1);
        const n = niveauDe(lieu, 1, { world, resume })!;
        const attendu = blocDesPieces(contenuDuLieu(lieu, world, resume));
        expect(piecesDuNiveau(n)).toEqual(attendu.rooms);
        expect([n.liens, n.descentes, n.fond]).toEqual([[], [], true]);
        expect(niveauDe(lieu, 2, { world, resume })).toBeNull();
      }
    }
  });
  it("suit la table des genres, et le réglage la plafonne", () => {
    const bornes: Record<LieuDAventure["genre"], [number, number]> = { camp: [1, 1], village: [1, 1], lazaret: [1, 2], forteresse: [1, 3], temple: [1, 3], tombeau: [2, 4], ville_morte: [2, 4], mine: [2, 6], antre: [2, 5] };
    for (const lieu of lieux) {
      const p = niveauxDeLHistoire(lieu, resume);
      expect(p, lieu.id).toBeGreaterThanOrEqual(bornes[lieu.genre][0]);
      expect(p, lieu.id).toBeLessThanOrEqual(bornes[lieu.genre][1]);
      expect(profondeurDe(lieu, profond, resume)).toBe(p);
      expect(profondeurDe(lieu, { ...profond, profondeur: "ordinaires" }, resume)).toBe(Math.min(3, p));
    }
    expect(new Set(lieux.map((l) => niveauxDeLHistoire(l, resume))).size).toBeGreaterThanOrEqual(3);
  });
  it("un lieu sur quatre, un sur deux ou tous prennent leur profondeur ; les rares le restent quand il y en a plus", () => {
    const pris = (lieuxProfonds: AbstractWorld["lieuxProfonds"]) => new Set(Array.from({ length: 2_000 }, (_, k) => ({ ...lieux[0]!, genre: "tombeau" as const, id: `lieu:${k}` })).filter((l) => profondeurDe(l, { ...profond, lieuxProfonds }, resume) > 1).map((l) => l.id));
    const [rares, ordinaires, nombreux] = [pris("rares"), pris("ordinaires"), pris("nombreux")];
    expect(rares.size / 2_000).toBeCloseTo(0.25, 1);
    expect(ordinaires.size / 2_000).toBeCloseTo(0.5, 1);
    expect(nombreux.size).toBe(2_000);
    expect([...rares].every((id) => ordinaires.has(id))).toBe(true);
  });
});

describe("un niveau", () => {
  it("le banc voit assez de niveaux pour juger", () => {
    expect(deProfond.length).toBeGreaterThan(30);
    expect(new Set(deProfond.map((x) => x.lieu.genre)).size).toBeGreaterThanOrEqual(6);
  });
  it("deux entrées donnent le même graphe et les mêmes salles", () => {
    for (const { lieu, n } of tous) expect(niveauDe(lieu, n.rang, sources)).toEqual(n);
  });
  it("de cinq à neuf salles, toutes atteignables sans trouver de passage caché", () => {
    for (const { n } of deProfond) {
      expect(n.salles.length).toBeGreaterThanOrEqual(SALLES_MIN);
      expect(n.salles.length).toBeLessThanOrEqual(SALLES_MAX);
      expect(atteintes(n, (a) => a !== "hidden").size).toBe(n.salles.length);
    }
  });
  it("une boucle dès six salles, une seconde descente dès sept, aucune au fond ; on ne descend jamais dès l'entrée", () => {
    for (const { n } of deProfond) {
      const s = n.salles.length;
      expect(n.liens.length).toBe(s - 1 + (s >= 6 ? 1 : 0));
      expect(new Set(n.liens.map((l) => l.salles.join())).size).toBe(n.liens.length);
      expect(n.descentes.length).toBe(n.fond ? 0 : s >= 7 ? 2 : 1);
      expect(n.descentes.every((d) => d.salle !== 0)).toBe(true);
      const prise = n.salles.findIndex((x) => x.role === "reward");
      expect(n.liens.some((l) => l.salles[0] === 0 && l.salles[1] === prise)).toBe(false);
    }
  });
  it("cinq rôles, un de chaque : le seuil à l'entrée, le sommet devant ce qu'on gagne", () => {
    for (const { n } of deProfond) {
      expect(ROLES_DE_SALLE.map((r) => n.salles.filter((s) => s.role === r).length)).toEqual([1, 1, 1, 1, 1]);
      expect(n.salles[0]!.role).toBe("threshold");
      const [sommet, prise] = [n.salles.findIndex((s) => s.role === "summit"), n.salles.findIndex((s) => s.role === "reward")];
      expect(n.liens.some((l) => l.salles.includes(sommet) && l.salles.includes(prise))).toBe(true);
      if (!n.fond) expect(n.descentes[0]!.salle).toBe(prise);
    }
  });
  it("le premier niveau garde les pièces, leur identifiant et leur piège", () => {
    for (const { lieu, n } of deProfond.filter((x) => x.n.rang === 1)) {
      const c = contenuDuLieu(lieu, profond, resume);
      const ici = piecesDuNiveau(n);
      for (const p of blocDesPieces(c).rooms) expect(ici.find((r) => r.id === p.id)).toMatchObject({ name: p.name, kind: p.kind });
      expect(n.salles.flatMap((s) => (s.piege ? [[s.piege, s.piece?.name]] : []))).toEqual(c.piege ? [[c.piege.cle, c.piege.piece]] : []);
      expect(ici[0]!.name).toBe(c.pieces[0]!.name);
    }
  });
  it("changer le réglage ne déplace rien : mêmes salles, mêmes identifiants, même graphe", () => {
    for (const { lieu, n } of deProfond) {
      const moins = niveauDe(lieu, n.rang, { world: { ...profond, profondeur: "ordinaires" }, resume });
      if (!moins) continue;
      expect(moins.salles.map((s) => s.id)).toEqual(n.salles.map((s) => s.id));
      expect(moins.liens).toEqual(n.liens);
    }
  });
});

describe("les salles", () => {
  it("vingt bâtisseurs, chacun avec un plan connu et autant de noms que de fois qu'il sert", () => {
    expect(new Set(BATISSEURS).size).toBe(20);
    for (const b of BATISSEURS) {
      expect(SPACE_TEMPLATES.some((t) => t.key === BATISSEURS_DEF[b].plan), b).toBe(true);
      expect(new Set(SALLES_FR[b].noms).size, b).toBe(BATISSEURS_DEF[b].max);
      expect(new Set(SALLES_FR[b].vues).size, b).toBe(BATISSEURS_DEF[b].max);
    }
    // Un niveau tire au plus huit salles : le lieu le moins riche en a de quoi.
    for (const g of GENRES_DE_LIEU) expect(batisseursDuGenre(g, false).reduce((s, b) => s + BATISSEURS_DEF[b].max, 0) >= SALLES_MAX - 1 || ["camp", "village"].includes(g), g).toBe(true);
  });
  it("chaque niveau est un bloc « Pièces » valide, sans deux noms pareils", () => {
    for (const { lieu, n } of tous) {
      const rooms = piecesDuNiveau(n);
      expect(zRoomsBlockData.safeParse({ __v: 1, rooms }).success, lieu.id).toBe(true);
      expect(new Set(rooms.map((r) => r.name)).size, `${lieu.id} ${rooms.map((r) => r.name).join(", ")}`).toBe(rooms.length);
      expect(rooms.every((r) => /[.!]$/.test(r.description))).toBe(true);
    }
  });
  it("dans un niveau, aucune phrase tirée ne se répète", () => {
    for (const { n } of deProfond) {
      const rooms = piecesDuNiveau(n).filter((_, k) => !n.salles[k]!.piece);
      // Les mots gravés et les morts se retrouvent d'une salle à l'autre : c'est le même peuple.
      const vues = rooms.map((r) => r.description.split(". ")[0]!);
      expect(new Set(vues).size, vues.join(" | ")).toBe(vues.length);
    }
  });
  it("chaque piège est une fiche du SRD ; un seul par niveau, dans le revers dès le deuxième", () => {
    for (const { n } of tous) {
      const pieges = n.salles.filter((s) => s.piege);
      expect(pieges.length).toBeLessThanOrEqual(1);
      for (const s of pieges) expect(piegeSrd(s.piege!)).toBeTruthy();
      if (n.rang > 1) expect(pieges.every((s) => s.role === "setback")).toBe(true);
    }
  });
  it("le fond, un seul par lieu profond, tout en bas", () => {
    for (const { n } of deProfond) expect(n.salles.filter((s) => s.batisseur === "sanctum").length).toBe(n.fond && n.rang > 1 ? 1 : 0);
  });
  it("disent qui a bâti, pourquoi c'est tombé et qui s'y est installé", () => {
    const salles = deProfond.flatMap((x) => x.n.salles);
    expect(salles.some((s) => s.chute)).toBe(true);
    expect(salles.some((s) => s.signe)).toBe(true);
    expect(salles.some((s) => s.motif && s.grave)).toBe(true);
    expect(salles.filter((s) => s.batisseur === "crypt").every((s) => s.morts !== null)).toBe(true);
    // Des nains ont bâti : on se courbe.
    expect(deProfond.every((x) => x.n.portes === "low")).toBe(true);
    expect(piecesDuNiveau(deProfond[0]!.n)[0]!.description).toContain("il faut se courber");
  });
  it("ce que la salle cache ne passe pas dans les pièces : ni piège, ni passage, ni rôle", () => {
    for (const { n } of deProfond) expect(JSON.stringify(piecesDuNiveau(n))).not.toMatch(/piege|hidden|guarded|setback|summit|collapsing-roof|hidden-pit/);
  });
  it("chaque chute vient d'un fait du monde", () => {
    expect(CHUTES).toContain(chuteDuFait("ruin", null));
    expect([chuteDuFait("epidemic", null), chuteDuFait("war_end", null), chuteDuFait("economic_era", null), chuteDuFait("schism", null)]).toEqual(["epidemic", "siege", "closure", "schism"]);
  });
});

describe("ce qu'on y a changé", () => {
  const { lieu, n } = deProfond.find((x) => x.n.salles.length >= 7 && !x.n.fond && x.n.liens.some((l) => l.acces === "hidden"))!;
  const id = (k: number) => n.salles[k]!.id;
  const ferme = n.liens.find((l) => l.acces === "closed")!;
  const cache = n.liens.find((l) => l.acces === "hidden")!;
  const ecarts: Ecart[] = [
    { kind: "door", link: [id(ferme.salles[0]), id(ferme.salles[1])], how: "forced", day: 3 },
    { kind: "passage", link: [id(cache.salles[1]), id(cache.salles[0])], day: 3 },
    { kind: "stair", room: id(n.descentes[1]!.salle), day: 3 },
    { kind: "emptied", room: id(1), day: 3 },
    { kind: "occupant", room: id(2), how: "killed", day: 3 },
    { kind: "puzzle", room: id(1), day: 4 },
    { kind: "trap", room: id(1), how: "disarmed", day: 4 },
    { kind: "left", room: id(0), id: "sac-1", label: "Une corde", qty: 2, day: 4 },
  ];

  it("se repose sur un niveau retiré, sans toucher à celui d'origine", () => {
    const retire = niveauDe(lieu, n.rang, sources)!;
    const apres = avecLesEcarts(retire, ecarts);
    expect(apres.liens.every((l) => l.acces === "open")).toBe(true);
    expect(apres.descentes.map((d) => d.acces)).toEqual(["open", "open"]);
    expect(apres.salles[1]!.etat).toEqual({ videe: true, enigmeResolue: true, piege: "disarmed" });
    expect(apres.salles[2]!.etat).toEqual({ occupant: "killed" });
    expect(piecesDuNiveau(apres)[0]!.description).toContain("On y a laissé : Une corde (2).");
    expect(retire).toEqual(n);
    expect(avecLesEcarts(niveauDe(lieu, n.rang, sources)!, ecarts)).toEqual(apres);
  });
  it("un écart sur une salle qui n'y est pas ne compte pas", () => {
    expect(avecLesEcarts(n, [{ kind: "emptied", room: "n9-s9", day: 1 }, { kind: "door", link: ["n9-s1", "n9-s2"], how: "opened", day: 1 }])).toEqual(n);
  });
  it("un niveau a un nom", () => {
    expect([nomDuNiveau(1), nomDuNiveau(3), nomDuNiveau(9)]).toEqual(["Le premier niveau", "Le troisième niveau", "Le 9e niveau"]);
  });
});
