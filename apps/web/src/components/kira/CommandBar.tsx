'use client';

import React, { useState, useEffect, useRef } from 'react';
import { Send, X, CornerDownLeft } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { useCopilotChatHeadless_c } from '@copilotkit/react-core';

interface CommandBarProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCommand: (command: string) => void;
  onInputChange?: (value: string) => void;
}

export const CommandBar: React.FC<CommandBarProps> = ({
  open,
  onOpenChange,
  onCommand,
  onInputChange,
}) => {
  const [inputValue, setInputValue] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  // CopilotKit Chat Hook (Headless)
  const { messages, sendMessage } = useCopilotChatHeadless_c();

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
  }, [messages, open]);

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
    onCommand(inputValue);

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
          height: open ? 400 : 48,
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
                {messages.length === 0 ? (
                  <div className="flex h-full flex-col items-center justify-center text-center text-black/30 dark:text-white/30">
                    <p className="text-sm font-medium">How can I help you?</p>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {messages.map((msg, idx) => (
                      <div
                        key={idx}
                        className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
                      >
                        <div
                          className={`max-w-[80%] rounded-2xl px-4 py-2 text-sm ${msg.role === 'user'
                              ? 'bg-black text-white dark:bg-white dark:text-black'
                              : 'bg-black/5 text-black/80 dark:bg-white/10 dark:text-white/80'
                            }`}
                        >
                          {msg.content}
                        </div>
                      </div>
                    ))}
                    <div ref={messagesEndRef} />
                  </div>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Input Area (Always Visible but morphs) */}
        <motion.div layout="position" className="relative shrink-0">
          <div className={`flex items-center px-2 ${open ? 'border-t border-black/5 py-3 dark:border-white/5' : 'h-12'}`}>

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
                  <span className="flex h-5 w-5 items-center justify-center rounded bg-black/5 dark:bg-white/10">⌘</span>
                  <span className="flex h-5 w-5 items-center justify-center rounded bg-black/5 dark:bg-white/10">K</span>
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

