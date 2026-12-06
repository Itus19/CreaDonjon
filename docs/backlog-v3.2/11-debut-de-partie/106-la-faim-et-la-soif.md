# ☑ V3.2-106 — La faim et la soif · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [11-debut-de-partie](00-contexte.md) · Index : [`BACKLOG_V3.2.md`](../../BACKLOG_V3.2.md)

- Retour de l'auteur (28 novembre) : une jauge de faim et une de soif qui se vident avec le temps et l'effort, avec un réglage pour les activer, au début de la partie (V3.2-91) comme en cours de route (V3.2-105). Coupées par défaut.
- **Ce que disent les règles (SRD 5.2.1, vérifié)** : *Déshydratation* : 4 litres d'eau par jour pour une créature de taille M ; moins de la moitié, 1 niveau d'Épuisement à la fin de la journée, qui ne se dissipe pas tant que la créature n'a pas bu son quota d'un jour. *Malnutrition* : 0,5 kg de nourriture par jour ; moins de la moitié, jet de sauvegarde de Constitution DD 10 ou 1 niveau d'Épuisement ; rien pendant 5 jours, 1 niveau d'Épuisement automatique, puis 1 de plus chaque jour. *Chaleur extrême* (38 °C ou plus) sans eau : sauvegarde de Constitution chaque heure, DD 5 puis +1 par heure. *Épuisement* : −2 par niveau à tout test d20, −1,50 m de vitesse par niveau, mort au niveau 6, un repos long en retire 1. Le SRD 2024 n'a pas de règle d'épuisement pour qui ne dort pas : le manque de sommeil reste hors périmètre.
- **Le moteur** : manger et boire s'écrivent au journal, avec l'heure du monde (« je mange », « je bois », un repas acheté au commerce, V3.2-8 ; une ration et l'outre se consomment d'office au repos long si le personnage en porte). Les jauges ne sont **jamais stockées** (règle 16) : elles se calculent depuis les derniers repas et l'horloge du monde (V3.2-18). À chaque fin de journée, le moteur applique les règles ci-dessus et lance lui-même les sauvegardes (règle 8). L'épuisement existe déjà dans l'état de la fiche (`runtimeState.exhaustion`) et le repos long le réduit (`sleepRest.ts`).
- **L'effort** : la chaleur de la météo (ADR 0116) applique la règle de chaleur extrême. Une marche longue ou un combat n'ajoutent rien de plus, puisque le SRD ne le prévoit pas ; à rediscuter si les jauges paraissent trop lentes en jouant.
- **L'écran** : deux petites jauges sur la fiche jouable, en mots plutôt qu'en chiffres (« rassasié », « a faim », « affamé » ; « désaltéré », « a soif », « assoiffé »), et la narration reçoit l'état pour le raconter.

**Critères d'acceptation**
- [x] Tests du noyau : une journée à moins de 2 litres donne 1 niveau d'Épuisement ; cinq jours sans manger en donnent un sans jet ; boire son quota permet au repos long suivant de retirer l'épuisement de la soif.
- [x] Réglage coupé : rien n'est compté ni affiché, et la narration n'en parle pas.
- [x] Planche du catalogue pour les jauges.

**Livré** : les règles dans `src/core/rules/survival.ts` (20 tests), le branchement dans `src/server/services/survival.ts` et `turnLoop.ts`. Ce que le personnage a mangé et bu depuis minuit vit dans la scène (`scene.survival`, par entité), avec les jours à jeun et la soif non compensée : « Annuler ce tour » les restaure avec l'heure. Les mots des jauges se recalculent à chaque lecture. Un repas vaut 0,25 kg, une ration 0,5 kg, une boisson 1 L, l'outre 2 L (ses 4 pintes) : réglables dans `PORTIONS`. Les mots s'accordent à la faim et à la soif (« apaisée, présente, pressante ; étanchée… ») plutôt qu'à la personne, par écriture épicène. Le repas s'écrit au journal même survie coupée (pour V3.2-98), sans rien compter. Reste hors de ce ticket : la chaleur extrême de la météo.

**Sous-tâches Haiku** : libellés, planche du catalogue.
