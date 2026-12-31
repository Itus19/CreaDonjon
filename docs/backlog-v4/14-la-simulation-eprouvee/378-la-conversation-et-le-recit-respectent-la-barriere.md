# ☑ V4-378 — La conversation et le récit respectent la barrière de la langue (lignes directrices : Fable) · `M` · sans modèle IA · Modèle conseillé : Opus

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
- [x] Sans langue commune, aucune réplique de sujet n'atteint le client ni le prompt (test).
- [x] Les cinq gestes sans mots marchent.
- [x] Au cran `simple`, les conversations sont celles d'aujourd'hui.

**Dépend de.** V4-377.

**Ce qui a été fait** (31 décembre 2026). Aucune migration.
- **Règle** : `src/core/rules/barriereDeLaLangue.ts` (`ecouteDe` : ce qu'on arrive à dire, ce qu'on saisit, et dans quelle langue la personne répond ; `gesteSansMots`) ; phrases dans `src/i18n/barriereFr.ts`.
- **Rien** : aucune liste de sujets ne s'ouvre. Le tour se joue, et la personne répond dans sa langue. Ce qu'elle aurait dit n'est **ni tiré ni écrit** : il n'y a rien à cacher, à l'écran comme dans le prompt (règle 5). Cela vaut aussi pour les témoignages, les rendez-vous, les confidences, les rumeurs, la table voisine, les quêtes confiées et les demandes d'aide.
- **À demi** : la couche ouverte seulement ; ni confidence, ni secret vendu ou acheté.
- **Les cinq gestes** (`buy`, `show`, `pay`, `greet`, `point`) se lisent dans la phrase ; l'achat au prix affiché passe par le comptoir, comme avant. L'arrivée en ville et la carte « Tes langues » les rappellent.
- **Le récit** : la conteuse reçoit les noms de qui n'est pas compris, encadrés, avec la consigne de ne rapporter aucune parole ; elle n'est plus invitée à faire répondre cette personne.
- **Sorts** : *Compréhension des langues* fait entendre sans permettre de demander ; *Don des langues* ouvre tout.

**Coût** : une lecture (les langues du monde, quelques ko) quand quelqu'un répond dans une langue inconnue, au cran *nées du monde* ; une lecture de fiches quand on demande du travail. Rien au réglage simple.

**Choix maison** : les mots entendus sont ceux de l'accent du peuple (V4-310), donc toujours les mêmes d'une personne à l'autre ; une étape d'une quête « parler à » ne se coche pas sans langue commune ; à demi, une personne qui n'a plus rien d'ouvert à dire répond comme si elle ne savait pas.
