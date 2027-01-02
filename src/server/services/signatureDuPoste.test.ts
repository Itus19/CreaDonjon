import { createHmac } from "node:crypto";
import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/**
 * V4-4 (ADR 0187) — un poste n'a pas la clé du moteur : il demande la signature
 * au portail, qui ne signe que pour la personne qui administre le monde.
 */
const ouvrir = vi.hoisted(() => vi.fn(async () => "fenetre-1"));
const utilisateur = vi.hoisted(() => vi.fn());
const campagne = vi.hoisted(() => vi.fn());
const administre = vi.hoisted(() => vi.fn());
vi.mock("@/src/server/repos/engineChanges", () => ({ openRollWindowSigned: ouvrir }));
vi.mock("@/lib/supabase/porteur", () => ({ createClientDuPorteur: () => ({ auth: { getUser: utilisateur } }) }));
vi.mock("@/src/server/repos/campaigns", () => ({ getCampaignById: campagne }));
vi.mock("@/src/server/services/permissions", () => ({ isWorldAdmin: administre }));

import { POST } from "@/app/api/moteur/signature/route";
import { cleDeLaMachine, cleDesJetons, openRollWindow, signDamageToken, verifyDamageToken } from "./engineSigning";

const SECRET = "ab".repeat(32);
const CAMPAGNE = "39335772-0a92-4ce8-befd-4a0e7eb42bb0";
const FENETRE = { combat_id: null, kind: "attack" as const, label: "Bouclier ?", view: {}, choices: [{ user_id: null }], state: {} };
const DEMANDE = { genre: "fenetre_ouvrir", corps: { campaign_id: CAMPAGNE, window: FENETRE } };

function requete(corps: unknown, jeton: string | null = "jeton.de.session"): NextRequest {
  return new NextRequest("https://portail.exemple/api/moteur/signature", {
    method: "POST",
    headers: jeton ? { Authorization: `Bearer ${jeton}` } : {},
    body: typeof corps === "string" ? corps : JSON.stringify(corps),
  });
}

function surLePoste() {
  vi.stubEnv("MODE_POSTE", "1");
  vi.stubEnv("POSTE_PORTAIL_URL", "https://portail.exemple");
  vi.stubEnv("ENGINE_SIGNING_KEY", "");
  vi.stubEnv("ENGINE_SIGNING_KEY_ID", "");
}

