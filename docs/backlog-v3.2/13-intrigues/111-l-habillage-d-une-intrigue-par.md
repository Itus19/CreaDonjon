# ☑ V3.2-111 — L'habillage d'une intrigue par l'IA · `S` · **avec modèle IA** · Modèle conseillé : Opus — **codé le 29 novembre ; reste à vérifier avec le modèle local**

Thème : [13-intrigues](00-contexte.md) · Index : [`BACKLOG_V3.2.md`](../../BACKLOG_V3.2.md)

- À la naissance d'une intrigue, l'IA reçoit le gabarit distribué (rôles avec leurs noms, motif, étapes en clair) et rend, en sortie structurée (V3.2-102), un nom, une phrase d'explication et le libellé de chaque indice.
- Passage par `ai_proposals` (règle 9) : le moteur refuse toute personne, tout lieu ou tout fait hors du casting et de la chronique, avec une seule nouvelle tentative au plus. Sans réponse valable, l'intrigue garde des libellés tirés du gabarit : elle ne bloque jamais.
- Le contenu du wiki inséré dans le prompt est encadré comme de la donnée (règle 10) ; `ai_usage_log` est écrit à chaque appel (règle 13).

**Critères d'acceptation**
- [x] Tests avec un faux fournisseur : un nom de PNJ inventé est refusé ; un échec de l'IA laisse l'intrigue jouable.
- [ ] Vérifié avec le modèle local (LM Studio).

**Dépend de.** V3.2-109, V3.2-102.

**Code fait (29 novembre), reste la vérification avec le modèle local.**
- `src/core/intrigues/dressing.ts` : les messages (données encadrées, règle 10), le schéma de l'outil `habiller_intrigue` et la validation.
  - Chaque indice doit recevoir un libellé, sans indice inconnu.
  - Un mot à majuscule au milieu d'une phrase doit appartenir au vocabulaire connu (noms du casting, ville, textes du gabarit). Sinon, c'est « noms hors du casting ».
- `src/server/ai/intrigueDressing.ts` : l'appel en sortie structurée, avec une nouvelle tentative au plus qui rappelle les raisons du refus. Le motif `dress_intrigue` est journalisé à chaque appel (règle 13).
- Dans le rattrapage (`habillerUneIntrigue`), une intrigue par passage est habillée : celle qui vient de naître, sinon une intrigue en cours restée sans habillage. Le modèle reçoit les vrais noms du casting, la sortie étant réservée au MJ.
- La sortie est consignée dans `ai_proposals` (règle 9), appliquée ou refusée avec ses raisons. L'habillage vit dans le bloc `intrigue` (`dressing`, facultatif).
- Il sert au nom de la fiche née, au titre et au résumé du dénouement dans la frise, aux libellés des indices posés, et à la vue MJ.
- 8 tests (`dressing.test.ts`, `intrigueDressing.test.ts`).
- Écart corrigé (29 novembre) : une intrigue habillée après sa naissance renomme sa fiche avec le nom donné par l'IA.
