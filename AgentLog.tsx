import React from 'react';
import { motion } from 'framer-motion';
import { CheckCircle, AlertTriangle, Loader, Terminal, ArrowRight, SkipForward } from 'lucide-react';

interface AgentLogEntry {
  status: string;
  message: string;
  data?: any;
}

interface AgentLogProps {
  log: AgentLogEntry[];
}

const statusIcons = {
  starting: <Loader className="w-4 h-4 animate-spin text-blue-400" />,
  thinking: <Loader className="w-4 h-4 animate-spin text-purple-400" />,
  plan_created: <CheckCircle className="w-4 h-4 text-green-400" />,
  executing: <ArrowRight className="w-4 h-4 text-yellow-400" />,
  success: <CheckCircle className="w-4 h-4 text-green-400" />,
  skipped: <SkipForward className="w-4 h-4 text-gray-400" />,
  error: <AlertTriangle className="w-4 h-4 text-red-400" />,
  finished: <CheckCircle className="w-4 h-4 text-green-400" />,
};

const statusColors = {
    starting: 'border-blue-500',
    thinking: 'border-purple-500',
    plan_created: 'border-green-500',
    executing: 'border-yellow-500',
    success: 'border-green-500',
    skipped: 'border-gray-500',
    error: 'border-red-500',
    finished: 'border-green-500',
};

export function AgentLog({ log }: AgentLogProps) {
  if (log.length === 0) {
    return null;
  }

  return (
    <div className="bg-gray-800/50 backdrop-blur-sm border border-gray-700 rounded-lg p-4 font-mono text-sm text-white my-4">
      <div className="flex items-center gap-2 mb-3 border-b border-gray-700 pb-2">
        <Terminal className="w-5 h-5 text-gray-300" />
        <h3 className="font-semibold text-gray-200">Agent Execution Log</h3>
      </div>
      <div className="space-y-2">
        {log.map((entry, index) => (
          <motion.div
            key={index}
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: index * 0.1 }}
            className={`p-2 rounded-md bg-gray-900/70 border-l-4 ${statusColors[entry.status] || 'border-gray-600'}`}
          >
            <div className="flex items-center gap-3">
              <div className="flex-shrink-0">
                {statusIcons[entry.status] || <Terminal className="w-4 h-4" />}
              </div>
              <div className="flex-1">
                <span className="font-bold text-gray-300">[{entry.status.toUpperCase()}]</span>
                <span className="ml-2 text-gray-400">{entry.message}</span>
              </div>
            </div>
            {entry.data && (
              <div className="mt-2 ml-7 pl-3 border-l border-gray-700">
                <pre className="text-xs bg-black/30 p-2 rounded w-full overflow-x-auto whitespace-pre-wrap break-all">
                  {typeof entry.data === 'string' ? entry.data : JSON.stringify(entry.data, null, 2)}
                </pre>
              </div>
            )}
          </motion.div>
        ))}
      </div>
    </div>
  );
}
