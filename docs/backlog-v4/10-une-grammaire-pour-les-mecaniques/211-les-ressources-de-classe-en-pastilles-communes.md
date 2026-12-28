# ☐ V4-211 — Les ressources de classe en pastilles, sans fichier par classe · `S` · sans modèle IA · Modèle conseillé : Sonnet

Thème : [10-une-grammaire-pour-les-mecaniques](00-contexte.md) · Index : [BACKLOG_V4.md](../../BACKLOG_V4.md) · Grammaire : [grammaire-des-mecaniques.md](../../../specs/grammaire-des-mecaniques.md)

**Objectif.** Quatre hooks (`usePastillesDuBarbare`, du moine, du rôdeur, de l'ensorceleur) portent chacun une classe. Une fois le ticket fait, un seul lit les pastilles dans les fiches de règle, pour toute classe, y compris celles du Manuel et les règles maison.

**À faire.**
- Forme : l'option au jet (§2.5) et la pastille sur la créature (§2.6).
- Un hook commun qui déduit les pastilles des briques de la fiche ; aucun nom de classe dans l'interface.
- Si une brique manque pour le dire en donnée, s'arrêter et le signaler (pas de liste en dur).

**Sous-tâches Haiku** : libellés ; planche du catalogue ; lancer les vérifications.

**Critères d'acceptation**
- [ ] Les quatre classes gardent leurs pastilles (tests existants).
- [ ] Une recherche de noms de classe dans `components/` ne rend plus ces hooks.
- [ ] `npm run typecheck && npm run lint && npm run test` passent.

**Dépend de.** V4-200.

**Ce qui a été fait** (à remplir à la clôture).

**Relevé du 27 décembre 2026 : arrêté, une brique manque.** Les quatre hooks ne peuvent pas se réunir en lisant les fiches :
- plusieurs options n'ont aucune brique, elles sont jouées en code (Coup brutal, Proie supérieure, Briseur de hordes, Métamagie, Coup au but, les bottes en plus) ;
- chaque pastille coche un champ à part de la demande de jet (`reckless`, `brutal`, `sacred`, `monkStrike`…, `lib/ui/jetCibleOutil.ts`), et aucune fiche ne dit à quel jet une option se propose.

Il faudrait une brique « option au jet » (le jet visé, le libellé, ce qu'elle demande au serveur), la conversion des fiches et un réimport. Ce ticket ne la crée pas sans accord.
