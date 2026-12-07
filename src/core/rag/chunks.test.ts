import { describe, expect, it } from "vitest";
import { genericPlayerViewer } from "../visibility";
import type { Viewer } from "../visibility";
import { keepVisibleChunks, ragContextPart, visibiliteCommune, wikiChunks, CHUNK_MAX_CHARS } from "./chunks";

type Vis = { level: "public" | "players" | "gm" | "campaign" | "user" | "private"; scopeId: string | null };
const pub: Vis = { level: "public", scopeId: null };
const gm: Vis = { level: "gm", scopeId: null };

function seg(id: string, text: string, visibility: { level: "public" | "players" | "gm" | "campaign" | "user" | "private"; scopeId: string | null } = pub, extra: Record<string, unknown> = {}) {
  return { id, blockType: "paragraph", visibility, content: [{ t: "text", v: text }], align: "left", ...extra };
}

function textBlock(id: string, segments: unknown[], visibility: Vis = pub) {
  return { id, blockType: "text", data: { __v: 1, segments, dropCap: false }, visibility };
}

const entity = { id: "e1", name: "L'Ancre Rouillée" };

describe("wikiChunks", () => {
  it("ne donne rien pour une fiche sans bloc texte", () => {
    expect(wikiChunks(entity, [])).toEqual([]);
  });

  it("regroupe les paragraphes voisins de même visibilité, et sépare dès qu'elle change", () => {
    const chunks = wikiChunks(entity, [
      textBlock("b1", [seg("s1", "Le tavernier est jovial."), seg("s2", "Il sert du rhum."), seg("s3", "Il espionne pour la Main.", gm), seg("s4", "La salle sent le sel.")]),
    ]);
    expect(chunks.map((c) => [c.sourceKind, c.sourceId, c.visibility.level, c.content])).toEqual([
      ["narrative_segment", "b1", "public", "L'Ancre Rouillée — Le tavernier est jovial.\nIl sert du rhum."],
      ["narrative_segment", "b1", "gm", "L'Ancre Rouillée — Il espionne pour la Main."],
      ["narrative_segment", "b1", "public", "L'Ancre Rouillée — La salle sent le sel."],
    ]);
  });

  it("n'indexe jamais un paragraphe dissimulé (ADR 0122) : il coupe le groupe", () => {
    const chunks = wikiChunks(entity, [
      textBlock("b1", [seg("s1", "Un homme maigre."), seg("s2", "Tatouage de la Main.", pub, { concealed: { dc: 15 } }), seg("s3", "Il boite.")]),
    ]);
    expect(chunks.map((c) => c.content)).toEqual(["L'Ancre Rouillée — Un homme maigre.", "L'Ancre Rouillée — Il boite."]);
    expect(chunks.some((c) => c.content.includes("Tatouage"))).toBe(false);
  });

  it("lit les mentions par leur libellé, ignore traits et images, et les blocs qui ne sont pas du texte", () => {
    const chunks = wikiChunks(entity, [
      textBlock("b1", [
        { id: "s1", blockType: "paragraph", visibility: pub, align: "left", content: [{ t: "text", v: "Ami de " }, { t: "ref", kind: "entity", id: "e2", label: "Mabelle" }, { t: "image", blockId: "img" }] },
        { id: "s2", blockType: "divider", visibility: pub, align: "left", content: [] },
      ]),
      { id: "b2", blockType: "infobox", data: { __v: 1 }, visibility: pub },
      textBlock("b3", [{ broken: true }]),
    ]);
    expect(chunks.map((c) => c.content)).toEqual(["L'Ancre Rouillée — Ami de Mabelle"]);
  });

  it("coupe un groupe trop long, sans jamais couper un paragraphe", () => {
    const long = "x".repeat(Math.floor(CHUNK_MAX_CHARS * 0.6));
    const chunks = wikiChunks(entity, [textBlock("b1", [seg("s1", long), seg("s2", long), seg("s3", long)])]);
    expect(chunks).toHaveLength(3);
  });
});

