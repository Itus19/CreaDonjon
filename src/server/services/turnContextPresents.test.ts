import { describe, expect, it } from "vitest";
import type { Viewer } from "@/src/core/visibility/types";
import type { BlockRow } from "@/src/server/repos/blocks";
import { quiSontLesPresents } from "./turnContext";

const bloc = (block_type: string, label: string, ordre: number, data: unknown, visibility_level = "public"): BlockRow =>
  ({ id: label, entity_id: "pnj", block_type, display: { label }, display_order: ordre, data, visibility_level, visibility_scope_id: null, created_by: "autre", version: 1 }) as unknown as BlockRow;
const texte = (label: string, ordre: number, v: string) =>
  bloc("text", label, ordre, { __v: 1, segments: [{ id: label, blockType: "paragraph", visibility: { level: "public", scopeId: null }, content: [{ t: "text", v }], align: "left" }] });
const lecteur = { kind: "user", userId: "u", worldRole: null, campaignRoles: { c: "player" }, controlledEntityIds: [], scopeIds: [] } as unknown as Viewer;

/** V4-31 — le contexte d'un tour porte les traits, pas le paragraphe. */
describe("quiSontLesPresents", () => {
  const apparence = texte("Apparence", 0, "Une femme rousse se tient derrière le comptoir.");
  const description = texte("Description", 1000, "Aubergiste du Fanal.");
  const traits = (niveau = "public") => bloc("infobox", "Traits physiques", 5000, { __v: 1, entries: [{ label: "Cheveux", value: "roux" }, { label: "Yeux", value: "gris" }] }, niveau);

  it("donne les traits et qui est la personne, sans le portrait", () => {
    const { traits: t, descriptions } = quiSontLesPresents([apparence, description, traits()], lecteur);
    expect(t.get("pnj")).toBe("cheveux roux, yeux gris");
    expect(descriptions.get("pnj")).toBe("Aubergiste du Fanal.");
  });

  it("une page d'avant les traits garde son portrait ; un encadré réservé au MJ ne part pas", () => {
    for (const blocs of [[apparence], [apparence, traits("gm")]]) {
      const { traits: t, descriptions } = quiSontLesPresents(blocs, lecteur);
      expect(t.size).toBe(0);
      expect(descriptions.get("pnj")).toContain("Une femme rousse");
    }
  });
});
