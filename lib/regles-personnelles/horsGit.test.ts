import { execFileSync } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// V4-53 : le contenu des livres de l'auteur (règles hors SRD) n'entre jamais
// dans Git (specs/ruleset-personnel.md §3.4), et rien ne purge le ruleset
// personnel qui le reçoit.

const ROOT = process.cwd();

function git(args: string[]): string | null {
  try {
    return execFileSync("git", args, { cwd: ROOT, encoding: "utf-8", stdio: ["ignore", "pipe", "ignore"] });
  } catch (error) {
    // Pas de dépôt Git (archive) : la vérification du dépôt n'a pas d'objet, le .gitignore reste vérifié.
    console.warn("git indisponible, vérification de l'historique sautée", error instanceof Error ? error.message : error);
    return null;
  }
}

describe("contenu personnel hors de Git", () => {
  it(".gitignore exclut data/personnel/", () => {
    const lignes = readFileSync(join(ROOT, ".gitignore"), "utf-8").split(/\r?\n/).map((l) => l.trim());
    expect(lignes).toContain("data/personnel/");
  });

  it("aucun fichier de data/personnel/ n'est suivi, ni ne l'a jamais été", () => {
    const suivis = git(["ls-files", "--", "data/personnel"]);
    if (suivis !== null) expect(suivis.trim()).toBe("");
    const historique = git(["log", "--all", "--format=%h", "--", "data/personnel"]);
    if (historique !== null) expect(historique.trim()).toBe("");
  });
});

describe("rien ne purge le ruleset personnel", () => {
  it("l'import du SRD ne purge que le ruleset officiel", () => {
    const fichiers = readdirSync(join(ROOT, "supabase/migrations")).filter((f) => f.endsWith(".sql")).sort();
    const definitions = fichiers.filter((f) => readFileSync(join(ROOT, "supabase/migrations", f), "utf-8").includes("function app.import_upsert_ruleset"));
    const derniere = readFileSync(join(ROOT, "supabase/migrations", definitions[definitions.length - 1]), "utf-8");
    // Le seul identifiant que reçoit la purge vient de cette fonction, qui ne rend qu'un ruleset officiel.
    expect(derniere).toMatch(/where is_official_base and base_system = p_base_system/);
    const ingest = readFileSync(join(ROOT, "scripts/ingest-srd.ts"), "utf-8");
    expect(ingest).toMatch(/const \{ data: rulesetId, error: rulesetError \} = await supabase\.rpc\("import_upsert_ruleset"/);
    expect(ingest).toMatch(/rpc\("import_prune_stale_entries", \{\s*p_ruleset_id: rulesetId,/);
  });

  it("le script d'import personnel ne purge rien", () => {
    const script = readFileSync(join(ROOT, "scripts/importer-regles-personnelles.ts"), "utf-8");
    expect(script).not.toContain("import_prune_stale_entries");
    expect(script).not.toMatch(/from\("ruleset_entries"\)\s*\.delete/);
  });
});
