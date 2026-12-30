/** V4-262 — Le client des routes, dans le banc : celui du compte de test, compté (`scripts/partie/base.ts`). */
import { clientDuBanc } from "../base";

export const createClient = async () => clientDuBanc();
export const getAuthUser = async () => (await clientDuBanc().auth.getUser()).data.user;
