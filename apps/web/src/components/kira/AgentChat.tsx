import React, { useState, useEffect, useRef } from 'react';
import { X, CornerDownLeft } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { useCopilotChatHeadless_c, useCoAgent } from '@copilotkit/react-core';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { MeetingProposalCard, ScheduleHealthCard, ConflictResolverCard } from './ChatUIComponents';
import { ThinkingIndicator } from './ThinkingIndicator';

interface AgentChatProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCommand?: (command: string) => void;
  onInputChange?: (value: string) => void;
}

// Define Agent State type (subset needed for UI)
type AgentState = {
  ui_state?: {
    type: 'meeting_proposal' | 'schedule_health' | 'conflict_resolver';
    data: any;
  };
};

export const AgentChat: React.FC<AgentChatProps> = ({
  open,
  onOpenChange,
  onCommand,
  onInputChange,
}) => {
  const [inputValue, setInputValue] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  // CopilotKit Chat Hook (Headless)
  const { messages, sendMessage, isLoading } = useCopilotChatHeadless_c();

  // Listen to Agent State for Generative UI
  const { state: agentState } = useCoAgent<AgentState>({
    name: 'kira_calendar_agent',
  });

  // Handle Esc to collapse
  useEffect(() => {
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && open) {
        e.preventDefault();
        e.stopPropagation();
        onOpenChange(false);
      }
    };

    window.addEventListener('keydown', handleEsc, { capture: true });
    return () => window.removeEventListener('keydown', handleEsc, { capture: true });
  }, [open, onOpenChange]);

  // Blur input when closed
  useEffect(() => {
    if (!open) {
      inputRef.current?.blur();
    } else {
      inputRef.current?.focus();
    }
  }, [open]);

  // Scroll to bottom of messages
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, open, agentState?.ui_state]);

  const handleSubmit = (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!inputValue.trim()) return;

    // Send message to agent
    sendMessage({
      id: Date.now().toString(),
      role: 'user',
      content: inputValue,
    });

    // Trigger command action (optional)
    onCommand?.(inputValue);

    // Clear input
    setInputValue('');
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    }
  };

  return (
    <div className="fixed bottom-6 left-1/2 z-[9999] -translate-x-1/2">
      <motion.div
        layout
        initial={false}
        animate={{
          width: open ? 600 : 300,
          height: open ? 500 : 48, // Increased height for UI cards
          borderRadius: open ? 24 : 24,
        }}
        transition={{
          type: 'spring',
          damping: 25,
          stiffness: 300,
          mass: 0.8,
        }}
        className="relative flex flex-col overflow-hidden bg-white shadow-2xl ring-1 ring-black/5 backdrop-blur-xl dark:bg-[#1a1a1a] dark:ring-white/10"
        style={{ borderRadius: 24 }}
      >
        {/* Expanded Content: Chat History */}
        <AnimatePresence mode="wait">
          {open && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              className="flex flex-1 flex-col overflow-hidden"
            >
              {/* Header - Minimal, just close button */}
              <div className="flex items-center justify-end px-4 py-3">
                <button
                  onClick={() => onOpenChange(false)}
                  className="rounded-full p-1 opacity-50 transition-opacity hover:bg-black/5 hover:opacity-100 dark:hover:bg-white/10"
                >
                  <X className="h-4 w-4 text-black dark:text-white" />
                </button>
              </div>

              {/* Messages */}
              <div className="flex-1 overflow-y-auto p-4 pt-0">
                {messages.length === 0 && !agentState?.ui_state ? (
                  <div className="flex h-full flex-col items-center justify-center text-center text-black/30 dark:text-white/30">
                    <p className="text-sm font-medium">How can I help you?</p>
                  </div>
                ) : (
                  <div className="space-y-6">
                    {messages.map((m, idx) => {
                      const isUser = m.role === 'user';
                      const content = m.content || '';

                      if (!content.trim()) return null;

                      return (
                        <div
                          key={m.id || idx}
                          className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}
                        >
                          <div
                            className={`max-w-[85%] rounded-2xl px-5 py-3 text-sm leading-relaxed ${isUser
                              ? 'bg-black text-white dark:bg-white dark:text-black'
                              : 'bg-gray-100 text-gray-800 dark:bg-white/10 dark:text-gray-200'
                              }`}
                          >
                            {isUser ? (
                              <div>{content}</div>
                            ) : (
                              <ReactMarkdown
                                remarkPlugins={[remarkGfm]}
                                components={{
                                  p: ({ children }) => <p className="mb-2 last:mb-0">{children}</p>,
                                  ul: ({ children }) => (
                                    <ul className="mb-2 list-disc pl-4 last:mb-0">{children}</ul>
                                  ),
                                  ol: ({ children }) => (
                                    <ol className="mb-2 list-decimal pl-4 last:mb-0">{children}</ol>
                                  ),
                                  li: ({ children }) => (
                                    <li className="mb-1 last:mb-0">{children}</li>
                                  ),
                                  h1: ({ children }) => (
                                    <h1 className="mb-2 text-lg font-bold">{children}</h1>
                                  ),
                                  h2: ({ children }) => (
                                    <h2 className="mb-2 text-base font-bold">{children}</h2>
                                  ),
                                  h3: ({ children }) => (
                                    <h3 className="mb-1 text-sm font-bold">{children}</h3>
                                  ),
                                  code: ({
                                    className,
                                    children,
                                    ...props
                                  }: React.ComponentPropsWithoutRef<'code'>) => {
                                    const match = /language-(\w+)/.exec(className || '');
                                    const isInline = !match && !String(children).includes('\n');
                                    return isInline ? (
                                      <code
                                        className="rounded bg-black/5 px-1 py-0.5 font-mono text-xs dark:bg-white/10"
                                        {...props}
                                      >
                                        {children}
                                      </code>
                                    ) : (
                                      <div className="my-2 overflow-hidden rounded-lg bg-black/5 dark:bg-white/5">
                                        <div className="flex items-center justify-between bg-black/5 px-3 py-1.5 text-xs text-black/50 dark:bg-white/5 dark:text-white/50">
                                          <span>{match?.[1] || 'text'}</span>
                                        </div>
                                        <div className="overflow-x-auto p-3">
                                          <code className="font-mono text-xs" {...props}>
                                            {children}
                                          </code>
                                        </div>
                                      </div>
                                    );
                                  },
                                  blockquote: ({ children }) => (
                                    <blockquote className="border-l-2 border-black/20 pl-3 italic text-black/60 dark:border-white/20 dark:text-white/60">
                                      {children}
                                    </blockquote>
                                  ),
                                  a: ({ href, children }: React.ComponentPropsWithoutRef<'a'>) => (
                                    <a
                                      href={href}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="underline decoration-black/30 underline-offset-2 hover:decoration-black/60 dark:decoration-white/30 dark:hover:decoration-white/60"
                                    >
                                      {children}
                                    </a>
                                  ),
                                }}
                              >
                                {content}
                              </ReactMarkdown>
                            )}
                          </div>
                        </div>
                      );
                    })}

                    {/* Generative UI Area */}
                    <AnimatePresence>
                      {agentState?.ui_state && (
                        <motion.div
                          initial={{ opacity: 0, y: 10 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: 10 }}
                          className="flex justify-start"
                        >
                          {agentState.ui_state.type === 'meeting_proposal' && (
                            <MeetingProposalCard data={agentState.ui_state.data} />
                          )}
                          {agentState.ui_state.type === 'schedule_health' && (
                            <ScheduleHealthCard data={agentState.ui_state.data} />
                          )}
                          {agentState.ui_state.type === 'conflict_resolver' && (
                            <ConflictResolverCard data={agentState.ui_state.data} />
                          )}
                        </motion.div>
                      )}
                    </AnimatePresence>

                    {/* Thinking Indicator */}
                    <AnimatePresence>
                      {isLoading && (
                        <div className="flex justify-start">
                          <ThinkingIndicator />
                        </div>
                      )}
                    </AnimatePresence>

                    <div ref={messagesEndRef} />
                  </div>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Input Area (Always Visible but morphs) */}
        <motion.div layout="position" className="relative shrink-0">
          <div
            className={`flex items-center px-2 ${open ? 'border-t border-black/5 py-3 dark:border-white/5' : 'h-12'}`}
          >
            <input
              ref={inputRef}
              value={inputValue}
              onChange={(e) => {
                setInputValue(e.target.value);
                onInputChange?.(e.target.value);
              }}
              onFocus={() => onOpenChange(true)}
              onKeyDown={handleKeyDown}
              placeholder="Ask anything..."
              className="h-full w-full bg-transparent px-4 text-sm outline-none placeholder:text-black/40 cursor-pointer dark:text-white dark:placeholder:text-white/40"
            />

            {/* Collapsed State Hint (Cmd+K) */}
            <AnimatePresence>
              {!open && (
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.2 }}
                  className="absolute right-4 flex items-center gap-1 text-[10px] font-medium text-black/40 dark:text-white/40"
                >
                  <span className="flex h-5 w-5 items-center justify-center rounded bg-black/5 dark:bg-white/10">
                    ⌘
                  </span>
                  <span className="flex h-5 w-5 items-center justify-center rounded bg-black/5 dark:bg-white/10">
                    K
                  </span>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Expanded State Actions */}
            <AnimatePresence>
              {open && (
                <motion.div
                  initial={{ opacity: 0, scale: 0.8 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.8 }}
                  className="flex items-center gap-2 pr-2"
                >
                  <button
                    onClick={() => handleSubmit()}
                    disabled={!inputValue.trim()}
                    className="flex h-8 w-8 items-center justify-center rounded-full bg-black text-white transition-transform hover:scale-105 active:scale-95 disabled:opacity-50 dark:bg-white dark:text-black"
                  >
                    <CornerDownLeft className="h-4 w-4" />
                  </button>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </motion.div>
      </motion.div>
    </div>
  );
};
