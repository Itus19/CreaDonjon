# ☑ V3.2-17 — Une consigne de MJ, et le contexte pour la suivre · `M` · **avec modèle IA** — **codé (Opus)**, reste la vérification en jeu

Thème : [05-narration](00-contexte.md) · Index : [`BACKLOG_V3.2.md`](../../BACKLOG_V3.2.md)

**Pourquoi c'était plat.** La consigne demandait « deux à quatre phrases qui intègrent les faits ». Pour une action libre, le seul fait est le texte du joueur : le modèle le reformulait. Trois endroits poussaient le PNJ à répondre à chaque tour (consigne, description du champ `npc_reaction`, second essai dès qu'un PNJ était nommé). Les présents étaient listés sans rien dire de quand les citer. Et le contexte ne donnait que le **nom** du lieu.

**Ce qui change**
- La consigne système (`src/server/ai/soloNarration.ts`) : un but (chaque tour change quelque chose), un rythme (bref pour un échange, accéléré en un à deux paragraphes pour une activité longue, descriptif pour un lieu nouveau), un PNJ ne parle que si sa parole apporte quelque chose, jamais de présents « immobiles ».
- `narration` passe de 1 000 à 1 800 caractères.
- Le second essai « le PNJ doit répondre » ne part plus que sur une **question directe** (`estQuestionDirecte` : point d'interrogation ou verbe qui demande). Sans question, la consigne du tour laisse le PNJ se taire.
- Le contexte gagne la description du lieu (premier paragraphe visible de sa page, filtré pour le joueur, encadré), la météo tirée, et les trois dernières actions du joueur.

**Ce que ça consomme** : une lecture de plus par tour narré (les blocs `text` du lieu). Les actions passées viennent de la même requête que les narrations récentes.

**Critères d'acceptation**
- [x] Tests du noyau : question directe, premier paragraphe, contexte (description encadrée, météo, actions hors balise, consigne PNJ selon la question).
- [ ] Rejoué avec le fournisseur local sur la scène du Fanal : moins de répliques non demandées, plus de présents « immobiles », un lieu décrit.
