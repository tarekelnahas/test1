import { app, BrowserWindow, ipcMain, dialog, session } from 'electron';
import path from 'path';
import fs from 'fs/promises';
import { exec } from 'child_process';
import { promisify } from 'util';
import { ollamaManager } from './services/ollama-manager-simple';
import { Logger } from './utils/logger';
import { ApiKeyManager } from './utils/apiKeys';

const isDev = process.env.NODE_ENV === 'development';
const execAsync = promisify(exec);

// Security: Define allowed directories
const ALLOWED_DIRECTORIES = [
  path.join(__dirname, 'renderer'),
  path.join(__dirname, '..', 'user-data'),
  path.join(app.getPath('documents'), 'ai-agent'),
  app.getPath('downloads'),
  app.getPath('desktop'),
  app.getPath('home')
];

// Utility function to validate and sanitize paths with path traversal protection
function validatePath(inputPath: string): string {
  if (!inputPath) return app.getPath('documents');
  
  const resolvedPath = path.resolve(inputPath);
  
  const normalizedPath = path.normalize(resolvedPath);
  if (resolvedPath !== normalizedPath) {
    throw new Error(`Access denied: Path traversal detected in ${inputPath}`);
  }
  
  const isAllowed = ALLOWED_DIRECTORIES.some(allowedDir => {
    const normalizedAllowed = path.resolve(allowedDir);
    return resolvedPath.startsWith(normalizedAllowed) ||
           resolvedPath === normalizedAllowed;
  });
  
  if (!isAllowed) {
    throw new Error(`Access denied: Path ${resolvedPath} is not allowed`);
  }
  
  const dangerousPatterns = ['..', '~', '$', '%', '&', '*', '|', ';', '<', '>', '?'];
  if (dangerousPatterns.some(pattern => inputPath.includes(pattern))) {
    throw new Error(`Access denied: Path contains dangerous characters`);
  }
  
  return resolvedPath;
}

function createWindow() {
  const mainWindow = new BrowserWindow({
    width: 1200,
    height: 800,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      preload: path.join(__dirname, 'preload.js')
    },
    titleBarStyle: 'hiddenInset',
    show: false
  });

  if (isDev) {
    mainWindow.loadURL('http://localhost:5173')
      .catch(() => mainWindow.loadURL('http://localhost:5174'))
      .catch(() => mainWindow.loadURL('http://localhost:5175'))
      .catch(() => mainWindow.loadURL('http://localhost:5176'))
      .catch(() => mainWindow.loadURL('http://localhost:5177'))
      .catch(() => mainWindow.loadURL('http://localhost:5178'))
      .catch(() => mainWindow.loadURL('http://localhost:5179'));
    mainWindow.webContents.openDevTools();
  } else {
    mainWindow.loadFile(path.join(__dirname, 'renderer', 'index.html'));
  }

  mainWindow.once('ready-to-show', () => {
    mainWindow.show();
  });

  return mainWindow;
}

