import { OllamaService } from './ollama-service';
import { CostTracker } from './cost-tracker';

export interface AIProvider {
  id: string;
  name: string;
  description: string;
  available: boolean;
  models: AIModel[];
  requiresKey: boolean;
}

export interface AIModel {
  id: string;
  name: string;
  description: string;
  maxTokens: number;
  memoryUsage: number; // Estimated MB
  costPer1K: number;
}

export interface ChatMessage {
  role: 'user' | 'assistant' | 'system';
  content: string;
}

export interface ChatRequest {
  messages: ChatMessage[];
  model: string;
  temperature?: number;
  maxTokens?: number;
}

export interface ChatResponse {
  content: string;
  usage?: {
    promptTokens: number;
    completionTokens: number;
    totalTokens: number;
  };
  model: string;
  cost?: number;
}

export class AIProvidersService {
  private static instance: AIProvidersService;
  private ollamaService: OllamaService;
  private costTracker: CostTracker;
  private apiKeys: Map<string, string> = new Map();

  private constructor() {
    this.ollamaService = OllamaService.getInstance();
    this.costTracker = CostTracker.getInstance();
    this.loadApiKeys();
  }

  public static getInstance(): AIProvidersService {
    if (!AIProvidersService.instance) {
      AIProvidersService.instance = new AIProvidersService();
    }
    return AIProvidersService.instance;
  }

  private loadApiKeys() {
    // Load from secure storage or environment
    this.apiKeys.set('openai', process.env.OPENAI_API_KEY || '');
    this.apiKeys.set('anthropic', process.env.ANTHROPIC_API_KEY || '');
    this.apiKeys.set('moonshot', process.env.MOONSHOT_API_KEY || '');
  }

  public getProviders(): AIProvider[] {
    const providers: AIProvider[] = [
      {
        id: 'ollama',
        name: 'Ollama (Local)',
        description: 'Local AI with Mistral model - 100% private',
        available: true,
        models: [
          {
            id: 'mistral-local',
            name: 'Mistral 7B Q4',
            description: 'Optimized for 8GB RAM systems',
            maxTokens: 2048,
            memoryUsage: 4000,
            costPer1K: 0,
          },
        ],
        requiresKey: false,
      },
      {
        id: 'openai',
        name: 'OpenAI',
        description: 'GPT-3.5 and GPT-4 models',
        available: !!this.apiKeys.get('openai'),
        models: [
          {
            id: 'gpt-3.5-turbo',
            name: 'GPT-3.5 Turbo',
            description: 'Fast and cost-effective',
            maxTokens: 4096,
            memoryUsage: 0,
            costPer1K: 0.0015,
          },
          {
            id: 'gpt-4',
            name: 'GPT-4',
            description: 'Most capable model',
            maxTokens: 8192,
            memoryUsage: 0,
            costPer1K: 0.03,
          },
        ],
        requiresKey: true,
      },
      {
        id: 'anthropic',
        name: 'Anthropic Claude',
        description: 'Claude AI assistant',
        available: !!this.apiKeys.get('anthropic'),
        models: [
          {
            id: 'claude-3-sonnet-20240229',
            name: 'Claude 3 Sonnet',
            description: 'Balanced performance and cost',
            maxTokens: 4096,
            memoryUsage: 0,
            costPer1K: 0.003,
          },
          {
            id: 'claude-3-opus-20240229',
            name: 'Claude 3 Opus',
            description: 'Most powerful Claude model',
            maxTokens: 4096,
            memoryUsage: 0,
            costPer1K: 0.015,
          },
        ],
        requiresKey: true,
      },
      {
        id: 'moonshot',
        name: 'Moonshot AI',
        description: 'Kimi K2 Chinese-English AI',
        available: !!this.apiKeys.get('moonshot'),
        models: [
          {
            id: 'moonshot-v1-8k',
            name: 'Kimi K2 8K',
            description: 'Chinese-English bilingual',
            maxTokens: 8192,
            memoryUsage: 0,
            costPer1K: 0.012,
          },
        ],
        requiresKey: true,
      },
    ];

    return providers;
  }

  public setApiKey(provider: string, key: string) {
    this.apiKeys.set(provider, key);
    // In a real app, store securely
    console.log(`API key set for ${provider}`);
  }

  public getApiKey(provider: string): string {
    return this.apiKeys.get(provider) || '';
  }

  public async initializeOllama(): Promise<boolean> {
    return await this.ollamaService.initialize();
  }

  public async getOllamaStatus() {
    return await this.ollamaService.getStatus();
  }

  public async chat(request: ChatRequest): Promise<ChatResponse> {
    const { provider, model } = this.parseModelId(request.model);

    switch (provider) {
      case 'ollama':
        return await this.chatWithOllama(request, model);
      case 'openai':
        return await this.chatWithOpenAI(request, model);
      case 'anthropic':
        return await this.chatWithAnthropic(request, model);
      case 'moonshot':
        return await this.chatWithMoonshot(request, model);
      default:
        throw new Error(`Unknown provider: ${provider}`);
    }
  }

  private parseModelId(modelId: string): { provider: string; model: string } {
    const [provider, ...modelParts] = modelId.split('-');
    return { provider, model: modelParts.join('-') };
  }

  private async chatWithOllama(request: ChatRequest, model: string): Promise<ChatResponse> {
    const response = await this.ollamaService.chat(
      request.messages.map(m => m.content).join('\n'),
      model
    );

    return {
      content: response,
      model: request.model,
      cost: 0,
    };
  }

