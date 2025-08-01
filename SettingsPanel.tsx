import React, { useState, useEffect } from 'react';
import { Key, Save } from 'lucide-react';

interface SettingsPanelProps {}

export function SettingsPanel(props: SettingsPanelProps) {
  const [apiKeys, setApiKeys] = useState({
    openai: '',
    anthropic: '',
    moonshot: '',
  });

  useEffect(() => {
    async function loadApiKeys() {
      const keys = await window.electronAPI.apiKeys.get();
      setApiKeys(keys);
    }
    loadApiKeys();
  }, []);

  const handleApiKeyChange = (provider: string, key: string) => {
    setApiKeys(prev => ({ ...prev, [provider]: key }));
  };

  const handleSave = async () => {
    for (const [provider, key] of Object.entries(apiKeys)) {
      await window.electronAPI.apiKeys.set(provider, key);
    }
    alert('API keys saved successfully!');
  };

  return (
    <div className="h-full flex flex-col bg-white border rounded-lg">
      <div className="p-4 border-b">
        <h2 className="text-xl font-semibold">Settings</h2>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-6">
        <div>
          <h3 className="text-lg font-medium mb-2">API Keys</h3>
          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700">OpenAI</label>
              <div className="mt-1 flex items-center gap-2">
                <Key className="w-5 h-5 text-gray-400" />
                <input
                  type="password"
                  value={apiKeys.openai}
                  onChange={(e) => handleApiKeyChange('openai', e.target.value)}
                  placeholder="sk-..."
                  className="flex-1 px-3 py-2 border rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700">Anthropic</label>
              <div className="mt-1 flex items-center gap-2">
                <Key className="w-5 h-5 text-gray-400" />
                <input
                  type="password"
                  value={apiKeys.anthropic}
                  onChange={(e) => handleApiKeyChange('anthropic', e.target.value)}
                  placeholder="sk-ant-..."
                  className="flex-1 px-3 py-2 border rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700">Moonshot</label>
              <div className="mt-1 flex items-center gap-2">
                <Key className="w-5 h-5 text-gray-400" />
                <input
                  type="password"
                  value={apiKeys.moonshot}
                  onChange={(e) => handleApiKeyChange('moonshot', e.target.value)}
                  placeholder="sk-..."
                  className="flex-1 px-3 py-2 border rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="p-4 border-t">
        <button
          onClick={handleSave}
          className="w-full flex items-center justify-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700"
        >
          <Save className="w-5 h-5" />
          Save Settings
        </button>
      </div>
    </div>
  );
}