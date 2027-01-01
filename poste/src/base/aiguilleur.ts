import { Agent, createServer, request, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import type { Demande, Reponse } from "../noyau/comptes";
import { aiguiller } from "../noyau/baseLocale";

/**
 * V5-67 — l'aiguilleur : une seule adresse devant les services de la base,
 * celle que `supabase-js` attend. Il ne lit ni ne change ce qui passe, sauf
 * deux choses : une clé sans session vaut session (comme chez Supabase), et
 * la réponse « la base ne répond plus » appelle au secours.
 */
type Options = {
  readonly port: number;
  /** Le port de l'accès aux données, une fois la base debout : une demande faite pendant une panne attend son tour. */
  readonly donnees: () => Promise<number>;
  readonly auSecours: () => void;
  readonly fichiers: (req: IncomingMessage, res: ServerResponse, adresse: string) => Promise<void>;
  readonly comptes: (demande: Demande) => Promise<Reponse>;
};

/** PostgREST : 503 quand il n'a pas pu joindre la base ; la demande n'a alors rien fait. */
const BASE_MUETTE = 503;

/** Un corps de demande de compte : court, toujours. */
async function lireLeCorps(req: IncomingMessage): Promise<string> {
  const morceaux: Buffer[] = [];
  let taille = 0;
  for await (const morceau of req as AsyncIterable<Buffer>) {
    if ((taille += morceau.length) > 16_384) throw new Error("Demande trop longue.");
    morceaux.push(morceau);
  }
  return Buffer.concat(morceaux).toString("utf8");
}

export function ouvrirLAiguilleur({ port, donnees, comptes, fichiers, auSecours }: Options): Promise<Server> {
  const agent = new Agent({ keepAlive: true });
  const dire = (res: ServerResponse, code: number, message: string) => {
    if (res.headersSent) return res.destroy();
    res.writeHead(code, { "content-type": "application/json" });
    res.end(JSON.stringify({ message }));
  };

  async function traiter(req: IncomingMessage, res: ServerResponse): Promise<void> {
    const ou = aiguiller(req.url ?? "/", req.headers.host, req.headers.origin);
    if (ou.vers === "refus") {
      req.resume();
      return void dire(res, ou.code, ou.code === 403 ? "Adresse refusée." : "Ce service n'existe pas sur cet ordinateur.");
    }
    if (ou.vers === "fichiers") return fichiers(req, res, ou.chemin);
    if (ou.vers === "comptes") {
      const cle = req.headers["x-cle-des-comptes"];
      const { code, corps } = await comptes({ methode: req.method ?? "GET", chemin: ou.chemin, autorisation: req.headers.authorization, cleDesComptes: typeof cle === "string" ? cle : undefined, corps: await lireLeCorps(req) });
      res.writeHead(code, { "content-type": "application/json", "cache-control": "no-store" });
      return void res.end(corps === null ? undefined : JSON.stringify(corps));
    }
    const cle = req.headers.apikey;
    const headers = { ...req.headers, host: "127.0.0.1", ...(!req.headers.authorization && typeof cle === "string" ? { authorization: `Bearer ${cle}` } : {}) };
    const suite = request({ agent, host: "127.0.0.1", port: await donnees(), method: req.method, path: ou.chemin, headers }, (r) => {
      if (r.statusCode === BASE_MUETTE) auSecours();
      res.writeHead(r.statusCode ?? 502, r.headers);
      r.pipe(res);
      r.once("error", () => res.destroy());
    });
    suite.once("error", () => dire(res, 502, "La base de cet ordinateur ne répond pas."));
    // La personne a fermé la page : la demande s'arrête aussi.
    res.once("close", () => {
      if (!res.writableEnded) suite.destroy();
    });
    req.pipe(suite);
  }

  return new Promise((rendre, refuser) => {
    const serveur = createServer((req, res) => {
      traiter(req, res).catch(() => dire(res, 502, "La base de cet ordinateur ne répond pas."));
    });
    serveur.keepAliveTimeout = 65_000;
    serveur.once("close", () => agent.destroy());
    serveur.once("error", refuser);
    serveur.listen({ port, host: "127.0.0.1", exclusive: true }, () => rendre(serveur));
  });
}
