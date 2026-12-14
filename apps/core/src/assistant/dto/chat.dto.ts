import { z } from 'zod';

export const chatHistoryItemSchema = z
  .object({
    role: z.enum(['user', 'assistant']),
    content: z
      .string()
      .trim()
      .min(1, 'History content is required')
      .max(4000, 'History message must be at most 4000 characters'),
  })
  .strict();

export const chatRequestSchema = z
  .object({
    message: z
      .string()
      .trim()
      .min(1, 'Message is required')
      .max(2000, 'Message must be at most 2000 characters'),
    history: z
      .array(chatHistoryItemSchema)
      .max(12, 'History can contain at most 12 messages')
      .optional(),
  })
  .strict();

export type ChatHistoryItem = z.infer<typeof chatHistoryItemSchema>;
export type ChatRequestDto = z.infer<typeof chatRequestSchema>;
