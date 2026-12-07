# ☑ V3.2-237 — Le format du fichier de sauvegarde · `M` · sans modèle IA · Modèle conseillé : Opus (lignes directrices : Fable)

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
- [x] Le schéma accepte une sauvegarde complète d'exemple et refuse un en-tête incomplet (tests du noyau).
- [x] `compareSaves` est couvert pour les quatre réponses, dont la divergence.
- [x] La liste des tables, dedans ou dehors avec la raison, est écrite dans ce ticket.
- [x] `src/core` n'importe rien du réseau (règle 19).

**Dépend de.** Rien.

**Ce qui a été fait.** 7 décembre 2026 (fil « Coder la sauvegarde de partie en fichier »).

- **Un écart au ticket, choisi par l'auteur** (carte du 7 décembre) : le monde n'est pas porté par le format d'export de monde mais **en lignes exactes**, table par table. L'export de monde renumérote à l'import, rabat les visibilités « campagne » et « compte » sur « MJ », et ne porte ni cartes, ni vrais noms, ni fiches supprimées, ni images : une partie rechargée n'aurait pas été la même. Ligne ajoutée à l'ADR 0140.
- `src/core/saves/tables.ts` : les 43 tables du fichier, dans l'ordre d'écriture, avec leurs colonnes, leurs colonnes de compte (recalées à l'import) et les 29 tables dehors, chacune avec sa raison. Un test confronte cette liste aux types générés de la base : une table ou une colonne nouvelle fait échouer les tests tant qu'elle n'a pas dit si elle entre dans le fichier.
- `src/core/saves/gameSave.ts` : `zGameSave` (en-tête strict, une ligne porte exactement les colonnes de sa table), `readGameSave` (point de conversion des versions antérieures, refus d'une version plus récente avec une phrase claire), `journalOrder`, `saveVersion`, `compareSaves`, puis pour la reprise `rebaseGameSave` et `missingEntityReferences`. 30 tests.
- **`compareSaves`** : avec les deux journaux, la réponse est exacte (la plus récente est celle dont le journal prolonge l'autre, sinon divergentes) ; avec les seuls en-têtes, une version n'est plus récente que si elle part exactement de l'autre (`basedOn`), sinon divergentes. Le « numéro du dernier tour » compte les actions de la personne qui joue ; l'identité d'une version est le dernier événement du journal.

**Les tables, dedans ou dehors** (le détail et les colonnes sont dans `tables.ts`) :

| Dedans | |
|---|---|
| Le monde | `worlds`, `entities` (fiches supprimées comprises), `entity_mechanical_revisions`, `blocks`, `relations`, `entity_true_names`, `assets` (la ligne, pas l'image), `block_images`, `entity_assets`, `map_layers`, `map_regions`, `map_pins`, `entity_templates` (ceux du monde), `world_radio_stations`, `personality_events` |
| La partie | `campaigns`, `campaign_members`, `campaign_characters`, `campaign_entity_snapshots`, `sessions`, `session_events`, `session_event_gm_details`, `scene_states`, `combats`, `combat_participants`, `entity_runtime_state`, `entity_active_effects`, `entity_discoveries`, `entity_facet_discoveries`, `entity_attitudes`, `attitude_events`, `npc_knowledge`, `ai_proposals` (les hauts faits, titres et l'agenda les citent), `pc_deeds`, `pc_titles`, `life_agenda`, `dice_rolls`, `roll_requests`, `roll_request_gm_details`, `save_requests`, `map_region_reveals`, `session_journal_entries`, `campaign_encounters` |

| Dehors | Raison |
|---|---|
| `rulesets`, `ruleset_entries`, `ruleset_entry_blocks`, `ruleset_entry_refs`, `ruleset_entry_translations`, `ruleset_overrides` | Les règles : l'en-tête nomme les rulesets, il ne les copie pas |
| `ai_usage_log` | Reste dans la base où les appels ont eu lieu (règle 13) |
| `ai_providers`, `ai_provider_choices`, `account_reset_tokens`, `share_links`, `campaign_invites` | Clés et jetons |
| `profiles`, `app_identity`, `player_title_tiers`, `background_images`, `world_members`, `entity_grants` | Le compte ou l'app, pas la partie ; seul le propriétaire voyage, recalé |
| `entity_revisions` | L'historique des modifications du wiki : rien n'en dépend pour reprendre, et c'est le plus lourd |
| `chunks`, `embedding_queue` | Valeurs dérivées (règle 16), recalculées |
| `campaign_chat_messages`, `campaign_chat_reads`, `session_reads`, `availability_requests`, `availability_declines`, `real_sessions`, `real_session_availabilities` | La table humaine ou l'affichage, sans objet en solo |
| `roll_windows` | Ne s'écrit que par une fonction du moteur et ne dure qu'un tour : sauvegarder entre deux tours ; l'export prévient si une fenêtre est ouverte |
