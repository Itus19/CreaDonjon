import "server-only";
import { classerReponseFournisseur, extraireMessageFournisseur } from "@/src/core/ai/providerError";
import { estAdresseLocale } from "@/src/core/ai/providerUrl";
import { AiProviderError, type AiCapabilities, type AiProvider, type AiToolCall, type AiToolDefinition, type CompletionRequest, type CompletionResult } from "../provider";

/**
 * Délai d'un appel (ADR 0103 : « délai court »). Assez pour un gros modèle
 * distant qui raconte un tour, assez court pour qu'un fournisseur pendu ne
 * retienne pas la requête jusqu'à ce que l'hébergeur la coupe.
 */
const DELAI_PAR_DEFAUT_MS = 45_000;

/** Taille maximale d'une réponse lue (ADR 0103 : « taille de réponse bornée »). Une narration pèse quelques kilo-octets. */
const TAILLE_MAX_REPONSE = 4 * 1024 * 1024;

export interface OpenAiCompatibleConfig {
  baseUrl: string;
  model: string;
  contextWindow?: number;
  embedDim?: number;
  /** Jeton exigé par le serveur local (LM Studio « Require Authentication ») ; absent : aucun en-tête. Serveur uniquement (règle 1). */
  apiKey?: string;
  /** Délai maximal d'un appel, en millisecondes. */
  timeoutMs?: number;
}

interface OpenAiToolCall {
  function: { name: string; arguments: string };
}

interface OpenAiChatCompletionResponse {
  choices?: Array<{
    message?: { content?: string | null; tool_calls?: OpenAiToolCall[] };
  }>;
  usage?: { prompt_tokens?: number; completion_tokens?: number };
}

interface OpenAiEmbeddingResponse {
  data: Array<{ embedding: number[]; index?: number }>;
}

function parseToolArguments(raw: string): unknown {
  try {
    return JSON.parse(raw);
  } catch (erreur) {
    // Arguments illisibles : `{}` est refuse ensuite par le schema Zod de l'outil.
    console.error("Arguments d'outil illisibles dans la réponse du modèle", erreur);
    return {};
  }
}

/**
 * V3.2-102 — le JSON d'une sortie contrainte. Un modèle de raisonnement peut
 * laisser son `<think>…</think>` dans le contenu, et certains serveurs
 * entourent le JSON d'une clôture Markdown : on les retire avant de lire.
 * `null` si ce n'est toujours pas un objet JSON.
 */
export function parseStructuredContent(contenu: string): Record<string, unknown> | null {
  const nettoye = contenu
    .replace(/<think>[\s\S]*?<\/think>/g, "")
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/, "")
    .trim();
  if (nettoye === "") return null;
  try {
    const lu: unknown = JSON.parse(nettoye);
    return typeof lu === "object" && lu !== null && !Array.isArray(lu) ? (lu as Record<string, unknown>) : null;
  } catch {
    // catch-attendu : un contenu qui n'est pas du JSON est une sortie invalide, rendue comme telle (aucun appel d'outil).
    return null;
  }
}

/**
 * Adaptateur partage pour Ollama et LM Studio, et pour tout fournisseur
 * distant compatible OpenAI (OpenAI, OpenRouter, Venice — ADR 0103) : tous
 * exposent un point d'acces compatible OpenAI (specs/cible-locale-et-ia.md §3 — "deux
 * implementations seulement a ecrire, le troisieme est l'API distante").
 * Configure par variables d'environnement pour l'instant, pas encore un
 * reglage par monde/utilisateur — un seul fournisseur actif dans ce ticket
 * (V1-F2), la configurabilite par monde n'a pas encore de deuxieme cas
 * concret pour la justifier (meme raisonnement que le formulaire dedie de
 * V1-D4).
 */
export class OpenAiCompatibleProvider implements AiProvider {
  readonly model: string;
  private readonly baseUrl: string;
  private readonly contextWindow: number;
  private readonly embedDim: number;
  private readonly apiKey: string | undefined;
  private readonly timeoutMs: number;
  private readonly isLocal: boolean;
  /** V3.2-272 : ce serveur a refusé les champs qui éteignent la réflexion (400, 422) ; on ne les renvoie plus. */
  private refuseSansReflexion = false;

  constructor(config: OpenAiCompatibleConfig) {
    this.model = config.model;
    // Une adresse collée avec son chemin final (`…/v1/chat/completions`, erreur
    // fréquente en copiant la doc d'un fournisseur) : on le retire, puisque ce
    // chemin est ajouté à chaque appel.
    this.baseUrl = config.baseUrl.trim().replace(/\/+$/, "").replace(/\/(chat\/completions|embeddings)$/, "");
    this.contextWindow = config.contextWindow ?? 8192;
    this.embedDim = config.embedDim ?? 1024;
    this.apiKey = config.apiKey?.trim() || undefined;
    this.timeoutMs = config.timeoutMs ?? DELAI_PAR_DEFAUT_MS;
    this.isLocal = estAdresseLocale(this.baseUrl);
  }