function registerIpcHandlers() {
  const registeredHandlers = new Set<string>();

  const registerHandler = (channel: string, handler: (...args: any[]) => any) => {
    if (!registeredHandlers.has(channel)) {
      ipcMain.handle(channel, handler);
      registeredHandlers.add(channel);
    }
  };

  registerHandler('get-app-version', () => app.getVersion());

  registerHandler('read-directory', async (_, dirPath) => {
    try {
      const safePath = validatePath(dirPath || app.getPath('documents'));
      const items = await fs.readdir(safePath, { withFileTypes: true });
      
      return await Promise.all(items.map(async (item) => {
        const itemPath = path.join(safePath, item.name);
        const stats = await fs.stat(itemPath);
        
        return {
          name: item.name,
          path: itemPath,
          type: item.isDirectory() ? 'directory' : 'file',
          size: stats.size,
          modified: stats.mtime,
          extension: item.isFile() ? path.extname(item.name) : undefined
        };
      }));
    } catch (error) {
      logger.error('Error reading directory', 'FileManager', error instanceof Error ? error : new Error(String(error)));
      throw error;
    }
  });

  registerHandler('get-file-stats', async (_, filePath) => {
    try {
      const safePath = validatePath(filePath);
      const stats = await fs.stat(safePath);
      
      return {
        size: stats.size,
        modified: stats.mtime,
        isDirectory: stats.isDirectory()
      };
    } catch (error) {
      logger.error('Error getting file stats', 'FileManager', error instanceof Error ? error : new Error(String(error)));
      throw error;
    }
  });

  registerHandler('read-file', async (_, filePath) => {
    try {
      const safePath = validatePath(filePath);
      const content = await fs.readFile(safePath, 'utf8');
      return content;
    } catch (error) {
      logger.error('Error reading file', 'FileManager', error instanceof Error ? error : new Error(String(error)));
      throw error;
    }
  });

  registerHandler('write-file', async (_, filePath, content) => {
    try {
      const safePath = validatePath(filePath);
      await fs.writeFile(safePath, content);
      logger.info(`File written successfully`, 'FileManager', { path: safePath });
      return { success: true };
    } catch (error) {
      logger.error('Error writing file', 'FileManager', error instanceof Error ? error : new Error(String(error)));
      throw error;
    }
  });

  registerHandler('create-directory', async (_, dirPath) => {
    try {
      const safePath = validatePath(dirPath);
      await fs.mkdir(safePath, { recursive: true });
      logger.info(`Directory created successfully`, 'FileManager', { path: safePath });
      return { success: true, path: safePath };
    } catch (error) {
      logger.error('Error creating directory', 'FileManager', error instanceof Error ? error : new Error(String(error)));
      throw error;
    }
  });

  registerHandler('delete-file', async (_, filePath) => {
    try {
      const safePath = validatePath(filePath);
      
      const stats = await fs.stat(safePath);
      if (stats.isDirectory()) {
        throw new Error('Cannot delete directories with this method');
      }
      
      await fs.unlink(safePath);
      logger.info(`File deleted successfully`, 'FileManager', { path: safePath });
      return { success: true };
    } catch (error) {
      logger.error('Error deleting file', 'FileManager', error instanceof Error ? error : new Error(String(error)));
      throw error;
    }
  });

  registerHandler('move-file', async (_, sourcePath, destPath) => {
    try {
      const safeSource = validatePath(sourcePath);
      const safeDest = validatePath(destPath);
      
      await fs.rename(safeSource, safeDest);
      logger.info(`File moved successfully`, 'FileManager', { from: safeSource, to: safeDest });
      return { success: true, newPath: safeDest };
    } catch (error) {
      logger.error('Error moving file', 'FileManager', error instanceof Error ? error : new Error(String(error)));
      throw error;
    }
  });

  registerHandler('upload-files', async (_, files, targetDir) => {
    try {
      const safeTargetDir = validatePath(targetDir);
      const results = [];
      
      for (const file of files) {
        if (file.data && file.data.length > 100 * 1024 * 1024) {
          throw new Error(`File ${file.name} exceeds 100MB limit`);
        }
        
        if (!file.name || file.name.length === 0) {
          throw new Error('File name is required');
        }
        
        const dangerousChars = /[<>:"/\\|?*]/g;
        if (dangerousChars.test(file.name)) {
          throw new Error(`File name contains invalid characters: ${file.name}`);
        }
        
        const extension = path.extname(file.name).toLowerCase();
        const allowedExtensions = ['.txt', '.md', '.json', '.js', '.ts', '.py', '.html', '.css', '.pdf', '.jpg', '.jpeg', '.png', '.gif', '.zip', '.tar'];
        if (!allowedExtensions.includes(extension)) {
          throw new Error(`File extension ${extension} is not allowed`);
        }
        
        const filePath = path.join(safeTargetDir, file.name);
        
        try {
          await fs.access(filePath);
          throw new Error(`File ${file.name} already exists`);
        } catch (error: any) {
          if (error.code !== 'ENOENT') {
            throw error;
          }
        }
        
        await fs.writeFile(filePath, Buffer.from(file.data));
        results.push(filePath);
      }
      
      logger.info(`Files uploaded successfully`, 'FileManager', { count: results.length, targetDir: safeTargetDir });
      return { success: true, files: results };
    } catch (error) {
      logger.error('Error uploading files', 'FileManager', error instanceof Error ? error : new Error(String(error)));
      throw error;
    }
  });

  registerHandler('ollama-status', async () => {
    return ollamaManager.getStatus();
  });

  registerHandler('ollama-start', async () => {
    return await ollamaManager.startOllamaService();
  });

  registerHandler('ollama-load-model', async (_, modelName: string) => {
    return await ollamaManager.loadModel(modelName);
  });

  registerHandler('ollama-get-models', async () => {
    await ollamaManager.updateStatus();
    return ollamaManager.getStatus().availableModels;
  });

  registerHandler('api-keys-get', async () => {
    try {
      return apiKeyManager.getKeys();
    } catch (error) {
      logger.error('Failed to get API keys', 'APIKeyManager', error);
      throw error;
    }
  });

  registerHandler('api-keys-set', async (_, provider: string, key: string) => {
    try {
      await apiKeyManager.setKey(provider as any, key);
      return { success: true };
    } catch (error) {
      logger.error('Failed to set API key', 'APIKeyManager', error);
      throw error;
    }
  });

  registerHandler('api-keys-remove', async (_, provider: string) => {
    try {
      await apiKeyManager.removeKey(provider as any);
      return { success: true };
    } catch (error) {
      logger.error('Failed to remove API key', 'APIKeyManager', error);
      throw error;
    }
  });

  registerHandler('api-keys-validate', async () => {
    try {
      return apiKeyManager.validateKeys();
    } catch (error) {
      logger.error('Failed to validate API keys', 'APIKeyManager', error);
      throw error;
    }
  });

  registerHandler('api-keys-export', async () => {
    try {
      return await apiKeyManager.exportKeys();
    } catch (error) {
      logger.error('Failed to export API keys', 'APIKeyManager', error);
      throw error;
    }
  });

  registerHandler('api-keys-import', async (_, keysJson: string) => {
    try {
      await apiKeyManager.importKeys(keysJson);
      return { success: true };
    } catch (error) {
      logger.error('Failed to import API keys', 'APIKeyManager', error);
      throw error;
    }
  });

  registerHandler('ai-chat', async (_, request) => {
    try {
      const { AIService } = await import('./services/ai-service.js');
      const aiService = new AIService();
      return await aiService.chat(request);
    } catch (error) {
      logger.error('AI chat error', 'AIService', error instanceof Error ? error : new Error(String(error)));
      throw new Error(`AI chat failed: ${error instanceof Error ? error.message : String(error)}`);
    }
  });

  registerHandler('ai-get-models', async () => {
    try {
      const { AIService } = await import('./services/ai-service.js');
      const aiService = new AIService();
      return await aiService.getAvailableModels();
    } catch (error) {
      logger.error('AI get models error', 'AIService', error instanceof Error ? error : new Error(String(error)));
      throw new Error(`Failed to get models: ${error instanceof Error ? error.message : String(error)}`);
    }
  });

  registerHandler('ai-provider-status', async () => {
    try {
      const { AIService } = await import('./services/ai-service.js');
      const aiService = new AIService();
      return await aiService.getProviderStatus();
    } catch (error) {
      logger.error('AI provider status error', 'AIService', error instanceof Error ? error : new Error(String(error)));
      throw new Error(`Failed to get provider status: ${error instanceof Error ? error.message : String(error)}`);
    }
  });

  registerHandler('ai-select-model', async (_, task, memory) => {
    try {
      const { AIService } = await import('./services/ai-service.js');
      const aiService = new AIService();
      return await aiService.selectOptimalModel(task, memory);
    } catch (error) {
      logger.error('AI select model error', 'AIService', error instanceof Error ? error : new Error(String(error)));
      throw new Error(`Failed to select model: ${error instanceof Error ? error.message : String(error)}`);
    }
  });

  registerHandler('ollama-pull-model', async (_, modelName) => {
    try {
      const { exec } = await import('child_process');
      const { promisify } = await import('util');
      const execAsync = promisify(exec);
      
      const { stdout, stderr } = await execAsync(`ollama pull ${modelName}`);
      return { success: true, output: stdout };
    } catch (error) {
      console.error('Ollama pull error:', error);
      throw new Error(`Failed to pull model: ${error instanceof Error ? error.message : String(error)}`);
    }
  });

  registerHandler('automation-get-rules', async () => {
    try {
      const { AutomationService } = await import('./services/automation-service.js');
      const automationService = new AutomationService();
      return await automationService.getFileRules?.() || [];
    } catch (error) {
      logger.error('Automation get rules error', 'AutomationService', error);
      throw new Error(`Failed to get automation rules: ${error.message}`);
    }
  });

  registerHandler('automation-create-rule', async (_, rule) => {
    try {
      const { AutomationService } = await import('./services/automation-service.js');
      const automationService = new AutomationService();
      return await automationService.createFileRule?.(rule) || { success: false, error: 'Not implemented' };
    } catch (error) {
      console.error('Automation create rule error:', error);
      throw new Error(`Failed to create automation rule: ${error instanceof Error ? error.message : String(error)}`);
    }
  });

  registerHandler('automation-update-rule', async (_, ruleId, rule) => {
    try {
      const { AutomationService } = await import('./services/automation-service.js');
      const automationService = new AutomationService();
      return await automationService.updateFileRule?.(ruleId, rule) || { success: false, error: 'Not implemented' };
    } catch (error) {
      console.error('Automation update rule error:', error);
      throw new Error(`Failed to update automation rule: ${error instanceof Error ? error.message : String(error)}`);
    }
  });

  registerHandler('automation-delete-rule', async (_, ruleId) => {
    try {
      const { AutomationService } = await import('./services/automation-service.js');
      const automationService = new AutomationService();
      return await automationService.deleteFileRule?.(ruleId) || { success: false, error: 'Not implemented' };
    } catch (error) {
      console.error('Automation delete rule error:', error);
      throw new Error(`Failed to delete automation rule: ${error instanceof Error ? error.message : String(error)}`);
    }
  });

  registerHandler('automation-execute-rule', async (_, ruleId, targetPath) => {
    try {
      const { AutomationService } = await import('./services/automation-service.js');
      const automationService = new AutomationService();
      return await automationService.executeFileRule?.(ruleId, targetPath) || { success: false, error: 'Not implemented' };
    } catch (error) {
      console.error('Automation execute rule error:', error);
      throw new Error(`Failed to execute automation rule: ${error instanceof Error ? error.message : String(error)}`);
    }
  });

  registerHandler('automation-execute-all-rules', async (_, targetPath) => {
    try {
      const { AutomationService } = await import('./services/automation-service.js');
      const automationService = new AutomationService();
      return await automationService.executeAllFileRules?.(targetPath) || { success: false, error: 'Not implemented' };
    } catch (error) {
      console.error('Automation execute all rules error:', error);
      throw new Error(`Failed to execute all automation rules: ${error instanceof Error ? error.message : String(error)}`);
    }
  });

  registerHandler('automation-organize-ai', async (_, targetPath) => {
    try {
      const { AutomationService } = await import('./services/automation-service.js');
      const automationService = new AutomationService();
      return await automationService.organizeFilesWithAI?.(targetPath) || { success: false, error: 'Not implemented' };
    } catch (error) {
      console.error('Automation organize AI error:', error);
      throw new Error(`Failed to organize files with AI: ${error instanceof Error ? error.message : String(error)}`);
    }
  });

  registerHandler('automation-create-smart-rule', async (_, targetPath) => {
    try {
      const { AutomationService } = await import('./services/automation-service.js');
      const automationService = new AutomationService();
      return await automationService.createSmartFileRule?.(targetPath) || { success: false, error: 'Not implemented' };
    } catch (error) {
      console.error('Automation create smart rule error:', error);
      throw new Error(`Failed to create smart file rule: ${error instanceof Error ? error.message : String(error)}`);
    }
  });

  registerHandler('cost-get-usage', async (_, timeRange) => {
    try {
      const { CostTracker } = await import('./services/cost-tracker.js');
      const costTracker = new CostTracker();
      return await costTracker.getUsage(timeRange);
    } catch (error) {
      console.error('Cost get usage error:', error);
      throw new Error(`Failed to get usage: ${error instanceof Error ? error.message : String(error)}`);
    }
  });

  registerHandler('cost-get-costs', async (_, timeRange) => {
    try {
      const { CostTracker } = await import('./services/cost-tracker.js');
      const costTracker = new CostTracker();
      return await costTracker.getCosts(timeRange);
    } catch (error) {
      console.error('Cost get costs error:', error);
      throw new Error(`Failed to get costs: ${error instanceof Error ? error.message : String(error)}`);
    }
  });

  registerHandler('cost-export-data', async (_, format) => {
    try {
      const { CostTracker } = await import('./services/cost-tracker.js');
      const costTracker = new CostTracker();
      return await costTracker.exportData(format);
    } catch (error) {
      console.error('Cost export error:', error);
      throw new Error(`Failed to export cost data: ${error instanceof Error ? error.message : String(error)}`);
    }
  });

  registerHandler('cost-get-models', async () => {
    try {
      const { CostTracker } = await import('./services/cost-tracker.js');
      const costTracker = new CostTracker();
      return await costTracker.getModels();
    } catch (error) {
      console.error('Cost get models error:', error);
      throw new Error(`Failed to get cost models: ${error instanceof Error ? error.message : String(error)}`);
    }
  });

  registerHandler('settings-get', async (_, key) => {
    try {
      return null;
    } catch (error) {
      logger.error('Settings get error:', error instanceof Error ? error : new Error(String(error)));
      throw new Error(`Failed to get setting: ${error instanceof Error ? error.message : String(error)}`);
    }
  });

  registerHandler('settings-set', async (_, key, value) => {
    try {
      return { success: true };
    } catch (error) {
      logger.error('Settings set error:', error instanceof Error ? error : new Error(String(error)));
      throw new Error(`Failed to set setting: ${error instanceof Error ? error.message : String(error)}`);
    }
  });

  registerHandler('settings-get-all', async () => {
    try {
      return {};
    } catch (error) {
      logger.error('Settings get all error:', error instanceof Error ? error : new Error(String(error)));
      throw new Error(`Failed to get all settings: ${error instanceof Error ? error.message : String(error)}`);
    }
  });

  registerHandler('settings-reset', async (_, key) => {
    try {
      return { success: true };
    } catch (error) {
      logger.error('Settings reset error:', error instanceof Error ? error : new Error(String(error)));
      throw new Error(`Failed to reset setting: ${error instanceof Error ? error.message : String(error)}`);
    }
  });

  registerHandler('show-error-dialog', async (_, title, message) => {
    await dialog.showErrorBox(title, message);
    return { success: true };
  });

  registerHandler('show-info-dialog', async (_, title, message) => {
    await dialog.showMessageBox({
      type: 'info',
      title,
      message
    });
    return { success: true };
  });

  registerHandler('show-save-dialog', async (_, options) => {
    const result = await dialog.showSaveDialog(options);
    return result;
  });

  registerHandler('show-open-dialog', async (_, options) => {
    const result = await dialog.showOpenDialog(options);
    return result;
  });

  registerHandler('show-confirmation-dialog', async (_, options) => {
    const result = await dialog.showMessageBox({
      type: 'question',
      buttons: ['Cancel', 'Allow'],
      defaultId: 0,
      title: options.title,
      message: options.message,
      detail: options.detail,
    });
    return result.response === 1;
  });

  registerHandler('agent-execute-task', async (_, prompt: string) => {
    try {
      const { AgentService } = await import('./services/agent-service.js');
      const agentService = new AgentService();
      return await agentService.executeTask(prompt);
    } catch (error) {
      logger.error('Agent execution error', error);
      throw new Error(`Agent execution failed: ${error.message}`);
    }
  });

  registerHandler('agent-generate-idea', async () => {
    try {
      const { AgentService } = await import('./services/agent-service.js');
      const agentService = new AgentService();
      return await agentService.generateProjectIdea();
    } catch (error) {
      logger.error('Agent idea generation error', error);
      throw new Error(`Agent idea generation failed: ${error.message}`);
    }
  });

  registerHandler('agent-create-project', async (_, projectType: string, specifications: any) => {
    try {
      const { AgentService } = await import('./services/agent-service.js');
      const agentService = new AgentService();
      return await agentService.createMultiStepProject(projectType, specifications);
    } catch (error) {
      logger.error('Agent project creation error', error);
      throw new Error(`Agent project creation failed: ${error.message}`);
    }
  });

  registerHandler('agent-batch-process', async (_, directory: string, operations: any[]) => {
    try {
      const { AgentService } = await import('./services/agent-service.js');
      const agentService = new AgentService();
      return await agentService.batchProcessFiles(directory, operations);
    } catch (error) {
      logger.error('Agent batch processing error', error);
      throw new Error(`Agent batch processing failed: ${error.message}`);
    }
  });

  registerHandler('validate-file-name', async (_, fileName: string) => {
    try {
      const { InputValidator } = await import('./utils/validation');
      return InputValidator.validateFileName(fileName);
    } catch (error) {
      logger.error('Error validating file name', 'Validation', error instanceof Error ? error : new Error(String(error)));
      throw error;
    }
  });

  registerHandler('validate-directory-name', async (_, dirName: string) => {
    try {
      const { InputValidator } = await import('./utils/validation');
      return InputValidator.validateDirectoryName(dirName);
    } catch (error) {
      logger.error('Error validating directory name', 'Validation', error instanceof Error ? error : new Error(String(error)));
      throw error;
    }
  });

  registerHandler('validate-chat-input', async (_, input: string) => {
    try {
      const { InputValidator } = await import('./utils/validation');
      return InputValidator.validateChatInput(input);
    } catch (error) {
      logger.error('Error validating chat input', 'Validation', error instanceof Error ? error : new Error(String(error)));
      throw error;
    }
  });

  registerHandler('validate-automation-rule', async (_, rule: any) => {
    try {
      const { InputValidator } = await import('./utils/validation');
      return InputValidator.validateAutomationRule(rule);
    } catch (error) {
      logger.error('Error validating automation rule', 'Validation', error instanceof Error ? error : new Error(String(error)));
      throw error;
    }
  });

  registerHandler('sanitize-input', async (_, input: string) => {
    try {
      const { InputValidator } = await import('./utils/validation');
      return InputValidator.sanitizeInput(input);
    } catch (error) {
      logger.error('Error sanitizing input', 'Validation', error instanceof Error ? error : new Error(String(error)));
      throw error;
    }
  });
}

let isInitialized = false;
let initializationPromise: Promise<void> | null = null;

async function initializeApp() {
  if (isInitialized) return;
  if (initializationPromise) return initializationPromise;

  initializationPromise = (async () => {
    try {
      logger.info('Starting application initialization', 'App');
      
      await apiKeyManager.initialize();
      
      const mainWindow = createWindow();
      
      initializeOllama().catch(error => {
        logger.error('Ollama initialization failed', 'App', error);
      });
      
      isInitialized = true;
      logger.info('Application initialized successfully', 'App');
    } catch (error) {
      logger.error('Application initialization failed', 'App', error);
      throw error;
    } finally {
      initializationPromise = null;
    }
  })();

  return initializationPromise;
}

app.whenReady().then(() => {
  registerIpcHandlers();
  initializeApp();

  session.defaultSession.webRequest.onHeadersReceived((details, callback) => {
    callback({
      responseHeaders: {
        ...details.responseHeaders,
        'Content-Security-Policy': [ "default-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com" ]
      }
    });
  });
});

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) {
    initializeApp().catch(error => {
      logger.error('Failed to create window on activate', 'App', error);
    });
  }
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('web-contents-created', (_, contents) => {
  contents.setWindowOpenHandler(() => ({ action: 'deny' }));
});

