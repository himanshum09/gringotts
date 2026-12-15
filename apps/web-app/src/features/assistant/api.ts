import { apiFetch } from '@/lib/api-client';
import type { AssistantChatRequest, AssistantChatResponse, AssistantStatusResponse } from './types';

export function getAssistantStatus(): Promise<AssistantStatusResponse> {
  return apiFetch<AssistantStatusResponse>('/api/assistant/status');
}

export function sendAssistantMessage(
  payload: AssistantChatRequest,
): Promise<AssistantChatResponse> {
  return apiFetch<AssistantChatResponse>('/api/assistant/chat', {
    method: 'POST',
    body: payload,
  });
}
