import { Logger } from '../utils/logger.js';
import { Low } from 'lowdb';
import { JSONFile } from 'lowdb/node';

interface CostRecord {
  id: string;
  provider: string;
  model: string;
  inputTokens: number;
  outputTokens: number;
  cost: number;
  timestamp: Date;
  task?: string;
}

interface CostSummary {
  totalCost: number;
  totalTokens: number;
  providerBreakdown: Record<string, number>;
  modelBreakdown: Record<string, number>;
  dailyBreakdown: Record<string, number>;
}

interface UsageData {
  date: string;
  provider: string;
  model: string;
  inputTokens: number;
  outputTokens: number;
  cost: number;
  taskCount: number;
}

export class CostTracker {
  private static instance: CostTracker;
  private logger: Logger;
  private db: Low<any>;
  private initialized = false;
  private writeTimeout: NodeJS.Timeout | null = null;

  private constructor() {
    this.logger = new Logger('CostTracker');
  }

  static getInstance(): CostTracker {
    if (!CostTracker.instance) {
      CostTracker.instance = new CostTracker();
    }
    return CostTracker.instance;
  }

  async initialize() {
    if (this.initialized) return;

    try {
      const adapter = new JSONFile('cost-tracking.json');
      this.db = new Low(adapter, { costs: [] });
      await this.db.read();
      if (!this.db.data.costs) {
        this.db.data.costs = [];
      }
      this.initialized = true;
      this.logger.info('Cost tracker initialized');
    } catch (error) {
      this.logger.error('Failed to initialize cost tracker', error instanceof Error ? error : new Error(String(error)));
      throw error;
    }
  }

  private async debouncedWrite() {
    if (this.writeTimeout) {
      clearTimeout(this.writeTimeout);
    }
    this.writeTimeout = setTimeout(async () => {
      try {
        await this.db.write();
      } catch (error) {
        this.logger.error('Failed to write cost data', error instanceof Error ? error : new Error(String(error)));
      }
    }, 1000);
  }

  async addCost(record: Omit<CostRecord, 'id'>) {
    await this.initialize();
    
    try {
      const costRecord: CostRecord = {
        ...record,
        id: `cost_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`
      };
      
      this.db.data.costs.push(costRecord);
      this.debouncedWrite();
      
      this.logger.info('Cost record added', { 
        provider: record.provider, 
        model: record.model, 
        cost: record.cost 
      });
    } catch (error) {
      this.logger.error('Failed to add cost record', error instanceof Error ? error : new Error(String(error)));
      throw error;
    }
  }

  async getCostData(days: number = 30): Promise<CostRecord[]> {
    await this.initialize();
    
    try {
      const cutoffDate = new Date();
      cutoffDate.setDate(cutoffDate.getDate() - days);
      
      return this.db.data.costs.filter(
        (record: CostRecord) => new Date(record.timestamp) >= cutoffDate
      );
    } catch (error) {
      this.logger.error('Failed to get cost data', error instanceof Error ? error : new Error(String(error)));
      throw error;
    }
  }

  async getSummary(days: number = 30): Promise<CostSummary> {
    await this.initialize();
    
    try {
      const data = await this.getCostData(days);
      
      const summary: CostSummary = {
        totalCost: 0,
        totalTokens: 0,
        providerBreakdown: {},
        modelBreakdown: {},
        dailyBreakdown: {}
      };
      
      data.forEach(record => {
        summary.totalCost += record.cost;
        summary.totalTokens += record.inputTokens + record.outputTokens;
        
        // Provider breakdown
        summary.providerBreakdown[record.provider] = 
          (summary.providerBreakdown[record.provider] || 0) + record.cost;
        
        // Model breakdown
        summary.modelBreakdown[record.model] = 
          (summary.modelBreakdown[record.model] || 0) + record.cost;
        
        // Daily breakdown
        const date = new Date(record.timestamp).toISOString().split('T')[0];
        summary.dailyBreakdown[date] = 
          (summary.dailyBreakdown[date] || 0) + record.cost;
      });
      
      return summary;
    } catch (error) {
      this.logger.error('Failed to get cost summary', error instanceof Error ? error : new Error(String(error)));
      throw error;
    }
  }

