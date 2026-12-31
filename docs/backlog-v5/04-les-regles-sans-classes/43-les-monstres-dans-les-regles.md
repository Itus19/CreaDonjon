# ☑ V5-43 — Les monstres du SRD dans les règles sans classes · `M` · sans modèle IA · Modèle conseillé : Opus

Thème : [04-les-regles-sans-classes](00-contexte.md) · Index : [BACKLOG_V5.md](../../BACKLOG_V5.md)

**Objectif.** Une fois le ticket fait, un bloc du SRD se bat contre un personnage sans classe, et son danger s'affiche sans niveau (§6, §9).

**À faire.**
- Rabattre les six sauvegardes sur les quatre compétences de fond, à la lecture, sans toucher aux données.
- Le danger calculé des nombres du bloc (points de vie, CA, dégâts par round), affiché en comparaison du personnage.
- Lire d'abord `specs/regles-sans-classes.md` (les sections citées) et l'ADR 0221.

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [x] Un sort de Volonté contre un bloc du SRD prend sa meilleure sauvegarde d'Intelligence, Sagesse ou Charisme (test).
- [x] Aucune fiche du SRD n'est modifiée (règle 18).

**Dépend de.** V5-21.

**Ce qui a été fait** (31 décembre 2026).
- `src/core/rules/creatureSansClasse.ts` : une copie du bloc, faite à la lecture au seul point qui sert toutes les fiches de créature (`getRuleEntryForWorld`). Intelligence, Sagesse et Charisme y valent la meilleure des trois ; Force, Dextérité et Constitution gardent leur nombre. Un PNJ né dans une telle partie reçoit donc une fiche déjà rabattue.
- **Le danger** : dégâts par round (multiattaque, un souffle un round sur trois, actions légendaires) et bonus d'attaque, calculés du bloc. Face au personnage, le nombre de rounds pour coucher la créature et celui qu'il lui faut donnent cinq crans : sans danger, à portée, à égalité, danger, danger mortel.
- **À l'écran**, des puces remplacent le FP et ses PX (« Pour Aldric : danger mortel », « Tombe en 24 rounds, l'emporte en 1 round »), sur la page de règle, sa fenêtre et la fiche de combat du MJ. Qui joue se compare à son personnage, qui mène au groupe. Mêmes puces que la fiche de créature : la planche ne change pas.
- Limites : le constructeur de rencontres compte toujours en FP et en niveaux (un budget de PX n'a pas de sens ici ; V5-46 l'accorde au monde) ; les trois mesures ne comptent ni les états ni les sorts d'une créature.
