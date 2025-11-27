import React from 'react';
import { motion } from 'framer-motion';
import { Calendar, Clock, AlertTriangle, CheckCircle, XCircle, Activity } from 'lucide-react';
import { useCopilotAction } from '@copilotkit/react-core';

// --- Types ---

interface MeetingProposal {
  suggestions: Array<{
    start: string;
    end: string;
    readable_time: string;
    reason: string;
    confidence: 'high' | 'medium' | 'low';
  }>;
  message: string;
}

interface ScheduleHealth {
  health_score: number;
  issues: Array<{
    type: string;
    severity: 'high' | 'medium' | 'low';
    message: string;
    tasks?: string[];
    days?: any[];
  }>;
  recommendations: string[];
  summary: string;
}

interface ConflictInfo {
  has_conflict: boolean;
  conflicts: Array<{
    title: string;
    time_range: string;
  }>;
  message: string;
  suggestions: string;
}

// --- Components ---

export const MeetingProposalCard: React.FC<{ data: MeetingProposal }> = ({ data }) => {
  // We can use useCopilotAction here if we want the card to directly trigger actions,
  // but for now we'll just let the user type or click (if we implement click-to-book later).
  // Ideally, clicking a slot should trigger the agent to book it.

  // For now, let's just display the suggestions nicely.

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      className="w-full max-w-md overflow-hidden rounded-2xl border border-black/5 bg-white/60 shadow-xl backdrop-blur-md dark:border-white/10 dark:bg-white/5"
    >
      <div className="bg-blue-50/50 px-4 py-3 backdrop-blur-sm dark:bg-blue-900/20">
        <div className="flex items-center gap-2 text-blue-700 dark:text-blue-300">
          <Calendar className="h-4 w-4" />
          <span className="text-sm font-semibold">Suggested Times</span>
        </div>
      </div>

      <div className="p-4">
        <p className="mb-4 text-sm text-black/60 dark:text-white/60">{data.message}</p>

        <div className="space-y-2">
          {data.suggestions.map((slot, idx) => (
            <div
              key={idx}
              className="group flex cursor-pointer items-center justify-between rounded-xl border border-black/5 bg-white/40 p-3 transition-all hover:bg-white/80 hover:shadow-sm dark:border-white/5 dark:bg-white/5 dark:hover:bg-white/10"
              onClick={() => {
                // In a real implementation, this would trigger an action
                // For now, we can perhaps copy to clipboard or just show visual feedback
              }}
            >
              <div className="flex flex-col">
                <div className="flex items-center gap-2">
                  <Clock className="h-3.5 w-3.5 text-black/40 dark:text-white/40" />
                  <span className="font-medium text-black/90 dark:text-white/90">
                    {slot.readable_time}
                  </span>
                  {slot.confidence === 'high' && (
                    <span className="rounded-full bg-green-500/10 px-1.5 py-0.5 text-[10px] font-medium text-green-600 dark:bg-green-500/20 dark:text-green-400">
                      Best
                    </span>
                  )}
                </div>
                <span className="text-xs text-black/50 dark:text-white/50">{slot.reason}</span>
              </div>

              <div className="opacity-0 transition-opacity group-hover:opacity-100">
                <span className="text-xs font-medium text-blue-600 dark:text-blue-400">Book</span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </motion.div>
  );
};

export const ScheduleHealthCard: React.FC<{ data: ScheduleHealth }> = ({ data }) => {
  const getScoreColor = (score: number) => {
    if (score >= 80) return 'text-green-500';
    if (score >= 60) return 'text-yellow-500';
    return 'text-red-500';
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      className="w-full max-w-md overflow-hidden rounded-2xl border border-black/5 bg-white/60 shadow-xl backdrop-blur-md dark:border-white/10 dark:bg-white/5"
    >
      <div className="flex items-center justify-between bg-black/5 px-4 py-3 backdrop-blur-sm dark:bg-white/5">
        <div className="flex items-center gap-2 text-black/70 dark:text-white/70">
          <Activity className="h-4 w-4" />
          <span className="text-sm font-semibold">Schedule Health</span>
        </div>
        <div className={`text-lg font-bold ${getScoreColor(data.health_score)}`}>
          {data.health_score}
        </div>
      </div>

      <div className="p-4">
        <p className="mb-4 text-sm text-black/60 dark:text-white/60">{data.summary}</p>

        {data.issues.length > 0 && (
          <div className="mb-4 space-y-2">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-black/40 dark:text-white/40">
              Issues Detected
            </h4>
            {data.issues.map((issue, idx) => (
              <div
                key={idx}
                className={`flex items-start gap-2 rounded-lg p-2 text-sm ${issue.severity === 'high'
                    ? 'bg-red-500/10 text-red-700 dark:bg-red-500/20 dark:text-red-300'
                    : 'bg-yellow-500/10 text-yellow-700 dark:bg-yellow-500/20 dark:text-yellow-300'
                  }`}
              >
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{issue.message}</span>
              </div>
            ))}
          </div>
        )}

        {data.recommendations.length > 0 && (
          <div className="space-y-2">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-black/40 dark:text-white/40">
              Recommendations
            </h4>
            <ul className="space-y-1">
              {data.recommendations.map((rec, idx) => (
                <li key={idx} className="flex items-start gap-2 text-sm text-black/60 dark:text-white/60">
                  <CheckCircle className="mt-0.5 h-4 w-4 shrink-0 text-green-500" />
                  <span>{rec}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </motion.div>
  );
};

export const ConflictResolverCard: React.FC<{ data: ConflictInfo }> = ({ data }) => {
  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      className="w-full max-w-md overflow-hidden rounded-2xl border border-black/5 bg-white/60 shadow-xl backdrop-blur-md dark:border-white/10 dark:bg-white/5"
    >
      <div className="bg-red-500/10 px-4 py-3 backdrop-blur-sm dark:bg-red-500/20">
        <div className="flex items-center gap-2 text-red-700 dark:text-red-300">
          <XCircle className="h-4 w-4" />
          <span className="text-sm font-semibold">Conflict Detected</span>
        </div>
      </div>

      <div className="p-4">
        <p className="mb-4 text-sm text-black/60 dark:text-white/60">{data.message}</p>

        <div className="mb-4 space-y-2">
          {data.conflicts.map((conflict, idx) => (
            <div
              key={idx}
              className="rounded-lg border border-red-500/20 bg-red-500/5 p-3 dark:border-red-500/30 dark:bg-red-500/10"
            >
              <div className="font-medium text-black/90 dark:text-white/90">{conflict.title}</div>
              <div className="text-xs text-black/50 dark:text-white/50">{conflict.time_range}</div>
            </div>
          ))}
        </div>

        <div className="rounded-lg bg-black/5 p-3 text-sm text-black/60 dark:bg-white/5 dark:text-white/60">
          <span className="font-semibold">Suggestion:</span> {data.suggestions}
        </div>
      </div>
    </motion.div>
  );
};
