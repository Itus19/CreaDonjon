# ☐ V4-166 — Recaser chaque geste de combat déjà codé dans l'écran de bataille · `M` · sans modèle IA · Modèle conseillé : Opus (relevé : Haiku ; lignes directrices : Fable)

Thème : [05-toutes-les-regles-jouables](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md)

**Objectif.** Demandé par l'auteur le 12 décembre 2026. Les tickets « toutes les règles jouables » ont ajouté, un par un, des fenêtres, bandeaux, pastilles et rangées à l'outil Initiative et à l'écran des joueuses (réactions, sauvegardes, concentration, zones, déplacement forcé, Se tenir prêt…). Le nouvel écran de bataille (V4-157, V4-158, V4-162, V4-163) change leur place. Aucun de ces gestes ne doit se perdre, ni rester à l'ancien endroit, ni s'afficher en double.

**Maquette validée** : `/mnt/project-files/poser-les-jetons/maquette-ecran-de-bataille.html`.

**À faire, en deux temps.**

1. **Avant de coder V4-158** : compléter le relevé ci-dessous d'après le code (un geste par ligne : le composant, qui le voit, où il va). Tout geste sans place évidente se montre à l'auteur en esquisse.
2. **Après V4-158 et V4-163** : rejouer chaque ligne à l'écran (comptes de test, `docs/TESTS.md`), côté MJ et côté joueuse, et cocher. Un écart devient un correctif dans ce ticket, ou un ticket nommé.

**Règle de placement** (décidée avec l'auteur) :
- Ce qu'on **demande** à quelqu'un (réaction, sauvegarde, concentration, choix d'une cible, placement) arrive en **fenêtre** : feuille du bas chez la joueuse, bandeau doré + fenêtre chez le MJ, et ligne dans l'onglet « En attente ». La première réponse ferme l'autre (V4-162).
- Ce qu'on **peut faire** à son tour est un **bouton du volet** (onglet Actions, Sac ou Magie), avec son « i » (V4-164).
- Ce qui **dure** (zone, aura, état, concentration, marque) se lit sur le **plan** et dans l'onglet « Zones et effets » ; un état est une pastille de la capsule des états.
- Ce qui **s'est passé** va au **journal** (MJ) et à l'historique (joueuses, vue filtrée).

**Relevé de départ** (à vérifier et compléter ; les noms de composants sont ceux du 12 décembre) :

| Geste | Aujourd'hui | Dans l'écran de bataille |
|---|---|---|
| Jets d'initiative, invitation | `InvitationInitiative`, `BandeauCombat` | Fenêtre chez la joueuse ; « En attente » + saisie par le MJ |
| Sauvegarde demandée à un PJ (sort, zone, monstre) | `BandeauSauvegarde`, `ListeSauvegardesMj`, `SaisieVraiDe` | Fenêtre des deux côtés (V4-162), dé de la table (V4-159) |
| Jet de concentration après des dégâts | à relever (PJ : demande ; monstre : `concentrationDesPnj`) | Fenêtre pour un PJ ; automatique et journal pour un monstre ; pastille « Concentration » dans les états |
| Attaque d'opportunité | `OffreOpportunite` | Fenêtre des deux côtés |
| Réaction à un jet ou à un événement (Bouclier, Châtiment, Attaque sournoise, Représailles, Inspiration bardique, Contresort) | `OffreReaction`, `BandeauReaction` | Fenêtre des deux côtés ; pour un allié (V4-153), chacun la sienne |
| Se tenir prêt, rappel du déclencheur | `SeTenirPret`, `RappelPret` | Bouton d'action de base ; le rappel en fenêtre + « En attente » |
| Actions communes (Esquiver, Foncer, Aider…) | `CombatJoueur`, menu « Action… » de `LigneParticipant` | Actions de base expliquées du volet |
| Sorts et actions de monstre | `RangeesLancer`, `ActionsParticipant` | Onglet Actions / Magie du volet du monstre |
| Sort de zone, cibles cochées, « Épargné » | `OutilDes` (« Cibler ») | Inchangé dans l'outil de dés ; les cibles d'après le plan |
| Poser une zone, se libérer d'une zone | `PoseZone`, `SeLibererDeZone`, `RangeeDegager` | Pose sur le plan ; « Se libérer » en bouton du volet quand on est pris |
| Déplacement forcé, téléportation | `FenetreDeplacement`, `PoseTeleportation` | Fenêtre au centre gardée ; « Choisir sur le plan » pointe la grille |
| Créature convoquée ou pilotée | `CreaturePilotee` | Une ligne de l'ordre du tour ; son volet à la sélection |
| États posés à la main, « par qui ? » | `LigneParticipant` | Capsule des états du volet (« + », ×) |
| Pastilles de classe (Rage, Métamagie, Frappe malicieuse…) | `usePastillesDuBarbare`, `usePastillesDeLEnsorceleur`, outil de dés | Inchangées dans l'outil de dés ; ressources dans l'`Egaliseur` |
| Lumière, « Plein soleil », « Dans l'aura de… » | pastilles de l'outil Initiative, ligne d'un allié | Barre du haut ; l'aura se lit sur le plan dès qu'il y a des jetons |
| À terre à 0 PV, jets contre la mort | à relever | Fenêtre à son tour ; état en pastille |

**Critères d'acceptation**
- [ ] Le relevé couvre chaque composant de `components/shell/combat`, `initiative`, `reaction`, `sauvegarde` et les poses de `components/blocks`.
- [ ] Chaque ligne est rejouée côté MJ et côté joueuse dans le nouvel écran ; aucune fenêtre n'apparaît en double, aucune ne manque.
- [ ] Une demande faite à un PJ se répond des deux côtés ; un monstre ne demande rien à personne.
- [ ] `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V4-158, V4-162, V4-163 (le relevé se fait avant, le contrôle après).

**Ce qui a été fait** (à remplir à la clôture).
