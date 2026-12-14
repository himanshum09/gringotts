export const LLM_PROVIDER = Symbol('LLM_PROVIDER');

export type ToolPropertyType = 'string' | 'number' | 'integer' | 'boolean';

export interface ToolParameterProperty {
  type: ToolPropertyType;
  description: string;
  enum?: string[];
}

export interface AssistantToolDefinition {
  name: string;
  description: string;
  parameters: {
    type: 'object';
    properties: Record<string, ToolParameterProperty>;
    required?: string[];
  };
}

export interface LlmToolCall {
  id?: string;
  name: string;
  args: Record<string, unknown>;
}

export interface LlmToolResponse {
  id?: string;
  name: string;
  response: Record<string, unknown>;
}

export type LlmMessage =
  | {
      role: 'user';
      text: string;
    }
  | {
      role: 'model';
      text?: string;
      toolCalls?: LlmToolCall[];
      rawContent?: unknown;
    }
  | {
      role: 'tool';
      responses: LlmToolResponse[];
    };

export interface LlmGenerateParams {
  systemInstruction: string;
  messages: LlmMessage[];
  tools: AssistantToolDefinition[];
}

export interface LlmGenerateResult {
  text: string;
  toolCalls: LlmToolCall[];
  rawContent?: unknown;
}

export interface LlmProvider {
  readonly providerName: string;
  readonly modelName: string;
  isConfigured(): boolean;
  generateWithTools(params: LlmGenerateParams): Promise<LlmGenerateResult>;
}
