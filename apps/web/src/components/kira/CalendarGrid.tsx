'use client';

import React, { useState, useEffect } from 'react';
import { Clock } from 'lucide-react';
import type { CalendarEvent } from '@/types/kira';
import { CalendarEventCard } from './CalendarEventCard';
import { EventDetails } from './EventDetails';

interface CalendarGridProps {
  events: CalendarEvent[];
  workingHours: { start: number; end: number };
  onUpdateEvent: (event: CalendarEvent) => void;
  onDeleteEvent: (id: string) => void;
  draftEvent?: CalendarEvent | null;
}

export const CalendarGrid: React.FC<CalendarGridProps> = ({
  events,
  workingHours,
  onUpdateEvent,
  onDeleteEvent,
  draftEvent,
}) => {
  // View State
  const [viewDate, setViewDate] = useState(new Date());
  const [selectedEventId, setSelectedEventId] = useState<string | null>(null);
  const [currentTime, setCurrentTime] = useState(new Date());

  const selectedEvent = events.find((e) => e.id === selectedEventId) || null;

  // Update Current Time
  useEffect(() => {
    const timer = setInterval(() => setCurrentTime(new Date()), 60000);
    return () => clearInterval(timer);
  }, []);

  // Date Helpers
  const isSameDay = (d1: Date, d2: Date) =>
    d1.getDate() === d2.getDate() &&
    d1.getMonth() === d2.getMonth() &&
    d1.getFullYear() === d2.getFullYear();

  const getRelativeDayName = (date: Date) => {
    const today = new Date();
    const yesterday = new Date(today);
    yesterday.setDate(today.getDate() - 1);
    const tomorrow = new Date(today);
    tomorrow.setDate(today.getDate() + 1);

    if (isSameDay(date, today)) return 'Today';
    if (isSameDay(date, yesterday)) return 'Yesterday';
    if (isSameDay(date, tomorrow)) return 'Tomorrow';
    return date.toLocaleDateString('en-US', { weekday: 'long' });
  };

  // Navigation
  const navigateDay = (offset: number) => {
    setViewDate((prev) => {
      const newDate = new Date(prev);
      newDate.setDate(newDate.getDate() + offset);
      return newDate;
    });
  };

  const setDayTo = (target: 'yesterday' | 'today' | 'tomorrow') => {
    const today = new Date();
    if (target === 'today') setViewDate(today);
    if (target === 'yesterday') {
      const d = new Date(today);
      d.setDate(today.getDate() - 1);
      setViewDate(d);
    }
    if (target === 'tomorrow') {
      const d = new Date(today);
      d.setDate(today.getDate() + 1);
      setViewDate(d);
    }
  };

  // Keyboard Shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;

      switch (e.key.toLowerCase()) {
        case '[':
          navigateDay(-1);
          break;
        case ']':
          navigateDay(1);
          break;
        case 't':
          setDayTo('today');
          break;
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  // Filter Data for View
  const dayEvents = events.filter((e) => isSameDay(e.start, viewDate));

  // Time Slots
  const startHour = workingHours.start;
  const endHour = workingHours.end;
  const timeSlots = Array.from({ length: endHour - startHour + 1 }, (_, i) => i + startHour);

  // Current Time Position
  const getCurrentTimePosition = () => {
    const now = currentTime;
    if (!isSameDay(now, viewDate)) return null;

    const hour = now.getHours();
    const min = now.getMinutes();

    // Range Check
    if (hour < startHour || hour > endHour) return null;

    return (hour - startHour) * 60 + min;
  };

  const currentTimePos = getCurrentTimePosition();

  return (
    <div className="relative flex h-full w-full flex-col overflow-hidden rounded-3xl border border-black/5 bg-white/40 shadow-xl backdrop-blur-xl transition-colors duration-300 dark:border-white/10 dark:bg-white/5">
      {/* Header */}
      <div className="flex h-[72px] shrink-0 items-center justify-between border-b border-black/5 bg-white/30 px-4 py-4 backdrop-blur-md md:px-6 dark:border-white/5 dark:bg-white/5">
        <div className="flex items-center gap-3 md:gap-4">
          <div className="flex rounded-full bg-black/5 p-1 dark:bg-white/10">
            <button
              onClick={() => setDayTo('yesterday')}
              className={`relative flex items-center gap-2 rounded-full px-3 py-1.5 text-xs font-medium transition-all md:px-4 ${getRelativeDayName(viewDate) === 'Yesterday' ? 'bg-white text-black shadow-sm dark:bg-white/20 dark:text-white' : 'text-black/40 hover:text-black/60 dark:text-white/40 dark:hover:text-white/60'}`}
            >
              <span className="hidden md:inline">Yesterday</span>
              <span className="md:hidden">Yest</span>
            </button>
            <button
              onClick={() => setDayTo('today')}
              className={`relative flex items-center gap-2 rounded-full px-3 py-1.5 text-xs font-medium transition-all md:px-4 ${getRelativeDayName(viewDate) === 'Today' ? 'bg-white text-black shadow-sm dark:bg-white/20 dark:text-white' : 'text-black/40 hover:text-black/60 dark:text-white/40 dark:hover:text-white/60'}`}
            >
              Today
            </button>
            <button
              onClick={() => setDayTo('tomorrow')}
              className={`relative flex items-center gap-2 rounded-full px-3 py-1.5 text-xs font-medium transition-all md:px-4 ${getRelativeDayName(viewDate) === 'Tomorrow' ? 'bg-white text-black shadow-sm dark:bg-white/20 dark:text-white' : 'text-black/40 hover:text-black/60 dark:text-white/40 dark:hover:text-white/60'}`}
            >
              <span className="hidden md:inline">Tomorrow</span>
              <span className="md:hidden">Tom</span>
            </button>
          </div>
          <div className="hidden h-4 w-px bg-black/10 md:block dark:bg-white/10" />
          <div className="hidden text-sm font-semibold text-black/80 md:block dark:text-white/80">
            {viewDate.toLocaleDateString('en-US', { month: 'long', day: 'numeric' })}
          </div>
        </div>
      </div>

      {/* Scrollable Schedule */}
      <div className="scrollbar-hide flex-1 overflow-y-auto">
        <div className="p-4 md:p-6">
          <div className="relative">
            <h3 className="mb-3 flex items-center gap-2 text-xs font-bold tracking-wider text-black/40 uppercase dark:text-white/40">
              <Clock className="h-3 w-3" />
              Schedule
            </h3>

            <div className="relative rounded-2xl border border-black/5 bg-white/20 p-4 dark:border-white/5 dark:bg-white/5">
              {/* Time Grid */}
              <div className="absolute top-4 bottom-4 left-16 w-px bg-black/5 dark:bg-white/5" />

              <div className="relative min-h-[800px]">
                {timeSlots.map((hour) => (
                  <div key={hour} className="flex items-start" style={{ height: '60px' }}>
                    <div className="w-12 text-right text-xs font-medium text-black/30 dark:text-white/30">
                      {hour}:00
                    </div>
                    <div className="mt-2 ml-4 flex-1 border-t border-dashed border-black/5 dark:border-white/5" />
                  </div>
                ))}

                {/* Current Time Indicator */}
                {currentTimePos !== null && (
                  <div
                    className="pointer-events-none absolute right-0 left-16 z-10 flex items-center"
                    style={{ top: `${currentTimePos}px` }}
                  >
                    <div className="h-2 w-2 -translate-x-1 rounded-full bg-red-500 shadow-sm" />
                    <div className="h-px flex-1 bg-red-500 shadow-[0_0_4px_rgba(239,68,68,0.4)]" />
                  </div>
                )}

                {/* Events Layer */}
                {dayEvents.map((event) => {
                  const startHour = event.start.getHours();
                  const startMin = event.start.getMinutes();
                  const durationMin = (event.end.getTime() - event.start.getTime()) / 60000;

                  // const top = (startHour - startHour) * 60 + startMin; // Removed unused variable
                  // Ah, original was (startHour - preferences.workingHours.start) * 60 + startMin
                  // Here startHour is the event start hour.

                  const topOffset = (startHour - workingHours.start) * 60 + startMin;
                  const height = durationMin;

                  return (
                    <CalendarEventCard
                      key={event.id}
                      event={event}
                      onClick={() => setSelectedEventId(event.id)}
                      topOffset={topOffset}
                      height={height}
                      left="4rem"
                      width="calc(100% - 5rem)"
                    />
                  );
                })}

                {/* Ghost Event (Draft) */}
                {draftEvent && isSameDay(draftEvent.start, viewDate) && (
                  <div className="pointer-events-none opacity-60 grayscale">
                    <CalendarEventCard
                      event={draftEvent}
                      onClick={() => {}}
                      topOffset={
                        (draftEvent.start.getHours() - workingHours.start) * 60 +
                        draftEvent.start.getMinutes()
                      }
                      height={(draftEvent.end.getTime() - draftEvent.start.getTime()) / 60000}
                      left="4rem"
                      width="calc(100% - 5rem)"
                    />
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Event Details Modal */}
      <EventDetails
        event={selectedEvent}
        isOpen={!!selectedEventId}
        onClose={() => setSelectedEventId(null)}
        onUpdate={onUpdateEvent}
        onDelete={onDeleteEvent}
      />
    </div>
  );
};