  private headers(): Record<string, string> {
    return { "Content-Type": "application/json", ...(this.apiKey ? { Authorization: `Bearer ${this.apiKey}` } : {}) };
  }

  capabilities(): AiCapabilities {
    return { toolCalls: true, contextWindow: this.contextWindow, embedDim: this.embedDim, isLocal: this.isLocal };
  }

  /**
   * Le seul endroit qui appelle le fournisseur. Les gardes de l'ADR 0103 :
   * aucune redirection suivie (une adresse publique pourrait renvoyer vers une
   * adresse privée), un délai, une réponse bornée. Toute défaillance devient
   * une `AiProviderError` qui dit pourquoi.
   */
  private async post(chemin: string, body: unknown): Promise<unknown> {
    let res: Response;
    try {
      res = await fetch(`${this.baseUrl}${chemin}`, {
        method: "POST",
        headers: this.headers(),
        body: JSON.stringify(body),
        redirect: "manual",
        signal: AbortSignal.timeout(this.timeoutMs),
      });
    } catch (erreur) {
      const delai = erreur instanceof Error && (erreur.name === "TimeoutError" || erreur.name === "AbortError");
      throw new AiProviderError(delai ? "delai" : "echec", `Fournisseur IA (${this.model}) : ${delai ? "délai dépassé" : "injoignable"}`);
    }
    if (!res.ok) {
      const text = res.status >= 300 && res.status < 400 ? "" : await res.text().catch(() => "");
      throw new AiProviderError(
        classerReponseFournisseur(res.status, text),
        `Fournisseur IA (${this.model}) : ${res.status} ${text.slice(0, 300)}`,
        extraireMessageFournisseur(res.status, text),
        res.status,
      );
    }
    const longueur = Number(res.headers.get("content-length") ?? "0");
    if (longueur > TAILLE_MAX_REPONSE) throw new AiProviderError("echec", `Fournisseur IA (${this.model}) : réponse trop lourde`);
    const text = await res.text();
    if (text.length > TAILLE_MAX_REPONSE) throw new AiProviderError("echec", `Fournisseur IA (${this.model}) : réponse trop lourde`);
    try {
      return JSON.parse(text);
    } catch {
      // catch-attendu : un corps qui n'est pas du JSON est une réponse invalide du fournisseur, dite comme telle.
      throw new AiProviderError("echec", `Fournisseur IA (${this.model}) : réponse illisible`);
    }
  }

  async complete(request: CompletionRequest): Promise<CompletionResult> {
    const outil = request.structuredOutput && request.tools?.length === 1 ? request.tools[0] : null;
    // V3.2-102 — en local (LM Studio, Ollama), la réponse est contrainte par
    // le schéma de l'outil : le modèle ne peut plus écrire autre chose qu'un
    // JSON valide. Un fournisseur distant garde l'appel d'outil, qu'il tient
    // bien, et dont le mode strict d'OpenAI refuserait nos champs facultatifs.
    if (outil && this.isLocal) {
      try {
        return await this.completeStructured(request, outil);
      } catch (erreur) {
        // Un serveur trop ancien refuse `response_format` : on reprend en appel d'outil, comme avant ce ticket.
        if (!(erreur instanceof AiProviderError) || (erreur.status !== 400 && erreur.status !== 422)) throw erreur;
        console.error(`Fournisseur IA (${this.model}) : sortie contrainte refusée, reprise en appel d'outil`, erreur.message);
      }
    }
    return this.completeWithTools(request);
  }

  private baseBody(request: CompletionRequest): Record<string, unknown> {
    const body: Record<string, unknown> = {
      model: this.model,
      messages: request.messages.map((m) => ({ role: m.role, content: m.content })),
    };
    if (request.maxOutputTokens !== undefined) body.max_tokens = request.maxOutputTokens;
    if (request.temperature !== undefined) body.temperature = request.temperature;
    // V3.2-272 (ADR 0145) — éteindre la réflexion, en local seulement : un
    // fournisseur distant refuserait ces champs inconnus. `chat_template_kwargs`
    // est lu par llama.cpp, vLLM et les gabarits Qwen, Gemma ; `reasoning_effort`
    // par Ollama. LM Studio les ignore selon le modèle (ADR 0145, conséquences).
    if (request.disableThinking && this.isLocal && !this.refuseSansReflexion) {
      body.chat_template_kwargs = { enable_thinking: false };
      body.reasoning_effort = "none";
    }
    return body;
  }

