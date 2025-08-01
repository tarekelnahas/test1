import { OpenAI } from 'openai'
import Anthropic from '@anthropic-ai/sdk'
import { EventEmitter } from 'events'
import os from 'os'

export interface AIModel {
  id: string
  name: string
  provider: 'openai' | 'anthropic' | 'ollama' | 'moonshot' | 'local'
  description: string
  available: boolean
  memoryRequirement: number // in MB
  maxTokens: number
  costPer1K: number
  supportsStreaming: boolean
  offline: boolean
  priority: number // Lower = higher priority for memory optimization
}

export interface AIRequest {
  message: string
  provider?: string
  model?: string
  systemPrompt?: string
  maxTokens?: number
  temperature?: number
  stream?: boolean
  memoryOptimized?: boolean
}

export interface AIResponse {
  content: string
  provider: string
  model: string
  tokensUsed: number
  cost: number
  duration: number
  memoryUsed: number
}

export interface ModelRating {
  model: string
  score: number
  reason: string
}

export class OptimizedAIService extends EventEmitter {
  private openai: OpenAI | null = null
  private anthropic: Anthropic | null = null
  private availableModels: Map<string, AIModel> = new Map()
  private systemMemoryGB = Math.floor(os.totalmem() / 1024 / 1024 / 1024)
  private maxMemoryMB = Math.min(6144, this.systemMemoryGB * 1024 * 0.75) // Use max 75% of system memory
  private isOllamaRunning = false
  private memoryCache: Map<string, any> = new Map()
  private requestQueue: AIRequest[] = []
  private isProcessing = false

  constructor() {
    super()
    this.initialize()
  }

  async initialize() {
    await this.setupProviders()
    await this.discoverModels()
    await this.testConnections()
    console.log('🤖 Optimized AI Service initialized with', this.availableModels.size, 'models')
    console.log(`💾 Memory limit: ${this.maxMemoryMB}MB (${this.systemMemoryGB}GB system)`)
  }

  private async setupProviders() {
    // OpenAI
    if (process.env.OPENAI_API_KEY) {
      this.openai = new OpenAI({
        apiKey: process.env.OPENAI_API_KEY,
      })
    }

    // Anthropic
    if (process.env.ANTHROPIC_API_KEY) {
      this.anthropic = new Anthropic({
        apiKey: process.env.ANTHROPIC_API_KEY,
      })
    }
  }

  private async discoverModels() {
    const baseModels: AIModel[] = [
      // OpenAI Models - Optimized for 8GB RAM
      {
        id: 'gpt-3.5-turbo',
        name: 'GPT-3.5 Turbo (Optimal)',
        provider: 'openai',
        description: 'Fast and memory-efficient',
        available: false,
        memoryRequirement: 64, // Reduced memory footprint
        maxTokens: 2048, // Optimized for 8GB system
        costPer1K: 0.001,
        supportsStreaming: true,
        offline: false,
        priority: 1
      },
      {
        id: 'gpt-4-turbo',
        name: 'GPT-4 Turbo (Balanced)',
        provider: 'openai',
        description: 'High performance, moderate memory',
        available: false,
        memoryRequirement: 128,
        maxTokens: 4096,
        costPer1K: 0.01,
        supportsStreaming: true,
        offline: false,
        priority: 2
      },

      // Anthropic Models - Optimized
      {
        id: 'claude-3-sonnet',
        name: 'Claude 3 Sonnet (Efficient)',
        provider: 'anthropic',
        description: 'Balanced performance and efficiency',
        available: false,
        memoryRequirement: 96,
        maxTokens: 4096,
        costPer1K: 0.003,
        supportsStreaming: true,
        offline: false,
        priority: 1
      },

      // Local Models - Ultra-optimized for 8GB RAM
      {
        id: 'tinyllama-1b',
        name: 'TinyLlama 1B (Ultra-light)',
        provider: 'local',
        description: 'Ultra-lightweight for quick tasks',
        available: false,
        memoryRequirement: 512,
        maxTokens: 1024,
        costPer1K: 0,
        supportsStreaming: true,
        offline: true,
        priority: 1
      },
      {
        id: 'phi-3-mini',
        name: 'Phi-3 Mini (Efficient Local)',
        provider: 'local',
        description: 'Efficient small model for local use',
        available: false,
        memoryRequirement: 1024,
        maxTokens: 2048,
        costPer1K: 0,
        supportsStreaming: true,
        offline: true,
        priority: 2
      },
      {
        id: 'codestral-7b',
        name: 'Codestral 7B (Code-focused)',
        provider: 'local',
        description: 'Code-focused local model',
        available: false,
        memoryRequirement: 2048,
        maxTokens: 2048,
        costPer1K: 0,
        supportsStreaming: true,
        offline: true,
        priority: 3
      },

      // Moonshot - Optimized
      {
        id: 'moonshot-v1-8k',
        name: 'Moonshot K1.8 (Chinese)',
        provider: 'moonshot',
        description: 'Chinese AI model, memory efficient',
        available: false,
        memoryRequirement: 64,
        maxTokens: 2048,
        costPer1K: 0.012,
        supportsStreaming: true,
        offline: false,
        priority: 2
      }
    ]

    baseModels.forEach(model => {
      if (model.offline) {
        if (model.memoryRequirement <= this.maxMemoryMB) {
          this.availableModels.set(model.id, { ...model, available: true })
        }
      } else {
        this.availableModels.set(model.id, model)
      }
    })
  }

