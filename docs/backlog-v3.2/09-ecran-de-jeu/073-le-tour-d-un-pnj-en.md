# ☑ V3.2-73 — Le tour d'un PNJ en combat · `M` · **avec** modèle IA · Modèle conseillé : Opus — **tactique fixe codée le 27 novembre**

Thème : [09-ecran-de-jeu](00-contexte.md) · Index : [`BACKLOG_V3.2.md`](../../BACKLOG_V3.2.md)

- ADR 0121, point 5. Le moteur construit la liste fermée des options du PNJ (attaquer telle cible avec telle action, se désengager, fuir, se rendre, esquiver, aider) ; l'IA en choisit une sous contrainte de schéma, avec une phrase de raison ; le moteur lance et applique ; l'IA raconte le round. Tactique fixe en secours (frapper qui l'a le plus blessé, sinon le plus proche).

**Critères d'acceptation**
- [ ] Tests du noyau : la liste des options suit la fiche et la zone ; un choix hors liste est refusé et la tactique fixe joue.
- [ ] `ai_usage_log` écrit à chaque choix, même en échec.

**Fait (sans modèle d'IA).** Les PNJ jouent comme la personne qui joue : jet d'attaque au d20 avec le bonus de leur fiche allégée, contre la CA de la cible, puis jet de dégâts s'ils touchent (critique sur 20 : dés doublés ; 1 naturel : raté). `src/core/rules/npcRolls.ts` (testé) lit les actions de la fiche (« Melee Attack Roll: +3 … (1d4 + 1) Bludgeoning damage ») et choisit la tactique fixe : viser le personnage d'abord, frapper au contact, s'approcher et frapper depuis « près », tirer de loin, sinon s'approcher, sinon esquiver. `src/server/services/soloNpcTurns.ts` (`jouerTourDesPnj`) les fait jouer après chaque tour du personnage en combat, dans l'ordre d'initiative, applique les PV par le même cœur que la table, avance le round et écrit les faits au journal (ligne du tour, récit). Vérifié à l'écran sur une copie locale : Mabelle s'approche, frappe Bram, rate ou touche, ses PV et ceux de Bram baissent, le round avance.

**Remise à jour du 29 novembre : terminé avec la tactique du moteur.** L'auteur a choisi le 28 novembre que le comportement des PNJ en combat reste décidé par le moteur (but et moral, ADR 0122, V3.2-74) ; le choix par l'IA dans une liste fermée (option C) est remis à plus tard, sans ticket tant que l'auteur ne le demande pas. Les deux cases ci-dessus portaient sur ce choix.

**Reste, hors de ce ticket.** Le choix par l'IA, plus tard ; se désengager, fuir, se rendre, aider ; un compagnon sans fiche allégée ne joue pas encore ; la zone affichée dans le rail ne suit le déplacement du PNJ qu'au rechargement.
