'use client';

import React, { useState, useEffect } from 'react';
import { ThemeToggle } from './ThemeToggle';
import { UserButton } from '@clerk/nextjs';
import { CopilotKit } from '@copilotkit/react-core';
import { KiraWorkspace } from './KiraWorkspace';
import { AgentChat } from './AgentChat';

const PUBLISHABLE_KEY = process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY;
const COPILOTKIT_LICENSE_KEY = process.env.NEXT_PUBLIC_COPILOTKIT_LICENSE_KEY;

/**
 * Get or create a unique thread ID for this user session
 * This enables conversation history persistence across page reloads
 */
function getThreadId(): string {
  const THREAD_ID_KEY = 'kira_thread_id';

  // Check if we're on the client side
  if (typeof window === 'undefined') {
    return `thread_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
  }

  // Try to get existing thread ID from localStorage
  let threadId = localStorage.getItem(THREAD_ID_KEY);

  if (!threadId) {
    // Generate new thread ID: timestamp + random string
    threadId = `thread_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
    localStorage.setItem(THREAD_ID_KEY, threadId);
  }

  return threadId;
}

export const KiraApp: React.FC = () => {
  const [theme, setTheme] = useState<'light' | 'dark'>('light');
  const [commandBarOpen, setCommandBarOpen] = useState(false);

  // Get unique thread ID for conversation persistence
  const [threadId] = useState(() => getThreadId());

  // Time Context for Agent
  const [timeContext, setTimeContext] = useState({
    current_date: '',
    current_time: '',
    timezone: '',
  });

  useEffect(() => {
    const updateTime = () => {
      const now = new Date();
      setTimeContext({
        current_date: now.toLocaleDateString(),
        current_time: now.toLocaleTimeString(),
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      });
    };

    updateTime(); // Initial
    const interval = setInterval(updateTime, 60000); // Update every minute
    return () => clearInterval(interval);
  }, []);

  // Global Keyboard Shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Toggle Command Bar (Cmd+K)
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault();
        setCommandBarOpen((prev) => !prev);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const toggleTheme = () => {
    setTheme((prev) => (prev === 'light' ? 'dark' : 'light'));
  };

  const handleCommandSubmit = (command: string) => {
    console.log('Command submitted:', command);
    // In the future, we can handle client-side commands here
    // For now, the agent handles it via useCopilotChatHeadless_c in AgentChat
  };

  if (!PUBLISHABLE_KEY) {
    return <div>Missing Clerk Publishable Key</div>;
  }

  return (
    <CopilotKit
      runtimeUrl="/api/copilotkit"
      publicLicenseKey={COPILOTKIT_LICENSE_KEY}
      agent="kira_calendar_agent"
      properties={{
        thread_id: threadId,
        ...timeContext,
      }}
    >
      <div className={`${theme} h-full w-full`}>
        <div className="relative flex h-screen w-full flex-col overflow-hidden bg-gray-50 text-gray-900 transition-colors duration-300 lg:flex-row dark:bg-black dark:text-white">
          {/* Background Ambient Effects */}
          <div className="pointer-events-none absolute inset-0 overflow-hidden">
            <div className="absolute -top-[10%] -left-[10%] h-[500px] w-[500px] rounded-full bg-purple-200/40 blur-[120px] transition-colors duration-300 dark:bg-purple-900/20" />
            <div className="absolute -right-[10%] -bottom-[10%] h-[500px] w-[500px] rounded-full bg-blue-200/40 blur-[120px] transition-colors duration-300 dark:bg-blue-900/20" />
          </div>

          {/* Unified Surface: Workspace */}
          <div className="relative z-10 flex h-full w-full flex-col bg-white/30 backdrop-blur-xl transition-all duration-300 dark:bg-white/5">
            <header className="flex shrink-0 items-center justify-between px-6 py-4">
              <div className="flex items-center gap-4">
                <h1 className="text-2xl font-bold tracking-tight">Kira</h1>
                <div className="h-6 w-px bg-black/10 dark:bg-white/10" />
                <span className="text-sm font-medium text-black/60 dark:text-white/60">
                  {new Date().toLocaleDateString('en-US', {
                    weekday: 'long',
                    month: 'long',
                    day: 'numeric',
                  })}
                </span>
              </div>
              <div className="flex items-center gap-4">
                <div className="hidden text-xs text-black/40 lg:block dark:text-white/40">
                  Press{' '}
                  <kbd className="rounded bg-black/5 px-1.5 py-0.5 font-sans font-medium dark:bg-white/10">
                    ⌘K
                  </kbd>{' '}
                  to command
                </div>
                <ThemeToggle theme={theme} toggleTheme={toggleTheme} />
                <div className="flex h-10 w-10 items-center justify-center overflow-hidden rounded-full border border-black/10 dark:border-white/10">
                  <UserButton appearance={{ elements: { avatarBox: 'w-full h-full' } }} />
                </div>
              </div>
            </header>

            <div className="flex-1 overflow-hidden">
              <KiraWorkspace />
            </div>
          </div>

          {/* Agent Chat Overlay */}
          <AgentChat
            open={commandBarOpen}
            onOpenChange={setCommandBarOpen}
            onCommand={handleCommandSubmit}
          />
        </div>
      </div>
    </CopilotKit>
  );
};
