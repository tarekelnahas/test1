import { EventEmitter } from 'events'
import { exec } from 'child_process'
import { promisify } from 'util'
import { logger } from '../utils/logger'

const execAsync = promisify(exec)

export interface OllamaStatus {
  isInstalled: boolean
  isRunning: boolean
  currentModel: string | null
  availableModels: string[]
  error: string | null
  version?: string
  lastHealthCheck?: Date
}

export class OllamaService extends EventEmitter {
  private status: OllamaStatus = {
    isInstalled: false,
    isRunning: false,
    currentModel: null,
    availableModels: [],
    error: null,
    version: undefined,
    lastHealthCheck: undefined
  }

  constructor() {
    super()
    this.checkInstallation()
  }

  async checkInstallation(): Promise<boolean> {
    try {
      const { stdout } = await execAsync('ollama --version')
      const version = stdout.trim()
      this.status.isInstalled = true
      this.status.version = version
      this.status.error = null
      this.emit('status-changed', this.status)
      logger.info(`Ollama installed: ${version}`, 'OllamaService');
      return true
    } catch (error) {
      this.status.isInstalled = false
      this.status.error = 'Ollama is not installed'
      this.emit('status-changed', this.status)
      logger.warn('Ollama not installed', 'OllamaService', error as Error);
      return false
    }
  }

  async startService(): Promise<boolean> {
    if (!this.status.isInstalled) {
      this.status.error = 'Ollama is not installed'
      this.emit('status-changed', this.status)
      return false
    }

    try {
      // Check if already running
      if (await this.isServiceRunning()) {
        logger.info('Ollama service already running', 'OllamaService');
        this.status.isRunning = true
        this.emit('status-changed', this.status)
        return true
      }

      // Start Ollama service in background
      const child = exec('ollama serve', (error) => {
        if (error) {
          logger.error('Ollama service error', 'OllamaService', error);
          this.status.isRunning = false
          this.status.error = error.message
          this.emit('status-changed', this.status)
        }
      })

      // Wait a moment for service to start
      await new Promise(resolve => setTimeout(resolve, 2000))
      
      // Verify service is running
      const isRunning = await this.isServiceRunning()
      this.status.isRunning = isRunning
      this.status.error = isRunning ? null : 'Failed to start Ollama service'
      this.emit('status-changed', this.status)
      
      if (isRunning) {
        logger.info('Ollama service started successfully', 'OllamaService');
      }
      
      return isRunning
    } catch (error) {
      this.status.error = `Failed to start Ollama: ${error}`
      this.emit('status-changed', this.status)
      logger.error('Failed to start Ollama service', 'OllamaService', error as Error);
      return false
    }
  }

  async isServiceRunning(): Promise<boolean> {
    try {
      const response = await fetch('http://localhost:11434/api/tags', {
        method: 'GET',
        signal: AbortSignal.timeout(5000)
      })
      return response.ok
    } catch {
      return false
    }
  }

  async healthCheck(): Promise<boolean> {
    try {
      const response = await fetch('http://localhost:11434/api/ps', {
        method: 'GET',
        signal: AbortSignal.timeout(5000)
      })
      
      if (response.ok) {
        this.status.lastHealthCheck = new Date()
        this.status.isRunning = true
        this.status.error = null
        this.emit('status-changed', this.status)
        return true
      }
      return false
    } catch (error) {
      this.status.isRunning = false
      this.status.error = 'Health check failed'
      this.emit('status-changed', this.status)
      return false
    }
  }

  async getModels(): Promise<string[]> {
    if (!this.status.isRunning) {
      await this.startService()
    }

    if (!this.status.isRunning) {
      return []
    }

    try {
      const response = await fetch('http://localhost:11434/api/tags')
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`)
      }
      
      const data = await response.json()
      const models = data.models?.map((m: any) => m.name) || []
      
      this.status.availableModels = models
      this.status.error = null
      this.emit('status-changed', this.status)
      
      logger.info(`Found ${models.length} Ollama models`, 'OllamaService');
      return models
    } catch (error) {
      logger.error('Failed to get Ollama models', 'OllamaService', error as Error);
      return []
    }
  }

  async loadModel(modelName: string): Promise<boolean> {
    if (!this.status.isRunning) {
      const started = await this.startService()
      if (!started) {
        this.status.error = 'Failed to start Ollama service'
        this.emit('status-changed', this.status)
        return false
      }
    }

    try {
      // Check if model exists
      const models = await this.getModels()
      if (!models.includes(modelName)) {
        logger.info(`Pulling model: ${modelName}`, 'OllamaService');
        await execAsync(`ollama pull ${modelName}`)
        await this.getModels() // Refresh model list
      }

      this.status.currentModel = modelName
      this.status.error = null
      this.emit('status-changed', this.status)
      logger.info(`Model loaded: ${modelName}`, 'OllamaService');
      return true
    } catch (error) {
      this.status.error = `Failed to load model ${modelName}: ${error}`
      this.emit('status-changed', this.status)
      logger.error(`Failed to load model: ${modelName}`, 'OllamaService', error as Error);
      return false
    }
  }

  async stopService(): Promise<boolean> {
    try {
      // Kill Ollama process
      await execAsync('pkill -f ollama')
      this.status.isRunning = false
      this.status.currentModel = null
      this.status.error = null
      this.emit('status-changed', this.status)
      logger.info('Ollama service stopped', 'OllamaService');
      return true
    } catch (error) {
      logger.error('Failed to stop Ollama service', 'OllamaService', error as Error);
      return false
    }
  }

  async getSystemInfo(): Promise<{
    totalMemory: number;
    availableMemory: number;
    cpuCores: number;
  }> {
    try {
      const { stdout: memInfo } = await execAsync('free -m')
      const lines = memInfo.split('\n')
      const memLine = lines[1].split(/\s+/)
      const totalMemory = parseInt(memLine[1])
      const availableMemory = parseInt(memLine[6])

      const { stdout: cpuInfo } = await execAsync('nproc')
      const cpuCores = parseInt(cpuInfo.trim())

      return {
        totalMemory,
        availableMemory,
        cpuCores
      }
    } catch {
      return {
        totalMemory: 0,
        availableMemory: 0,
        cpuCores: 1
      }
    }
  }

  getStatus(): OllamaStatus {
    return { ...this.status }
  }

  async refreshStatus(): Promise<void> {
    await this.checkInstallation()
    if (this.status.isInstalled) {
      this.status.isRunning = await this.isServiceRunning()
      if (this.status.isRunning) {
        await this.getModels()
      }
    }
  }
}