  private async chatWithOpenAI(request: ChatRequest, model: string): Promise<ChatResponse> {
    const apiKey = this.apiKeys.get('openai');
    if (!apiKey) throw new Error('OpenAI API key not set');

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 30000);

    try {
      const response = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model,
          messages: request.messages,
          temperature: request.temperature || 0.7,
          max_tokens: request.maxTokens || 2048,
        }),
        signal: controller.signal,
      });

      clearTimeout(timeoutId);

      if (!response.ok) {
        throw new Error(`OpenAI API error: ${response.status}`);
      }

      const data = await response.json();
      const usage = data.usage;
      const cost = this.calculateCost('openai', model, usage?.total_tokens || 0);

      const chatResponse = {
        content: data.choices[0]?.message?.content || '',
        usage,
        model: request.model,
        cost,
      };

      // Log cost
      await this.costTracker.appendCostLog({
        timestamp: new Date().toISOString(),
        provider: 'openai',
        model,
        tokens: usage?.total_tokens || 0,
        cost,
        userMessage: request.messages[request.messages.length - 1]?.content || ''
      });

      return chatResponse;
    } catch (error) {
      clearTimeout(timeoutId);
      throw error;
    }
  }

  private async chatWithAnthropic(request: ChatRequest, model: string): Promise<ChatResponse> {
    const apiKey = this.apiKeys.get('anthropic');
    if (!apiKey) throw new Error('Anthropic API key not set');

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 30000);

    try {
      const response = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': apiKey,
          'anthropic-version': '2023-06-01',
        },
        body: JSON.stringify({
          model,
          messages: request.messages.filter(m => m.role !== 'system'),
          temperature: request.temperature || 0.7,
          max_tokens: request.maxTokens || 2048,
        }),
        signal: controller.signal,
      });

      clearTimeout(timeoutId);

      if (!response.ok) {
        throw new Error(`Anthropic API error: ${response.status}`);
      }

      const data = await response.json();
      const usage = data.usage;
      const cost = this.calculateCost('anthropic', model, usage?.input_tokens + usage?.output_tokens || 0);

      const chatResponse = {
        content: data.content[0]?.text || '',
        usage: {
          promptTokens: usage?.input_tokens || 0,
          completionTokens: usage?.output_tokens || 0,
          totalTokens: usage?.input_tokens + usage?.output_tokens || 0,
        },
        model: request.model,
        cost,
      };

      // Log cost
      await this.costTracker.appendCostLog({
        timestamp: new Date().toISOString(),
        provider: 'anthropic',
        model,
        tokens: usage?.input_tokens + usage?.output_tokens || 0,
        cost,
        userMessage: request.messages[request.messages.length - 1]?.content || ''
      });

      return chatResponse;
    } catch (error) {
      clearTimeout(timeoutId);
      throw error;
    }
  }

  private async chatWithMoonshot(request: ChatRequest, model: string): Promise<ChatResponse> {
    const apiKey = this.apiKeys.get('moonshot');
    if (!apiKey) throw new Error('Moonshot API key not set');

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 30000);

    try {
      const response = await fetch('https://api.moonshot.cn/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model,
          messages: request.messages,
          temperature: request.temperature || 0.7,
          max_tokens: request.maxTokens || 2048,
        }),
        signal: controller.signal,
      });

      clearTimeout(timeoutId);

      if (!response.ok) {
        throw new Error(`Moonshot API error: ${response.status}`);
      }

      const data = await response.json();
      const usage = data.usage;
      const cost = this.calculateCost('moonshot', model, usage?.total_tokens || 0);

      const chatResponse = {
        content: data.choices[0]?.message?.content || '',
        usage,
        model: request.model,
        cost,
      };

      // Log cost
      await this.costTracker.appendCostLog({
        timestamp: new Date().toISOString(),
        provider: 'moonshot',
        model,
        tokens: usage?.total_tokens || 0,
        cost,
        userMessage: request.messages[request.messages.length - 1]?.content || ''
      });

      return chatResponse;
    } catch (error) {
      clearTimeout(timeoutId);
      throw error;
    }
  }

  private calculateCost(provider: string, model: string, tokens: number): number {
    const providerConfig = this.getProviders()
      .find(p => p.id === provider)?.models
      .find(m => m.id === model);

    return (providerConfig?.costPer1K || 0) * (tokens / 1000);
  }

  public selectOptimalModel(task: string, memoryAvailable: number): string {
    // Smart model selection based on task and memory
    const isComplex = task.length > 1000 || task.toLowerCase().includes('code') || task.toLowerCase().includes('analysis');
    const hasApiKeys = this.apiKeys.size > 0;

    // Priority for 8GB RAM systems
    if (memoryAvailable < 6000) {
      // Low memory - prefer Ollama or efficient API models
      if (this.getProviders().find(p => p.id === 'ollama')?.available) {
        return 'ollama-mistral-local';
      }
      return 'openai-gpt-3.5-turbo';
    }

    // Complex tasks with API keys available
    if (isComplex && hasApiKeys) {
      if (this.apiKeys.get('openai')) return 'openai-gpt-4';
      if (this.apiKeys.get('anthropic')) return 'anthropic-claude-3-opus-20240229';
    }

    // Default fallback
    return 'ollama-mistral-local';
  }
}

// Global instance
export const AIProviders = AIProvidersService.getInstance();