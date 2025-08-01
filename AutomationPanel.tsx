import React, { useState, useEffect } from 'react';
import { Play, Plus, Trash2, Edit } from 'lucide-react';

interface AutomationRule {
  id: string;
  name: string;
  enabled: boolean;
}

export function AutomationPanel() {
  const [rules, setRules] = useState<AutomationRule[]>([]);
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    loadRules();
  }, []);

  const loadRules = async () => {
    setIsLoading(true);
    try {
      const automationRules = await window.electronAPI.automation.getRules();
      setRules(automationRules);
    } catch (error) {
      console.error('Failed to load rules:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const handleCreateRule = async () => {
    const newRule = await window.electronAPI.automation.createRule({ name: 'New Rule', enabled: true });
    setRules(prev => [...prev, newRule]);
  };

  const handleDeleteRule = async (id: string) => {
    await window.electronAPI.automation.deleteRule(id);
    setRules(prev => prev.filter(rule => rule.id !== id));
  };

  const handleToggleRule = async (id: string, enabled: boolean) => {
    const updatedRule = await window.electronAPI.automation.updateRule(id, { enabled: !enabled });
    setRules(prev => prev.map(rule => (rule.id === id ? updatedRule : rule)));
  };

  return (
    <div className="h-full flex flex-col bg-white border rounded-lg">
      <div className="p-4 border-b flex justify-between items-center">
        <h2 className="text-xl font-semibold">Automation</h2>
        <button onClick={handleCreateRule} className="p-2 hover:bg-gray-100 rounded">
          <Plus className="w-5 h-5" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-4">
        {isLoading ? (
          <div className="flex items-center justify-center h-full">
            <div className="animate-spin">
              <Play className="w-12 h-12 text-gray-400" />
            </div>
          </div>
        ) : (
          <ul className="space-y-2">
            {rules.map((rule) => (
              <li
                key={rule.id}
                className="flex items-center justify-between p-3 rounded-lg bg-gray-50"
              >
                <span className="text-gray-800 font-medium">{rule.name}</span>
                <div className="flex items-center gap-2">
                  <button onClick={() => handleToggleRule(rule.id, rule.enabled)} className={`px-2 py-1 rounded text-xs ${
                    rule.enabled
                      ? 'bg-green-100 text-green-800'
                      : 'bg-red-100 text-red-800'
                  }`}>
                    {rule.enabled ? 'Enabled' : 'Disabled'}
                  </button>
                  <button className="p-2 hover:bg-gray-200 rounded">
                    <Edit className="w-4 h-4" />
                  </button>
                  <button onClick={() => handleDeleteRule(rule.id)} className="p-2 hover:bg-gray-200 rounded">
                    <Trash2 className="w-4 h-4" />
                  </button>
                  <button className="p-2 hover:bg-gray-200 rounded">
                    <Play className="w-4 h-4" />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}