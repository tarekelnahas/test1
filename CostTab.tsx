import React, { useState, useEffect } from 'react';
import { DollarSign, TrendingUp, Calendar, AlertTriangle } from 'lucide-react';

interface CostData {
  dailySpend: number;
  weeklySpend: number[];
  monthlyTotal: number;
  breakdown: { [provider: string]: number };
  recentEntries: Array<{
    timestamp: string;
    provider: string;
    model: string;
    tokens: number;
    cost: number;
    userMessage: string;
  }>;
}

interface CostTabProps {
  costTracker: any;
}

export const CostTab: React.FC<CostTabProps> = ({ costTracker }) => {
  const [costData, setCostData] = useState<CostData>({
    dailySpend: 0,
    weeklySpend: [0, 0, 0, 0, 0, 0, 0],
    monthlyTotal: 0,
    breakdown: {},
    recentEntries: []
  });
  const [loading, setLoading] = useState(true);
  const [budgetAlert, setBudgetAlert] = useState(10); // Default $10 budget alert

  useEffect(() => {
    loadCostData();
  }, []);

  const loadCostData = async () => {
    try {
      setLoading(true);
      const today = new Date().toISOString().split('T')[0];
      
      const [dailySpend, weeklySpend, monthlyTotal, breakdown, recentEntries] = await Promise.all([
        costTracker.readDailySpend(today),
        costTracker.readWeeklySpend(),
        costTracker.getCurrentMonthTotal(),
        costTracker.getCostBreakdown(),
        costTracker.getRecentEntries(5)
      ]);

      setCostData({
        dailySpend,
        weeklySpend,
        monthlyTotal,
        breakdown,
        recentEntries
      });
    } catch (error) {
      console.error('Failed to load cost data:', error);
    } finally {
      setLoading(false);
    }
  };

  const formatCurrency = (amount: number): string => {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
      minimumFractionDigits: 2,
      maximumFractionDigits: 4
    }).format(amount);
  };

  const formatDate = (dateString: string): string => {
    return new Date(dateString).toLocaleString();
  };

  const getProviderColor = (provider: string): string => {
    switch (provider.toLowerCase()) {
      case 'openai': return 'text-green-600';
      case 'anthropic': return 'text-purple-600';
      case 'moonshot': return 'text-blue-600';
      case 'ollama': return 'text-gray-600';
      default: return 'text-gray-500';
    }
  };

  const getProviderName = (provider: string): string => {
    switch (provider.toLowerCase()) {
      case 'openai': return 'OpenAI';
      case 'anthropic': return 'Anthropic';
      case 'moonshot': return 'Moonshot';
      case 'ollama': return 'Ollama';
      default: return provider;
    }
  };

  const maxWeeklySpend = Math.max(...costData.weeklySpend, 1);
  const weekDays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Budget Alert */}
      <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4">
        <div className="flex items-center gap-2">
          <AlertTriangle className="w-5 h-5 text-yellow-600" />
          <h3 className="text-lg font-semibold text-yellow-800">Budget Alert</h3>
        </div>
        <div className="mt-2">
          <label className="block text-sm font-medium text-gray-700 mb-2">
            Daily Budget: {formatCurrency(budgetAlert)}
          </label>
          <input
            type="range"
            min="1"
            max="50"
            value={budgetAlert}
            onChange={(e) => setBudgetAlert(Number(e.target.value))}
            className="w-full h-2 bg-yellow-200 rounded-lg appearance-none cursor-pointer"
          />
          {costData.dailySpend > budgetAlert && (
            <p className="text-sm text-red-600 mt-2">
              Daily spend ({formatCurrency(costData.dailySpend)}) exceeds budget!
            </p>
          )}
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white border border-gray-200 rounded-lg p-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Today's Spend</p>
              <p className="text-2xl font-bold text-gray-900">{formatCurrency(costData.dailySpend)}</p>
            </div>
            <DollarSign className="w-8 h-8 text-green-500" />
          </div>
        </div>

        <div className="bg-white border border-gray-200 rounded-lg p-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">This Month</p>
              <p className="text-2xl font-bold text-gray-900">{formatCurrency(costData.monthlyTotal)}</p>
            </div>
            <TrendingUp className="w-8 h-8 text-blue-500" />
          </div>
        </div>

        <div className="bg-white border border-gray-200 rounded-lg p-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">This Week</p>
              <p className="text-2xl font-bold text-gray-900">
                {formatCurrency(costData.weeklySpend.reduce((sum, val) => sum + val, 0))}
              </p>
            </div>
            <Calendar className="w-8 h-8 text-purple-500" />
          </div>
        </div>
      </div>

      {/* Weekly Chart */}
      <div className="bg-white border border-gray-200 rounded-lg p-4">
        <h3 className="text-lg font-semibold mb-4">Weekly Spend</h3>
        <div className="flex items-end space-x-2 h-32">
          {costData.weeklySpend.map((spend, index) => (
            <div key={index} className="flex-1 flex flex-col items-center">
              <div className="relative w-full">
                <div
                  className="bg-blue-500 rounded-t"
                  style={{
                    height: `${(spend / maxWeeklySpend) * 100}%`,
                    minHeight: spend > 0 ? '4px' : '0'
                  }}
                />
                <div className="absolute -top-6 left-1/2 transform -translate-x-1/2 text-xs font-medium">
                  {formatCurrency(spend)}
                </div>
              </div>
              <div className="text-xs text-gray-600 mt-1">{weekDays[index]}</div>
            </div>
          ))}
        </div>
      </div>

      {/* Provider Breakdown */}
      <div className="bg-white border border-gray-200 rounded-lg p-4">
        <h3 className="text-lg font-semibold mb-4">Provider Breakdown (Today)</h3>
        <div className="space-y-2">
          {Object.entries(costData.breakdown).map(([provider, cost]) => (
            <div key={provider} className="flex justify-between items-center">
              <span className={`font-medium ${getProviderColor(provider)}`}>
                {getProviderName(provider)}
              </span>
              <span className="font-semibold">{formatCurrency(cost)}</span>
            </div>
          ))}
          {Object.keys(costData.breakdown).length === 0 && (
            <p className="text-gray-500 text-center py-4">No costs recorded today</p>
          )}
        </div>
      </div>

      {/* Recent Activity */}
      <div className="bg-white border border-gray-200 rounded-lg p-4">
        <h3 className="text-lg font-semibold mb-4">Recent Activity</h3>
        <div className="space-y-3">
          {costData.recentEntries.map((entry, index) => (
            <div key={index} className="border-b border-gray-100 pb-3 last:border-0">
              <div className="flex justify-between items-start">
                <div className="flex-1">
                  <div className="flex items-center gap-2">
                    <span className={`text-sm font-medium ${getProviderColor(entry.provider)}`}>
                      {getProviderName(entry.provider)}
                    </span>
                    <span className="text-xs text-gray-500">{entry.model}</span>
                  </div>
                  <p className="text-sm text-gray-600 mt-1 truncate">
                    {entry.userMessage.substring(0, 50)}...
                  </p>
                  <p className="text-xs text-gray-500 mt-1">
                    {formatDate(entry.timestamp)}
                  </p>
                </div>
                <div className="text-right">
                  <div className="font-semibold">{formatCurrency(entry.cost)}</div>
                  <div className="text-xs text-gray-500">{entry.tokens} tokens</div>
                </div>
              </div>
            </div>
          ))}
          {costData.recentEntries.length === 0 && (
            <p className="text-gray-500 text-center py-4">No recent activity</p>
          )}
        </div>
      </div>

      {/* Refresh Button */}
      <div className="flex justify-end">
        <button
          onClick={loadCostData}
          className="px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700"
        >
          Refresh Data
        </button>
      </div>
    </div>
  );
};