describe("visibiliteCommune", () => {
  const players = { level: "players" as const, scopeId: null };
  const campA = { level: "campaign" as const, scopeId: "A" };
  const campB = { level: "campaign" as const, scopeId: "B" };
  const userU = { level: "user" as const, scopeId: "U" };
  const priv = { level: "private" as const, scopeId: null };
  it.each([
    [pub, gm, gm],
    [gm, pub, gm],
    [players, gm, gm],
    [gm, players, gm],
    [players, campA, campA],
    [campA, players, campA],
    [players, userU, userU],
    [campA, campA, campA],
    [gm, gm, gm],
    [gm, campA, null],
    [campA, gm, null],
    [gm, userU, null],
    [campA, campB, null],
    [campA, userU, null],
    [priv, pub, null],
    [pub, priv, null],
  ])("bloc %j, paragraphe %j → %j", (bloc, para, attendu) => {
    expect(visibiliteCommune(bloc, para)).toEqual(attendu);
  });

  it("un paragraphe public d'un bloc MJ devient un chunk MJ", () => {
    const chunks = wikiChunks(entity, [textBlock("b1", [seg("s1", "Le vrai nom du tavernier.")], gm)]);
    expect(chunks.map((c) => c.visibility)).toEqual([gm]);
  });

  it("écarte un paragraphe dont la visibilité ne se combine pas avec celle du bloc", () => {
    const chunks = wikiChunks(entity, [textBlock("b1", [seg("s1", "Pour la campagne A.", { level: "campaign", scopeId: "A" })], gm)]);
    expect(chunks).toEqual([]);
  });
});

describe("keepVisibleChunks", () => {
  const owner: Viewer = { kind: "user", userId: "u1", worldRole: "owner", campaignRoles: {} };
  const player = genericPlayerViewer("c1");
  const blocks = new Map([
    ["b1", { entityId: "e1", visibility: pub }],
    ["bgm", { entityId: "e1", visibility: gm }],
  ]);
  const candidates = [
    { id: "k1", sourceKind: "narrative_segment" as const, sourceId: "b1", content: "public", visibility: pub },
    { id: "k2", sourceKind: "narrative_segment" as const, sourceId: "b1", content: "secret du paragraphe", visibility: gm },
    { id: "k3", sourceKind: "narrative_segment" as const, sourceId: "bgm", content: "paragraphe public d'un bloc MJ", visibility: pub },
    { id: "k4", sourceKind: "narrative_segment" as const, sourceId: "disparu", content: "bloc supprimé", visibility: pub },
    { id: "k5", sourceKind: "entity_summary" as const, sourceId: "e2", content: "source qui n'est plus produite", visibility: pub },
  ];

  it("ne rend à un joueur ni un paragraphe MJ, ni un paragraphe d'un bloc MJ, ni un bloc disparu", () => {
    const kept = keepVisibleChunks(candidates, player, { campaignId: "c1" }, blocks, null);
    expect(kept.map((k) => k.id)).toEqual(["k1"]);
  });

  it("rend tout ce qui existe encore au MJ", () => {
    const kept = keepVisibleChunks(candidates, owner, {}, blocks, null);
    expect(kept.map((k) => k.id)).toEqual(["k1", "k2", "k3"]);
  });

  it("borne aux fiches connues quand on les donne (le brouillard du solo)", () => {
    expect(keepVisibleChunks(candidates, player, { campaignId: "c1" }, blocks, new Set(["e1"])).map((k) => k.id)).toEqual(["k1"]);
    expect(keepVisibleChunks(candidates, player, { campaignId: "c1" }, blocks, new Set(["e9"]))).toEqual([]);
  });

  it("rend l'identifiant de la fiche de chaque chunk", () => {
    const kept = keepVisibleChunks(candidates, player, { campaignId: "c1" }, blocks, null);
    expect(kept.map((k) => k.entityId)).toEqual(["e1"]);
  });
});

describe("ragContextPart", () => {
  it("rend null sans résultat", () => {
    expect(ragContextPart([], 1000)).toBeNull();
  });

  it("encadre les passages comme de la donnée", () => {
    const part = ragContextPart(["A — un", "B — deux"], 1000);
    expect(part).toContain('<donnee source="wiki-pertinent">');
    expect(part).toContain("- A — un\n- B — deux");
    expect(part).toContain("</donnee>");
  });

  it("s'arrête avant de dépasser le budget, dans l'ordre de pertinence", () => {
    const part = ragContextPart(["a".repeat(40), "b".repeat(40), "c".repeat(40)], 90);
    expect(part).toContain("a".repeat(40));
    expect(part).toContain("b".repeat(40));
    expect(part).not.toContain("c".repeat(40));
  });

  it("rend null si même le premier passage dépasse le budget", () => {
    expect(ragContextPart(["a".repeat(200)], 50)).toBeNull();
  });
});
