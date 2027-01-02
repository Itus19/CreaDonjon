import { describe, expect, it } from "vitest";
import { ecart, empreinteDeFiche, rulesetsCopiables, type RulesetACopier } from "./copieDesRegles";

const r = (id: string, p: Partial<RulesetACopier> = {}): RulesetACopier => ({ id, parent_ruleset_id: "srd", copied_from_ruleset_id: null, is_official_base: false, created_by: "moi", ...p });
const SRD = r("srd", { parent_ruleset_id: null, is_official_base: true, created_by: null });
const ids = (l: readonly RulesetACopier[]) => l.map((x) => x.id);

describe("rulesetsCopiables (V5-73)", () => {
  it("les siens seulement : ni une base officielle, ni la variante d'une autre personne lue par un monde partagé", () => {
    expect(ids(rulesetsCopiables([SRD, r("a"), r("autre", { created_by: "toi" })], "moi").copies)).toEqual(["a"]);
  });
  it("le parent et la source d'une copie passent devant", () => {
    const { copies } = rulesetsCopiables([r("copie", { copied_from_ruleset_id: "source" }), r("source", { parent_ruleset_id: "base" }), r("base"), SRD], "moi");
    expect(ids(copies)).toEqual(["base", "source", "copie"]);
  });
  it("s'appuyer sur les règles d'une autre personne, ou sur un parent illisible, écarte la variante", () => {
    const { copies, ecartes } = rulesetsCopiables([SRD, r("autre", { created_by: "toi" }), r("a", { parent_ruleset_id: "autre" }), r("b", { parent_ruleset_id: "cache" })], "moi");
    expect(copies).toEqual([]);
    expect(ids(ecartes)).toEqual(["a", "b"]);
  });
  it("une boucle de parenté ne bloque pas", () => {
    expect(ids(rulesetsCopiables([r("a", { parent_ruleset_id: "b" }), r("b", { parent_ruleset_id: "a" })], "moi").ecartes)).toEqual(["a", "b"]);
  });
  it("une variante sans parent se copie", () => {
    expect(ids(rulesetsCopiables([r("seule", { parent_ruleset_id: null })], "moi").copies)).toEqual(["seule"]);
  });
});

describe("ecart et empreinte (V5-73)", () => {
  it("prend le neuf et le changé, retire le disparu, laisse le reste", () => {
    expect(ecart({ a: "1", b: "1", c: "1" }, { a: "1", b: "2", d: "1" })).toEqual({ prendre: ["b", "d"], retirer: ["c"] });
  });
  it("une clé du nom d'une propriété d'objet reste une clé", () => {
    expect(ecart({}, { constructor: "1" }).prendre).toEqual(["constructor"]);
  });
  it("l'empreinte ne dépend pas de l'ordre des blocs, et change avec un bloc recréé", () => {
    const f = { updated_at: "t" };
    const [x, y] = [{ id: "x", updated_at: "1" }, { id: "y", updated_at: "1" }];
    expect(empreinteDeFiche(f, [x, y])).toBe(empreinteDeFiche(f, [y, x]));
    expect(empreinteDeFiche(f, [x])).not.toBe(empreinteDeFiche(f, [{ ...x, id: "z" }]));
  });
});
