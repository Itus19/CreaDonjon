# ☑ V3.2-244 — Le fil ne relit que ce qui est nouveau · `M` · sans modèle IA · Modèle conseillé : Sonnet

Thème : [23-flux-et-quotas](00-contexte.md) · Index : [BACKLOG_V3.2.md](../../BACKLOG_V3.2.md)

**Objectif.** Chaque relecture de `/api/campaigns/:id/fil` transporte **tous** les événements de la session : `listSessionEvents` n'a ni borne ni curseur (`docs/FLUX.md` G3). Le poids grandit à chaque tour et pèse sur la sortie réseau de Supabase (5 Go par mois). Une fois le ticket fait, une relecture ne transporte que ce qui suit le dernier élément connu.

**À faire.**
- Route `app/api/campaigns/[campaignId]/fil/route.ts` : paramètre facultatif `apres` (un `seq` entier, validé par Zod, règle 4). Sans lui, la réponse est celle d'aujourd'hui.
- Repo `src/server/repos/sessions.ts` : une lecture bornée (`seq > apres`), à côté de `listSessionEvents`, qu'on ne change pas pour ses autres appelants.
- `buildFilForSession` (`src/server/services/turnFil.ts`) : vérifier d'abord si un élément du fil dépend d'événements plus anciens (ligne du tour, heure de scène, jet et son issue). Si oui, la lecture part d'un peu plus tôt et la route ne rend que les éléments d'après `apres` ; le dire dans « Ce qui a été fait ».
- `components/solo/SoloScreen.tsx` : `reloadCenter` et `suivreEnvoi` envoient le dernier `seq` connu et **ajoutent** au fil au lieu de le remplacer. **Attention à « Annuler ce tour »** et au retour de la mort : le fil raccourcit, ces deux gestes relisent tout (sans `apres`).
- Même filtrage qu'avant (règle 5) ; `docs/FLUX.md` §3, §5 et G3.

**Sous-tâches Haiku** : lancer typecheck, lint et `npm run test:unit`.

**Critères d'acceptation**
- [x] Un test de la route ou du service : avec `apres`, seuls les éléments de `seq` supérieur reviennent ; sans, tout le fil.
- [x] Un test : après « Annuler ce tour », le fil affiché ne garde aucun élément annulé.
- [x] `lib/cablage.test.ts` ne monte pas.

**Dépend de.** Rien. À faire avant V3.2-245, qui garde la relecture après geste.

**Ce qui a été fait.** Route `/fil?apres=` (Zod, facultatif ; sans lui, comme avant). Repo : `listSessionEventsDepuis` et `debutDeTourJusqua`. Service : `buildFilApres`. Des éléments du fil dépendent d'événements plus anciens (la ligne du tour, l'heure qui la ferme, le « dernier tour »), donc la lecture ne part pas de `apres` mais du **début du tour qui le contient** ; la route rend `depuis` et les éléments de `seq >= depuis`, que l'écran recolle (`lib/solo/recollerFil.ts`). Relecture complète (sans `apres`) pour : annuler un tour, répondre à une offre de quête, raconter l'ouverture, retour de la mort. **Limite connue** : un élément plus ancien que le dernier tour dont l'état change sans l'un de ces gestes (une récompense de quête négociée en tour, par exemple) ne se met à jour qu'à la prochaine relecture complète (rechargement de la page). Tests : service (`turnFilApres.test.ts`), recollage (`recollerFil.test.ts`), annulation comprise.
