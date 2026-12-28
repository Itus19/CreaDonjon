# ☑ V4-228 — Parler à un présent : le moteur dresse les sujets et décide de la réponse · `L` · sans modèle IA · Modèle conseillé : Opus (lignes directrices : Fable)

Thème : [04-le-moteur-prepare-l-ia-raconte](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Une fois le ticket fait, s'adresser à un présent donne une liste de sujets calculée par le moteur, et choisir un sujet donne une décision : ce que le PNJ dit, tait, déforme ou ignore, et ce que cela change dans le monde.

**Lignes directrices (V4-227).** ADR 0183 et `specs/module-joueur-et-solo.md` §B4 font foi ; ce ticket n'invente ni sujet, ni issue.
- Clés de sujet et liste bornée à douze : §B4.2. Cercles de savoir et couches : §B4.3. Disposition, table des issues, « quelque chose à protéger », mensonge et Intuition passive : §B4.4. Effets et patience : §B4.5. Phrase tapée : §B4.6. L'exemple de §B4.9 devient un test de bout en bout.
- **Ne pas refaire V4-22** : la table des versions fausses, « se confier » et « répéter » viennent de lui ; ce ticket les appelle. **Ne pas refaire V4-24** : le sujet `quest` appelle son offre.
- **Stockage, sans migration** : un événement de `session_events` d'une sorte existante (l'issue et la couche dans `session_event_gm_details`) ; `npc_knowledge` avec la facette `asked:<clé>-<couche>` ; la conversation ouverte et la patience dans l'état de scène (`scene.ts`, comme `influencesRatees`). Si une contrainte refuse l'un des trois, s'arrêter et demander.
- Insister, cercles 1 à 3, renvoi et patience s'ajoutent à la liste ci-dessous.

**À faire.**
- Dans `src/core`, tests d'abord, à graine fixe, d'après l'ADR de V4-227 :
  - **Les sujets** : toujours « qui es-tu », « ton métier », « ce lieu », « les nouvelles » ; puis ceux que le savoir du PNJ et les connaissances du personnage ont en commun ; le commerce si le lieu a une carte ; une quête à offrir (V4-24) ; « ce qu'on dit de moi » (réputation, ADR 0136). Liste bornée et triée, le neuf d'abord.
  - **La décision** : dit vrai, refuse, ment (la version fausse vient d'une table, V4-22), ne sait pas. Un sujet gardé propose l'action Influence (ADR 0173), jouée par le moteur.
  - **Les effets** : découverte marquée, nouveaux sujets ouverts, attitude, temps écoulé, ce que le PNJ apprend du personnage.
- **La phrase tapée** (choix de l'auteur du 21 décembre 2026) : « je demande à Bran où est la forge », « je parle à Mabelle de Bram » se lisent sans modèle. Le lexique fermé (`src/i18n/fr.ts`, comme les autres gestes lus sans modèle) reconnaît le verbe de parole, le présent visé par son nom connu, et le sujet par les noms que le personnage connaît et par des mots-clés des sujets fixes (métier, nouvelles, travail, prix…). La phrase donne le même sujet, donc la même décision, que le choix dans la liste. Sujet non reconnu : le moteur montre les sujets possibles, sans jouer de tour ni appeler de modèle.
- Le serveur n'envoie que les sujets et la réponse décidée : jamais le savoir entier du PNJ (règle 5).
- Chaque échange laisse un fait au journal du tour, annulable comme un tour.
- Sert tous les crans : avec un modèle, la décision est donnée à raconter (V4-22).

**Sous-tâches Haiku** : rien.

*Repris de V4-238.* Les proches calculés d'un présent (`prochesDesPresents`, `src/server/services/famillesDeLaScene.ts`) deviennent un sujet « sa famille » : la réponse en vérité nomme un proche, qui reçoit sa page comme au témoignage (`pageDuProche`, `testimony.ts`). Le chemin du témoignage par l'appel structuré s'arrête alors pour eux.

**Critères d'acceptation**
- [x] Un PNJ ne propose aucun sujet sur une personne que le personnage n'a jamais entendue nommer (test).
- [x] Un PNJ hostile refuse un sujet gardé ; amical, il le dit ; indifférent, un test d'Influence décide (tests).
- [x] « Je demande à Bran où est Mabelle » et le sujet « Mabelle » choisi dans la liste donnent la même réponse, sans appel d'IA (test).
- [x] Une phrase dont le sujet n'est pas reconnu ne coûte aucun tour et montre les sujets possibles (test).
- [x] Un nom appris d'un PNJ devient un sujet auprès d'un autre (test).
- [x] La même conversation rejouée donne les mêmes réponses (test).
- [x] Reposer un sujet demande la couche suivante ; une couche gardée ne se devine pas dans la liste (test).
- [x] Un PNJ qui a quelque chose à protéger refuse s'il est franc et ment s'il dissimule ; le mensonge rejoué est le même (tests).
- [x] La patience épuisée, la personne prend congé (test).
- [x] La charge envoyée au client ne contient rien de ce que le PNJ a tu (test).

**Dépend de.** V4-227, V4-22 ; V4-24 pour les quêtes.

**Ce qui a été fait** (28 décembre 2026, aucune migration).
- **Noyau** : la liste, la table des issues, la patience et la réponse (`src/core/rules/conversation.ts`), ce qu'une personne sait de chaque sujet (`savoirDesSujets.ts`), la phrase tapée (`phraseDeConversation.ts`). Les mots vivent dans `src/i18n/conversationFr.ts`.
- **Serveur** : `src/server/services/conversation.ts`, en deux temps. Avant le tour, la phrase ou le choix devient un sujet ; dans les suites du tour, la réponse et ses effets s'écrivent, à la place de la parole tirée de V4-22.
- **La route du tour** accepte `sujet: { npcId, cle }`. Sans clé, ou pour un sujet non reconnu, elle répond 409 avec la liste, et aucun tour ne passe. Une hésitation devient une demande d'Influence ordinaire qui se souvient du sujet ; « Sans jet » y renonce sans jouer de tour.
- **Tests** : l'exemple de §B4.9 se joue de bout en bout, puis une seconde fois avec les mêmes réponses.
- **Les choix du code** sont écrits en §B4.11.
- **Le sujet « Du travail »** est branché sur V4-24 depuis le 28 décembre : il paraît auprès de toute personne qui n'est pas fermée au personnage, et le choisir joue un tour ordinaire, où les quêtes du tour offrent, refusent ou n'ont rien à confier.
- **Reste pour la suite** : les répliques qui parlent comme la personne (V4-229), l'écran de la liste (V4-230). Avant V4-230, une phrase non reconnue montre les sujets dans le message sous le champ.