  /**
   * Une complétion. Un serveur qui refuse les champs sans réflexion (400, 422)
   * est rappelé une fois sans eux, et ne les reçoit plus ensuite : le jeu ne
   * perd jamais un tour pour ça.
   */
  private async chat(body: Record<string, unknown>): Promise<OpenAiChatCompletionResponse> {
    try {
      return (await this.post("/chat/completions", body)) as OpenAiChatCompletionResponse;
    } catch (erreur) {
      const refus = erreur instanceof AiProviderError && (erreur.status === 400 || erreur.status === 422);
      if (!refus || !("chat_template_kwargs" in body)) throw erreur;
      console.error(`Fournisseur IA (${this.model}) : champs sans réflexion refusés, appel repris sans eux`, erreur.message);
      this.refuseSansReflexion = true;
      const sansEux = { ...body };
      delete sansEux.chat_template_kwargs;
      delete sansEux.reasoning_effort;
      return (await this.post("/chat/completions", sansEux)) as OpenAiChatCompletionResponse;
    }
  }

  /** La réponse contrainte par le schéma de l'outil (`response_format: json_schema`), rendue comme un appel de cet outil. */
  private async completeStructured(request: CompletionRequest, outil: AiToolDefinition): Promise<CompletionResult> {
    const body = this.baseBody(request);
    body.response_format = { type: "json_schema", json_schema: { name: outil.name, strict: true, schema: outil.inputSchema } };
    const data = await this.chat(body);
    const contenu = data.choices?.[0]?.message?.content ?? "";
    const input = parseStructuredContent(contenu);
    return {
      text: input === null ? contenu : "",
      // Un contenu illisible : aucun appel, et l'appelant le traite comme une sortie invalide (même chemin qu'avant).
      toolCalls: input === null ? [] : [{ name: outil.name, input }],
      inputTokens: data.usage?.prompt_tokens ?? 0,
      outputTokens: data.usage?.completion_tokens ?? 0,
      cachedTokens: 0,
    };
  }

  private async completeWithTools(request: CompletionRequest): Promise<CompletionResult> {
    const body = this.baseBody(request);
    if (request.tools && request.tools.length > 0) {
      body.tools = request.tools.map((t) => ({
        type: "function",
        function: { name: t.name, description: t.description, parameters: t.inputSchema },
      }));
      // "auto", pas "required" : verifie contre un vrai modele de raisonnement local
      // (qwen3 distill) que "required" le pousse a ecrire l'appel d'outil en texte
      // brut dans `reasoning_content` au lieu de la reponse structuree `tool_calls`
      // — pire que de le laisser libre. L'absence d'appel d'outil reste geree en
      // echec par l'appelant (meme mecanisme de nouvelle tentative que toute autre
      // proposition invalide, specs/regles-couche.md §5.1).
      body.tool_choice = "auto";
    }

    const data = await this.chat(body);
    const message = data.choices?.[0]?.message;
    const toolCalls: AiToolCall[] = (message?.tool_calls ?? []).map((tc) => ({
      name: tc.function.name,
      input: parseToolArguments(tc.function.arguments),
    }));

    return {
      text: message?.content ?? "",
      toolCalls,
      inputTokens: data.usage?.prompt_tokens ?? 0,
      outputTokens: data.usage?.completion_tokens ?? 0,
      cachedTokens: 0,
    };
  }

  async embed(texts: string[]): Promise<number[][]> {
    // ADR 0143 §2 : aux modèles qui savent réduire leur sortie (OpenAI
    // `text-embedding-3-*`, Gemini), on demande la dimension du schéma. Les
    // autres ne reçoivent pas ce champ, que certains refusent.
    const reduit = /^(text-embedding-3|gemini-embedding)/i.test(this.model);
    const data = (await this.post("/embeddings", { model: this.model, input: texts, ...(reduit ? { dimensions: this.embedDim } : {}) })) as OpenAiEmbeddingResponse;
    // L'ordre de la réponse suit `index` quand le serveur le donne.
    return [...data.data].sort((a, b) => (a.index ?? 0) - (b.index ?? 0)).map((d) => d.embedding);
  }
}

/** Lit la config depuis l'environnement (V1-F2) : aucune valeur par defaut devinee — un port par defaut favoriserait silencieusement soit Ollama soit LM Studio. */
export function getOpenAiCompatibleProviderFromEnv(): OpenAiCompatibleProvider {
  const baseUrl = process.env.AI_LOCAL_BASE_URL;
  const model = process.env.AI_LOCAL_MODEL;
  if (!baseUrl || !model) {
    throw new Error("AI_LOCAL_BASE_URL et AI_LOCAL_MODEL doivent être définis (.env.local) pour utiliser l'éditeur de règle assisté.");
  }
  return new OpenAiCompatibleProvider({ baseUrl, model, apiKey: process.env.AI_LOCAL_API_KEY });
}
