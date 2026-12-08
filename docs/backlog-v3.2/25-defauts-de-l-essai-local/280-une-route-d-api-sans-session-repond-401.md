# ☑ V3.2-280 — Une route d'API sans session répond 401, plus une page HTML · `S` · sans modèle IA · Modèle conseillé : Opus

Thème : [25-defauts-de-l-essai-local](00-contexte.md) · Index : [BACKLOG_V3.2.md](../../BACKLOG_V3.2.md)

**Objectif.** À l'essai V4-8 (7 décembre), la console disait « Fiche non rechargée » : la recharge de la fiche solo recevait du HTML au lieu de JSON. Le défaut existe toujours dans `master` du 8 décembre : quand le middleware ne trouve pas de session (cookie expiré, ou `auth.getUser()` qui n'aboutit pas, ce qui arrive sur une machine à court de mémoire), il redirige **toute** requête vers `/login`, y compris `/api/*`. `fetch` suit la redirection sans rien dire et reçoit la page de connexion, ou l'accueil si la session est revenue entre-temps, avec un statut 200 ; l'écran la lit comme du JSON et échoue.

**À faire.**
- `lib/supabase/middleware.ts` : sans session, une route `/api/*` qui n'est pas publique répond `401` avec `{ error: "Non authentifié." }`, la même forme que les routes elles-mêmes. Les pages gardent la redirection vers `/login`. La liste des routes publiques ne change pas.
- `FicheJouableSolo` : une recharge refusée dit son statut dans la console au lieu de se taire.
- Règle 4 et `docs/CABLAGE.md` C7 : la route revérifie toujours la session ; seule la forme du refus du middleware change.

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [x] Sans session, `/api/entities/…/sheet` et un `POST` du tour solo répondent 401 en JSON, sans en-tête `location` (`lib/supabase/middleware.test.ts`).
- [x] Une page sans session est toujours redirigée vers `/login` ; une route d'API publique reste servie ; `/apiculture` n'est pas pris pour une API.

**Dépend de.** Rien.

**Ce qui a été fait.** 8 décembre 2026, fil « Corriger les quatre défauts de l'essai local ». `lib/supabase/middleware.ts` (`estUneRouteApi`, le 401), `components/solo/FicheJouableSolo.tsx` (le statut d'une recharge refusée), tests dans `lib/supabase/middleware.test.ts` ; le test qui attendait la redirection d'une route d'API vers `/login` attend désormais le 401 (la route reste fermée, seule la forme du refus change).
