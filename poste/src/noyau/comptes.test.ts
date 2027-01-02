import { describe, expect, it, vi } from "vitest";
import { clefsDe, repondreAuxComptes, sqlDInscription, type Demande } from "./comptes";

const CLEFS = clefsDe("ab".repeat(32));
const T0 = 1_800_000_000;
const LEA = { id: "39335772-0a92-4ce8-befd-4a0e7eb42bb0", email: "lea@exemple.fr", nom: "Léa" };
type Session = { access_token: string; refresh_token: string; user: { id: string } };

const demander = (d: Partial<Demande>, quand = T0, inscrire = vi.fn(async () => undefined)) =>
  repondreAuxComptes({ methode: "POST", chemin: "/", autorisation: undefined, cleDesComptes: undefined, corps: "", ...d }, CLEFS, inscrire, quand);
const ouvrir = async () => (await demander({ chemin: "/poste/session", cleDesComptes: CLEFS.comptes, corps: JSON.stringify(LEA) })).corps as Session;
const lire = (jeton: string, quand = T0) => demander({ methode: "GET", chemin: "/user", autorisation: `Bearer ${jeton}` }, quand);

describe("les comptes de la base du poste", () => {
  it("ouvre une session à qui présente la clé des comptes, et à personne d'autre", async () => {
    const inscrire = vi.fn(async () => undefined);
    const corps = JSON.stringify(LEA);
    expect((await demander({ chemin: "/poste/session", corps }, T0, inscrire)).code).toBe(403);
    expect((await demander({ chemin: "/poste/session", corps, cleDesComptes: CLEFS.jetons }, T0, inscrire)).code).toBe(403);
    expect(inscrire).not.toHaveBeenCalled();
    expect((await demander({ chemin: "/poste/session", corps, cleDesComptes: CLEFS.comptes }, T0, inscrire)).code).toBe(200);
    expect(inscrire).toHaveBeenCalledWith(LEA);
    expect((await demander({ chemin: "/poste/session", corps: "pas du json", cleDesComptes: CLEFS.comptes })).code).toBe(400);
  });

  it("garde l'identifiant du compte en ligne, et renouvelle la même session", async () => {
    const session = await ouvrir();
    expect(session.user.id).toBe(LEA.id);
    expect((await lire(session.access_token)).corps).toMatchObject({ id: LEA.id, email: LEA.email, user_metadata: { display_name: "Léa" } });
    const demain = T0 + 86_400;
    expect((await lire(session.access_token, demain)).code).toBe(403);
    const suite = await demander({ chemin: "/token?grant_type=refresh_token", corps: JSON.stringify({ refresh_token: session.refresh_token }) }, demain);
    const neuve = (suite.corps as Session).access_token;
    expect((await lire(neuve, demain)).code).toBe(200);
    const sessionDe = (j: string) => (JSON.parse(Buffer.from(j.split(".")[1]!, "base64url").toString()) as { session_id: string }).session_id;
    expect(sessionDe(neuve)).toBe(sessionDe(session.access_token));
  });

  it("refuse un jeton retouché, d'une autre machine, ou pris pour un autre", async () => {
    const { access_token, refresh_token } = await ouvrir();
    const [tete, corps, sceau] = access_token.split(".") as [string, string, string];
    const autre = Buffer.from(JSON.stringify({ ...(JSON.parse(Buffer.from(corps, "base64url").toString()) as object), sub: "x" })).toString("base64url");
    expect((await lire(`${tete}.${autre}.${sceau}`)).code).toBe(403);
    expect((await lire(refresh_token)).code).toBe(403);
    expect((await lire("")).code).toBe(403);
    expect((await demander({ chemin: "/token?grant_type=refresh_token", corps: JSON.stringify({ refresh_token: access_token }) })).code).toBe(400);
    const ailleurs = clefsDe("cd".repeat(32));
    expect((await repondreAuxComptes({ methode: "GET", chemin: "/user", autorisation: `Bearer ${access_token}`, cleDesComptes: undefined, corps: "" }, ailleurs, async () => undefined, T0)).code).toBe(403);
  });

  it("ne connaît ni mot de passe ni inscription", async () => {
    expect((await demander({ chemin: "/token?grant_type=password", corps: "{}" })).code).toBe(501);
    expect((await demander({ chemin: "/signup" })).code).toBe(501);
    expect((await demander({ chemin: "/admin/users" })).code).toBe(501);
  });

  it("n'écrit jamais un nom tel quel dans le SQL", () => {
    expect(sqlDInscription({ ...LEA, nom: "'); drop table profiles; --" })).not.toContain("drop");
    expect(() => sqlDInscription({ ...LEA, id: "x'" })).toThrow();
  });
});
