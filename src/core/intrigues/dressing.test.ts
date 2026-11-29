import { describe, expect, it } from "vitest";
import { buildDressingMessages, dressingToolSchema, properNouns, validateDressing, type DressingInput } from "./dressing";
import { INTRIGUE_TEMPLATES } from "./gabarits";

const template = INTRIGUE_TEMPLATES.find((t) => t.key === "vengeance_ancienne")!;
const input: DressingInput = {
  template,
  cityName: "Hornver",
  cast: template.roles.map((r, i) => ({ roleKey: r.key, name: ["Mabelle Corvin", "Garin Lestre", "Odile Fay", "Bran Dur", "Ysé Morn", "Tom Vey"][i]! })),
};
const cles = template.stages.flatMap((s) => s.clues.map((c) => c.key));
const indices = (label: string) => Object.fromEntries(cles.map((k) => [k, label]));

describe("validateDressing", () => {
  it("accepte un habillage qui ne cite que le casting et la ville", () => {
    const out = validateDressing({ name: "La rancune de Mabelle", summary: "À Hornver, Mabelle Corvin guette Garin depuis des années.", clues: indices("Une silhouette encapuchonnée près de chez Garin.") }, input);
    expect(out.ok).toBe(true);
  });

  it("refuse un nom de PNJ inventé", () => {
    const out = validateDressing({ name: "La rancune de Mabelle", summary: "Mabelle a engagé Ricard le Borgne pour suivre Garin.", clues: indices("Une trace.") }, input);
    expect(out.ok).toBe(false);
    if (!out.ok) expect(out.errors.join(" ")).toContain("Ricard");
  });

  it("refuse un indice oublié ou inconnu, et une réponse hors format", () => {
    const sansUn = { ...indices("Une trace."), [cles[0]!]: undefined };
    expect(validateDressing({ name: "x", summary: "y", clues: JSON.parse(JSON.stringify(sansUn)) }, input).ok).toBe(false);
    expect(validateDressing({ name: "x", summary: "y", clues: { ...indices("a"), inconnu: "b" } }, input).ok).toBe(false);
    expect(validateDressing("du texte", input).ok).toBe(false);
  });
});

describe("properNouns", () => {
  it("écarte le mot qui commence une phrase", () => {
    expect(properNouns("Une lettre. Mabelle la cache chez Garin.")).toEqual(["Garin"]);
  });
});

describe("les messages et l'outil", () => {
  it("encadrent les données et nomment chaque indice", () => {
    const { user } = buildDressingMessages(input, ["noms hors du casting : Ricard"]);
    expect(user).toContain('<donnee source="personnes">');
    expect(user).toContain("Mabelle Corvin");
    expect(user).toContain("refusée");
    const schema = dressingToolSchema(template) as { properties: { clues: { required: string[] } } };
    expect(schema.properties.clues.required).toEqual(cles);
  });
});