  async exportData(format: 'json' | 'csv' = 'json'): Promise<string> {
    await this.initialize();
    
    try {
      const data = await this.getCostData(365); // Last year
      
      if (format === 'csv') {
        const headers = ['Date', 'Provider', 'Model', 'Input Tokens', 'Output Tokens', 'Cost', 'Task'];
        const rows = data.map(record => [
          new Date(record.timestamp).toISOString(),
          record.provider,
          record.model,
          record.inputTokens,
          record.outputTokens,
          record.cost,
          record.task || ''
        ]);
        
        return [headers, ...rows].map(row => row.join(',')).join('\n');
      } else {
        return JSON.stringify(data, null, 2);
      }
    } catch (error) {
      this.logger.error('Failed to export cost data', error instanceof Error ? error : new Error(String(error)));
      throw error;
    }
  }

  async importData(data: string) {
    await this.initialize();
    
    try {
      let records: CostRecord[];
      
      if (data.trim().startsWith('[') || data.trim().startsWith('{')) {
        // JSON format
        records = JSON.parse(data);
      } else {
        // CSV format
        const lines = data.split('\n');
        const headers = lines[0].split(',');
        records = lines.slice(1).map(line => {
          const values = line.split(',');
          return {
            id: `imported_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
            provider: values[1],
            model: values[2],
            inputTokens: parseInt(values[3]),
            outputTokens: parseInt(values[4]),
            cost: parseFloat(values[5]),
            timestamp: new Date(values[0]),
            task: values[6] || undefined
          };
        });
      }
      
      this.db.data.costs.push(...records);
      await this.db.write();
      
      this.logger.info('Cost data imported', { count: records.length });
    } catch (error) {
      this.logger.error('Failed to import cost data', error instanceof Error ? error : new Error(String(error)));
      throw error;
    }
  }

  async cleanupOldData(daysToKeep: number = 90) {
    await this.initialize();
    
    try {
      const cutoffDate = new Date();
      cutoffDate.setDate(cutoffDate.getDate() - daysToKeep);
      
      const originalCount = this.db.data.costs.length;
      this.db.data.costs = this.db.data.costs.filter(
        (record: CostRecord) => new Date(record.timestamp) >= cutoffDate
      );
      
      await this.db.write();
      
      const removedCount = originalCount - this.db.data.costs.length;
      this.logger.info('Old cost data cleaned up', { removed: removedCount });
    } catch (error) {
      this.logger.error('Failed to cleanup old data', error instanceof Error ? error : new Error(String(error)));
      throw error;
    }
  }

  async getUsageData(days: number = 30): Promise<UsageData[]> {
    await this.initialize();
    
    try {
      const data = await this.getCostData(days);
      const usageMap = new Map<string, UsageData>();
      
      data.forEach(record => {
        const date = new Date(record.timestamp).toISOString().split('T')[0];
        const key = `${date}_${record.provider}_${record.model}`;
        
        if (usageMap.has(key)) {
          const existing = usageMap.get(key)!;
          existing.inputTokens += record.inputTokens;
          existing.outputTokens += record.outputTokens;
          existing.cost += record.cost;
          existing.taskCount += 1;
        } else {
          usageMap.set(key, {
            date,
            provider: record.provider,
            model: record.model,
            inputTokens: record.inputTokens,
            outputTokens: record.outputTokens,
            cost: record.cost,
            taskCount: 1
          });
        }
      });
      
      return Array.from(usageMap.values()).sort((a, b) => a.date.localeCompare(b.date));
    } catch (error) {
      this.logger.error('Failed to get usage data', error instanceof Error ? error : new Error(String(error)));
      throw error;
    }
  }

  async getModels(): Promise<string[]> {
    await this.initialize();
    
    try {
      const models = new Set<string>();
      this.db.data.costs.forEach((record: CostRecord) => {
        models.add(record.model);
      });
      return Array.from(models);
    } catch (error) {
      this.logger.error('Failed to get models', error instanceof Error ? error : new Error(String(error)));
      throw error;
    }
  }
}