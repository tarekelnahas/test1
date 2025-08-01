// services/ai-service.ts (النسخة النهائية)
import OpenAI from 'openai';
import { Logger } from '../utils/logger.js';
import { validateApiKey } from '../utils/validation.js';

interface ModelInfo {
  id: string;
  name: string;
  provider: 'openai' | 'moonshot' | 'local'; // ✅ بس 3 providers
  maxTokens: number;
  contextWindow: number;
  estimatedMemoryMB: number;
  costPer1KInput: number;
  costPer1KOutput: number;
  speed: 'fast' | 'medium' | 'slow';
  specialty: 'general' | 'coding' | 'chat';
}

interface ChatRequest {
  messages: Array<{
    role: 'user' | 'assistant' | 'system';
    content: string;
  }>;
  model?: string;
  provider?: string;
  maxTokens?: number;
  temperature?: number;
  stream?: boolean;
}

interface ChatResponse {
  content: string;
  model: string;
  usage?: {
    promptTokens: number;
    completionTokens: number;
    totalTokens: number;
  };
  cost?: number;
}

export class AIService {
  private openai: OpenAI | null = null;
  private moonshot: OpenAI | null = null;
  private logger: Logger;
  private models: Map<string, ModelInfo> = new Map();
  private initializationPromise: Promise<void> | null = null;

  constructor() {
    this.logger = new Logger('AIService');
    this.initializeModels();
  }

  private async initializeModels() {
    if (this.initializationPromise) {
      return this.initializationPromise;
    }
    this.initializationPromise = this.loadModels();
    return this.initializationPromise;
  }

  private async loadModels() {
    await this.initializeClients();
    await Promise.all([
      this.loadOpenAIModels(),
      this.loadMoonshotModels(),
      this.loadLocalModels() // ✅ TinyLlama
    ]);
    this.logger.info('Models loaded successfully', { count: this.models.size });
  }

  // ✅ إضافة TinyLlama كنموذج محلي
  private async loadLocalModels() {
    try {
      this.models.set('tinyllama-1.1b', {
        id: 'tinyllama-1.1b',
        name: 'TinyLlama 1.1B',
        provider: 'local',
        maxTokens: 2048,
        contextWindow: 2048,
        estimatedMemoryMB: 1024,
        costPer1KInput: 0,
        costPer1KOutput: 0,
        speed: 'fast',
        specialty: 'chat'
      });

    } catch (error) {
      this.logger.warn('Could not load local models', error instanceof Error ? error : new Error(String(error)));
    }
  }

  private async loadOpenAIModels() {
    if (!this.openai) return;
    try {
      this.models.set('gpt-4', {
        id: 'gpt-4',
        name: 'GPT-4',
        provider: 'openai',
        maxTokens: 4096,
        contextWindow: 128000,
        estimatedMemoryMB: 8192,
        costPer1KInput: 0.03,
        costPer1KOutput: 0.06,
        speed: 'medium',
        specialty: 'general'
      });

      this.models.set('gpt-3.5-turbo', {
        id: 'gpt-3.5-turbo',
        name: 'GPT-3.5 Turbo',
        provider: 'openai',
        maxTokens: 4096,
        contextWindow: 16385,
        estimatedMemoryMB: 2048,
        costPer1KInput: 0.0005,
        costPer1KOutput: 0.0015,
        speed: 'fast',
        specialty: 'chat'
      });

    } catch (error) {
      this.logger.warn('Could not load OpenAI models', error instanceof Error ? error : new Error(String(error)));
    }
  }

  private async loadMoonshotModels() {
    if (!this.moonshot) return;
    try {
      this.models.set('moonshot-v1-8k', {
        id: 'moonshot-v1-8k',
        name: 'Moonshot V1 8K',
        provider: 'moonshot',
        maxTokens: 8192,
        contextWindow: 8192,
        estimatedMemoryMB: 4096,
        costPer1KInput: 0.012,
        costPer1KOutput: 0.012,
        speed: 'medium',
        specialty: 'general'
      });

    } catch (error) {
      this.logger.warn('Could not load Moonshot models', error instanceof Error ? error : new Error(String(error)));
    }
  }

