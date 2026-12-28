# ☑ V4-211 — Les ressources de classe en pastilles, sans fichier par classe · `S` · sans modèle IA · Modèle conseillé : Opus

Thème : [10-une-grammaire-pour-les-mecaniques](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md) · Grammaire : [grammaire-des-mecaniques.md](../../../specs/grammaire-des-mecaniques.md)

**Objectif.** Quatre hooks (`usePastillesDuBarbare`, du moine, du rôdeur, de l'ensorceleur) portent chacun une classe. Une fois le ticket fait, un seul lit les pastilles dans les fiches de règle, pour toute classe, y compris celles du Manuel et les règles maison.

**À faire.**
- Forme : l'option au jet (§2.5) et la pastille sur la créature (§2.6).
- Un hook commun qui déduit les pastilles des briques de la fiche ; aucun nom de classe dans l'interface.
- Si une brique manque pour le dire en donnée, s'arrêter et le signaler (pas de liste en dur).

**Sous-tâches Haiku** : libellés ; planche du catalogue ; lancer les vérifications.

**Critères d'acceptation**
- [x] Les quatre classes gardent leurs pastilles (tests existants).
- [x] Une recherche de noms de classe dans `components/` ne rend plus ces hooks.
- [x] `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V4-200.

**Ce qui a été fait** (27 décembre 2026). La brique manquante d'abord, puis les écrans.
- **La brique A14 « option au jet »** (bloc `roll_options`, ADR 0190) : une fiche dit à quel jet elle propose une option, son libellé, et ce que cocher demande, un geste du moteur ou une activation de la même fiche. Données du SRD écrites pour les dix-sept fiches concernées (`data/srd/roll-options-2024.json`).
- **Un seul crochet**, `useOptionsAuJet`, pour la fiche, le solo et l'écran du MJ. Les quatre crochets par classe et leurs listes en dur sont supprimés, ainsi que leurs vingt-sept libellés.
- **Une règle maison a ses pastilles sans code** : l'option cochée joue une activation de sa fiche au moment du jet, vérifiée par le serveur (`optionsAuJetALaTable`). Elle se saisit dans l'éditeur de fiche et se lit sur le wiki.
- **Changements visibles** : la fiche du personnage propose aussi Surcharge, l'épargne du Façonneur de sorts, l'Intervention divine et la relance du Sort ciblé, jusqu'ici réservées à l'écran du MJ ; Arme sacrée et Coup au but ne se proposent plus à mains nues.
- **Un défaut corrigé** : les choix d'une sous-classe, rangés sous `hunter.hunter-hunters-prey…`, n'étaient pas toujours reconnus par le moteur (`choixParRegle`).

**Après la fusion** : réimporter `Features` et `Spells`. Entre le déploiement et le réimport, les pastilles des classes n'apparaissent pas.

**Relevé du 27 décembre 2026, avant la brique.** Les quatre hooks ne peuvent pas se réunir en lisant les fiches :
- plusieurs options n'ont aucune brique, elles sont jouées en code (Coup brutal, Proie supérieure, Briseur de hordes, Métamagie, Coup au but, les bottes en plus) ;
- chaque pastille coche un champ à part de la demande de jet (`reckless`, `brutal`, `sacred`, `monkStrike`…, `lib/ui/jetCibleOutil.ts`), et aucune fiche ne dit à quel jet une option se propose.
