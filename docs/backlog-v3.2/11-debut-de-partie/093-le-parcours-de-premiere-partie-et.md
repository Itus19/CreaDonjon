# ☑ V3.2-93 — Le parcours de première partie et la scène d'ouverture · `M` · **avec modèle IA** (la narration d'ouverture) · Modèle conseillé : Opus — **codé le 28 novembre**, reste l'essai en jouant

Thème : [11-debut-de-partie](00-contexte.md) · Index : [`BACKLOG_V3.2.md`](../../BACKLOG_V3.2.md)

- Le parcours, du bouton « Jouer en solo » au premier tour : nouvelle partie (V3.2-91), création du personnage (V3.2-88), questionnaire de psyché proposé et passable (V3.2-36, dès qu'il existe), puis la **scène d'ouverture**.
- La scène d'ouverture : le lieu de départ (choisi ou tiré dans le monde), la date et l'heure, une accroche tirée d'une table à graine (arrivée en ville, réveil à l'auberge, embauche…), et une première narration de l'IA d'après ces faits. Le moteur fournit le lieu, l'heure et les présents ; l'IA ne les invente pas (règle 8).
- Une partie interrompue en cours de parcours reprend là où elle s'était arrêtée (personnage pas encore créé : on revient à la création).

**Critères d'acceptation**
- [x] Premier lancement complet sans passer par l'écran MJ ni l'onglet Personnage.
- [x] Le premier tour du journal porte le lieu, l'heure et l'accroche ; la narration d'ouverture les cite.
- [ ] Vérifié avec un faux fournisseur d'IA, puis en jouant.

**Livré** : la table de dix accroches et le choix du moteur dans `src/core/rules/ouverture.ts` (8 tests), l'ouverture dans `src/server/services/ouverture.ts` (4 tests, base et narration simulées), l'écran `joueur/ouverture`. Le parcours : « Jouer en solo » → Nouvelle partie → création du personnage → ouverture → premier tour ; la page solo et l'ouverture renvoient chacune à l'étape manquante. L'ouverture est un événement du moteur (`rule_application`, source `opening`), pas un tour : « Annuler ce tour » ne la défait pas. La date reste le « aujourd'hui » du calendrier du monde (jour 1) ; seule l'heure se choisit. Un monde vierge reçoit un lieu, « Le Carrefour », à renommer dans le wiki. Le questionnaire de psyché (V3.2-36) s'insérera avant l'ouverture quand il existera.

**Hors périmètre.** Une partie à plusieurs personnages joués.
