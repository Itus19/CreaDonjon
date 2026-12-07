# ☐ V3.2-277 — Le DD d'un jet vient de ce qu'on vise et de la scène, pas d'un 15 par défaut · `L` · sans modèle IA · Modèle conseillé : Opus

Thème : [23-flux-et-quotas](00-contexte.md) · Index : [BACKLOG_V3.2.md](../../BACKLOG_V3.2.md)

**Objectif.** Depuis V3.2-272 (ADR 0145), un test que le lexique lit seul (« je fouille la pièce ») prend le palier « moyen », DD 15, faute de mieux. L'auteur veut que le moteur fixe le DD, mais finement, d'après la difficulté réelle, comme un MJ : la chose visée porte sa difficulté, la situation la module (choix du 7 décembre, fil « Accélérer le tour solo avec un seul appel d'IA », option « DD de la chose, puis conditions »). Une fois le ticket fait, crocheter une serrure de bonne facture la nuit sous la pluie donne DD 20 + 2, et non 15.

**À faire.**
- **ADR d'abord** (prolonge 0113 et 0145) : d'où vient le DD de base, la liste fermée des conditions et leur poids, l'ordre de priorité, le plafond (5 à 30), ce qui reste au modèle pour une phrase ambiguë (son palier sert de base quand aucune chose n'a de DD). À faire valider par l'auteur avant le code.
- **Le DD de la chose**, lu dans ce qui existe déjà avant d'inventer un champ : `conceal_dc` d'un objet caché (`inventory.ts`), le DD d'un indice (`clues.ts`, `concealed.dc`), un passage dissimulé (V3.2-81), le jet opposé d'un PNJ (V3.2-82), le niveau d'un sort à reconnaître (V3.2-147). Pour ce qui n'a aucun DD (mur, serrure, porte, coffre, animal), une table du noyau par qualité ou matière (serrure simple / bonne / maîtresse ; mur rugueux / lisse / glissant ; DMG 2024), tirée une fois à la création de la page et figée, comme le reste des fiches (le wiki l'emporte). Tout nouveau champ de bloc passe par `docs/SCHEMA.md` et la question à l'auteur.
- **Les conditions de la scène**, liste fermée et pure dans `src/core/rules` : lumière (pénombre, noir), météo dehors (pluie, neige, vent), hâte ou combat, outil adapté ou non (outils de voleur, corde), aide d'un présent. Chacune vaut ±2 ou ±5, ou l'avantage / le désavantage quand les règles 2024 le disent plutôt qu'un DD.
- **Où la cible se lit** : la cible choisie dans la barre, sinon la chose nommée dans la phrase (lexique), sinon aucune : DD de base 15 avec les seules conditions.
- Le détail du calcul (base, conditions, total) part dans le fait du jet, pour le récit, et reste caché à l'écran sauf `solo_show_outcome`.
- Règle 8 (le moteur chiffre, jamais le modèle), règle 16 (rien de dérivé n'est stocké : le DD se recalcule à chaque jet), ADR 0104 §4.

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [ ] Une serrure de bonne facture donne son DD, plus 2 sous la pluie dehors, moins 2 avec des outils de voleur (test du noyau).
- [ ] Une fouille dans une pièce où un objet est caché prend le `conceal_dc` de l'objet, plus la pénalité de pénombre (test).
- [ ] Sans chose visée ni condition, le DD reste 15 (ou le palier du modèle pour une phrase ambiguë) : rien ne change pour ces tours (test).
- [ ] Le fait du jet porte la base, chaque condition et le total (test).
- [ ] Aucun appel d'IA de plus par tour (test du verrou `turnIntent.noAi`).

**Dépend de.** V3.2-272 (fait). ADR à écrire d'abord.

**Ce qui a été fait** (à remplir à la clôture).
