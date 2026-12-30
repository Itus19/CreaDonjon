# ☑ V4-312 — L'atelier des tournures et le banc de lecture : vérifier, compter, simuler trois cents heures · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [15-la-plume-du-moteur](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Spec.** `specs/plume-du-moteur.md` §12 · ADR 0198.

**Objectif.** Rien ne dit aujourd'hui si le texte s'épuise au bout de dix heures ou de trois cents. Une fois le ticket fait, un vérificateur refuse une tournure fautive, un compteur dit où la plume est pauvre, et un banc tire des milliers de tours pour mesurer la répétition.

**À faire.**
- Le vérificateur (dans les tests) : symboles et conditions connus, mots au lexique, aucune préposition mal placée devant un nom, aucune tournure qui affirme un fait qu'elle ne reçoit pas, écriture épicène quand le genre n'est pas donné.
- Le compteur : pour chaque situation (sorte de fait × registre × conditions), combien de textes distincts la plume peut produire. Les situations sous le seuil sortent en liste : c'est la commande d'écriture de V4-314.
- Le banc de lecture (`npm run plume:banc`), sans base ni modèle : rejoue des tours tirés à graine fixe (ou une partie du banc de partie entière, V4-262, quand il existe) et rend le taux de phrases déjà lues, heure par heure, sur l'équivalent de trois cents heures.
- La page de lecture de V4-304 devient une commande du banc.

- Reprendre la mesure de l'audit comme point de départ : 55 moules de phrase sur cent heures dans un même lieu, 99 % de moules déjà lus dans les dix heures. Le banc compte les **moules** (la phrase sans ses noms ni ses cases), pas seulement les textes.

**Sous-tâches Haiku** : lancer le banc et reporter les chiffres dans le ticket.

**Critères d'acceptation**
- [x] Une tournure fautive fait échouer `npm run test:unit` avec son nom.
- [x] Le banc rend un taux de répétition par tranche d'heures et la liste des vingt situations les plus pauvres, et dit pour chaque cible de la spec §12 si elle est tenue.
- [x] Le banc tourne en moins d'une minute, sans base ni réseau.

**Dépend de.** V4-304. À faire tôt : il guide V4-314.

**Ce qui a été fait** (30 décembre 2026).
- **Le vérificateur** (`src/core/plume/verifier.ts`) refuse aussi une préposition ou un article devant une case, et un « tu » ou un « vous » hors d'une réplique. Il nomme la tournure. Le mot absent du lexique s'y ajoute avec le lexique (V4-305), le registre avec V4-308.
- **Le compteur et le banc** (`src/core/plume/banc.ts`, `npm run plume:banc`) : trois cents heures (12 000 tours) lues en moins de deux secondes. `-- toutes` donne la commande d'écriture entière de V4-314, `-- page` la page de lecture.
- **Le classement** : une situation pauvre passe d'autant plus haut que ses phrases sont relues souvent. Trois phrases pour la grêle pressent moins que six pour un geste.

**Les premières mesures** (partie d'essai : huit lieux, vingt-deux personnes, ni combat ni jet).

| Mesure | Cible | Mesurée | Tenue |
|---|---|---|---|
| Moules par situation ordinaire | 12 | 3 dans la plus pauvre | non |
| Moules par situation fréquente | 40 | 5 dans la plus pauvre (arrivée), 6 par geste | non |
| Phrase relue à moins de vingt tours | jamais | 1 497 sur 25 600 (5,8 %) | non |
| Phrase relue au mot près en dix heures | moins de 5 % | 39,9 % | non |
| Temps d'un tour | 5 ms | 0,03 ms | oui |

259 moules en tout, 93 % déjà lus dans les dix heures d'avant ; les 136 situations sont toutes sous leur cible. L'audit comptait 55 moules et 99 % : il ne lisait qu'une auberge, sans les répliques. Le plateau est atteint vers la dixième heure. Les cibles restent telles quelles : elles disent où aller. La partie d'essai a peu de lieux et de gens, ce qui gonfle les redites au mot près ; elle s'enrichira avec le banc de partie entière (V4-262).
