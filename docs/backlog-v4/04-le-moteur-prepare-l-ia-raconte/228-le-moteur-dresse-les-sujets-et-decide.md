# ☐ V4-228 — Parler à un présent : le moteur dresse les sujets et décide de la réponse · `L` · sans modèle IA · Modèle conseillé : Opus (lignes directrices : Fable)

Thème : [04-le-moteur-prepare-l-ia-raconte](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Une fois le ticket fait, s'adresser à un présent donne une liste de sujets calculée par le moteur, et choisir un sujet donne une décision : ce que le PNJ dit, tait, déforme ou ignore, et ce que cela change dans le monde.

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

**Critères d'acceptation**
- [ ] Un PNJ ne propose aucun sujet sur une personne que le personnage n'a jamais entendue nommer (test).
- [ ] Un PNJ hostile refuse un sujet gardé ; amical, il le dit ; indifférent, un test d'Influence décide (tests).
- [ ] « Je demande à Bran où est Mabelle » et le sujet « Mabelle » choisi dans la liste donnent la même réponse, sans appel d'IA (test).
- [ ] Une phrase dont le sujet n'est pas reconnu ne coûte aucun tour et montre les sujets possibles (test).
- [ ] Un nom appris d'un PNJ devient un sujet auprès d'un autre (test).
- [ ] La même conversation rejouée donne les mêmes réponses (test).
- [ ] La charge envoyée au client ne contient rien de ce que le PNJ a tu (test).

**Dépend de.** V4-227, V4-22 ; V4-24 pour les quêtes.

**Ce qui a été fait** (à remplir à la clôture).
