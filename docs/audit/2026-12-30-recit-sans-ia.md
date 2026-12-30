# Audit du récit sans IA (30 décembre 2026)

Demande de l'auteur : être critique sur ce que le moteur écrit aujourd'hui, sur ce qui est prévu (thème 15, la plume du moteur), et sur ce qui manque pour approcher ce qu'une IA propose, sans alourdir l'application. Fil « Raconter sans IA ou avec une IA minuscule », Fable. Lecture du code sur `master` (e0dcf70) et une mesure faite dans le conteneur de Claude, pas sur la Surface.

## 1. Ce que le moteur écrit aujourd'hui

| Source | Volume | Où |
|---|---|---|
| Faits en phrases figées (`faits.push`) | 676 appels, dont 324 dans un seul fichier de 8 405 lignes | `src/server/services/soloNpcTurns.ts` surtout |
| Texte de scène (V4-226) | 177 chaînes | `src/i18n/sceneFr.ts` |
| Gestes, airs et voix des présents (V4-21) | 382 chaînes | `src/i18n/presentsFr.ts` |
| Répliques par manière de parler (V4-229) | 308 chaînes | `src/i18n/repliquesFr.ts` |
| Gestes du personnage reconnus (V4-23) | 286 chaînes | `src/i18n/gestesFr.ts` |
| Paroles, quêtes, conversation | 391 chaînes | `parolesFr.ts`, `quetesFr.ts`, `conversationFr.ts` |

Le contenu existe : environ 1 500 chaînes françaises écrites à la main. Ce qui manque est ce qui les assemble.

## 2. La mesure

