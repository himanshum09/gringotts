import {
  GoogleGenAI,
  Type,
  type Content,
  type FunctionDeclaration,
  type Part,
  type Schema,
} from '@google/genai';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type {
  AssistantToolDefinition,
  LlmGenerateParams,
  LlmGenerateResult,
  LlmMessage,
  LlmProvider,
  LlmToolCall,
  ToolPropertyType,
} from './llm-provider.interface';

function mapPropertyType(type: ToolPropertyType): Type {
  switch (type) {
    case 'string':
      return Type.STRING;
    case 'number':
      return Type.NUMBER;
    case 'integer':
      return Type.INTEGER;
    case 'boolean':
      return Type.BOOLEAN;
  }
}

function toGeminiFunctionDeclaration(tool: AssistantToolDefinition): FunctionDeclaration {
  const properties: Record<string, Schema> = {};

  for (const [key, prop] of Object.entries(tool.parameters.properties)) {
    properties[key] = {
      type: mapPropertyType(prop.type),
      description: prop.description,
      ...(prop.enum ? { enum: prop.enum } : {}),
    };
  }

  return {
    name: tool.name,
    description: tool.description,
    parameters: {
      type: Type.OBJECT,
      properties,
      ...(tool.parameters.required && tool.parameters.required.length > 0
        ? { required: tool.parameters.required }
        : {}),
    },
  };
}

function isGeminiContent(value: unknown): value is Content {
  return (
    typeof value === 'object' &&
    value !== null &&
    'parts' in value &&
    Array.isArray((value as { parts?: unknown }).parts)
  );
}

function toGeminiContents(messages: LlmMessage[]): Content[] {
  return messages.map((message): Content => {
    if (message.role === 'user') {
      return {
        role: 'user',
        parts: [{ text: message.text }],
      };
    }

    if (message.role === 'model') {
      if (isGeminiContent(message.rawContent)) {
        return {
          role: message.rawContent.role ?? 'model',
          parts: message.rawContent.parts,
        };
      }

      const parts: Part[] = [];
      if (message.text) {
        parts.push({ text: message.text });
      }
      if (message.toolCalls) {
        for (const call of message.toolCalls) {
          parts.push({
            functionCall: {
              ...(call.id ? { id: call.id } : {}),
              name: call.name,
              args: call.args,
            },
          });
        }
      }
      return {
        role: 'model',
        parts,
      };
    }

    return {
      role: 'user',
      parts: message.responses.map(
        (item): Part => ({
          functionResponse: {
            ...(item.id ? { id: item.id } : {}),
            name: item.name,
            response: item.response,
          },
        }),
      ),
    };
  });
}

function extractVisibleText(parts: Part[] | undefined): string {
  if (!parts || parts.length === 0) {
    return '';
  }

  return parts
    .filter(part => typeof part.text === 'string' && !part.thought)
    .map(part => part.text!)
    .join('');
}

@Injectable()
export class GeminiLlmProvider implements LlmProvider {
  readonly providerName = 'google-gemini';
  readonly modelName: string;

  private readonly apiKey: string | undefined;
  private client: GoogleGenAI | null = null;

  constructor(configService: ConfigService) {
    this.apiKey = configService.get<string>('ai.geminiApiKey');
    this.modelName = configService.get<string>('ai.geminiModel') ?? 'gemini-3.5-flash-lite';
  }

  isConfigured(): boolean {
    return typeof this.apiKey === 'string' && this.apiKey.trim().length > 0;
  }

  private getClient(): GoogleGenAI {
    if (!this.isConfigured()) {
      throw new Error('Gemini API key is not configured');
    }
    this.client ??= new GoogleGenAI({ apiKey: this.apiKey });
    return this.client;
  }

  async generateWithTools(params: LlmGenerateParams): Promise<LlmGenerateResult> {
    const ai = this.getClient();
    const contents = toGeminiContents(params.messages);
    const functionDeclarations = params.tools.map(toGeminiFunctionDeclaration);

    const response = await ai.models.generateContent({
      model: this.modelName,
      contents,
      config: {
        systemInstruction: params.systemInstruction,
        ...(functionDeclarations.length > 0 ? { tools: [{ functionDeclarations }] } : {}),
      },
    });

    const candidateContent = response.candidates?.[0]?.content;
    const rawFunctionCalls = response.functionCalls ?? [];
    const toolCalls: LlmToolCall[] = rawFunctionCalls
      .filter(fc => typeof fc.name === 'string' && fc.name.length > 0)
      .map(fc => ({
        ...(fc.id ? { id: fc.id } : {}),
        name: fc.name!,
        args: fc.args ?? {},
      }));

    const text = candidateContent?.parts
      ? extractVisibleText(candidateContent.parts)
      : (response.text ?? '');

    return {
      text,
      toolCalls,
      rawContent: candidateContent,
    };
  }
}
