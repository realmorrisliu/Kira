'use client';

import React from 'react';
import { useCoAgent } from '@copilotkit/react-core';
import { CalendarGrid } from './CalendarGrid';
import { TodoInbox } from './TodoInbox';
import type { Task, CalendarEvent, EventType } from '@/types/kira';

// Define Agent State type - must match backend KiraAgentState
type AgentState = {
  events: Array<{
    id: string;
    title: string;
    start: string; // ISO 8601 string
    end: string; // ISO 8601 string
    type: EventType;
    description?: string;
  }>;
  tasks: Array<{
    id: string;
    title: string;
    tag: EventType;
    status: 'todo' | 'done';
    created_at: string; // ISO 8601 string
  }>;
  working_hours: {
    start: number;
    end: number;
  };
  ui_state?: {
    type: 'meeting_proposal' | 'schedule_health' | 'conflict_resolver';
    data: any;
  };
};

export const KiraWorkspace: React.FC = () => {
  // Use useCoAgent to sync state with backend
  const { state, setState } = useCoAgent<AgentState>({
    name: 'kira_calendar_agent',
    initialState: {
      events: [],
      tasks: [],
      working_hours: { start: 6, end: 22 },
    },
  });

  // Convert ISO strings to Date objects for local display
  const events: CalendarEvent[] = (state.events || []).map((e) => ({
    ...e,
    start: new Date(e.start),
    end: new Date(e.end),
  }));

  const tasks: Task[] = (state.tasks || []).map((t) => ({
    ...t,
    createdAt: new Date(t.created_at),
  }));

  const workingHours = state.working_hours || { start: 6, end: 22 };

  // Helper functions to update shared state
  const toggleTaskStatus = (id: string) => {
    const taskIndex = state.tasks.findIndex((t) => t.id === id);
    if (taskIndex === -1) return;

    const task = state.tasks[taskIndex];
    const newStatus = task.status === 'done' ? 'todo' : 'done';

    setState({
      ...state,
      tasks: [
        ...state.tasks.slice(0, taskIndex),
        { ...task, status: newStatus },
        ...state.tasks.slice(taskIndex + 1),
      ],
    });
  };

  const addTask = (task: Omit<Task, 'id' | 'status' | 'createdAt'>) => {
    const newTask = {
      id: `task_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
      title: task.title,
      tag: task.tag,
      status: 'todo' as const,
      created_at: new Date().toISOString(),
    };

    setState({
      ...state,
      tasks: [...state.tasks, newTask],
    });
  };

  const updateEvent = (updatedEvent: CalendarEvent) => {
    const eventIndex = state.events.findIndex((e) => e.id === updatedEvent.id);
    if (eventIndex === -1) return;

    setState({
      ...state,
      events: [
        ...state.events.slice(0, eventIndex),
        {
          id: updatedEvent.id,
          title: updatedEvent.title,
          start: updatedEvent.start.toISOString(),
          end: updatedEvent.end.toISOString(),
          type: updatedEvent.type,
          description: updatedEvent.description,
        },
        ...state.events.slice(eventIndex + 1),
      ],
    });
  };

  const deleteEvent = (id: string) => {
    setState({
      ...state,
      events: state.events.filter((e) => e.id !== id),
    });
  };

  return (
    <div className="flex h-full w-full gap-4 p-4 lg:gap-6 lg:p-6">
      {/* Left Column: Calendar */}
      <div className="h-full w-[400px] shrink-0 xl:w-[450px]">
        <CalendarGrid
          events={events}
          workingHours={workingHours}
          onUpdateEvent={updateEvent}
          onDeleteEvent={deleteEvent}
        />
      </div>

      {/* Center Column: Empty for now */}
      <div className="flex-1 h-full min-w-[300px] rounded-3xl border border-black/5 bg-white/20 backdrop-blur-sm dark:border-white/5 dark:bg-white/5">
        {/* Placeholder for future content */}
      </div>

      {/* Right Column: Todo Inbox */}
      <div className="h-full w-[400px] shrink-0 xl:w-[450px]">
        <TodoInbox tasks={tasks} onToggleTaskStatus={toggleTaskStatus} onAddTask={addTask} />
      </div>
    </div>
  );
};