  private async initializeClients() {
    const { ApiKeyManager } = await import('../utils/apiKeys.js');
    const apiKeyManager = new ApiKeyManager();
    
    // Initialize OpenAI
    const openaiKey = await apiKeyManager.getKey('openai');
    if (openaiKey && validateApiKey(openaiKey, 'openai')) {
      this.openai = new OpenAI({
        apiKey: openaiKey,
        baseURL: 'https://api.openai.com/v1'
      });
    }

    // Initialize Moonshot
    const moonshotKey = await apiKeyManager.getKey('moonshot');
    if (moonshotKey && validateApiKey(moonshotKey, 'moonshot')) {
      this.moonshot = new OpenAI({
        apiKey: moonshotKey,
        baseURL: 'https://api.moonshot.cn/v1'
      });
    }
  }

  async getAvailableModels(provider?: string): Promise<ModelInfo[]> {
    await this.initializeModels();
    let models = Array.from(this.models.values());
    if (provider) {
      models = models.filter(m => m.provider === provider);
    }
    return models;
  }

  // ✅ تحسين اختيار النموذج
  async selectOptimalModel(task: string, availableMemoryMB: number, taskType?: string): Promise<ModelInfo | null> {
    await this.initializeModels();
    
    let suitableModels = Array.from(this.models.values())
      .filter(model => model.estimatedMemoryMB <= availableMemoryMB);

    // اختيار حسب نوع المهمة
    if (taskType) {
      switch (taskType.toLowerCase()) {
        case 'coding':
          suitableModels = suitableModels.filter(m => 
            m.specialty === 'coding' || m.provider === 'local'
          );
          break;
        case 'chat':
          suitableModels = suitableModels.filter(m => m.speed === 'fast');
          break;
        case 'reasoning':
          suitableModels = suitableModels.filter(m => 
            m.contextWindow > 16385 || m.provider === 'openai' || m.provider === 'moonshot'
          );
          break;
      }
    }

    // ترتيب حسب الأفضلية
    suitableModels.sort((a, b) => {
      // المهام البسيطة: الأسرع والأرخص
      if (task.length < 100) {
        if (a.speed !== b.speed) {
          return a.speed === 'fast' ? -1 : 1;
        }
        return a.costPer1KInput - b.costPer1KInput;
      }
      
      // المهام المعقدة: الأقوى
      if (a.contextWindow !== b.contextWindow) {
        return b.contextWindow - a.contextWindow;
      }
      
      // لو نفس القوة، نختار الأرخص
      return a.costPer1KInput - b.costPer1KInput;
    });

    return suitableModels[0] || null;
  }

  // ✅ دالة للتعامل مع النماذج المحلية
  private async chatLocal(request: ChatRequest, model: ModelInfo): Promise<ChatResponse> {
    try {
      // إرسال الطلب للـ Python Backend
      const result = await window.electronAPI.executePythonTask({
        action: 'chat_local',
        model: model.id,
        messages: request.messages,
        maxTokens: request.maxTokens,
        temperature: request.temperature
      });

      if (result.error) {
        throw new Error(result.error);
      }

      return {
        content: result.content || '',
        model: model.id,
        usage: result.usage,
        cost: 0
      };
    } catch (error) {
      this.logger.error('Local model chat error', error instanceof Error ? error : new Error(String(error)));
      throw error;
    }
  }

