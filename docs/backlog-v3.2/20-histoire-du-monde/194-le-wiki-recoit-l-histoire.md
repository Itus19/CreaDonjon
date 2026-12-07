# ☑ V3.2-194 — Le wiki reçoit l'histoire : section Histoire, royaumes disparus, ruines · `M` · sans modèle IA · Modèle conseillé : Opus (lignes directrices : Fable)

Thème : [20-histoire-du-monde](00-contexte.md) · Index : [BACKLOG_V3.2.md](../../BACKLOG_V3.2.md)

**Objectif.** Options b et c, choisies par l'auteur le 7 décembre (les figures viennent avec V3.2-200). L'histoire ne vit que dans la frise : la page d'une ville ne dit pas qu'elle a été prise deux fois, et une ruine n'existe nulle part.

Spec : [`specs/histoire-du-monde.md`](../../../specs/histoire-du-monde.md) · ADR 0137.

**À faire.**
- Une section « Histoire » réservée au MJ (segments `gm`, règle 5) sur les pages d'États et de villes, écrite depuis le tamis.
- Les royaumes disparus : page faction avec bloc `timeline`, née à la découverte (nommée par un PNJ, une ruine, un livre).
- Les ruines naissent à la découverte comme les lieux de la carte (V3.2-155) ; leur page dit leur histoire au MJ.
- Rédaction en prose par l'IA sur demande du MJ, par proposition (règles 9 et 10).

**Lignes directrices (Fable, 7 décembre).** Règles communes : spec §12, et §7.3. Ticket d'écran en partie : **esquisses d'abord** pour la section « Histoire » si elle ajoute un élément d'interface.

- **Une seule source** : la section « Histoire » d'une page se construit depuis le résumé compact (V3.2-193) par une fonction pure du noyau (`histoireDe(ville | État, résumé, frise)` rend une liste datée). Rien n'est recalculé depuis le journal au moment d'afficher.
- **Écrite, pas calculée à l'affichage** : la section est un segment `gm` écrit sur la page à la naissance de la page (ou à l'import, pour les pages qui existent déjà), en une écriture par page. Dire le coût dans `docs/QUOTAS.md` : une écriture par page de ville et d'État, à l'import seulement.
- **Sécurité** (règles 5 et 6) : visibilité `gm` filtrée côté serveur ; le test de visibilité lit la page avec un compte de test qui joue et vérifie que la section est absente de la réponse, pas seulement masquée.
- **Royaumes disparus et ruines** : ils ne sont pas des pages tant qu'ils ne sont pas découverts. La découverte passe par le chemin de V3.2-155 (lieux de la carte nés à la découverte) : une ruine naît quand le personnage passe à portée de son emplacement ou qu'un texte validé la nomme ; un royaume disparu, quand une ruine, un PNJ ou un livre le nomme. La page naît avec son histoire (segment `gm`) et, pour un royaume, un bloc `timeline`.
- **Ce que la personne qui joue apprend** : la naissance de la page ne révèle que le nom et l'emplacement ; l'histoire reste au MJ et se dévoile par le récit (ADR 0104 §3).
- **La prose par l'IA** : sur demande du MJ seulement, par une proposition (`ai_proposals`, règle 9) ; le prompt reçoit la liste datée entre balises de donnée (règle 10), avec la consigne de ne rien ajouter ; la validation refuse une prose qui cite une année ou un nom absent de la liste.
- **Pas de migration prévue** : segments et blocs existants. Si un besoin de schéma apparaît, s'arrêter et montrer le SQL complet.

*Tests.* Ceux du ticket, plus : `histoireDe` d'une ville prise deux fois liste ses trois maîtres dans l'ordre ; une ruine déjà née ne renaît pas (idempotence) ; la proposition de prose qui invente une date est refusée.

**Sous-tâches Haiku** : Planche du catalogue si la section « Histoire » ajoute un élément d'interface (esquisses d'abord).

**Critères d'acceptation**
- [x] La page d'une ville prise pendant l'histoire liste ses maîtres successifs dans une section réservée au MJ, absente de la vue publique (test de visibilité).
- [x] Une ruine proche du personnage naît à son passage (test d'intégration sobre, compte de test existant).

**Dépend de.** V3.2-193.

**Ce qui a été fait** (7 décembre, en trois PR).

*PR 1 sur 3 (7 décembre)* : `histoireDe(sujet, résumé, frise, monde)` (`src/core/worldgen/history/histoire.ts`) rend la liste datée d'une ville ou d'un État. Les titres de la frise passent d'abord, puis le résumé comble les trous ; une section a au plus 60 lignes. `blocHistoire` l'écrit en bloc `text` titré « Histoire », dont chaque paragraphe et le bloc lui-même sont réservés au MJ. Aucun élément d'interface nouveau, donc pas d'esquisse : c'est le bloc texte existant. La section s'écrit à l'import, pour les pages d'États et de villes notables, et à la découverte d'une ville (`creerLesPagesDesVilles`). Test d'intégration `histoireWikiRls` : le MJ lit la section, la personne qui joue ne la reçoit pas.

*PR 2 sur 3 (7 décembre)* : les ruines naissent à l'arrivée dans une ville de la carte (`faireNaitreAlentour`), dix au plus, quand elles sont à une journée de marche (`ruinesAPortee` : la route jusqu'à la ville de la carte la plus proche, plus la distance de la ruine). Chacune fait naître le royaume disparu qui la tenait en dernier (`royaumesNommesParLesRuines`) : page de faction masquée, « Histoire » et frise réservées au MJ, la ruine rattachée à lui. La carte retient `ruinPages` et `fallenStates` : rien ne renaît. Écart : le PNJ ou le livre qui nomme un royaume n'est pas branché (il faut un texte validé du récit) ; la ruine est pour l'instant le seul chemin. Test d'intégration `ruinesWikiRls`.

*PR 3 sur 3 (7 décembre)* : la prose par l'IA passe par l'assistance rédactionnelle existante (V1-F3), sans élément d'interface nouveau. Sur un bloc titré « Histoire », la route `writing-assist` appelle `proposeHistoireProse` : le prompt reçoit la liste datée du bloc entre balises de donnée (règle 10), avec la consigne de ne rien ajouter, puis la consigne du MJ. `verifierProseHistoire` (`src/core/ai/histoireProse.ts`) refuse une prose qui cite un nombre ou un nom absent de la liste (casse et accents ignorés ; en tête de phrase, un mot d'ouverture courant passe). Une prose refusée s'écrit `rejected` avec ce qu'elle invente, et l'encart le dit. Une prose acceptée s'ajoute à la fin de la section, réservée au MJ. Coût : un appel d'IA par demande du MJ (`assist_writing`), une ligne `ai_proposals` ; aucun chargement nouveau.
