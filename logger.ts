import { promises as fs } from 'fs';
import * as path from 'path';
import * as os from 'os';

export type LogLevel = 'debug' | 'info' | 'warn' | 'error';

interface LogEntry {
  timestamp: string;
  level: LogLevel;
  message: string;
  context?: string;
  error?: Error;
  metadata?: Record<string, any>;
}

interface LoggerOptions {
  level?: LogLevel;
  maxFileSize?: number;
  maxFiles?: number;
  enableConsole?: boolean;
}

export class Logger {
  private static instance: Logger;
  private logLevel: LogLevel;
  private logDir: string;
  private currentLogFile: string;
  private maxFileSize: number;
  private maxFiles: number;
  private enableConsole: boolean;
  private initialized = false;

  constructor(
    private context: string = 'App',
    options: LoggerOptions = {}
  ) {
    this.logLevel = options.level || 'info';
    this.maxFileSize = options.maxFileSize || 10 * 1024 * 1024; // 10MB
    this.maxFiles = options.maxFiles || 5;
    this.enableConsole = options.enableConsole !== false;
    this.logDir = path.join(os.homedir(), '.ai-assistant', 'logs');
    this.currentLogFile = path.join(this.logDir, `app-${new Date().toISOString().split('T')[0]}.log`);
    
    this.initialize();
  }

  static getInstance(context: string = 'App', options?: LoggerOptions): Logger {
    if (!Logger.instance) {
      Logger.instance = new Logger(context, options);
    }
    return Logger.instance;
  }

  private async initialize() {
    if (this.initialized) return;

    try {
      await fs.mkdir(this.logDir, { recursive: true });
      this.initialized = true;
    } catch (error) {
      console.error('Failed to initialize logger:', error);
    }
  }

  private shouldLog(level: LogLevel): boolean {
    const levels = { debug: 0, info: 1, warn: 2, error: 3 };
    return levels[level] >= levels[this.logLevel];
  }

  private formatMessage(entry: LogEntry): string {
    const timestamp = new Date(entry.timestamp).toISOString();
    const contextStr = entry.context ? `[${entry.context}]` : '';
    const errorStr = entry.error ? `\n${entry.error.stack || entry.error.message}` : '';
    const metadataStr = entry.metadata ? ` ${JSON.stringify(entry.metadata)}` : '';
    
    return `${timestamp} ${entry.level.toUpperCase()} ${contextStr} ${entry.message}${metadataStr}${errorStr}`;
  }

  private async rotateLogFile() {
    try {
      const stats = await fs.stat(this.currentLogFile);
      if (stats.size > this.maxFileSize) {
        const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
        const newFileName = path.join(this.logDir, `app-${timestamp}.log`);
        await fs.rename(this.currentLogFile, newFileName);
        
        // Clean up old files
        await this.cleanupOldLogs();
      }
    } catch (error) {
      // File doesn't exist or other error, ignore
    }
  }

  private async cleanupOldLogs() {
    try {
      const files = await fs.readdir(this.logDir);
      const logFiles = files
        .filter(f => f.startsWith('app-') && f.endsWith('.log'))
        .map(f => ({
          name: f,
          path: path.join(this.logDir, f),
          mtime: 0
        }));

      // Get file modification times
      for (const file of logFiles) {
        try {
          const stats = await fs.stat(file.path);
          file.mtime = stats.mtime.getTime();
        } catch (error) {
          file.mtime = 0;
        }
      }

      // Sort by modification time (oldest first)
      logFiles.sort((a, b) => a.mtime - b.mtime);

      // Remove oldest files if we have too many
      if (logFiles.length > this.maxFiles) {
        const filesToRemove = logFiles.slice(0, logFiles.length - this.maxFiles);
        for (const file of filesToRemove) {
          try {
            await fs.unlink(file.path);
          } catch (error) {
            // Ignore errors when deleting old logs
          }
        }
      }
    } catch (error) {
      // Ignore cleanup errors
    }
  }

  private async writeToFile(entry: LogEntry) {
    if (!this.initialized) return;

    try {
      await this.rotateLogFile();
      
      const logLine = this.formatMessage(entry) + '\n';
      await fs.appendFile(this.currentLogFile, logLine);
    } catch (error) {
      console.error('Failed to write to log file:', error);
    }
  }

  private writeToConsole(entry: LogEntry) {
    if (!this.enableConsole) return;

    const logLine = this.formatMessage(entry);
    
    switch (entry.level) {
      case 'debug':
        console.debug(logLine);
        break;
      case 'info':
        console.info(logLine);
        break;
      case 'warn':
        console.warn(logLine);
        break;
      case 'error':
        console.error(logLine);
        break;
    }
  }

  async log(level: LogLevel, message: string, error?: Error, metadata?: Record<string, any>) {
    if (!this.shouldLog(level)) return;

    const entry: LogEntry = {
      timestamp: new Date().toISOString(),
      level,
      message,
      context: this.context,
      error,
      metadata
    };

    this.writeToConsole(entry);
    await this.writeToFile(entry);
  }

  debug(message: string, metadata?: Record<string, any>) {
    return this.log('debug', message, undefined, metadata);
  }

  info(message: string, metadata?: Record<string, any>) {
    return this.log('info', message, undefined, metadata);
  }

  warn(message: string, error?: Error, metadata?: Record<string, any>) {
    return this.log('warn', message, error, metadata);
  }

  error(message: string, error?: Error, metadata?: Record<string, any>) {
    return this.log('error', message, error, metadata);
  }

  async getRecentLogs(level?: LogLevel, limit: number = 100): Promise<LogEntry[]> {
    if (!this.initialized) return [];

    try {
      const content = await fs.readFile(this.currentLogFile, 'utf-8');
      const lines = content.split('\n').filter(l => l.trim());
      
      const logs: LogEntry[] = [];
      for (const line of lines.reverse().slice(0, limit)) {
        try {
          // Simple parsing - in real implementation, use structured logging
          const match = line.match(/^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z) (\w+) (?:\[([^\]]+)\])? (.+)$/);
          if (match) {
            const [, timestamp, logLevel, context, message] = match;
            if (!level || logLevel.toLowerCase() === level) {
              logs.push({
                timestamp,
                level: logLevel.toLowerCase() as LogLevel,
                message,
                context
              });
            }
          }
        } catch (error) {
          // Ignore parsing errors
        }
      }
      
      return logs.reverse();
    } catch (error) {
      return [];
    }
  }
}