  async chat(request: ChatRequest): Promise<ChatResponse> {
    await this.initializeModels();
    const model = this.models.get(request.model || 'gpt-3.5-turbo');
    
    if (!model) {
      throw new Error(`Model ${request.model} not found`);
    }

    try {
      let response: ChatResponse;
      
      // ✅ التعامل مع النماذج المحلية
      if (model.provider === 'local') {
        response = await this.chatLocal(request, model);
      } else {
        // ✅ التعامل مع Moonshot و OpenAI فقط
        switch (model.provider) {
          case 'openai':
            response = await this.chatOpenAI(request, model);
            break;
          case 'moonshot':
            response = await this.chatMoonshot(request, model);
            break;
          default:
            throw new Error(`Unsupported provider: ${model.provider}`);
        }
      }

      // Track cost
      if (response.usage) {
        const { CostTracker } = await import('./cost-tracker.js');
        const costTracker = CostTracker.getInstance();
        await costTracker.addCost({
          provider: model.provider,
          model: model.id,
          inputTokens: response.usage.promptTokens,
          outputTokens: response.usage.completionTokens,
          cost: response.cost || 0,
          timestamp: new Date()
        });
      }

      return response;
    } catch (error) {
      this.logger.error('Chat error', error instanceof Error ? error : new Error(String(error)));
      throw error;
    }
  }

  // ✅ إزالة دعم Anthropic و Ollama
  private async chatOpenAI(request: ChatRequest, model: ModelInfo): Promise<ChatResponse> {
    if (!this.openai) {
      throw new Error('OpenAI client not initialized');
    }
    const completion = await this.openai.chat.completions.create({
      model: model.id,
      messages: request.messages,
      max_tokens: request.maxTokens || 4096,
      temperature: request.temperature || 0.7,
      stream: request.stream || false
    });

    if (!completion.choices || !completion.choices[0]) {
      throw new Error('Invalid OpenAI response');
    }

    const usage = completion.usage;
    const cost = usage ? this.calculateCost(model, usage.prompt_tokens, usage.completion_tokens) : 0;

    return {
      content: completion.choices[0]?.message?.content || '',
      model: model.id,
      usage: usage ? {
        promptTokens: usage.prompt_tokens,
        completionTokens: usage.completion_tokens,
        totalTokens: usage.total_tokens
      } : undefined,
      cost
    };
  }

  private async chatMoonshot(request: ChatRequest, model: ModelInfo): Promise<ChatResponse> {
    if (!this.moonshot) {
      throw new Error('Moonshot client not initialized');
    }
    const completion = await this.moonshot.chat.completions.create({
      model: model.id,
      messages: request.messages,
      max_tokens: request.maxTokens || 4096,
      temperature: request.temperature || 0.7,
      stream: request.stream || false
    });

    if (!completion.choices || !completion.choices[0]) {
      throw new Error('Invalid Moonshot response');
    }

    const usage = completion.usage;
    const cost = usage ? this.calculateCost(model, usage.prompt_tokens, usage.completion_tokens) : 0;

    return {
      content: completion.choices[0]?.message?.content || '',
      model: model.id,
      usage: usage ? {
        promptTokens: usage.prompt_tokens,
        completionTokens: usage.completion_tokens,
        totalTokens: usage.total_tokens
      } : undefined,
      cost
    };
  }

  private calculateCost(model: ModelInfo, inputTokens: number, outputTokens: number): number {
    return (inputTokens / 1000) * model.costPer1KInput + (outputTokens / 1000) * model.costPer1KOutput;
  }

  async getProviderStatus(): Promise<Record<string, boolean>> {
    await this.initializeClients();
    const status: Record<string, boolean> = {
      openai: false,
      moonshot: false,
      local: true // النماذج المحلية دايمًا متاحة
    };

    // Check OpenAI
    if (this.openai) {
      try {
        await this.openai.models.list();
        status.openai = true;
      } catch (error) {
        this.logger.warn('OpenAI check failed', error instanceof Error ? error : new Error(String(error)));
      }
    }

    // Check Moonshot
    if (this.moonshot) {
      try {
        await this.moonshot.models.list();
        status.moonshot = true;
      } catch (error) {
        this.logger.warn('Moonshot check failed', error instanceof Error ? error : new Error(String(error)));
      }
    }

    return status;
  }
}