  private async testConnections() {
    // Test OpenAI
    if (this.openai) {
      try {
        await this.openai.chat.completions.create({
          model: 'gpt-3.5-turbo',
          messages: [{ role: 'user', content: 'test' }],
          max_tokens: 1
        })
        const model = this.availableModels.get('gpt-3.5-turbo')
        if (model) model.available = true
      } catch (error) {
        console.warn('OpenAI connection failed:', error)
      }
    }

    // Test Anthropic
    if (this.anthropic) {
      try {
        await this.anthropic.messages.create({
          model: 'claude-3-sonnet-20240229',
          messages: [{ role: 'user', content: 'test' }],
          max_tokens: 1
        })
        const model = this.availableModels.get('claude-3-sonnet')
        if (model) model.available = true
      } catch (error) {
        console.warn('Anthropic connection failed:', error)
      }
    }

    // Test Moonshot
    if (process.env.MOONSHOT_API_KEY) {
      try {
        const response = await fetch('https://api.moonshot.cn/v1/chat/completions', {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${process.env.MOONSHOT_API_KEY}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            model: 'moonshot-v1-8k',
            messages: [{ role: 'user', content: 'test' }],
            max_tokens: 1
          })
        })
        if (response.ok) {
          const model = this.availableModels.get('moonshot-v1-8k')
          if (model) model.available = true
        }
      } catch (error) {
        console.warn('Moonshot connection failed:', error)
      }
    }

    // Test Ollama for local models
    await this.testOllamaConnection()
  }

  private async testOllamaConnection() {
    try {
      const response = await fetch('http://localhost:11434/api/tags')
      if (response.ok) {
        this.isOllamaRunning = true
        const data = await response.json()
        
        const localModels = ['tinyllama-1b', 'phi-3-mini', 'codestral-7b']
        for (const modelId of localModels) {
          const model = this.availableModels.get(modelId)
          if (model && model.memoryRequirement <= this.maxMemoryMB) {
            model.available = true
          }
        }
      }
    } catch (error) {
      console.log('⚠️  Ollama not running - local models unavailable')
    }
  }

  getAvailableModels(): AIModel[] {
    return Array.from(this.availableModels.values())
      .filter(m => m.available)
      .sort((a, b) => a.priority - b.priority)
  }

  async selectOptimalModel(task: string, memoryOptimized: boolean = true): Promise<AIModel> {
    const available = this.getAvailableModels()
    if (available.length === 0) {
      throw new Error('No AI models available')
    }

    const ratings: ModelRating[] = available.map(model => {
      let score = 0

      // Memory efficiency scoring
      const memoryRatio = model.memoryRequirement / this.maxMemoryMB
      if (memoryOptimized) {
        if (memoryRatio < 0.05) score += 40
        else if (memoryRatio < 0.1) score += 30
        else if (memoryRatio < 0.2) score += 20
        else if (memoryRatio < 0.3) score += 10
        else score -= 20 // Penalize high memory usage
      }

      // Priority scoring
      score += (5 - model.priority) * 5

      // Task-specific scoring
      const taskLower = task.toLowerCase()
      if (taskLower.includes('code') || taskLower.includes('programming')) {
        if (model.id.includes('codestral') || model.id.includes('gpt-4')) score += 15
      }
      if (taskLower.includes('fast') || taskLower.includes('quick')) {
        if (model.id.includes('turbo') || model.id.includes('mini') || model.id.includes('tiny')) score += 20
      }
      if (taskLower.includes('chinese') || taskLower.includes('中文')) {
        if (model.provider === 'moonshot') score += 15
      }

      // Offline preference for privacy
      if (model.offline) score += 10

      // Cost efficiency
      score += Math.max(0, 15 - (model.costPer1K * 100))

      return {
        model: model.id,
        score,
        reason: `Memory: ${model.memoryRequirement}MB, Priority: ${model.priority}, Cost: $${model.costPer1K}/1K tokens`
      }
    })

    const best = ratings.sort((a, b) => b.score - a.score)[0]
    return this.availableModels.get(best.model)!
  }

  async chat(request: AIRequest): Promise<AIResponse> {
    const startTime = Date.now()
    const model = request.model 
      ? this.availableModels.get(request.model)!
      : await this.selectOptimalModel(request.message, request.memoryOptimized)

    if (!model || !model.available) {
      throw new Error(`Model ${model?.id || request.model} not available`)
    }

    // Memory check
    if (model.memoryRequirement > this.maxMemoryMB) {
      throw new Error(`Model ${model.id} requires ${model.memoryRequirement}MB, limit is ${this.maxMemoryMB}MB`)
    }

    try {
      let content = ''
      let tokensUsed = 0

      switch (model.provider) {
        case 'openai':
          const openaiResponse = await this.openai!.chat.completions.create({
            model: model.id,
            messages: [
              { role: 'system', content: request.systemPrompt || 'You are a helpful AI assistant optimized for 8GB RAM systems.' },
              { role: 'user', content: request.message }
            ],
            max_tokens: Math.min(request.maxTokens || 1000, model.maxTokens),
            temperature: request.temperature || 0.7,
            stream: request.stream
          })
          content = openaiResponse.choices[0].message.content || ''
          tokensUsed = openaiResponse.usage?.total_tokens || 0
          break

        case 'anthropic':
          const anthropicResponse = await this.anthropic!.messages.create({
            model: model.id,
            messages: [{ role: 'user', content: request.message }],
            max_tokens: Math.min(request.maxTokens || 1000, model.maxTokens),
            temperature: request.temperature || 0.7,
            system: request.systemPrompt || 'You are optimized for 8GB RAM systems.'
          })
          content = anthropicResponse.content[0].text
          tokensUsed = anthropicResponse.usage.input_tokens + anthropicResponse.usage.output_tokens
          break

        case 'moonshot':
          const moonshotResponse = await fetch('https://api.moonshot.cn/v1/chat/completions', {
            method: 'POST',
            headers: {
              'Authorization': `Bearer ${process.env.MOONSHOT_API_KEY}`,
              'Content-Type': 'application/json'
            },
            body: JSON.stringify({
              model: model.id,
              messages: [
                { role: 'system', content: request.systemPrompt || 'You are a helpful AI assistant.' },
                { role: 'user', content: request.message }
              ],
              max_tokens: Math.min(request.maxTokens || 1000, model.maxTokens),
              temperature: request.temperature || 0.7
            })
          })
          const data = await moonshotResponse.json()
          content = data.choices[0].message.content
          tokensUsed = data.usage.total_tokens
          break

        case 'local':
          const localResponse = await fetch('http://localhost:11434/api/generate', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              model: model.id,
              prompt: request.message,
              stream: false,
              options: {
                temperature: request.temperature || 0.7,
                num_ctx: Math.min(request.maxTokens || 2048, model.maxTokens)
              }
            })
          })
          const localData = await localResponse.json()
          content = localData.response
          tokensUsed = Math.ceil(content.length / 4)
          break
      }

      const duration = Date.now() - startTime
      const cost = (tokensUsed / 1000) * model.costPer1K

      // Cache response for memory optimization
      const cacheKey = `${model.id}-${request.message}`
      this.memoryCache.set(cacheKey, { content, tokensUsed, cost, duration })

      // Clean old cache entries if memory usage is high
      if (this.memoryCache.size > 100) {
        const keys = Array.from(this.memoryCache.keys())
        keys.slice(0, 20).forEach(key => this.memoryCache.delete(key))
      }

      return {
        content,
        provider: model.provider,
        model: model.id,
        tokensUsed,
        cost,
        duration,
        memoryUsed: model.memoryRequirement
      }

    } catch (error) {
      console.error(`Error with ${model.provider}:`, error)
      throw error
    }
  }

  async switchModel(newModelId: string): Promise<boolean> {
    const model = this.availableModels.get(newModelId)
    if (!model || !model.available) {
      return false
    }

    if (model.memoryRequirement > this.maxMemoryMB) {
      console.warn(`Model ${model.id} requires ${model.memoryRequirement}MB, limit is ${this.maxMemoryMB}MB`)
      return false
    }

    this.emit('model-changed', model)
    return true
  }

  getMemoryUsage(): { total: number; used: number; available: number; limit: number; usagePercent: number } {
    return {
      total: this.systemMemoryGB,
      used: 0,
      available: this.systemMemoryGB,
      limit: this.maxMemoryMB / 1024,
      usagePercent: 0
    }
  }

  getCacheStats(): { size: number; hits: number; misses: number } {
    return {
      size: this.memoryCache.size,
      hits: 0, // Would track actual cache hits
      misses: 0
    }
  }

  clearCache(): void {
    this.memoryCache.clear()
  }

  async getMemoryOptimizedModels(): Promise<AIModel[]> {
    return this.getAvailableModels()
      .filter(model => model.memoryRequirement <= this.maxMemoryMB * 0.5)
      .sort((a, b) => a.memoryRequirement - b.memoryRequirement)
  }

  async getPerformanceMetrics() {
    return {
      systemMemory: this.systemMemoryGB,
      maxMemoryMB: this.maxMemoryMB,
      availableModels: this.getAvailableModels().length,
      cacheSize: this.memoryCache.size,
      memoryOptimizedModels: (await this.getMemoryOptimizedModels()).length
    }
  }
}