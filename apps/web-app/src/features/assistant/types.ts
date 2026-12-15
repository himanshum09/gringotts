export interface AssistantStatusResponse {
  configured: boolean;
  provider: string;
  model: string;
}

export interface AssistantToolUsage {
  name: string;
  args: Record<string, unknown>;
}

export interface AssistantHistoryItem {
  role: 'user' | 'assistant';
  content: string;
}

export interface AssistantChatRequest {
  message: string;
  history?: AssistantHistoryItem[];
}

export interface AssistantChatResponse {
  reply: string;
  toolsUsed: AssistantToolUsage[];
  model: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  toolsUsed?: AssistantToolUsage[];
  createdAt: number;
  isError?: boolean;
}
