# ☐ V3.2-278 — Le récit d'un jet ne répond plus 404 sans dire pourquoi · `S` · sans modèle IA · Modèle conseillé : Opus

Thème : [25-defauts-de-l-essai-local](00-contexte.md) · Index : [BACKLOG_V3.2.md](../../BACKLOG_V3.2.md)

**Objectif.** À l'essai V4-8 (7 décembre), après chaque jet lancé depuis la pastille, `POST /api/solo/tour/<id>/raconter` a répondu 404, trois fois sur trois : le jet était joué, le récit ne venait pas, et rien ne disait quelle étape avait refusé.

**À faire.**
- Relire le chemin dans `master` : `PastilleJet` → `encaisser-fiche` (`narrer: false`) → `SoloScreen.apresJet` → `raconterTour` → la route `raconter` (`getWorldBySlug`, `reconstructTurnForNarration`).
- Si la cause se voit, la corriger avec un test ; sinon, rendre le prochain 404 lisible : chaque refus de la route dit son étape dans la console du serveur, et l'écran garde le statut quand le corps n'est pas du JSON (une page 404 de Next, et non le refus de la route).
- Le revérifier au prochain essai local (fin du backlog V4).

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [x] Un 404 de la route dit, côté serveur, laquelle de ses deux étapes a refusé (monde, ou tour), avec l'identifiant du jet.
- [x] Un refus dont le corps n'est pas du JSON laisse son statut à l'écran (`lib/ui/soloApi.test.ts`).
- [ ] Au prochain essai local, un jet lancé depuis la pastille reçoit son récit, ou le 404 restant dit sa cause.

**Dépend de.** Rien.

**Ce qui a été fait.** 8 décembre 2026, fil « Corriger les quatre défauts de l'essai local ».

Relu dans `master` sans trouver de cause : l'événement du jet est écrit par `journalTurn` avec le client de la personne (son `insert … select` exige déjà de pouvoir le relire), il est de genre `roll`, et le monde et la campagne sont ceux de l'encaissement qui vient de réussir. Ni « Monde introuvable » ni « tour introuvable » ne peuvent donc venir de la route sur ce chemin. Reste une piste : le 404 venait de Next lui-même (page HTML), par exemple une compilation de la route qui échoue en mode développement sur une machine à 45 Mo libres. La redirection vers `/login` d'une requête sans session (V3.2-280) a été écartée pour ce défaut-là : elle aboutit à une page en 200, pas en 404.

Fichiers : `app/api/solo/tour/[eventId]/raconter/route.ts` (un `console.warn` par refus, avec l'étape, le jet et la raison), `lib/ui/soloApi.ts` (`raconterTour` garde « Le serveur a répondu 404. » quand le corps n'est pas du JSON), test `lib/ui/soloApi.test.ts`.

Reste : le troisième critère, à l'essai local suivant (ligne ajoutée aux vérifications de fin du backlog V4).
