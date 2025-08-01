import { Logger } from '../utils/logger.js';
import { exec, spawn } from 'child_process';
import { promisify } from 'util';
import axios from 'axios';

const execAsync = promisify(exec);

interface OllamaStatus {
  isInstalled: boolean;
  isRunning: boolean;
  availableModels: string[];
  currentModel: string | null;
  error: string | null;
}

export class OllamaManager {
  private logger: Logger;
  private status: OllamaStatus = {
    isInstalled: false,
    isRunning: false,
    availableModels: [],
    currentModel: null,
    error: null
  };
  private ollamaProcess: import('child_process').ChildProcess | null = null;

  constructor() {
    this.logger = new Logger('OllamaManager');
  }

  async initialize() {
    try {
      await this.checkInstallation();
      await this.updateStatus();
      
      if (this.status.isInstalled) {
        this.logger.info('Ollama initialized successfully', {
          installed: this.status.isInstalled,
          running: this.status.isRunning,
          models: this.status.availableModels.length
        });
      }
    } catch (error) {
      this.logger.error('Failed to initialize Ollama', error instanceof Error ? error : new Error(String(error)));
      this.status.error = error instanceof Error ? error.message : String(error);
    }
  }

  async checkInstallation(): Promise<boolean> {
    try {
      await execAsync('ollama --version');
      this.status.isInstalled = true;
      this.logger.info('Ollama is installed');
      return true;
    } catch (error) {
      this.status.isInstalled = false;
      this.logger.warn('Ollama is not installed');
      return false;
    }
  }

  async updateStatus() {
    try {
      // Use built-in Node.js process checking instead of ps-list
      const { stdout } = await execAsync('tasklist /FI "IMAGENAME eq ollama.exe"');
      const isRunning = stdout.toLowerCase().includes('ollama.exe');
      this.status.isRunning = isRunning;

      if (this.status.isRunning) {
        const response = await fetch('http://localhost:11434/api/tags');
        if (response && response.ok) {
          const data = await response.json();
          this.status.availableModels = data?.models?.map((m: any) => m.name) || [];
          this.status.error = null;
        } else {
          this.status.availableModels = [];
          this.status.error = 'Ollama service not responding';
        }
      } else {
        this.status.availableModels = [];
        this.status.error = 'Ollama service not running';
      }
    } catch (error) {
      this.status.isRunning = false;
      this.status.availableModels = [];
      this.status.error = error instanceof Error ? error.message : String(error);
    }
  }

  async startOllamaService(): Promise<boolean> {
    if (!this.status.isInstalled) {
      this.logger.error('Cannot start Ollama: not installed');
      return false;
    }

    if (this.status.isRunning) {
      this.logger.info('Ollama service is already running');
      return true;
    }

    // Check if port 11434 is already in use
    const isPortInUse = await this.checkPortInUse(11434);
    if (isPortInUse) {
      this.logger.info('Port 11434 is already in use, checking if Ollama is running on it...');
      
      // Try to connect to existing Ollama service
      try {
        const response = await fetch('http://localhost:11434/api/tags', { timeout: 3000 });
        if (response.ok) {
          this.logger.info('Ollama service is already running on port 11434');
          this.status.isRunning = true;
          await this.updateStatus();
          return true;
        }
      } catch (error) {
        this.logger.warn('Port 11434 is in use but not by Ollama, attempting to free it...');
        
        // Try to kill the process using the port
        try {
          const { stdout } = await execAsync('netstat -ano | findstr :11434');
          const lines = stdout.split('\n');
          for (const line of lines) {
            const parts = line.trim().split(/\s+/);
            const pid = parts[parts.length - 1];
            if (pid && pid !== '0' && !isNaN(parseInt(pid))) {
              await execAsync(`taskkill /F /PID ${pid}`);
              this.logger.info(`Killed process ${pid} using port 11434`);
              await new Promise(resolve => setTimeout(resolve, 1000));
              break;
            }
          }
        } catch (killError) {
          this.logger.warn('Could not kill process using port 11434', killError);
        }
      }
    }

    try {
      this.ollamaProcess = spawn('ollama', ['serve'], {
        stdio: 'ignore',
        detached: false,
        env: { ...process.env, OLLAMA_HOST: '127.0.0.1:11434' }
      });

      this.ollamaProcess.on('error', (err) => {
        this.logger.error('Ollama process error', err);
      });

      this.ollamaProcess.on('exit', (code) => {
        this.logger.info(`Ollama process exited with code ${code}`);
        this.ollamaProcess = null;
        this.status.isRunning = false;
      });

      await new Promise(resolve => setTimeout(resolve, 3000));
      await this.updateStatus();

      if (this.status.isRunning) {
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

  private async checkPortInUse(port: number): Promise<boolean> {
    try {
      const response = await fetch(`http://localhost:${port}`, {
        method: 'HEAD',
        timeout: 1000
      });
      return response.ok;
    } catch (error) {
      return false;
    }
  }

  async stopOllamaService(): Promise<boolean> {
    if (!this.status.isRunning) {
      this.logger.info('Ollama service is not running');
      return true;
    }

    try {
      // Use built-in Node.js process killing instead of tree-kill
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
      return !this.status.isRunning;
    } catch (error) {
      this.logger.error('Error stopping Ollama service', error instanceof Error ? error : new Error(String(error)));
      return false;
    }
  }

  async loadModel(modelName: string): Promise<boolean> {
    if (!this.status.isRunning) {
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
        this.status.currentModel = modelName;
        this.logger.info('Model loaded successfully', { model: modelName });
        return true;
      } else {
        this.logger.error('Failed to load model', { model: modelName, status: response.status });
        return false;
      }
    } catch (error) {
      this.logger.error('Error loading model', error instanceof Error ? error : new Error(String(error)));
      return false;
    }
  }

  async pullModel(modelName: string): Promise<boolean> {
    if (!this.status.isInstalled) {
      this.logger.error('Cannot pull model: Ollama not installed');
      return false;
    }

    try {
      const { stdout, stderr } = await execAsync(`ollama pull ${modelName}`);
      
      if (stderr && !stderr.includes('success')) {
        this.logger.error('Error pulling model', { model: modelName, error: stderr });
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
    return this.status.availableModels;
  }

  getStatus(): OllamaStatus {
    return { ...this.status };
  }

  async healthCheck(): Promise<boolean> {
    try {
      const response = await fetch('http://localhost:11434/api/tags', {
        timeout: 3000
      });
      
      const isHealthy = response.ok;
      
      if (isHealthy) {
        await this.updateStatus();
      }
      
      return isHealthy;
    } catch (error) {
      this.status.isRunning = false;
      this.status.error = error instanceof Error ? error.message : String(error);
      return false;
    }
  }
}

export const ollamaManager = new OllamaManager();
