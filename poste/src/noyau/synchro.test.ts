import { describe, expect, it, vi } from "vitest";
import { echanger } from "./synchro";

const origines = { table: "http://t", machine: "http://m" };
const repond = (...suites: [number, unknown][]) => vi.fn<(adresse: string, options: RequestInit) => Promise<Response>>(async () => { const [status, corps] = suites.shift()!; return new Response(JSON.stringify(corps), { status }); });

describe("l'échange mené par l'app (V5-5)", () => {
  it("suit les pas d'une adresse à l'autre, jusqu'au dernier", async () => {
    const chercher = repond([200, { fini: false, cote: "table", etape: "comparer", jeton: "a" }], [200, { fini: false, cote: "machine", etape: "pas", jeton: "b" }], [200, { fini: true, echanges: [{ sens: "monter", issue: "descendue" }] }]);
    expect(await echanger({ chercher, origines, calmeMs: 5 })).toEqual({ raison: "fait", iciAChange: false, resume: "monter descendue 1" });
    expect(chercher.mock.calls.map(([adresse, o]) => [adresse, JSON.parse(String(o.body))])).toEqual([
      ["http://m/api/poste/synchro", { etape: "debut", calmeMs: 5 }],
      ["http://t/api/poste/synchro", { etape: "comparer", calmeMs: 5, jeton: "a" }],
      ["http://m/api/poste/synchro", { etape: "pas", calmeMs: 5, jeton: "b" }],
    ]);
  });
  it("sans session d'un côté, s'arrête sans rien dire de faux", async () => {
    expect(await echanger({ chercher: repond([401, {}]), origines, calmeMs: 5 })).toMatchObject({ raison: "pas-connecte", iciAChange: false });
  });
  it("une partie descendue ou divergente fait relire l'accueil", async () => {
    for (const e of [{ sens: "descendre", issue: "descendue" }, { sens: "monter", issue: "divergentes" }]) expect((await echanger({ chercher: repond([200, { fini: true, echanges: [e] }]), origines, calmeMs: 5 })).iciAChange).toBe(true);
  });
  it("un échec se dit, sans boucler", async () => expect(await echanger({ chercher: repond([500, {}]), origines, calmeMs: 5 })).toMatchObject({ raison: "interrompu", resume: "machine, debut : 500" }));
});