app.on('web-contents-created', (_, contents) => {
  contents.on('will-navigate', (event, navigationUrl) => {
    const parsedUrl = new URL(navigationUrl);
    
    if (isDev) {
      if (parsedUrl.hostname === 'localhost') {
        return;
      }
    }
    
    event.preventDefault();
  });
});

async function initializeOllama() {
  try {
    logger.info('Checking Ollama installation...', 'Ollama');
    await ollamaManager.initialize();
    await ollamaManager.updateStatus();
    
    const status = ollamaManager.getStatus();
    if (status.isInstalled) {
      logger.info('Ollama is installed', 'Ollama');
      
      ollamaManager.on('started', () => {
        logger.info('Ollama service started', 'Ollama');
      });
      
      ollamaManager.on('modelLoaded', (modelName) => {
        logger.info(`Model loaded: ${modelName}`, 'Ollama');
      });
      
      ollamaManager.on('error', (error) => {
        logger.error('Ollama error', 'Ollama', error);
      });
      
      if (!status.isRunning) {
        const started = await ollamaManager.startOllamaService();
        if (started) {
          logger.info('Ollama service is ready', 'Ollama');
        } else {
          logger.warn('Could not start Ollama service', 'Ollama');
        }
      } else {
        logger.info('Ollama service is already running', 'Ollama');
      }
    } else {
      logger.error('Ollama is not installed. Please install Ollama first.', 'Ollama');
    }
  } catch (error) {
    logger.error('Error initializing Ollama', 'Ollama', error);
  }
}
