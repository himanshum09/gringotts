import { AlertCircle, Database, Loader2, Send, Settings2, Sparkles, Trash2 } from 'lucide-react';
import type { KeyboardEvent, ReactNode, SubmitEvent } from 'react';
import { useEffect, useRef, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import type { AssistantConversation } from '../hooks';
import type { AssistantToolUsage, ChatMessage } from '../types';

const SAMPLE_PROMPTS = [
  'How much did I spend this month?',
  'Am I on track with my monthly budgets?',
  'Summarize my active loans and EMIs',
  'What is my current net worth?',
] as const;

const TOOL_LABELS: Record<string, string> = {
  get_monthly_summary: 'Monthly summary',
  get_category_expenses: 'Category expenses',
  get_budget_status: 'Budget status',
  get_loans_and_emis: 'Loans & EMIs',
  get_accounts_and_net_worth: 'Accounts & net worth',
  get_recent_transactions: 'Recent transactions',
};

function formatToolLabel(name: string): string {
  const mapped = TOOL_LABELS[name];
  if (mapped) {
    return mapped;
  }
  const cleaned = name.replace(/_/g, ' ').trim();
  return cleaned ? cleaned.charAt(0).toUpperCase() + cleaned.slice(1) : name;
}

function getUniqueToolLabels(toolsUsed: AssistantToolUsage[] | undefined): string[] {
  if (!toolsUsed || toolsUsed.length === 0) {
    return [];
  }
  const seen = new Set<string>();
  const labels: string[] = [];
  for (const tool of toolsUsed) {
    if (!seen.has(tool.name)) {
      seen.add(tool.name);
      labels.push(formatToolLabel(tool.name));
    }
  }
  return labels;
}

function renderInlineBold(text: string): ReactNode {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, index) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={index} className="font-semibold text-foreground">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return <span key={index}>{part}</span>;
  });
}

type TextBlock = { type: 'paragraph'; lines: string[] } | { type: 'list'; items: string[] };

function parseAssistantBlocks(content: string): TextBlock[] {
  const rawLines = content.replace(/\r\n/g, '\n').split('\n');
  const blocks: TextBlock[] = [];
  let currentParagraph: string[] = [];
  let currentList: string[] = [];

  const flushParagraph = () => {
    if (currentParagraph.length > 0) {
      blocks.push({ type: 'paragraph', lines: currentParagraph });
      currentParagraph = [];
    }
  };

  const flushList = () => {
    if (currentList.length > 0) {
      blocks.push({ type: 'list', items: currentList });
      currentList = [];
    }
  };

  for (const line of rawLines) {
    const trimmed = line.trim();
    if (trimmed.length === 0) {
      flushParagraph();
      flushList();
      continue;
    }

    const bulletMatch = /^[-*]\s+(.+)$/.exec(trimmed);
    if (bulletMatch?.[1]) {
      flushParagraph();
      currentList.push(bulletMatch[1]);
    } else {
      flushList();
      currentParagraph.push(trimmed);
    }
  }

  flushParagraph();
  flushList();

  return blocks;
}

function FormattedAssistantText({ content }: { content: string }) {
  const blocks = parseAssistantBlocks(content);

  if (blocks.length === 0) {
    return <p className="whitespace-pre-wrap break-words">{content}</p>;
  }

  return (
    <div className="flex flex-col gap-2 break-words">
      {blocks.map((block, blockIndex) => {
        if (block.type === 'list') {
          return (
            <ul key={blockIndex} className="flex flex-col gap-1 pl-4 list-disc">
              {block.items.map((item, itemIndex) => (
                <li key={itemIndex} className="leading-relaxed">
                  {renderInlineBold(item)}
                </li>
              ))}
            </ul>
          );
        }

        return (
          <p key={blockIndex} className="leading-relaxed">
            {block.lines.map((line, lineIndex) => (
              <span key={lineIndex}>
                {lineIndex > 0 && <br />}
                {renderInlineBold(line)}
              </span>
            ))}
          </p>
        );
      })}
    </div>
  );
}

