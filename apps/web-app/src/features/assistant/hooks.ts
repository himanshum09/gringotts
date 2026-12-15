import { useMutation, useQuery } from '@tanstack/react-query';
import { useCallback, useRef, useState } from 'react';
import { ApiError } from '@/lib/api-client';
import { getAssistantStatus, sendAssistantMessage } from './api';
import type { AssistantHistoryItem, ChatMessage } from './types';

const MAX_HISTORY_MESSAGES = 12;
const MAX_HISTORY_CONTENT_LENGTH = 4000;
const MAX_MESSAGE_LENGTH = 2000;

export const assistantKeys = {
  all: ['assistant'] as const,
  status: () => ['assistant', 'status'] as const,
};

export function useAssistantStatus() {
  return useQuery({
    queryKey: assistantKeys.status(),
    queryFn: getAssistantStatus,
    staleTime: 60_000,
    retry: false,
  });
}

export function useAssistantChat() {
  return useMutation({
    mutationFn: sendAssistantMessage,
  });
}

function createMessageId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `msg-${String(Date.now())}-${String(Math.random()).slice(2, 8)}`;
}

export function useAssistantConversation() {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const epochRef = useRef(0);

  const statusQuery = useAssistantStatus();
  const chatMutation = useAssistantChat();
  const { mutate, isPending } = chatMutation;

  const isConfigured = statusQuery.data?.configured !== false;

  const sendMessage = useCallback(
    (rawText: string) => {
      const trimmed = rawText.trim().slice(0, MAX_MESSAGE_LENGTH);
      if (!trimmed || isPending || !isConfigured) {
        return;
      }

      const history: AssistantHistoryItem[] = messages
        .filter(msg => !msg.isError)
        .slice(-MAX_HISTORY_MESSAGES)
        .map(msg => ({
          role: msg.role,
          content: msg.content.slice(0, MAX_HISTORY_CONTENT_LENGTH),
        }));

      const userMessage: ChatMessage = {
        id: createMessageId(),
        role: 'user',
        content: trimmed,
        createdAt: Date.now(),
      };

      const requestEpoch = epochRef.current;
      setMessages(prev => [...prev, userMessage]);

      mutate(
        {
          message: trimmed,
          ...(history.length > 0 ? { history } : {}),
        },
        {
          onSuccess: data => {
            if (epochRef.current !== requestEpoch) {
              return;
            }
            const assistantMessage: ChatMessage = {
              id: createMessageId(),
              role: 'assistant',
              content: data.reply,
              toolsUsed: data.toolsUsed,
              createdAt: Date.now(),
            };
            setMessages(prev => [...prev, assistantMessage]);
          },
          onError: error => {
            if (epochRef.current !== requestEpoch) {
              return;
            }
            const errorText =
              error instanceof ApiError
                ? error.message
                : 'Unable to reach the AI Assistant right now. Please try again.';
            const errorMessage: ChatMessage = {
              id: createMessageId(),
              role: 'assistant',
              content: errorText,
              createdAt: Date.now(),
              isError: true,
            };
            setMessages(prev => [...prev, errorMessage]);
          },
        },
      );
    },
    [isConfigured, isPending, messages, mutate],
  );

  const clearMessages = useCallback(() => {
    epochRef.current += 1;
    setMessages([]);
  }, []);

  return {
    messages,
    sendMessage,
    clearMessages,
    isPending,
    statusQuery,
  };
}

export type AssistantConversation = ReturnType<typeof useAssistantConversation>;
