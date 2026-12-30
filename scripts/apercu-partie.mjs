// V4-262 — Empaquette le banc de partie (scripts/apercu-partie.ts) et le lance.
//
// Le banc appelle les vraies routes du jeu hors de Next : ce que Next fournit
// (réponse, langue, client de session) et le hasard sont remplacés à
// l'empaquetage par `scripts/partie/faux/`, jamais dans le code de l'app.
import { build } from "esbuild";
import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const racine = join(dirname(fileURLToPath(import.meta.url)), "..");
const faux = (nom) => join(racine, "scripts/partie/faux", nom);
const REMPLACES = {
  "next/server": faux("next.ts"),
  "next/cache": faux("next.ts"),
  "next/headers": faux("next.ts"),
  "next/navigation": faux("next.ts"),
  "next-intl/server": faux("next.ts"),
  "@/lib/supabase/server": faux("supabaseServeur.ts"),
  "node:crypto": faux("crypto.ts"),
};
/** Les modules dont on note les phrases rendues (`scripts/partie/provenance.ts`). */
const SUIVIS = /^src\/(core|server\/services)\//;

const remplacer = {
  name: "banc-de-partie",
  setup(b) {
    b.onResolve({ filter: /^(next(-intl)?\/|@\/lib\/supabase\/server$|node:crypto$)/ }, (a) => (REMPLACES[a.path] && !a.importer.includes("node_modules") ? { path: REMPLACES[a.path] } : undefined));
    b.onLoad({ filter: /\.ts$/ }, (a) => {
      const chemin = relative(racine, a.path);
      if (!SUIVIS.test(chemin)) return undefined;
      const source = readFileSync(a.path, "utf8");
      const fonctions = [...source.matchAll(/^(?:export )?(?:async )?function (\w+)/gm)].map((m) => m[1]);
      const cle = chemin.replace(/^src\//, "").replace(/\.ts$/, "");
      const suite = [...new Set(fonctions)].map((f) => `// @ts-ignore\n${f} = globalThis.__suivre?.(${f}, ${JSON.stringify(`${cle}#${f}`)}) ?? ${f};`).join("\n");
      return { contents: `${source}\n${suite}`, loader: "ts" };
    });
  },
};

const sortie = join(racine, "node_modules/.cache/apercu-partie.cjs");
await build({
  entryPoints: [join(racine, process.env.BANC_ENTREE ?? "scripts/apercu-partie.ts")],
  bundle: true,
  platform: "node",
  target: "node22",
  conditions: ["react-server"],
  alias: { "@": racine },
  plugins: [remplacer],
  logLevel: "error",
  logOverride: { "assign-to-constant": "silent" },
  external: ["sharp"],
  outfile: sortie,
});
const enfant = spawn(process.execPath, ["--max-old-space-size=6144", sortie, ...process.argv.slice(2)], { stdio: "inherit", cwd: racine });
enfant.on("exit", (code) => process.exit(code ?? 1));