function MessageBubble({ message }: { message: ChatMessage }) {
  const isUser = message.role === 'user';
  const toolLabels = isUser ? [] : getUniqueToolLabels(message.toolsUsed);

  if (isUser) {
    return (
      <div className="flex justify-end">
        <div className="max-w-[85%] rounded-2xl rounded-br-sm bg-primary px-3.5 py-2.5 text-xs leading-relaxed text-primary-foreground shadow-xs whitespace-pre-wrap break-words">
          {message.content}
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col items-start gap-1.5">
      <div
        className={cn(
          'max-w-[92%] rounded-2xl rounded-bl-sm border px-3.5 py-2.5 text-xs',
          message.isError
            ? 'border-destructive/40 bg-destructive/10 text-destructive'
            : 'border-border bg-secondary/70 text-foreground',
        )}
      >
        {message.isError ? (
          <div className="flex items-start gap-2">
            <AlertCircle className="mt-0.5 size-3.5 shrink-0" />
            <p className="leading-relaxed break-words">{message.content}</p>
          </div>
        ) : (
          <FormattedAssistantText content={message.content} />
        )}
      </div>

      {toolLabels.length > 0 && (
        <div
          aria-label="Data sources queried"
          className="flex max-w-[92%] flex-wrap items-center gap-1 pl-1"
        >
          {toolLabels.map(label => (
            <span
              key={label}
              className="inline-flex items-center gap-1 rounded-md border border-border/80 bg-background/70 px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground"
            >
              <Database className="size-2.5 text-primary" />
              <span>{label}</span>
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

export interface AiAssistantPanelProps {
  conversation: AssistantConversation;
  variant?: 'sidebar' | 'sheet';
}

export function AiAssistantPanel({ conversation, variant = 'sidebar' }: AiAssistantPanelProps) {
  const { messages, sendMessage, clearMessages, isPending, statusQuery } = conversation;
  const [draft, setDraft] = useState('');
  const bottomRef = useRef<HTMLDivElement | null>(null);

  const isUnconfigured = statusQuery.data?.configured === false;
  const isSendDisabled = isPending || isUnconfigured || draft.trim().length === 0;

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages.length, isPending]);

  const statusBadge = statusQuery.isPending
    ? {
        label: 'Checking',
        variant: 'warning' as const,
        dotClass: 'bg-warning animate-pulse',
      }
    : statusQuery.isError
      ? {
          label: 'Offline',
          variant: 'destructive' as const,
          dotClass: 'bg-destructive',
        }
      : statusQuery.data.configured
        ? {
            label: 'Ready',
            variant: 'positive' as const,
            dotClass: 'bg-positive',
          }
        : {
            label: 'Setup needed',
            variant: 'warning' as const,
            dotClass: 'bg-warning',
          };

  function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSendDisabled) {
      return;
    }
    const text = draft;
    setDraft('');
    sendMessage(text);
  }

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      if (!isSendDisabled) {
        const text = draft;
        setDraft('');
        sendMessage(text);
      }
    }
  }

  return (
    <div className="flex h-full min-h-0 min-w-0 flex-col">
      <div
        className={cn(
          'flex shrink-0 items-center justify-between gap-2 border-b border-border px-4 py-3.5',
          variant === 'sheet' && 'pr-12',
        )}
      >
        <div className="flex min-w-0 items-center gap-2">
          <div className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-primary/15 text-primary ring-1 ring-primary/30">
            <Sparkles className="size-4" />
          </div>
          <div className="min-w-0">
            <h2 className="truncate text-sm font-semibold text-foreground">AI Finance Assistant</h2>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <Badge variant={statusBadge.variant} className="px-2 py-0.5 text-[10px]">
            <span className={cn('size-1.5 rounded-full', statusBadge.dotClass)} />
            <span>{statusBadge.label}</span>
          </Badge>

          {messages.length > 0 && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={clearMessages}
              disabled={isPending}
              aria-label="Clear conversation"
              className="h-7 px-2 text-[11px] text-muted-foreground hover:text-foreground"
            >
              <Trash2 className="size-3" />
              <span>Clear</span>
            </Button>
          )}
        </div>
      </div>

      <div className="flex min-h-0 flex-1 flex-col gap-3.5 overflow-y-auto p-4">
        {isUnconfigured && (
          <div
            role="status"
            className="rounded-xl border border-warning/35 bg-warning/10 p-3.5 text-xs"
          >
            <div className="flex items-start gap-2.5">
              <Settings2 className="mt-0.5 size-4 shrink-0 text-warning" />
              <div className="min-w-0 space-y-1">
                <p className="font-semibold text-foreground">Gemini API key required</p>
                <p className="leading-relaxed text-muted-foreground">
                  Set{' '}
                  <code className="rounded bg-background/80 px-1 py-0.5 text-[11px] text-foreground">
                    GEMINI_API_KEY
                  </code>{' '}
                  on the backend (
                  <code className="rounded bg-background/80 px-1 py-0.5 text-[11px] text-foreground">
                    apps/core/.env
                  </code>{' '}
                  locally or Render Environment Variables) to activate live AI responses.
                </p>
              </div>
            </div>
          </div>
        )}

        {messages.length === 0 ? (
          <div className="flex flex-col gap-4">
            <div className="rounded-xl border border-border bg-secondary/60 p-3.5">
              <p className="text-xs leading-relaxed text-muted-foreground">
                Ask questions about your accounts, monthly spending, budget progress, or active loan
                EMIs. Replies are grounded directly in your live Fin-Folio data.
              </p>
            </div>

            <div>
              <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-text-muted">
                Try asking
              </p>
              <div className="flex flex-col gap-2">
                {SAMPLE_PROMPTS.map(prompt => (
                  <button
                    key={prompt}
                    type="button"
                    disabled={isPending || isUnconfigured}
                    onClick={() => {
                      sendMessage(prompt);
                    }}
                    className={cn(
                      'min-h-10 rounded-lg border border-border bg-secondary/40 px-3 py-2 text-left text-xs text-foreground transition-colors',
                      isPending || isUnconfigured
                        ? 'cursor-not-allowed opacity-60'
                        : 'cursor-pointer hover:border-primary/40 hover:bg-primary/10 active:bg-primary/15',
                    )}
                  >
                    {prompt}
                  </button>
                ))}
              </div>
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            {messages.map(message => (
              <MessageBubble key={message.id} message={message} />
            ))}

            {isPending && (
              <div className="flex items-start">
                <div className="inline-flex items-center gap-2 rounded-2xl rounded-bl-sm border border-border bg-secondary/70 px-3.5 py-2.5 text-xs text-muted-foreground">
                  <Loader2 className="size-3.5 animate-spin text-primary" />
                  <span>Analyzing your finances...</span>
                </div>
              </div>
            )}
          </div>
        )}

        <div ref={bottomRef} />
      </div>

      <form onSubmit={handleSubmit} className="shrink-0 border-t border-border p-3.5">
        <div className="flex items-end gap-2 rounded-xl border border-border bg-background/80 px-3 py-2 focus-within:border-primary/50 focus-within:ring-2 focus-within:ring-primary/20">
          <textarea
            value={draft}
            onChange={event => {
              setDraft(event.target.value);
            }}
            onKeyDown={handleKeyDown}
            disabled={isPending || isUnconfigured}
            maxLength={2000}
            rows={1}
            placeholder={
              isUnconfigured ? 'Configure GEMINI_API_KEY to chat...' : 'Ask about your finances...'
            }
            aria-label="Ask AI Finance Assistant"
            className="max-h-28 min-h-6 w-full min-w-0 resize-none bg-transparent py-1 text-xs leading-relaxed text-foreground placeholder:text-text-muted focus:outline-none disabled:cursor-not-allowed disabled:opacity-60"
          />
          <Button
            type="submit"
            size="icon-sm"
            variant="ghost"
            disabled={isSendDisabled}
            aria-label="Send message"
            className="shrink-0 bg-primary/15 text-primary hover:bg-primary/25 disabled:opacity-50"
          >
            {isPending ? (
              <Loader2 className="size-3.5 animate-spin" />
            ) : (
              <Send className="size-3.5" />
            )}
          </Button>
        </div>
        <p className="mt-2 text-center text-[11px] text-text-muted">
          Read-only · Grounded in your Fin-Folio data
        </p>
      </form>
    </div>
  );
}
