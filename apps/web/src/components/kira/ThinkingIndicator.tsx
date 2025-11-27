import React from 'react';
import { motion } from 'framer-motion';
import { Sparkles, Loader2 } from 'lucide-react';

interface ThinkingIndicatorProps {
  message?: string;
}

export const ThinkingIndicator: React.FC<ThinkingIndicatorProps> = ({
  message = "Thinking..."
}) => {
  return (
    <motion.div
      initial={{ opacity: 0, y: 10, scale: 0.95 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, scale: 0.95 }}
      className="flex items-center gap-3 self-start rounded-2xl border border-black/5 bg-white/40 px-4 py-3 backdrop-blur-md dark:border-white/10 dark:bg-white/5"
    >
      <div className="relative flex h-5 w-5 items-center justify-center">
        <motion.div
          animate={{ rotate: 360 }}
          transition={{ duration: 2, repeat: Infinity, ease: "linear" }}
          className="absolute inset-0"
        >
          <Loader2 className="h-5 w-5 text-black/20 dark:text-white/20" />
        </motion.div>
        <motion.div
          animate={{ scale: [1, 1.2, 1], opacity: [0.5, 1, 0.5] }}
          transition={{ duration: 1.5, repeat: Infinity }}
        >
          <Sparkles className="h-3 w-3 text-black/60 dark:text-white/60" />
        </motion.div>
      </div>

      <div className="flex flex-col">
        <span className="text-sm font-medium text-black/70 dark:text-white/70">
          {message}
        </span>
      </div>
    </motion.div>
  );
};
