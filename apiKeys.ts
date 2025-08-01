import { Logger } from './logger.js';
import { validateApiKey } from './validation.js';

interface ApiKeyRecord {
  provider: string;
  key: string;
  lastUsed?: Date;
  createdAt: Date;
}

export class ApiKeyManager {
  private static instance: ApiKeyManager;
  private logger: Logger;
  private keys: Map<string, string> = new Map();
  private initialized = false;

  private constructor() {
    this.logger = new Logger('ApiKeyManager');
  }

  static getInstance(): ApiKeyManager {
    if (!ApiKeyManager.instance) {
      ApiKeyManager.instance = new ApiKeyManager();
    }
    return ApiKeyManager.instance;
  }

  async initialize() {
    if (this.initialized) return;

    try {
      // Load from environment variables
      this.loadFromEnv();
      
      // Load from secure storage (placeholder for future implementation)
      await this.loadFromStorage();
      
      this.initialized = true;
      this.logger.info('API key manager initialized');
    } catch (error) {
      this.logger.error('Failed to initialize API key manager', error instanceof Error ? error : new Error(String(error)));
      throw error;
    }
  }

  private loadFromEnv() {
    const providers = ['openai', 'anthropic', 'moonshot'];
    
    providers.forEach(provider => {
      const envKey = process.env[`${provider.toUpperCase()}_API_KEY`];
      if (envKey && validateApiKey(envKey, provider)) {
        this.keys.set(provider, envKey);
        this.logger.info(`Loaded ${provider} API key from environment`);
      }
    });
  }

  private async loadFromStorage() {
    try {
      const { Low } = await import('lowdb');
      const { JSONFile } = await import('lowdb/node');
      
      const adapter = new JSONFile('api-keys.json');
      const db = new Low(adapter, { keys: {} });
      
      await db.read();
      
      Object.entries(db.data.keys).forEach(([provider, key]) => {
        if (typeof key === 'string' && validateApiKey(key, provider)) {
          this.keys.set(provider, key);
        }
      });
    } catch (error) {
      // File might not exist yet, that's ok
      this.logger.debug('No stored API keys found');
    }
  }

  async setKey(provider: string, key: string): Promise<void> {
    if (!validateApiKey(key, provider)) {
      throw new Error(`Invalid API key format for ${provider}`);
    }

    try {
      this.keys.set(provider, key);
      
      // Save to storage
      const { Low } = await import('lowdb');
      const { JSONFile } = await import('lowdb/node');
      
      const adapter = new JSONFile('api-keys.json');
      const db = new Low(adapter, { keys: {} });
      
      await db.read();
      db.data.keys[provider] = key;
      await db.write();
      
      this.logger.info(`API key set for ${provider}`);
    } catch (error) {
      this.logger.error(`Failed to set API key for ${provider}`, error instanceof Error ? error : new Error(String(error)));
      throw error;
    }
  }

  async getKey(provider: string): Promise<string | null> {
    await this.initialize();
    return this.keys.get(provider) || null;
  }

  async deleteKey(provider: string): Promise<void> {
    try {
      this.keys.delete(provider);
      
      // Remove from storage
      const { Low } = await import('lowdb');
      const { JSONFile } = await import('lowdb/node');
      
      const adapter = new JSONFile('api-keys.json');
      const db = new Low(adapter, { keys: {} });
      
      await db.read();
      delete db.data.keys[provider];
      await db.write();
      
      this.logger.info(`API key deleted for ${provider}`);
    } catch (error) {
      this.logger.error(`Failed to delete API key for ${provider}`, error instanceof Error ? error : new Error(String(error)));
      throw error;
    }
  }

  async getAllKeys(): Promise<Record<string, string>> {
    await this.initialize();
    
    const keys: Record<string, string> = {};
    this.keys.forEach((key, provider) => {
      keys[provider] = key;
    });
    
    return keys;
  }

  async validateKey(provider: string, key: string): Promise<boolean> {
    return validateApiKey(key, provider);
  }

  async validateKeys(): Promise<Record<string, boolean>> {
    await this.initialize();
    
    const results: Record<string, boolean> = {};
    
    for (const [provider, key] of this.keys.entries()) {
      results[provider] = await this.validateKey(provider, key);
    }
    
    return results;
  }

  async exportKeys(): Promise<string> {
    await this.initialize();
    
    try {
      const keys = await this.getAllKeys();
      return JSON.stringify(keys, null, 2);
    } catch (error) {
      this.logger.error('Failed to export keys', error instanceof Error ? error : new Error(String(error)));
      throw error;
    }
  }

  async importKeys(keysJson: string): Promise<void> {
    try {
      const keys = JSON.parse(keysJson);
      
      for (const [provider, key] of Object.entries(keys)) {
        if (typeof key === 'string') {
          await this.setKey(provider, key);
        }
      }
      
      this.logger.info('API keys imported successfully');
    } catch (error) {
      this.logger.error('Failed to import keys', error instanceof Error ? error : new Error(String(error)));
      throw error;
    }
  }

  hasKey(provider: string): boolean {
    return this.keys.has(provider);
  }

  getProviders(): string[] {
    return Array.from(this.keys.keys());
  }
}