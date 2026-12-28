import "server-only";
import type { RaisonSansNarration } from "@/src/core/ai/providerError";

export type AiCompletionRole = "system" | "user" | "assistant";

export interface AiCompletionMessage {
  role: AiCompletionRole;
  content: string;
}

export interface AiToolDefinition {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
}

export interface CompletionRequest {
  messages: AiCompletionMessage[];
  tools?: AiToolDefinition[];
  maxOutputTokens?: number;
  /** V3.2-102 — la température d'échantillonnage ; absente, celle du fournisseur. */
  temperature?: number;
  /**
   * V3.2-102 — la réponse DOIT être l'entrée de l'unique outil fourni. Un
   * fournisseur local la contraint alors par schéma JSON (`response_format`),
   * ce qui empêche un petit modèle de casser le format ; elle revient quand
   * même dans `toolCalls`, l'appelant ne voit aucune différence.
   */
  structuredOutput?: boolean;
  /**
   * V3.2-272 (ADR 0145) — demander une réponse sans « réflexion » (`<think>`)
   * au modèle qui en a une : un classement ou un récit n'en ont pas besoin,
   * et un modèle local y passait l'essentiel de son délai. Un fournisseur qui
   * ne sait pas l'éteindre l'ignore.
   */
  disableThinking?: boolean;
  /** V4-26 — tombe quand cet appel doit céder sa place au récit ; un fournisseur qui ne sait pas s'arrêter l'ignore. */
  signal?: AbortSignal;
}

export interface AiToolCall {
  name: string;
  input: unknown;
}

export interface CompletionResult {
  text: string;
  toolCalls: AiToolCall[];
  inputTokens: number;
  outputTokens: number;
  cachedTokens: number;
  /** V4-18 — la réponse diffusée s'est arrêtée avant la fin : `text` est ce qui était arrivé. */
  coupe?: RaisonDeCoupure;
}

/** V4-18 — pourquoi une réponse diffusée s'est arrêtée en route : le modèle s'est tu, ou la liaison est tombée. */
export type RaisonDeCoupure = Extract<RaisonSansNarration, "delai" | "echec">;

export interface AiCapabilities {
  toolCalls: boolean;
  contextWindow: number;
  embedDim: number;
  /** Propriete de confidentialite, pas une capacite technique (specs/cible-locale-et-ia.md §4.5) : conditionne l'acces au collage assiste de contenu d'ouvrage possede par l'utilisateur, qui ne doit jamais quitter la machine. */
  isLocal: boolean;
}

/**
 * Interface unique derriere laquelle vivent les fournisseurs de modele —
 * Ollama et LM Studio partagent un adaptateur compatible OpenAI, le
 * troisieme est l'API distante (specs/cible-locale-et-ia.md §3). Aucun appel
 * d'IA hors de `src/server/ai/` (CLAUDE.md regle 16 ter) : c'est le seul
 * type que le reste du code est autorise a connaitre, et tout appel passe
 * par `runAiCompletion`/`runAiEmbedding` (./callAi.ts), jamais directement.
 */
export interface AiProvider {
  readonly model: string;
  /** V4-26 — le serveur local qui ne sert qu'une demande à la fois (`fileLocale.ts`) ; absent pour un fournisseur distant. Le récit et l'embedding d'un même serveur partagent leur file. */
  readonly file?: string;
  complete(request: CompletionRequest): Promise<CompletionResult>;
  /**
   * V4-18 (ADR 0148, point 7) — la même complétion, en texte simple, rendue au
   * fil de l'eau : `surMorceau` reçoit chaque bout de texte dès qu'il arrive.
   * Une coupure APRÈS le premier mot rend ce qui est arrivé, avec `coupe` ;
   * avant, elle jette comme `complete`.
   */
  completeEnFlux(request: CompletionRequest, surMorceau: (texte: string) => void): Promise<CompletionResult>;
  embed(texts: string[]): Promise<number[][]>;
  capabilities(): AiCapabilities;
}

/**
 * Un appel refusé ou perdu par le fournisseur, avec sa raison lisible par
 * l'écran (crédit épuisé, clé refusée, délai dépassé…). Le message, lui, reste
 * pour la console du serveur : il peut contenir un extrait du corps d'erreur.
 * `detail` est la phrase du fournisseur, nettoyée (`extraireMessageFournisseur`),
 * que l'écran montre sous le voyant.
 */
export class AiProviderError extends Error {
  constructor(
    public readonly raison: Exclude<RaisonSansNarration, "aucun_fournisseur">,
    message: string,
    public readonly detail?: string,
    /** V3.2-102 — le statut HTTP d'un refus, quand il y en a un : un 400 sur `response_format` fait reprendre l'appel en outil. */
    public readonly status?: number,
  ) {
    super(message);
    this.name = "AiProviderError";
  }
}
