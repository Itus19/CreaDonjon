/**
 * V4-244, V4-264 — la copie du générateur d'Azgaar ouverte dans un vrai
 * navigateur, avec les en-têtes de l'app : ce que partagent `verifier.ts` et
 * `carteDuBanc.ts`. Demande Playwright, installé à part sur la machine
 * (`npm i -g playwright`) : l'app n'en dépend pas.
 */
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import path from "node:path";
import { build } from "esbuild";
import { ENTETES_AZGAAR } from "../../lib/monde/azgaar";

const TYPES: Record<string, string> = { ".js": "text/javascript", ".css": "text/css", ".html": "text/html", ".txt": "text/plain" };

export type Page = { goto(url: string): Promise<unknown>; evaluate<R, A>(f: (a: A) => R, a: A): Promise<Awaited<R>>; on(e: "requestfinished" | "requestfailed", f: (r: { url(): string; failure(): { errorText: string } | null }) => void): void };
export type Navigateur = { newPage(): Promise<Page>; close(): Promise<void> };

/** Sert l'app minimale (`window.Monde` : `lib/monde/genererLaCarte.ts`) et ouvre le navigateur ; `fermer` rend les deux. */
export async function ouvrirLeGenerateur(): Promise<{ navigateur: Navigateur; origine: string; fermer: () => Promise<void> }> {
  const { chromium } = createRequire(import.meta.url)("playwright") as { chromium: { launch(): Promise<Navigateur> } };
  const { outputFiles } = await build({
    entryPoints: [path.join(process.cwd(), "lib/monde/genererLaCarte.ts")],
    bundle: true,
    write: false,
    format: "iife",
    globalName: "Monde",
    tsconfig: path.join(process.cwd(), "tsconfig.json"),
  });
  const serveur = createServer((demande, reponse) => {
    const { pathname } = new URL(demande.url ?? "/", "http://localhost");
    if (pathname === "/") {
      reponse.setHeader("content-type", "text/html");
      reponse.setHeader("set-cookie", "session=secret");
      return void reponse.end(`<title>app</title><script>${outputFiles[0]!.text.replaceAll("</script", "<\\/script")}</script>`);
    }
    void readFile(path.join(process.cwd(), "public", path.posix.normalize(pathname))).then(
      (contenu) => {
        for (const { key, value } of ENTETES_AZGAAR) reponse.setHeader(key, value);
        reponse.setHeader("content-type", TYPES[path.extname(pathname)] ?? "application/octet-stream");
        reponse.end(contenu);
      },
      () => {
        reponse.statusCode = 404;
        reponse.end();
      }
    );
  });
  await new Promise<void>((pret) => serveur.listen(0, pret));
  const adresse = serveur.address();
  const origine = `http://localhost:${typeof adresse === "object" && adresse ? adresse.port : 0}`;
  const navigateur = await chromium.launch();
  const fermer = async () => {
    await navigateur.close();
    serveur.close();
  };
  return { navigateur, origine, fermer };
}
