import { toUserId } from '@fin-folio/db';
import { LoggerFactory } from '@fin-folio/o11y/nestjs';
import { BadGatewayException, ServiceUnavailableException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { AssistantToolsService } from '../assistant-tools.service';
import { AssistantService, MAX_TOOL_ROUNDS } from '../assistant.service';
import { LLM_PROVIDER, type LlmProvider } from '../llm-provider.interface';

const USER_A = toUserId('01950000-0000-7000-8000-000000000001');

describe('AssistantService', () => {
  let service: AssistantService;
  let llmProvider: {
    providerName: string;
    modelName: string;
    isConfigured: jest.Mock;
    generateWithTools: jest.Mock;
  };
  let assistantToolsService: {
    getToolDefinitions: jest.Mock;
    executeTool: jest.Mock;
  };

  beforeEach(async () => {
    llmProvider = {
      providerName: 'google-gemini',
      modelName: 'gemini-2.5-flash',
      isConfigured: jest.fn().mockReturnValue(true),
      generateWithTools: jest.fn(),
    };

    assistantToolsService = {
      getToolDefinitions: jest.fn().mockReturnValue([
        {
          name: 'get_monthly_summary',
          description: 'Monthly summary',
          parameters: { type: 'object', properties: {} },
        },
      ]),
      executeTool: jest.fn(),
    };

    const mockLogger = {
      info: jest.fn(),
      debug: jest.fn(),
      warn: jest.fn(),
      error: jest.fn(),
    };

    const moduleRef = await Test.createTestingModule({
      providers: [
        AssistantService,
        { provide: LLM_PROVIDER, useValue: llmProvider as LlmProvider },
        { provide: AssistantToolsService, useValue: assistantToolsService },
        { provide: LoggerFactory, useValue: { create: () => mockLogger } },
      ],
    }).compile();

    service = moduleRef.get(AssistantService);
  });

  describe('getStatus', () => {
    it('returns configured status, provider, and model', () => {
      expect(service.getStatus()).toEqual({
        configured: true,
        provider: 'google-gemini',
        model: 'gemini-2.5-flash',
      });

      llmProvider.isConfigured.mockReturnValue(false);
      expect(service.getStatus()).toEqual({
        configured: false,
        provider: 'google-gemini',
        model: 'gemini-2.5-flash',
      });
    });
  });

  describe('chat', () => {
    it('throws 503 ServiceUnavailableException when LLM provider is not configured', async () => {
      llmProvider.isConfigured.mockReturnValue(false);

      await expect(service.chat(USER_A, { message: 'What is my net worth?' })).rejects.toThrow(
        ServiceUnavailableException,
      );
      expect(llmProvider.generateWithTools).not.toHaveBeenCalled();
    });

    it('handles a single-turn direct answer without calling any tools', async () => {
      llmProvider.generateWithTools.mockResolvedValue({
        text: 'Hello! I can help you inspect your Fin-Folio spending, budgets, loans, and net worth.',
        toolCalls: [],
      });

      const response = await service.chat(USER_A, {
        message: 'Hi, what can you do?',
        history: [{ role: 'user', content: 'Hello' }],
      });

      expect(response).toEqual({
        reply:
          'Hello! I can help you inspect your Fin-Folio spending, budgets, loans, and net worth.',
        toolsUsed: [],
        model: 'gemini-2.5-flash',
      });
      expect(llmProvider.generateWithTools).toHaveBeenCalledTimes(1);
      expect(assistantToolsService.executeTool).not.toHaveBeenCalled();
    });

    it('runs multi-round tool-use loop and feeds tool results back to the LLM', async () => {
      const rawModelContent = {
        role: 'model',
        parts: [
          {
            thoughtSignature: 'opaque-sig-123',
            functionCall: { name: 'get_monthly_summary', args: { month: '2026-12' } },
          },
        ],
      };

      llmProvider.generateWithTools
        .mockResolvedValueOnce({
          text: '',
          toolCalls: [{ id: 'call-1', name: 'get_monthly_summary', args: { month: '2026-12' } }],
          rawContent: rawModelContent,
        })
        .mockResolvedValueOnce({
          text: 'In December 2026, your total expenses were 12000.00 INR.',
          toolCalls: [],
        });

      assistantToolsService.executeTool.mockResolvedValue({
        month: '2026-12',
        currencies: [{ currency: 'INR', totalExpenses: '12000.00 INR' }],
      });

      const response = await service.chat(USER_A, {
        message: 'How much did I spend in December 2026?',
      });

      expect(assistantToolsService.executeTool).toHaveBeenCalledWith(
        USER_A,
        'get_monthly_summary',
        { month: '2026-12' },
      );
      expect(llmProvider.generateWithTools).toHaveBeenCalledTimes(2);

      // Verify second call preserved rawContent and passed tool response
      const secondCallArgs = llmProvider.generateWithTools.mock.calls[1] as [
        { messages: unknown[] },
      ];
      const secondCallParams = secondCallArgs[0];
      expect(secondCallParams.messages).toEqual([
        { role: 'user', text: 'How much did I spend in December 2026?' },
        {
          role: 'model',
          text: undefined,
          toolCalls: [{ id: 'call-1', name: 'get_monthly_summary', args: { month: '2026-12' } }],
          rawContent: rawModelContent,
        },
        {
          role: 'tool',
          responses: [
            {
              id: 'call-1',
              name: 'get_monthly_summary',
              response: {
                month: '2026-12',
                currencies: [{ currency: 'INR', totalExpenses: '12000.00 INR' }],
              },
            },
          ],
        },
      ]);

      expect(response).toEqual({
        reply: 'In December 2026, your total expenses were 12000.00 INR.',
        toolsUsed: [{ name: 'get_monthly_summary', args: { month: '2026-12' } }],
        model: 'gemini-2.5-flash',
      });
    });

    it('executes multiple parallel tool calls returned in a single round', async () => {
      llmProvider.generateWithTools
        .mockResolvedValueOnce({
          text: '',
          toolCalls: [
            { id: 'c1', name: 'get_accounts_and_net_worth', args: {} },
            { id: 'c2', name: 'get_loans_and_emis', args: {} },
          ],
        })
        .mockResolvedValueOnce({
          text: 'Your net worth is 130000.00 INR and your monthly EMI is 12500.00 INR.',
          toolCalls: [],
        });

      assistantToolsService.executeTool
        .mockResolvedValueOnce({
          netWorthByCurrency: [{ currency: 'INR', netWorth: '130000.00 INR' }],
        })
        .mockResolvedValueOnce({
          activeSummaryByCurrency: [{ currency: 'INR', totalMonthlyEmi: '12500.00 INR' }],
        });

      const response = await service.chat(USER_A, {
        message: 'Show my net worth and loans',
      });

      expect(assistantToolsService.executeTool).toHaveBeenCalledTimes(2);
      expect(response.toolsUsed).toEqual([
        { name: 'get_accounts_and_net_worth', args: {} },
        { name: 'get_loans_and_emis', args: {} },
      ]);
      expect(response.reply).toContain('130000.00 INR');
    });

    it('stops at MAX_TOOL_ROUNDS when the model keeps requesting tools indefinitely', async () => {
      llmProvider.generateWithTools.mockResolvedValue({
        text: '',
        toolCalls: [{ name: 'get_monthly_summary', args: {} }],
      });
      assistantToolsService.executeTool.mockResolvedValue({ currencies: [] });

      const response = await service.chat(USER_A, { message: 'Loop forever' });

      expect(llmProvider.generateWithTools).toHaveBeenCalledTimes(MAX_TOOL_ROUNDS);
      expect(assistantToolsService.executeTool).toHaveBeenCalledTimes(MAX_TOOL_ROUNDS);
      expect(response.toolsUsed).toHaveLength(MAX_TOOL_ROUNDS);
      expect(response.reply).toContain('too many data lookups');
    });

    it('throws 502 BadGatewayException when the LLM provider throws an unexpected error', async () => {
      llmProvider.generateWithTools.mockRejectedValue(new Error('429 Resource Exhausted'));

      await expect(service.chat(USER_A, { message: 'Hello?' })).rejects.toThrow(
        BadGatewayException,
      );
    });
  });
});