`direLaScene` rejouée sur 4 000 tours (cent heures à 40 tours l'heure) dans une même auberge : une arrivée tous les huit tours, un geste de présent un tour sur deux, une allée ou venue un tour sur cinq, la pluie dehors.

| Mesure | Résultat |
|---|---|
| Temps de composition | 0,01 ms par tour |
| Tours sans aucun texte | 1 600 sur 4 000 (40 %) |
| Textes distincts | 1 589 sur 2 400 |
| **Moules de phrase distincts** (la phrase sans le nom, le geste ni l'air) | **55** |
| **Phrases dont le moule a déjà été lu dans les dix heures précédentes** | **99 %** |

Les huit moules les plus lus reviennent chacun 160 à 176 fois : « N G, l'air A. », « À cet instant, N G. », « De son côté, N, l'air A, G. », « Pendant ce temps, N G, l'air A. »…

Limites de la mesure : un seul lieu, les gestes du personnel d'auberge seulement, et le « moule » est ma façon de compter. Une vraie partie change de lieu et de gens ; le chiffre exact bougera, l'ordre de grandeur non. Les textes sont différents parce que les noms et les gestes changent, mais la **phrase** est toujours la même : c'est ce que l'œil fatigue à lire.

## 3. Ce qui va

- **La vitesse.** Un centième de milliseconde par tour. La plume peut coûter cinq cents fois plus et rester invisible.
- **La fidélité.** Rien de ce que j'ai lu n'invente. Les gestes ne sortent que si l'objet est sur la fiche, les heures sont respectées, les noms cachés le restent.
- **Le déterminisme.** Rejouer un tour redonne le même texte.
- **Le fonds.** Les gestes des présents sont justes et concrets (« passe un torchon sur le bois, sans y penser »). C'est la meilleure matière du lot.

## 4. Ce qui ne va pas

1. **Un seul rythme.** Presque toutes les phrases sont « sujet, verbe, complément », avec six ouvertures (« De son côté », « Pendant ce temps »…). Une IA varie la longueur et l'attaque des phrases ; c'est la première chose qui fait « machine ».
2. **Des phrases de fiche dans le récit.** « Ce qui se remarque d'abord : un comptoir ; un âtre. », « Le décor change : la salle commune, Le Fanal. », « Sa façon de parler : … ». Ce sont des étiquettes suivies d'une liste, pas des phrases.
3. **Les règles dans la prose.** 659 faits sur 676 portent une parenthèse : « (action bonus) », « (Discrétion : 14) », « — raté ». Le chiffre et le récit sont dans la même phrase, donc aucun des deux ne se lit bien.
4. **Le masculin par défaut.** Une centaine de faits (compte grossier, par motif) écrivent un pronom ou un possessif en dur (« où il se glisse », « à ses pieds », `"il"` écrit dans le code). C'est faux pour une partie des PNJ, et contraire à la règle d'écriture du projet.
5. **Le geste du personnage n'est pas raconté.** Sans IA, le fil montre la phrase tapée, puis des faits. Personne ne dit « tu pousses la porte ». C'est le plus grand écart avec un récit d'IA, et la conception du thème 15 ne le couvrait pas.
6. **Rien à la première vue.** Un lieu se décrit par deux repères ; une personne, par son nom. Le moteur a pourtant tiré ses traits (V4-31), son métier, la sorte et le rang du lieu.
7. **40 % de tours muets.** C'est voulu (ne pas remplir), mais un tour muet après une action du personnage se lit comme un oubli.
8. **Le lieu ne vit pas.** Les nouvelles, les rumeurs, les prix, les lois que le moteur calcule n'arrivent que si l'on interroge quelqu'un. Une IA aurait fait parler la table voisine.
9. **Un fichier de 8 405 lignes** porte la moitié des faits. Le convertir est le chantier le plus risqué du thème.

## 5. Critique de ce qui est prévu (thème 15)

La conception tient, avec six corrections.

1. **Trop de socle avant le premier texte lisible.** Dix-sept tickets, et l'ordre proposé ne donnait rien à lire avant le quatrième. Corrigé : V4-304 livre une **page de lecture** dès sa fusion, et l'auteur juge le ton avant que le reste parte.
2. **Le journal aurait grossi.** La spec gardait le fait typé, sa phrase par défaut et le texte. Sur cent heures, de l'ordre de 1,6 Mo aujourd'hui à 6 Mo (estimation, pas une mesure). Corrigé : la phrase par défaut se recalcule du fait et n'est plus stockée ; le fait se range en clés courtes ; V4-303 mesure et tient un plafond de deux fois le poids actuel par tour.
3. **Le rythme n'était écrit nulle part.** Ajouté au plan (spec §4) : deux phrases de suite n'ont pas la même attaque, et les longueurs alternent.
4. **Le corps du personnage manquait.** Fatigue, faim, froid, blessure, ivresse, peur : le moteur les porte, la plume ne les disait pas. Ajouté aux déductions sensibles (V4-307).
5. **Le geste du personnage, la première vue, la vie du lieu** : trois tickets nouveaux (V4-319, 320, 321).
6. **La conversion des faits** (V4-303) est notée `L` ; c'est plus près de `XL`. Elle se fait par un assistant unique (`fait(…)`) qui rend le fait et sa phrase, site par site, sous tests dorés, et la part mécanique peut aller à Sonnet.

## 6. Ce qu'une IA fait, et où la plume peut arriver

| Ce qu'une IA apporte | La plume | Par quoi |
|---|---|---|
| Raconter ce que fait le personnage | oui | V4-319 |
| Varier le rythme et les attaques | oui | V4-306 |
| Le détail sensible juste | oui, s'il a une cause | V4-307 |
| Décrire à la première vue | oui, d'après la fiche | V4-320 |
| Des voix distinctes | oui | V4-309, 310, 318 |
| Un lieu qui bruisse | oui, d'après les nouvelles et les prix | V4-321 |
| Se souvenir, faire écho | oui, d'après le journal | V4-311 |
| Résumer la séance d'avant | oui | V4-322 |
| La tournure qu'on n'attendait pas | en partie : autant qu'il y a de tournures écrites | V4-314 |
| Répondre à une action que le moteur ne comprend pas | non : le moteur demande (V4-25) | — |
| Inventer un détail gratuit, une digression | non, par principe | — |

Dit franchement : la plume peut atteindre le niveau d'un très bon jeu textuel écrit à la main, plus varié que Dwarf Fortress parce qu'elle accorde, lie et déduit. Elle n'aura pas la liberté d'une grande IA. L'écart restant se ferme de deux façons : le volume de tournures (V4-314), et le modèle minuscule qui reformule (V4-317), pour qui le voudra.

## 7. Alléger

- **La plume ne pèse rien en calcul** ; son seul coût est le poids au journal, traité au point 5.2.
- **Aucune dépendance** (ADR 0198).
- **L'ancien récit structuré peut partir.** `recit.ia_propose`, `soloNarrationProposal.ts`, l'ancien prompt et ses lectures (près de 800 lignes, et un second chemin à tenir) ne restent « que le temps que le moteur reprenne ce qu'il proposait » (ADR 0148). V4-323 le retire quand l'auteur le dit.
- **Les tournures ne partent pas au navigateur** : elles se lisent côté serveur. V4-304 le vérifie.

## 8. Recommandations, dans l'ordre

1. V4-304 (grammaire) avec sa page de lecture, puis V4-312 (banc). L'auteur lit avant d'aller plus loin.
2. V4-319 (le geste du personnage) : le plus grand gain visible.
3. V4-306 (plan et rythme) et V4-307 (sensible et corps).
4. V4-303 par familles, en commençant par ce qui se lit le plus (jets, gestes des présents), avec la correction du masculin par défaut.
5. V4-309 et V4-318 (voix, niveau de langue), V4-320 (première vue), V4-321 (vie du lieu).
6. V4-314 en continu, un lot derrière chaque brique.
7. V4-323 (retirer l'ancien récit) quand la plume a été jouée.
