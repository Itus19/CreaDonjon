# ☐ V3.2-276 — Les suites d'un tour partent ensemble · `S` · sans modèle IA · Modèle conseillé : Sonnet

Thème : [23-flux-et-quotas](00-contexte.md) · Index : [BACKLOG_V3.2.md](../../BACKLOG_V3.2.md)

**Objectif.** Mesuré par V3.2-246 : après `playTurn`, dix étapes (esquisses nommées, fiches allégées, quêtes, indices, CA, dissimulation, observation par les PNJ, rumeurs, découverte des présents) coûtent 150 à 400 ms chacune, en série : 2,4 s par tour. Une fois le ticket fait, celles qui ne dépendent pas l'une de l'autre partent ensemble.

**À faire.**
- Dans `app/api/solo/tour/route.ts`, établir l'ordre réel des dépendances (la dissimulation avant l'observation, les indices avant la découverte, les quêtes avant la relecture de scène) et grouper le reste en `Promise.all`, chaque étape gardant son `try/catch` et son message d'erreur.
- Ne rien changer à ce qu'« Annuler ce tour » défait.

**Critères d'acceptation**
- [ ] Les dépendances sont écrites en commentaire, et l'ordre de celles qui en ont est vérifié par un test.
- [ ] Mesure rejouée : le temps d'après-tour baisse (consigné avant/après).

**Dépend de.** Rien.

**Ce qui a été fait** (à remplir à la clôture).
