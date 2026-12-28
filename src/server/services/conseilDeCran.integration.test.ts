import { createClient } from "@supabase/supabase-js";
import { describe, expect, it } from "vitest";
import { listDerniersAppelsDuRecit } from "@/src/server/repos/aiUsage";
import { listMesuresDesRecits } from "@/src/server/repos/sessions";
import { getReusableTestAccount } from "../testUtils/reusableTestAccounts";

const URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const CLE = process.env.SUPABASE_SERVICE_ROLE_KEY;

/** V4-17 — Les deux lectures du cran conseillé passent la vraie base et sa RLS (le champ `payload->mesure` seul). */
describe.skipIf(!URL || !CLE || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY)("cran conseillé (integration, base reelle)", () => {
  it("lit les derniers appels et leurs mesures, bornés", async () => {
    const admin = createClient(URL!, CLE!, { auth: { persistSession: false } });
    const { id, client } = await getReusableTestAccount(admin, "player");
    const [appels, mesures] = await Promise.all([listDerniersAppelsDuRecit(client, id, 3), listMesuresDesRecits(client, id, 3)]);
    expect(appels.length).toBeLessThanOrEqual(3);
    expect(mesures.length).toBeLessThanOrEqual(3);
  });
});
