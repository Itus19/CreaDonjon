import { describe, expect, it } from "vitest";
import { empreinteDesRegles, sqlDesRegles } from "./regles";

const COPIE = 'fiche\tdnd_srd_52\tbless\t{"name": "Bless"}\n';

describe("les règles officielles de la base de la machine (V5-71)", () => {
  it("ont la même empreinte sous Windows et sous Linux", () => {
    expect(empreinteDesRegles(COPIE.replace("\n", "\r\n"))).toBe(empreinteDesRegles(COPIE));
    expect(empreinteDesRegles(COPIE.replace("Bless", "Bane"))).not.toBe(empreinteDesRegles(COPIE));
  });

  it("se posent avec leur empreinte, et la copie se termine là où elle doit", () => {
    const sql = sqlDesRegles(COPIE);
    expect(sql).toContain(`copy livrees from stdin;\n${COPIE}\\.\n`);
    expect(sql).toContain(`values ('${empreinteDesRegles(COPIE)}')`);
  });
});
