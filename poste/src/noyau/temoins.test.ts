import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { questionAuTemoin, releverTemoins, temoinAbsent } from "./temoins";

const releve = (...sqls: string[]) =>
  releverTemoins(sqls.map((sql, i) => ({ nom: `${i}`, sql })), 10).map((t) => (t.colonne ? `${t.table}.${t.colonne}` : t.table));

describe("les témoins de la base (V4-5)", () => {
  it("relève les tables et les colonnes créées, dans l'ordre", () => {
    expect(
      releve("create table if not exists public.a (id uuid);", "alter table only b\n  add column if not exists c int,\n  add column d text;"),
    ).toEqual(["a", "b.c", "b.d"]);
  });

  it("oublie ce qui a été retiré depuis, et ce qui vit hors du schéma public", () => {
    expect(releve("create table a (id int); alter table a add column x int; create table app_private.k (id int);", "drop table if exists a;")).toEqual([]);
    expect(releve("alter table a add column x int;", "alter table public.a drop column if exists x;")).toEqual([]);
  });

  it("ne lit ni les commentaires ni le corps d'une fonction", () => {
    expect(releve("-- create table a (id int);\ncreate function f() returns void as $$ create table b (id int); $$ language sql;")).toEqual([]);
  });

  it("ne garde que les plus récents", () => {
    expect(releverTemoins([{ nom: "2", sql: "create table b (i int);" }, { nom: "1", sql: "create table a (i int);" }], 1)).toMatchObject([{ table: "b" }]);
  });

  it("les témoins du vrai dépôt existent dans les types générés de la base", () => {
    const dossier = "supabase/migrations";
    const temoins = releverTemoins(readdirSync(dossier).filter((f) => f.endsWith(".sql")).map((nom) => ({ nom, sql: readFileSync(`${dossier}/${nom}`, "utf8") })), 8);
    expect(temoins).toHaveLength(8);
    const types = readFileSync("src/types/database.ts", "utf8");
    for (const t of temoins) {
      const table = types.split(new RegExp(`\\n {6}${t.table}: \\{\\n {8}Row: \\{`))[1]?.split("Insert:")[0];
      expect(table, t.table).toBeDefined();
      if (t.colonne) expect(table, `${t.table}.${t.colonne}`).toContain(` ${t.colonne}:`);
    }
  });

  it("distingue une table inconnue d'un accès refusé", () => {
    expect(temoinAbsent(404, { code: "PGRST205" })).toBe(true);
    expect(temoinAbsent(400, { code: "42703" })).toBe(true);
    expect(temoinAbsent(401, { code: "42501" })).toBe(false);
    expect(temoinAbsent(200, [])).toBe(false);
    expect(temoinAbsent(502, "<html>")).toBe(false);
  });

  it("ne demande aucune ligne", () => {
    expect(questionAuTemoin({ table: "a", colonne: "x", migration: "" })).toBe("/rest/v1/a?select=x&limit=0");
  });
});
