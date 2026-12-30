# ☐ V4-312 — L'atelier des tournures et le banc de lecture : vérifier, compter, simuler trois cents heures · `M` · sans modèle IA · Modèle conseillé : Opus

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
- [ ] Une tournure fautive fait échouer `npm run test:unit` avec son nom.
- [ ] Le banc rend un taux de répétition par tranche d'heures et la liste des vingt situations les plus pauvres, et dit pour chaque cible de la spec §12 si elle est tenue.
- [ ] Le banc tourne en moins d'une minute, sans base ni réseau.

**Dépend de.** V4-304. À faire tôt : il guide V4-314.
