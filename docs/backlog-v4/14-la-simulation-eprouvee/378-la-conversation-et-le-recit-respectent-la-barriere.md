# ☐ V4-378 — La conversation et le récit respectent la barrière de la langue (lignes directrices : Fable) · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [14-la-simulation-eprouvee](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Le trou le plus gênant de l'audit : `conversation.ts` et le récit ne lisent pas la langue. Dans une ville dont on ne comprend rien, on cause avec n'importe qui et l'on apprend tout.

**Lignes directrices** (Fable, 31 décembre, d'après l'audit `docs/audit/2026-12-31-langues.md`).
1. `conversation.ts` lit `comprisDe` (V4-377) avant d'ouvrir un sujet. Rien : aucun sujet ne passe. À demi : les sujets publics, pas la couche « réservée ».
2. Sans langue commune restent les **gestes sans mots**, liste fermée dans le noyau : acheter au prix affiché, montrer un objet, payer, saluer, désigner une direction. Chacun a sa phrase de fait dans `src/i18n/`.
3. **Règle 5** : ce qu'une personne dit dans une langue que le personnage ne comprend pas n'est envoyé ni au récit ni à l'écran. Le moteur dit seulement qu'elle a parlé, et dans quelle langue. Un test le vérifie sur la charge envoyée au client et sur le prompt.
4. La plume (`src/core/plume/`) a ses tournures : « elle te répond dans la langue des Varnes, tu n'en saisis rien ». Au cran `peoples`, deux ou trois mots tirés des sons de cette langue (`nommer`, graine fixe) ; au cran `rules`, le nom de la langue seulement.
5. Le récit par modèle reçoit le fait parmi ce que le moteur a décidé, avec la consigne de ne rapporter aucune parole en clair.
6. *Compréhension des langues* : le personnage comprend et ne parle pas ; les sujets passent en écoute seule (il ne demande rien). *Don des langues* : tout passe. Lus comme dans V4-375 (`selonLaFiche`).

À ne pas faire : masquer une réplique par l'affichage ; laisser le modèle inventer la langue ; bloquer le combat.

**Critères d'acceptation**
- [ ] Sans langue commune, aucune réplique de sujet n'atteint le client ni le prompt (test).
- [ ] Les cinq gestes sans mots marchent.
- [ ] Au cran `simple`, les conversations sont celles d'aujourd'hui.

**Dépend de.** V4-377.
