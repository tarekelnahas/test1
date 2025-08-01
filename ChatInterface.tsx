import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Send, Bot, User, ChevronDown, Mic, Sparkles } from 'lucide-react';
import { AgentLog } from './AgentLog';

// Interfaces
interface Message {
  id: string;
  content: string;
  role: 'user' | 'assistant';
}

interface Model {
  id: string;
  name: string;
}

// Renamed to avoid conflict with the component
interface AgentLogEntry {
  status: string;
  message: string;
  data?: any;
}

// Main Component
export function ChatInterface() {
  // State
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [models, setModels] = useState<Model[]>([]);
  const [selectedModel, setSelectedModel] = useState<string>('');
  const [isAgentMode, setIsAgentMode] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [agentLog, setAgentLog] = useState<AgentLogEntry[]>([]); // Use the new interface
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const recognitionRef = useRef<any>(null);

  // Effects
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, agentLog]);

  useEffect(() => {
    fetchModels();
    setupSpeechRecognition();
  }, []);

  // Functions
  const fetchModels = async () => {
    try {
      const availableModels = await window.electronAPI.ai.getModels();
      setModels(availableModels);
      if (availableModels.length > 0) {
        setSelectedModel(availableModels[0].id);
      }
    } catch (error) {
      console.error('Failed to fetch models:', error);
    }
  };

  const setupSpeechRecognition = () => {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (SpeechRecognition) {
      recognitionRef.current = new SpeechRecognition();
      recognitionRef.current.continuous = false;
      recognitionRef.current.interimResults = false;
      recognitionRef.current.lang = 'en-US';

      recognitionRef.current.onresult = (event: any) => {
        const transcript = event.results[0][0].transcript;
        setInput(transcript);
        setIsListening(false);
      };

      recognitionRef.current.onerror = (event: any) => {
        console.error('Speech recognition error', event.error);
        setIsListening(false);
      };
    }
  };

  const handleSend = async () => {
    if (!input.trim() || isLoading) return;

    if (isAgentMode) {
      await executeAgentTask();
    } else {
      await executeChat();
    }
  };

  const executeChat = async () => {
    const userMessage: Message = { id: Date.now().toString(), content: input, role: 'user' };
    setMessages(prev => [...prev, userMessage]);
    setInput('');
    setIsLoading(true);

    try {
      const response = await window.electronAPI.ai.chat({
        messages: [...messages, userMessage].map(m => ({ role: m.role, content: m.content })),
        model: selectedModel,
      });
      const assistantMessage: Message = { id: (Date.now() + 1).toString(), content: response.content, role: 'assistant' };
      setMessages(prev => [...prev, assistantMessage]);
    } catch (error) {
      console.error('Chat error:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const executeAgentTask = async () => {
    setAgentLog([]);
    const taskPrompt = input;
    setInput('');
    setIsLoading(true);
    setMessages(prev => [...prev, { id: Date.now().toString(), content: `Task: ${taskPrompt}`, role: 'user' }]);

    try {
      const logStream = await window.electronAPI.agent.executeTask(taskPrompt);
      setAgentLog(logStream);
    } catch (error) {
      console.error('Agent execution error:', error);
      setAgentLog(prev => [...prev, { status: 'error', message: 'A critical error occurred.', data: error.message }]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleGenerateIdea = async () => {
    setIsLoading(true);
    try {
      const idea = await window.electronAPI.agent.generateIdea();
      setInput(idea);
    } catch (error) {
      console.error('Failed to generate idea:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const toggleVoiceListening = () => {
    if (isListening) {
      recognitionRef.current?.stop();
      setIsListening(false);
    } else {
      recognitionRef.current?.start();
      setIsListening(true);
    }
  };

  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  // Render
  return (
    <div className="h-full flex flex-col bg-gray-900 text-gray-200">
      {/* Header */}
      <div className="p-4 border-b border-gray-700 space-y-3 bg-gray-800/50 backdrop-blur-sm">
        <div className="flex justify-between items-center">
          <h2 className="text-xl font-semibold text-white">Prometheus Agent</h2>
          <div className="flex items-center gap-3">
            <span className="text-sm font-medium text-gray-300">Agent Mode</span>
            <label className="relative inline-flex items-center cursor-pointer">
              <input type="checkbox" checked={isAgentMode} onChange={() => setIsAgentMode(!isAgentMode)} className="sr-only peer" />
              <div className="w-11 h-6 bg-gray-600 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-blue-500"></div>
            </label>
          </div>
        </div>
        {!isAgentMode && (
          <div className="relative">
            <select
              value={selectedModel}
              onChange={(e) => setSelectedModel(e.target.value)}
              className="appearance-none w-full bg-gray-700 border border-gray-600 rounded-md pl-3 pr-8 py-2 text-gray-200 focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              {models.map(model => (
                <option key={model.id} value={model.id}>{model.name}</option>
              ))}
            </select>
            <ChevronDown className="w-5 h-5 absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />
          </div>
        )}
      </div>

      {/* Main Content */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        <AnimatePresence>
          {messages.map((message) => (
            <motion.div key={message.id} initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className={`flex gap-3 ${message.role === 'user' ? 'justify-end' : 'justify-start'}`}>
              <div className={`max-w-3/4 rounded-xl px-4 py-3 shadow-lg ${message.role === 'user' ? 'bg-blue-600 text-white' : 'bg-gray-700 text-gray-200'}`}>
                <div className="flex items-start gap-2">
                  {message.role === 'assistant' ? <Bot className="w-5 h-5 mt-0.5 flex-shrink-0" /> : <User className="w-5 h-5 mt-0.5 flex-shrink-0" />}
                  <div className="flex-1 whitespace-pre-wrap">{message.content}</div>
                </div>
              </div>
            </motion.div>
          ))}
        </AnimatePresence>

        {isAgentMode && <AgentLog log={agentLog} />}

        {isLoading && (
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="flex items-center justify-center gap-2 text-gray-400 p-4">
                <div className="animate-spin"><Bot className="w-5 h-5" /></div>
                <span>{isAgentMode ? 'Agent is working...' : 'Thinking...'}</span>
            </motion.div>
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* Input Area */}
      <div className="bg-gray-800/80 backdrop-blur-sm border-t border-gray-700 p-4">
        <div className="flex gap-3 items-center">
          <motion.button whileHover={{ scale: 1.1 }} whileTap={{ scale: 0.9 }} onClick={handleGenerateIdea} className="p-3 bg-gray-700 hover:bg-gray-600 rounded-full" title="Suggest a Project">
            <Sparkles className="w-5 h-5 text-yellow-400" />
          </motion.button>
          <div className="flex-1 relative">
            <textarea
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyPress={handleKeyPress}
              placeholder={isAgentMode ? 'Enter a task for the agent...' : 'Type your message...'}
              className="w-full h-12 bg-gray-900 border border-gray-700 rounded-xl px-4 py-3 pr-12 focus:outline-none focus:ring-2 focus:ring-blue-500 resize-none text-gray-200"
              rows={1}
            />
            <button onClick={toggleVoiceListening} className={`absolute right-3 top-1/2 -translate-y-1/2 p-2 rounded-full hover:bg-gray-700 ${isListening ? 'bg-red-500 text-white' : 'text-gray-400'}`}>
              <Mic className="w-5 h-5" />
            </button>
          </div>
          <motion.button whileHover={{ scale: 1.05 }} whileTap={{ scale: 0.95 }} onClick={handleSend} disabled={!input.trim() || isLoading} className="bg-blue-600 hover:bg-blue-500 disabled:bg-gray-600 disabled:cursor-not-allowed text-white rounded-xl px-6 py-3 flex items-center gap-2 font-semibold">
            <Send className="w-5 h-5" />
            <span>{isAgentMode ? 'Execute' : 'Send'}</span>
          </motion.button>
        </div>
      </div>
    </div>
  );
}
