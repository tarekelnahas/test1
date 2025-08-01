import React, { useState, useEffect } from 'react';
import { Server, CheckCircle, AlertCircle, Loader, Power } from 'lucide-react';
import { AIProviders } from '../../../services/ai-providers';

export const OllamaStatusIndicator: React.FC = () => {
  const [status, setStatus] = useState<any>(null);
  const [isInitializing, setIsInitializing] = useState(false);
  const [showDetails, setShowDetails] = useState(false);

  useEffect(() => {
    loadStatus();
    const interval = setInterval(loadStatus, 5000); // Check every 5 seconds
    return () => clearInterval(interval);
  }, []);

  const loadStatus = async () => {
    const currentStatus = await AIProviders.getOllamaStatus();
    setStatus(currentStatus);
  };

  const initializeOllama = async () => {
    setIsInitializing(true);
    try {
      const success = await AIProviders.initializeOllama();
      await loadStatus();
      
      if (success) {
        // Show success notification
        if ('Notification' in window && Notification.permission === 'granted') {
          new Notification('Ollama Initialized', {
            body: 'Local AI service is now ready for use!',
            icon: '/icon.png'
          });
        }
        
        // Also show in-app notification
        if (window.electronAPI?.utils?.showInfoDialog) {
          await window.electronAPI.utils.showInfoDialog(
            'Ollama Initialized',
            'Local AI service is now ready for use!'
          );
        }
      }
    } catch (error) {
      console.error('Failed to initialize Ollama:', error);
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      
      // Show error notification
      if (window.electronAPI?.utils?.showErrorDialog) {
        await window.electronAPI.utils.showErrorDialog(
          'Ollama Initialization Failed',
          errorMessage
        );
      }
    } finally {
      setIsInitializing(false);
    }
  };

  const getStatusColor = () => {
    if (!status) return 'text-gray-500';
    if (status.isRunning && status.modelLoaded) return 'text-green-500';
    if (status.isInstalled) return 'text-yellow-500';
    return 'text-red-500';
  };

  const getStatusText = () => {
    if (!status) return 'Checking...';
    if (status.isRunning && status.modelLoaded) return 'Ready';
    if (status.isRunning && !status.modelLoaded) return 'Model Missing';
    if (status.isInstalled) return 'Stopped';
    return 'Not Installed';
  };

  const getStatusIcon = () => {
    if (isInitializing) return <Loader className="w-4 h-4 animate-spin" />;
    if (!status) return <Server className="w-4 h-4" />;
    if (status.isRunning && status.modelLoaded) return <CheckCircle className="w-4 h-4" />;
    if (status.isInstalled) return <AlertCircle className="w-4 h-4" />;
    return <AlertCircle className="w-4 h-4" />;
  };

  if (!status) return null;

  return (
    <div className="relative">
      <button
        onClick={() => setShowDetails(!showDetails)}
        className={`flex items-center gap-2 px-3 py-1 rounded-md text-sm ${getStatusColor()} 
                   hover:bg-gray-100 transition-colors`}
      >
        {getStatusIcon()}
        <span>{getStatusText()}</span>
      </button>

      {showDetails && (
        <div className="absolute right-0 mt-2 w-64 bg-white border rounded-lg shadow-lg z-10">
          <div className="p-3 space-y-2">
            <div className="text-sm font-semibold text-gray-700 mb-2">Ollama Status</div>
            
            <div className="space-y-1">
              <div className="flex items-center justify-between text-xs">
                <span>Installed:</span>
                <span className={status.isInstalled ? 'text-green-600' : 'text-red-600'}>
                  {status.isInstalled ? 'Yes' : 'No'}
                </span>
              </div>
              
              <div className="flex items-center justify-between text-xs">
                <span>Running:</span>
                <span className={status.isRunning ? 'text-green-600' : 'text-red-600'}>
                  {status.isRunning ? 'Yes' : 'No'}
                </span>
              </div>
              
              <div className="flex items-center justify-between text-xs">
                <span>Model:</span>
                <span className={status.modelLoaded ? 'text-green-600' : 'text-yellow-600'}>
                  {status.modelLoaded ? 'Ready' : 'Loading...'}
                </span>
              </div>
            </div>

            {!status.isRunning && status.isInstalled && (
              <button
                onClick={initializeOllama}
                disabled={isInitializing}
                className="w-full mt-2 px-3 py-1 bg-blue-600 text-white text-xs rounded hover:bg-blue-700 disabled:opacity-50"
              >
                {isInitializing ? (
                  <div className="flex items-center justify-center gap-1"
                  >
                    <Loader className="w-3 h-3 animate-spin" />
                    Starting...
                  </div>
                ) : (
                  <div className="flex items-center justify-center gap-1"
                  >
                    <Power className="w-3 h-3" />
                    Start Service
                  </div>
                )}
              </button>
            )}

            {!status.isInstalled && (
              <a
                href="https://ollama.ai"
                target="_blank"
                rel="noopener noreferrer"
                className="block w-full mt-2 px-3 py-1 bg-green-600 text-white text-xs rounded hover:bg-green-700 text-center"
              >
                Install Ollama
              </a>
            )}
          </div>
        </div>
      )}
    </div>
  );
};