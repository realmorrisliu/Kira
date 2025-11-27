'use client';

import React, { useState, useEffect } from 'react';
import { CalendarGrid } from './CalendarGrid';
import { CommandBar } from './CommandBar';
import { ThemeToggle } from './ThemeToggle';
import { UserButton } from '@clerk/nextjs';
import { CopilotKit } from '@copilotkit/react-core';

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
  const [activeMobileView, setActiveMobileView] = useState<'chat' | 'calendar'>('chat');
  const [isInboxOpen, setIsInboxOpen] = useState(false); // State for Cmd+I
  const [jumpToTodayTrigger, setJumpToTodayTrigger] = useState(0); // Trigger for T

  // Get unique thread ID for conversation persistence
  const [threadId] = useState(() => getThreadId());

  // State for CommandBar and Ghost Events
  const [commandBarOpen, setCommandBarOpen] = useState(false);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [draftEvent, setDraftEvent] = useState<any | null>(null); // Type as CalendarEvent | null in real code

  const toggleTheme = () => {
    setTheme((prev) => (prev === 'light' ? 'dark' : 'light'));
  };

  // Keyboard Shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Ignore if input is focused (except for Cmd+K/Esc)
      const isInputFocused =
        document.activeElement?.tagName === 'INPUT' ||
        document.activeElement?.tagName === 'TEXTAREA';



      // Cmd+K: Toggle Command Bar (Global)
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandBarOpen((prev) => !prev);
        return;
      }

      // Cmd+I: Toggle Inbox (Global)
      if ((e.metaKey || e.ctrlKey) && e.key === 'i') {
        e.preventDefault();
        setIsInboxOpen((prev) => !prev);
        if (activeMobileView === 'chat') setActiveMobileView('calendar'); // Show calendar to see inbox
        return;
      }

      // Esc: Blur Input / Close Inbox
      if (e.key === 'Escape') {
        if (isInputFocused) {
          (document.activeElement as HTMLElement).blur();
        } else if (isInboxOpen) {
          setIsInboxOpen(false);
        }
        return;
      }

      // Navigation Shortcuts (Only if input NOT focused)
      if (!isInputFocused) {
        // T: Jump to Today
        if (e.key === 't' || e.key === 'T') {
          e.preventDefault();
          setJumpToTodayTrigger((prev) => prev + 1);
          if (activeMobileView === 'chat') setActiveMobileView('calendar');
        }

        // Cmd+Arrow: Navigate Days (handled in separate effect below)
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isInboxOpen, activeMobileView]);

  // Simple client-side parser for "Ghost Events"
  // Simple client-side parser for "Ghost Events"
  const handleCommandInput = (input: string) => {
    // Regex to detect various time formats:
    // 1. "at HH:mm" or "at HH"
    // 2. "HH:mm" or "HH am/pm" (if it looks like a time)
    // 3. "tomorrow" / "today"

    const lowerInput = input.toLowerCase();
    const now = new Date();
    const targetDate = new Date();

    // Date parsing
    if (lowerInput.includes('tomorrow')) {
      targetDate.setDate(now.getDate() + 1);
    } else if (lowerInput.includes('next week')) {
      targetDate.setDate(now.getDate() + 7);
    }

    // Time parsing (more robust)
    // Matches: 12:30pm, 12pm, 12:30, at 12
    const timeRegex = /(?:at\s*)?(\d{1,2})(?::(\d{2}))?\s*(am|pm)?/i;
    const match = input.match(timeRegex);

    if (match) {
      let hours = parseInt(match[1]);
      const minutes = match[2] ? parseInt(match[2]) : 0;
      const meridiem = match[3]?.toLowerCase();

      // Basic validation
      if (hours >= 0 && hours <= 24 && minutes >= 0 && minutes < 60) {
        if (meridiem === 'pm' && hours < 12) hours += 12;
        if (meridiem === 'am' && hours === 12) hours = 0;

        // If user types just "5", assume 5pm if it's currently morning/afternoon, or just context dependent.
        // For now, let's default to PM if < 7 and no meridiem, unless it's explicitly "am"
        if (!meridiem && hours < 7 && hours > 0) {
          hours += 12;
        }

        targetDate.setHours(hours, minutes, 0, 0);
        const endDate = new Date(targetDate);
        endDate.setHours(hours + 1); // Default 1 hour duration

        setDraftEvent({
          id: 'draft',
          title:
            input
              .replace(timeRegex, '')
              .replace('tomorrow', '')
              .replace('today', '')
              .replace('at', '')
              .trim() || 'New Event',
          start: targetDate,
          end: endDate,
          type: 'work',
          description: 'Draft event',
        });
        return;
      }
    }

    // If no time found, clear draft
    setDraftEvent(null);
  };

  const handleCommandSubmit = () => {
    // If we have a draft event, confirm it
    if (draftEvent) {
      // TODO: Call agent to add event
      // For now, we rely on the agent to pick it up via chat or we'd call a tool directly
      // But since we are moving to "Command", we should probably just send it as a message to the agent
      // and let the agent tool handling take care of it.
      // However, to make it "instant", we might want to optimistically add it to the state.
      console.log('Confirmed event:', draftEvent);
      setDraftEvent(null);
    }
    // Also send to agent chat (hidden) or handle command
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
      }}
    >
      <div className={`${theme} h-full w-full`}>
        <div className="relative flex h-screen w-full flex-col overflow-hidden bg-gray-50 text-gray-900 transition-colors duration-300 lg:flex-row dark:bg-black dark:text-white">
          {/* Background Ambient Effects */}
          <div className="pointer-events-none absolute inset-0 overflow-hidden">
            <div className="absolute -top-[10%] -left-[10%] h-[500px] w-[500px] rounded-full bg-purple-200/40 blur-[120px] transition-colors duration-300 dark:bg-purple-900/20" />
            <div className="absolute -right-[10%] -bottom-[10%] h-[500px] w-[500px] rounded-full bg-blue-200/40 blur-[120px] transition-colors duration-300 dark:bg-blue-900/20" />
          </div>

          {/* Unified Surface: Full Screen Calendar */}
          <div className="relative z-10 flex h-full w-full flex-col bg-white/30 backdrop-blur-xl transition-all duration-300 dark:bg-white/5">
            <header className="flex items-center justify-between px-6 py-4">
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

            <div className="flex-1 overflow-hidden px-4 pb-4">
              <CalendarGrid
                isInboxOpen={isInboxOpen}
                onToggleInbox={() => setIsInboxOpen(!isInboxOpen)}
                jumpToTodayTrigger={jumpToTodayTrigger}
                draftEvent={draftEvent}
              />
            </div>
          </div>

          {/* Command Bar (The Lens) */}
          <CommandBar
            open={commandBarOpen}
            onOpenChange={setCommandBarOpen}
            onCommand={handleCommandSubmit}
            onInputChange={handleCommandInput}
          />

          {/* Hidden Agent Chat for State Sync (Optional, or we can keep it for "Context") 
              For now, we'll keep it hidden but mounted if we need state sync, 
              but actually CalendarGrid uses useCoAgent so it syncs independently.
              We might want a "Context Panel" later.
          */}
        </div>
      </div>
    </CopilotKit>
  );
};
