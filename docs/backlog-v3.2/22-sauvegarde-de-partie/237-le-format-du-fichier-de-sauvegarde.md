# ☐ V3.2-237 — Le format du fichier de sauvegarde · `M` · sans modèle IA · Modèle conseillé : Opus (lignes directrices : Fable)

Thème : [22-sauvegarde-de-partie](00-contexte.md) · Index : [BACKLOG_V3.2.md](../../BACKLOG_V3.2.md)

**Objectif.** Aujourd'hui, seul un monde s'exporte ; l'état de la partie reste dans la base. Une fois le ticket fait, un schéma décrit tout ce qu'il faut pour reprendre une partie solo là où elle en était, et rien de plus.

**À faire.**
- Dans `src/core/schemas/` (tests d'abord), un schéma Zod `GameSave` : un **en-tête** (version du format, identifiant stable de la partie, numéro du dernier tour, version dont cette sauvegarde part, date, nom de la machine), le **monde** (le `WorldExport` existant, réutilisé tel quel) et l'**état de la partie**.
- Dresser la liste des tables de l'état de la partie en lisant les sections de `docs/SCHEMA.md` concernées, et la consigner dans le ticket. Point de départ à confirmer : la campagne et ses réglages (`table_settings`), `campaign_characters`, `sessions`, `session_events` et leurs détails de MJ, `scene_states`, `combats` et `combat_participants`, `entity_runtime_state`, `entity_active_effects`, `entity_discoveries`, `entity_facet_discoveries`, `entity_attitudes`, `attitude_events`, `npc_knowledge`, `personality_events`, `pc_deeds`, `pc_titles`, `life_agenda`, `dice_rolls`, `roll_windows`, `map_region_reveals`, `entity_true_names`. Pour chaque table : dedans, ou dehors avec la raison.
- Une fonction pure `compareSaves(a, b)` qui rend « a plus récente », « b plus récente », « identiques » ou « divergentes » d'après les en-têtes (ADR 0140, point 4).
- Dehors par décision : les règles (le fichier nomme le ruleset), les valeurs dérivées (règle 16), les clés et jetons, `ai_usage_log`, les images elles-mêmes (le fichier les référence, V3.2-242 les transporte).
- Une sauvegarde d'une version antérieure du format doit rester lisible : prévoir la conversion à la lecture, comme `WORLD_EXPORT_FORMAT_VERSION`.

**Sous-tâches Haiku** : rien.

**Critères d'acceptation**
- [ ] Le schéma accepte une sauvegarde complète d'exemple et refuse un en-tête incomplet (tests du noyau).
- [ ] `compareSaves` est couvert pour les quatre réponses, dont la divergence.
- [ ] La liste des tables, dedans ou dehors avec la raison, est écrite dans ce ticket.
- [ ] `src/core` n'importe rien du réseau (règle 19).

**Dépend de.** Rien.

**Ce qui a été fait** (à remplir à la clôture).
