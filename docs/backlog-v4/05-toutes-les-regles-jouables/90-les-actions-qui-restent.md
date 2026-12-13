# ☑ V4-90 — Les actions qui restent : se cacher en combat, influencer, étudier, utiliser un objet ou un outil · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md) · Relevé : [couverture-regles-generales.md](../../couverture-regles-generales.md)

**Objectif.** L'inventaire V4-30 (§4) a relevé des actions « en partie » jouées qui n'ont reçu aucun ticket : V4-66 à V4-68 couvrent Esquiver, Se désengager, Foncer, Aider, Se tenir prêt et la lutte, pas celles-ci. Une fois le ticket fait, elles suivent la règle 2024, en solo comme à la table.

**Ce ticket ne refait pas** : le tour en plusieurs gestes (V4-64, dont il se sert pour compter l'action), les réactions (V4-65), ce que les PNJ savent, disent et montrent (V4-21, V4-22), la reconnaissance des gestes dans la phrase (V4-23), l'attitude ressentie et la réputation (V3.2-157, V3.2-165 à 170), les objets magiques (V4-59).

**À faire.**
- D'abord vérifier l'état réel de chaque règle (le relevé vient d'une recherche dans le code, pas d'un essai) et corriger sa ligne.
- Noyau pur, tests d'abord (`src/core/rules`). Les dés viennent du serveur ; le moteur choisit la compétence et le DD (règle 8, ADR 0104). Les faits du tour disent le résultat en mots, l'IA raconte (ADR 0148).
- Les chiffres du SRD vont dans `data/srd/`, pas dans le code.
- **Se cacher en combat** : action, test de Discrétion DD 15, il faut un abri ou une visibilité nulle ; l'état Invisible qui en découle, et ce qui y met fin. En solo, étendre ce qui existe hors combat (V3.2-82).
- **Influencer** : le moteur classe la demande d'après ce qu'il sait de la créature : elle le veut bien (accord sans test), elle s'y refuse (refus sans test), ou elle hésite. Si elle hésite : un test, DD 15 ou son Intelligence si elle est plus haute, avec avantage si elle est amicale, désavantage si elle est hostile. L'attitude vient de ce qui existe déjà ; ce ticket ne la recalcule pas.
- **Étudier** : la table des domaines de savoir (Arcanes, Histoire, Investigation, Nature, Religion) ; ce qu'un test réussi apprend d'une créature passe par la fiche découverte (`ficheDecouverte.ts`).
- **Utilisation** : l'action pour se servir d'un objet non magique, et l'interaction gratuite (une par tour : dégainer, ouvrir une porte), enfin comptée (`actionBudget.ts`, champ `free`).
- **Les outils** : un test avec un outil ajoute le bonus de maîtrise si l'outil est maîtrisé, avec avantage si la compétence l'est aussi ; les DD de l'entrée « Utilisation » de chaque outil viennent des données. La fabrication avec un outil est dans V4-89.
- **Effets simultanés** : quand deux effets tombent au même moment du tour, la personne dont c'est le tour choisit l'ordre ; à défaut, un ordre fixe et documenté.

**Sous-tâches Haiku** : libellés ; lancer les vérifications.

**Critères d'acceptation**
- [x] Se cacher en combat sans abri ni obscurité est refusé, avec la raison en mots ; avec un abri, le test se fait contre DD 15 (tests).
- [x] Une demande contraire aux intérêts de la créature est refusée sans test ; une demande qu'elle souhaite est accordée sans test ; si elle hésite, le test a l'avantage quand elle est amicale et le désavantage quand elle est hostile (tests).
- [x] Un test avec des outils de voleur maîtrisés ajoute le bonus de maîtrise ; avec la compétence maîtrisée en plus, il a l'avantage (test).
- [x] Dégainer puis attaquer ne coûte qu'une action ; une seconde interaction dans le tour coûte l'action (test).
- [x] Les lignes de ce ticket dans `docs/couverture-regles-generales.md` sont à jour.
- [x] Aucun chiffre de règle n'est écrit en dur hors des données ; aucun texte hors SRD n'entre dans Git.
- [x] `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V4-64. Rien d'autre.

**Ce qui a été fait** (13 décembre 2026).
- **Données** : `data/srd/actions-2024.json` (SRD 5.2.1, CC-BY) porte le DD de Se cacher et les abris suffisants, les compétences d'Influence et le DD plancher, la table des domaines d'Étude, l'interaction gratuite par tour, et les 36 outils avec leurs usages et DD. Lues par `src/core/rules/actionsSrd.ts` (Zod).
- **Noyau** : `cache.ts` (`conditionPourSeCacher`, `raisonSansAbri`), `influence.ts` (choix A de l'auteur : demande en liste fermée × attitude × but et état de combat ; accordée, refusée ou test DD max(15, Int) avec avantage ou désavantage), `etudier.ts`, `outils.ts` (règle des outils), `effetsSimultanes.ts` (ordre fixe : choix, soins, arrivée), `turnBudget.ts` (`interagirAvecUnObjet`, clé `interaction`). Tests : `actionsQuiRestent.test.ts`. Fiche dérivée : `toolProficiencies`.
- **Solo** : se cacher refusé en mots sans abri ni obscurité (plan de la pièce) ; l'Influence classée avant tout jet (faits « sans test ») ; Étudier change la compétence selon le type de la créature et découvre ses traits ; les outils de voleur jouent sur le jet (plus sur le DD) ; « je dégaine », « j'ouvre la porte »… comptés comme interaction.
- **Table** (esquisse A) : boutons « Influencer… », « Étudier… », « Utiliser… » dans les actions de base du volet de combat, case « Interaction » dans la capsule du tour ; route `combats/[combatId]/remaining-action` (GET options, POST geste), service `combatActionsRestantes.ts` ; se cacher refusé sans abri d'après les obstacles du plan. Migration `20261213170000_interaction_dans_le_budget` (clé `interaction` dans la liste blanche du budget).
- **Effets simultanés** : les effets périodiques des zones à la table suivent l'ordre fixe.
- Restes : V4-183.
