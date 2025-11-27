import React from 'react';
import { Inbox, Plus, CheckCircle2 } from 'lucide-react';
import { motion } from 'framer-motion';
import type { Task } from '@/types/kira';
import { getTaskColor } from '@/utils/kiraStyles';

interface TodoInboxProps {
  tasks: Task[];
  onToggleTaskStatus: (id: string) => void;
  onAddTask: (task: Omit<Task, 'id' | 'status' | 'createdAt'>) => void;
}

export const TodoInbox: React.FC<TodoInboxProps> = ({ tasks, onToggleTaskStatus, onAddTask }) => {
  const inputRef = React.useRef<HTMLInputElement>(null);

  return (
    <div className="flex h-full w-full flex-col overflow-hidden rounded-3xl border border-black/5 bg-white/40 shadow-xl backdrop-blur-xl transition-colors duration-300 dark:border-white/10 dark:bg-white/5">
      {/* Header */}
      <div className="flex h-[72px] shrink-0 items-center justify-between border-b border-black/5 bg-white/30 px-6 py-4 backdrop-blur-md dark:border-white/5 dark:bg-white/5">
        <div className="flex items-center gap-2">
          <Inbox className="h-4 w-4 text-black/60 dark:text-white/60" />
          <span className="text-sm font-semibold text-black/80 dark:text-white/80">Inbox</span>
          <span className="rounded-full bg-black/5 px-2 py-0.5 text-[10px] font-bold text-black/50 dark:bg-white/10 dark:text-white/50">
            {tasks.filter((t) => t.status === 'todo').length}
          </span>
        </div>
      </div>

      {/* Task List */}
      <div className="flex-1 overflow-y-auto p-4">
        <div className="space-y-2">
          {tasks.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-10 text-center text-xs text-black/30 dark:text-white/30">
              <CheckCircle2 className="mb-2 h-8 w-8 opacity-20" />
              <p>All caught up!</p>
            </div>
          ) : (
            tasks.map((task) => (
              <motion.div
                key={task.id}
                layoutId={task.id}
                onClick={() => onToggleTaskStatus(task.id)}
                className={`group flex cursor-pointer items-center gap-3 rounded-xl border border-black/5 bg-white p-3 shadow-sm transition-all hover:border-black/10 hover:shadow-md dark:border-white/5 dark:bg-white/5 dark:hover:border-white/10 ${
                  task.status === 'done' ? 'opacity-50' : ''
                }`}
              >
                <div
                  className={`h-2 w-2 rounded-full ring-2 ring-transparent transition-all group-hover:ring-black/5 dark:group-hover:ring-white/10 ${getTaskColor(
                    task.tag
                  )}`}
                />
                <span
                  className={`flex-1 text-sm font-medium ${
                    task.status === 'done'
                      ? 'text-black/40 line-through dark:text-white/40'
                      : 'text-black/80 dark:text-white/80'
                  }`}
                >
                  {task.title}
                </span>
              </motion.div>
            ))
          )}
        </div>
      </div>

      {/* Input Area */}
      <div className="border-t border-black/5 bg-white/30 p-4 backdrop-blur-md dark:border-white/5 dark:bg-white/5">
        <div className="relative">
          <input
            ref={inputRef}
            type="text"
            placeholder="Add a task..."
            className="w-full rounded-xl bg-white px-4 py-3 pl-10 text-sm shadow-sm outline-none placeholder:text-black/30 focus:ring-2 focus:ring-black/5 dark:bg-white/10 dark:placeholder:text-white/30 dark:focus:ring-white/10"
            onKeyDown={(e) => {
              if (e.key === 'Enter' && e.currentTarget.value.trim()) {
                onAddTask({ title: e.currentTarget.value, tag: 'work' });
                e.currentTarget.value = '';
              }
            }}
          />
          <Plus className="absolute top-3.5 left-3.5 h-4 w-4 text-black/30 dark:text-white/30" />
        </div>
      </div>
    </div>
  );
};
