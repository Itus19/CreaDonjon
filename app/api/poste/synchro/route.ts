import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { laMachineEstPrete } from "@/lib/poste/cote";
import { modePoste } from "@/lib/poste/mode";
import { zJeton } from "@/lib/poste/passage";
import { createClient } from "@/lib/supabase/server";
import { avancer } from "@/src/server/services/synchro";

/** V5-5 — un pas de l'échange que l'app installée mène seule (`poste/src/noyau/synchro.ts`). N'existe que sur un poste. */
const zPas = z.object({ etape: z.enum(["debut", "comparer", "pas", "colis"]), jeton: zJeton.optional(), calmeMs: z.number().int().min(0).max(3_600_000).default(120_000) }).strict();

export async function POST(request: NextRequest) {
  if (!modePoste() || !laMachineEstPrete()) return new NextResponse(null, { status: 404 });
  const pas = zPas.safeParse(await request.json().catch(() => null));
  if (!pas.success) return NextResponse.json({ error: "Pas inconnu." }, { status: 400 });
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Non authentifié." }, { status: 401 });
  try {
    const suite = await avancer(supabase, user.id, pas.data);
    return suite ? NextResponse.json(suite) : NextResponse.json({ error: "Échange interrompu." }, { status: 409 });
  } catch (erreur) {
    console.error("Échange avec la table interrompu", erreur);
    return NextResponse.json({ error: "L'échange a échoué." }, { status: 500 });
  }
}
