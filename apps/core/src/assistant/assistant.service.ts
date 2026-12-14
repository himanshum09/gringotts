import type { UserId } from '@fin-folio/db';
import { LoggerFactory, type LoggerService } from '@fin-folio/o11y/nestjs';
import {
  BadGatewayException,
  Inject,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import { AssistantToolsService } from './assistant-tools.service';
import type { ChatRequestDto } from './dto/chat.dto';
import {
  LLM_PROVIDER,
  type LlmGenerateResult,
  type LlmMessage,
  type LlmProvider,
  type LlmToolResponse,
} from './llm-provider.interface';

export const MAX_TOOL_ROUNDS = 5;

export interface AssistantStatusResponse {
  configured: boolean;
  provider: string;
  model: string;
}

export interface AssistantToolUsage {
  name: string;
  args: Record<string, unknown>;
}

export interface AssistantChatResponse {
  reply: string;
  toolsUsed: AssistantToolUsage[];
  model: string;
}

function buildSystemInstruction(now: Date = new Date()): string {
  const todayUtc = now.toISOString().slice(0, 10);
  const currentMonthUtc = todayUtc.slice(0, 7);

  return [
    'You are the Fin-Folio AI Finance Assistant, a helpful, concise, read-only personal finance assistant.',
    `Today's UTC date is ${todayUtc} (current month: ${currentMonthUtc}).`,
    '',
    'Strict rules:',
    '1. Grounding: Only report numbers, dates, accounts, budgets, loans, or transactions returned by your tools. Never invent, estimate, or hallucinate figures. If a tool returns no data for a period, state that clearly.',
    '2. Currencies: Always include the exact currency code (e.g. INR, USD) alongside every monetary amount. Never sum amounts across different currencies.',
    '3. Read-only: You have read-only access. You cannot create, edit, or delete accounts, transactions, transfers, budgets, or loans. If the user asks you to make changes, politely explain that you are read-only and mention the relevant Fin-Folio screen.',
    '4. Non-advisory guardrail: Do not provide regulated investment, legal, or tax advice. Stick to factual summaries of the user data and general educational observations.',
    '5. Clarity: Keep answers concise, well-structured, and easy to scan using bullet points when summarizing multiple items.',
  ].join('\n');
}

@Injectable()
export class AssistantService {
  private readonly logger: LoggerService;

  constructor(
    @Inject(LLM_PROVIDER) private readonly llmProvider: LlmProvider,
    private readonly assistantToolsService: AssistantToolsService,
    loggerFactory: LoggerFactory,
  ) {
    this.logger = loggerFactory.create(AssistantService.name);
  }

  getStatus(): AssistantStatusResponse {
    return {
      configured: this.llmProvider.isConfigured(),
      provider: this.llmProvider.providerName,
      model: this.llmProvider.modelName,
    };
  }

  async chat(userId: UserId, dto: ChatRequestDto): Promise<AssistantChatResponse> {
    if (!this.llmProvider.isConfigured()) {
      throw new ServiceUnavailableException(
        'AI Assistant is not configured. Set GEMINI_API_KEY on the server.',
      );
    }

    const systemInstruction = buildSystemInstruction();
    const tools = this.assistantToolsService.getToolDefinitions();
    const toolsUsed: AssistantToolUsage[] = [];

    const messages: LlmMessage[] = [];
    for (const item of dto.history ?? []) {
      messages.push({
        role: item.role === 'user' ? 'user' : 'model',
        text: item.content,
      });
    }
    messages.push({ role: 'user', text: dto.message });

    for (let round = 0; round < MAX_TOOL_ROUNDS; round++) {
      let result: LlmGenerateResult;
      try {
        result = await this.llmProvider.generateWithTools({
          systemInstruction,
          messages,
          tools,
        });
      } catch (err: unknown) {
        this.logger.error('LLM provider request failed', {
          userId,
          provider: this.llmProvider.providerName,
          model: this.llmProvider.modelName,
          round,
          error: err instanceof Error ? err.message : String(err),
        });
        throw new BadGatewayException(
          'Unable to reach the AI provider right now. Please try again.',
        );
      }

      if (result.toolCalls.length === 0) {
        const reply =
          result.text.trim() ||
          'I could not generate a response for that question. Please try rephrasing it.';

        this.logger.info('Completed assistant chat turn', {
          userId,
          model: this.llmProvider.modelName,
          rounds: round + 1,
          toolCallCount: toolsUsed.length,
        });

        return {
          reply,
          toolsUsed,
          model: this.llmProvider.modelName,
        };
      }

      messages.push({
        role: 'model',
        text: result.text || undefined,
        toolCalls: result.toolCalls,
        rawContent: result.rawContent,
      });

      const responses: LlmToolResponse[] = await Promise.all(
        result.toolCalls.map(async call => {
          toolsUsed.push({ name: call.name, args: call.args });
          const output = await this.assistantToolsService.executeTool(userId, call.name, call.args);
          return {
            ...(call.id ? { id: call.id } : {}),
            name: call.name,
            response: output,
          };
        }),
      );

      messages.push({
        role: 'tool',
        responses,
      });
    }

    this.logger.warn('Assistant chat reached MAX_TOOL_ROUNDS cap', {
      userId,
      model: this.llmProvider.modelName,
      maxRounds: MAX_TOOL_ROUNDS,
      toolCallCount: toolsUsed.length,
    });

    return {
      reply:
        'I needed too many data lookups to finish answering that question. Please try asking a more specific question.',
      toolsUsed,
      model: this.llmProvider.modelName,
    };
  }
}