beforeEach(() => {
  vi.stubEnv("VERCEL", "");
  vi.stubEnv("MODE_POSTE", "");
  vi.stubEnv("ENGINE_SIGNING_KEY", SECRET);
  vi.stubEnv("ENGINE_SIGNING_KEY_ID", "k1");
  utilisateur.mockResolvedValue({ data: { user: { id: "u1" } } });
  campagne.mockResolvedValue({ id: CAMPAGNE, world_id: "w1" });
  administre.mockResolvedValue(true);
  ouvrir.mockClear();
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("le portail signe pour un poste", () => {
  it("signe pour la personne qui administre le monde, et la clé ne sort pas", async () => {
    const reponse = await POST(requete(DEMANDE));
    expect(reponse.status).toBe(200);
    const texte = await reponse.text();
    expect(texte).not.toContain(SECRET);
    const { payload, signature } = JSON.parse(texte) as { payload: string; signature: string };
    expect(signature).toBe(createHmac("sha256", Buffer.from(SECRET, "hex")).update(payload, "utf8").digest("hex"));
    expect(JSON.parse(payload)).toMatchObject({ key_id: "k1", campaign_id: CAMPAGNE });
  });

  it("401 sans session, ou avec une session refusée", async () => {
    expect((await POST(requete(DEMANDE, null))).status).toBe(401);
    utilisateur.mockResolvedValue({ data: { user: null } });
    expect((await POST(requete(DEMANDE))).status).toBe(401);
  });

  it("403 pour une joueuse, et pour une partie qu'on ne voit pas", async () => {
    administre.mockResolvedValue(false);
    expect((await POST(requete(DEMANDE))).status).toBe(403);
    campagne.mockResolvedValue(null);
    expect((await POST(requete(DEMANDE))).status).toBe(403);
  });

  it.each([
    ["pas du JSON", "{", 400],
    ["un genre inconnu", { ...DEMANDE, genre: "tout" }, 400],
    ["un corps hors du schéma", { genre: "fenetre_ouvrir", corps: { campaign_id: CAMPAGNE, window: FENETRE, ac: 30 } }, 400],
    ["une demande démesurée", "x".repeat(150_001), 413],
  ])("refuse %s", async (_nom, corps, statut) => {
    expect((await POST(requete(corps))).status).toBe(statut);
  });

  it("un poste ne signe pas pour un autre", async () => {
    surLePoste();
    expect((await POST(requete(DEMANDE))).status).toBe(404);
  });
});

describe("un poste, sans clé du moteur", () => {
  const session = { auth: { getSession: async () => ({ data: { session: { access_token: "jeton.de.session" } } }) } } as never;

  it("demande la signature au portail, et envoie lui-même le texte signé à la base", async () => {
    surLePoste();
    const signe = { payload: '{"a":1}', signature: "c".repeat(64) };
    const appel = vi.fn(async (...appelRecu: [string, RequestInit]) => (void appelRecu, Response.json(signe)));
    vi.stubGlobal("fetch", appel);
    expect(await openRollWindow(session, { campaignId: CAMPAGNE, window: FENETRE })).toBe("fenetre-1");
    const [url, init] = appel.mock.calls[0]!;
    expect(url).toBe("https://portail.exemple/api/moteur/signature");
    expect(init).toMatchObject({ redirect: "error", headers: { Authorization: "Bearer jeton.de.session" } });
    expect(JSON.parse(String(init.body))).toEqual(DEMANDE);
    expect(ouvrir).toHaveBeenCalledWith(session, signe.payload, signe.signature);
  });

  it("signe sur place une partie de la base de la machine, sans portail (V5-76)", async () => {
    surLePoste();
    const cle = "cd".repeat(32);
    vi.stubEnv("POSTE_CLE_MOTEUR", cle);
    const appel = vi.fn();
    vi.stubGlobal("fetch", appel);
    const jeton = `x.${Buffer.from(JSON.stringify({ iss: "creadonjon-poste" })).toString("base64url")}.x`;
    const local = { auth: { getSession: async () => ({ data: { session: { access_token: jeton } } }) } } as never;
    expect(await openRollWindow(local, { campaignId: CAMPAGNE, window: FENETRE })).toBe("fenetre-1");
    expect(appel).not.toHaveBeenCalled();
    const [, payload, signature] = ouvrir.mock.calls[0] as unknown as [unknown, string, string];
    expect(JSON.parse(payload)).toMatchObject({ key_id: "poste", campaign_id: CAMPAGNE });
    expect(signature).toBe(createHmac("sha256", Buffer.from(cle, "hex")).update(payload, "utf8").digest("hex"));
  });

  it("la clé de la machine ne signe jamais pour la base en ligne (V5-76)", () => {
    const enLigne = `x.${Buffer.from(JSON.stringify({ iss: "https://abc.supabase.co/auth/v1" })).toString("base64url")}.x`;
    const env = { POSTE_CLE_MOTEUR: "cd".repeat(32) } as unknown as NodeJS.ProcessEnv;
    expect(cleDeLaMachine(enLigne, env)).toBeNull();
    expect(cleDeLaMachine("jeton.de.session", env)).toBeNull();
  });

  it("portail injoignable ou refus : une erreur qui le dit, rien n'est écrit", async () => {
    surLePoste();
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("réseau")));
    await expect(openRollWindow(session, { campaignId: CAMPAGNE, window: FENETRE })).rejects.toThrow(/portail ne répond pas/);
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ error: "Seule la personne qui mène." }, { status: 403 })));
    await expect(openRollWindow(session, { campaignId: CAMPAGNE, window: FENETRE })).rejects.toThrow(/403.*Seule la personne/);
    expect(ouvrir).not.toHaveBeenCalled();
  });

  it("les jetons que le poste se signe à lui-même tiennent sans la clé du portail", () => {
    surLePoste();
    const jeton = signDamageToken({ actorEntityId: CAMPAGNE, action: { kind: "weapon", itemId: "i" }, targetId: CAMPAGNE, critical: false } as never, cleDesJetons());
    expect(verifyDamageToken(jeton, cleDesJetons())).toBeTruthy();
    expect(cleDesJetons()).toBe(cleDesJetons());
  });
});
