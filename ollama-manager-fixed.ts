const { Logger } = require('../utils/logger.js');
const { exec, spawn } = require('child_process');
const { promisify } = require('util');

const execAsync = promisify(exec);

export class OllamaManager {
  private logger: Logger;
  private isInstalled: boolean = false;
  private isRunning: boolean = false;
  private availableModels: string[] = [];
  private currentModel: string | null = null;
  private error: string | null = null;
  private ollamaProcess: any = null;

  constructor() {
    this.logger = new Logger('OllamaManager');
  }

  async initialize() {
    try {
      await this.checkInstallation();
      await this.updateStatus();
      
      if (this.isInstalled) {
        this.logger.info('Ollama initialized successfully', {
          installed: this.isInstalled,
          running: this.isRunning,
          models: this.availableModels.length
        });
      }
    } catch (error) {
      this.logger.error('Failed to initialize Ollama', error instanceof Error ? error : new Error(String(error)));
      this.error = error instanceof Error ? error.message : String(error);
    }
  }

  async checkInstallation(): Promise<boolean> {
    try {
      await execAsync('ollama --version');
      this.isInstalled = true;
      this.logger.info('Ollama is installed');
      return true;
    } catch (error) {
      this.isInstalled = false;
      this.logger.warn('Ollama is not installed');
      return false;
    }
  }

  async updateStatus() {
    try {
      // Check if Ollama is running by checking the port
      try {
        const response = await fetch('http://localhost:11434/api/tags');
        
        if (response.ok) {
          const data = await response.json();
          this.availableModels = data?.models?.map((m: any) => m.name) || [];
          this.isRunning = true;
          this.error = null;
        } else {
          this.isRunning = false;
          this.availableModels = [];
          this.error = 'Ollama service not responding';
        }
      } catch (error) {
        this.isRunning = false;
        this.availableModels = [];
        this.error = 'Ollama service not running';
      }
    } catch (error) {
      this.isRunning = false;
      this.availableModels = [];
      this.error = error instanceof Error ? error.message : String(error);
    }
  }

  async startOllamaService(): Promise<boolean> {
    if (!this.isInstalled) {
      this.logger.error('Cannot start Ollama: not installed');
      return false;
    }

    if (this.isRunning) {
      this.logger.info('Ollama service is already running');
      return true;
    }

    try {
      this.ollamaProcess = spawn('ollama', ['serve'], {
        stdio: 'ignore',
        detached: false,
        env: { ...process.env, OLLAMA_HOST: '127.0.0.1:11434' }
      });

      this.ollamaProcess.on('error', (err: Error) => {
        this.logger.error('Ollama process error', err);
      });

      this.ollamaProcess.on('exit', (code: number) => {
        this.logger.info(`Ollama process exited with code ${code}`);
        this.ollamaProcess = null;
        this.isRunning = false;
      });

      await new Promise(resolve => setTimeout(resolve, 3000));
      await this.updateStatus();

      if (this.isRunning) {
        this.logger.info('Ollama service started successfully');
        return true;
      } else {
        this.logger.error('Failed to start Ollama service');
        return false;
      }
    } catch (error) {
      this.logger.error('Error starting Ollama service', error instanceof Error ? error : new Error(String(error)));
      return false;
    }
  }

  async stopOllamaService(): Promise<boolean> {
    if (!this.isRunning) {
      this.logger.info('Ollama service is not running');
      return true;
    }

    try {
      if (this.ollamaProcess && this.ollamaProcess.pid) {
        process.kill(this.ollamaProcess.pid, 'SIGTERM');
        this.logger.info('Ollama service stopped');
      } else {
        // Kill all ollama processes
        try {
          await execAsync('taskkill /F /IM ollama.exe');
          this.logger.info('Ollama service stopped via taskkill');
        } catch (error) {
          // Process might not exist, ignore
        }
      }

      await this.updateStatus();
      return !this.isRunning;
    } catch (error) {
      this.logger.error('Error stopping Ollama service', error instanceof Error ? error : new Error(String(error)));
      return false;
    }
  }

  async loadModel(modelName: string): Promise<boolean> {
    if (!this.isRunning) {
      this.logger.error('Cannot load model: Ollama not running');
      return false;
    }

    try {
      const response = await fetch('http://localhost:11434/api/generate', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model: modelName,
          prompt: 'test',
          stream: false
        })
      });

      if (response.ok) {
        this.currentModel = modelName;
        this.logger.info('Model loaded successfully', { model: modelName });
        return true;
      } else {
        this.logger.error('Failed to load model: ' + modelName + ' status: ' + response.status);
        return false;
      }
    } catch (error) {
      this.logger.error('Error loading model', error instanceof Error ? error : new Error(String(error)));
      return false;
    }
  }

  async pullModel(modelName: string): Promise<boolean> {
    if (!this.isInstalled) {
      this.logger.error('Cannot pull model: Ollama not installed');
      return false;
    }

    try {
      const { stdout, stderr } = await execAsync(`ollama pull ${modelName}`);
      
      if (stderr && !stderr.includes('success')) {
        this.logger.error('Error pulling model: ' + modelName + ' error: ' + stderr);
        return false;
      }
      
      await this.updateStatus();
      this.logger.info('Model pulled successfully', { model: modelName });
      return true;
    } catch (error) {
      this.logger.error('Error pulling model', error instanceof Error ? error : new Error(String(error)));
      return false;
    }
  }

  async getModels(): Promise<string[]> {
    await this.updateStatus();
    return this.availableModels;
  }

  getStatus() {
    return {
      isInstalled: this.isInstalled,
      isRunning: this.isRunning,
      availableModels: this.availableModels,
      currentModel: this.currentModel,
      error: this.error
    };
  }

  async healthCheck(): Promise<boolean> {
    try {
      const response = await fetch('http://localhost:11434/api/tags');
      
      const isHealthy = response.ok;
      
      if (isHealthy) {
        await this.updateStatus();
      }
      
      return isHealthy;
    } catch (error) {
      this.isRunning = false;
      this.error = error instanceof Error ? error.message : String(error);
      return false;
    }
  }
}

export const ollamaManager = new OllamaManager();