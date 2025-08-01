// services/agent-tools.ts
import { promises as fs } from 'fs';
import { exec } from 'child_process';
import axios from 'axios';
import { promisify } from 'util';
import path from 'path';
import os from 'os';

const execAsync = promisify(exec);

export const agentTools = {
  async readFile(filePath: string): Promise<string> {
    try {
      const content = await fs.readFile(filePath, 'utf-8');
      return content;
    } catch (error) {
      throw new Error(`Failed to read file ${filePath}: ${error.message}`);
    }
  },

  async writeFile(filePath: string, content: string): Promise<void> {
    try {
      await fs.mkdir(path.dirname(filePath), { recursive: true });
      await fs.writeFile(filePath, content, 'utf-8');
    } catch (error) {
      throw new Error(`Failed to write file ${filePath}: ${error.message}`);
    }
  },

  async listFiles(dirPath: string): Promise<string[]> {
    try {
      const files = await fs.readdir(dirPath, { withFileTypes: true });
      return files.map(file => file.isDirectory() ? `${file.name}/` : file.name);
    } catch (error) {
      throw new Error(`Failed to list files in ${dirPath}: ${error.message}`);
    }
  },

  async listFilesDetailed(dirPath: string): Promise<Array<{name: string, type: string, size: number, modified: Date}>> {
    try {
      const files = await fs.readdir(dirPath, { withFileTypes: true });
      const detailedFiles = await Promise.all(
        files.map(async (file) => {
          const fullPath = path.join(dirPath, file.name);
          const stats = await fs.stat(fullPath);
          return {
            name: file.name,
            type: file.isDirectory() ? 'directory' : 'file',
            size: stats.size,
            modified: stats.mtime
          };
        })
      );
      return detailedFiles;
    } catch (error) {
      throw new Error(`Failed to get detailed file list for ${dirPath}: ${error.message}`);
    }
  },

  async createDirectory(dirPath: string): Promise<void> {
    try {
      await fs.mkdir(dirPath, { recursive: true });
    } catch (error) {
      throw new Error(`Failed to create directory ${dirPath}: ${error.message}`);
    }
  },

  async deleteFile(filePath: string): Promise<void> {
    try {
      await fs.unlink(filePath);
    } catch (error) {
      throw new Error(`Failed to delete file ${filePath}: ${error.message}`);
    }
  },

  async deleteDirectory(dirPath: string): Promise<void> {
    try {
      await fs.rmdir(dirPath, { recursive: true });
    } catch (error) {
      throw new Error(`Failed to delete directory ${dirPath}: ${error.message}`);
    }
  },

  async renameFile(oldPath: string, newPath: string): Promise<void> {
    try {
      await fs.rename(oldPath, newPath);
    } catch (error) {
      throw new Error(`Failed to rename file from ${oldPath} to ${newPath}: ${error.message}`);
    }
  },

  async moveFile(oldPath: string, newPath: string): Promise<void> {
    try {
      await fs.rename(oldPath, newPath);
    } catch (error) {
      throw new Error(`Failed to move file from ${oldPath} to ${newPath}: ${error.message}`);
    }
  },

  async copyFile(sourcePath: string, destPath: string): Promise<void> {
    try {
      await fs.mkdir(path.dirname(destPath), { recursive: true });
      await fs.copyFile(sourcePath, destPath);
    } catch (error) {
      throw new Error(`Failed to copy file from ${sourcePath} to ${destPath}: ${error.message}`);
    }
  },

  async fileExists(filePath: string): Promise<boolean> {
    try {
      await fs.access(filePath);
      return true;
    } catch {
      return false;
    }
  },

  async getFileInfo(filePath: string): Promise<{size: number, modified: Date, isDirectory: boolean, isFile: boolean}> {
    try {
      const stats = await fs.stat(filePath);
      return {
        size: stats.size,
        modified: stats.mtime,
        isDirectory: stats.isDirectory(),
        isFile: stats.isFile()
      };
    } catch (error) {
      throw new Error(`Failed to get file info for ${filePath}: ${error.message}`);
    }
  },

  async searchFiles(dirPath: string, pattern: string): Promise<string[]> {
    try {
      const files = await fs.readdir(dirPath, { withFileTypes: true, recursive: true });
      const matchingFiles = [];
      
      for (const file of files) {
        if (file.name.includes(pattern)) {
          matchingFiles.push(path.join(file.path, file.name));
        }
      }
      
      return matchingFiles;
    } catch (error) {
      throw new Error(`Failed to search files in ${dirPath}: ${error.message}`);
    }
  },

  async runShellCommand(command: string, timeout: number = 30000): Promise<{ stdout: string; stderr: string; exitCode: number }> {
    try {
      const { stdout, stderr } = await execAsync(command, { timeout });
      return { stdout, stderr, exitCode: 0 };
    } catch (error: any) {
      return {
        stdout: error.stdout || '',
        stderr: error.stderr || error.message,
        exitCode: error.code || 1
      };
    }
  },

  // ✅ أداة جديدة للبحث في الإنترنت (بتستخدم Python Backend)
  async searchOnline(query: string): Promise<any> {
    try {
      console.log(`🔍 Searching online for: ${query}`);
      
      // ده هيبعت طلب للـ Python Backend
      const result = await window.electronAPI.executePythonTask({
        action: 'search_online',
        query: query
      });
      
      return result;
    } catch (error) {
      console.error('Error in searchOnline:', error);
      return {
        results: [],
        query: query,
        error: error.message
      };
    }
  },

  // ✅ أداة جديدة لتنفيذ مهام Python
  async executePythonTask(task: any): Promise<any> {
    try {
      console.log(`🐍 Executing Python task:`, task);
      
      const result = await window.electronAPI.executePythonTask(task);
      
      return result;
    } catch (error) {
      console.error('Error in executePythonTask:', error);
      throw new Error(`Python task failed: ${error.message}`);
    }
  },

  // ✅ تحسين أداة البحث (نستخدم طريقة أحسن)
  async webSearch(query: string): Promise<any> {
    console.log(`🌐 Web search for: ${query}`);
    
    try {
      // نستخدم DuckDuckGo API (بدون CAPTCHA)
      const apiUrl = `https://api.duckduckgo.com/?q=${encodeURIComponent(query)}&format=json&no_html=1&skip_disambig=1`;
      
      const response = await axios.get(apiUrl, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
        },
        timeout: 10000
      });
      
      const data = response.data;
      
      // نستخرج النتائج
      const results = [];
      
      // إضافة Abstract (إذا موجود)
      if (data.AbstractText) {
        results.push({
          title: data.Heading || 'Abstract',
          snippet: data.AbstractText,
          url: data.AbstractURL || '#',
          source: 'DuckDuckGo'
        });
      }
      
      // إضافة RelatedTopics (إذا موجودة)
      if (data.RelatedTopics && Array.isArray(data.RelatedTopics)) {
        for (const topic of data.RelatedTopics.slice(0, 5)) {
          if (topic.Text && topic.FirstURL) {
            results.push({
              title: topic.Text.split(' - ')[0] || 'Related Topic',
              snippet: topic.Text,
              url: topic.FirstURL,
              source: 'DuckDuckGo'
            });
          }
        }
      }
      
      return {
        results: results.slice(0, 5),
        query: query,
        source: 'DuckDuckGo API'
      };
      
    } catch (error) {
      console.error('DuckDuckGo API failed:', error);
      
      // لو DuckDuckGo فشل، نستخدم طريقة تانية
      return {
        results: [
          { 
            title: `Search results for "${query}"`, 
            snippet: 'Click to search on Google or other search engines',
            url: `https://www.google.com/search?q=${encodeURIComponent(query)}`, 
            source: 'Fallback' 
          }
        ],
        query: query,
        source: 'Fallback',
        error: error.message
      };
    }
  },

  async fetchWebsite(url: string): Promise<{ html: string; title: string; text: string }> {
    try {
      const response = await axios.get(url, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
        },
        timeout: 10000
      });
      
      // Simple HTML parsing to extract title and text
      const titleMatch = response.data.match(/<title[^>]*>([^<]+)<\/title>/i);
      const title = titleMatch ? titleMatch[1].trim() : 'No title';
      
      // Remove scripts and styles, extract text
      let text = response.data
        .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
        .replace(/<style\b[^<]*(?:(?!<\/style>)<[^<]*)*<\/style>/gi, '')
        .replace(/<[^>]*>/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
      
      // Limit text length
      if (text.length > 5000) {
        text = text.substring(0, 5000) + '...';
      }
      
      return { html: response.data, title, text };
    } catch (error) {
      throw new Error(`Failed to fetch website ${url}: ${error.message}`);
    }
  },

  async downloadFile(url: string, filePath: string): Promise<void> {
    try {
      const response = await axios.get(url, { responseType: 'stream' });
      const writer = fs.createWriteStream(filePath);
      
      response.data.pipe(writer);
      
      return new Promise((resolve, reject) => {
        writer.on('finish', resolve);
        writer.on('error', reject);
      });
    } catch (error) {
      throw new Error(`Failed to download file from ${url} to ${filePath}: ${error.message}`);
    }
  },

  async getSystemInfo(): Promise<any> {
    return {
      platform: os.platform(),
      arch: os.arch(),
      hostname: os.hostname(),
      homeDir: os.homedir(),
      tmpDir: os.tmpdir(),
      cpus: os.cpus().length,
      totalMemory: os.totalmem(),
      freeMemory: os.freemem(),
      uptime: os.uptime()
    };
  },

  async getEnvironmentVariables(): Promise<Record<string, string>> {
    return process.env;
  },

  async setEnvironmentVariable(key: string, value: string): Promise<void> {
    process.env[key] = value;
  },

  async createProjectStructure(basePath: string, structure: any): Promise<void> {
    async function createStructure(currentPath: string, currentStructure: any) {
      for (const [name, content] of Object.entries(currentStructure)) {
        const fullPath = path.join(currentPath, name);
        
        if (typeof content === 'string') {
          // It's a file
          await fs.mkdir(path.dirname(fullPath), { recursive: true });
          await fs.writeFile(fullPath, content, 'utf-8');
        } else if (typeof content === 'object' && content !== null) {
          // It's a directory
          await fs.mkdir(fullPath, { recursive: true });
          await createStructure(fullPath, content);
        }
      }
    }
    
    await createStructure(basePath, structure);
  },

  async zipDirectory(dirPath: string, zipPath: string): Promise<void> {
    try {
      await this.runShellCommand(`powershell Compress-Archive -Path "${dirPath}\\*" -DestinationPath "${zipPath}"`);
    } catch (error) {
      throw new Error(`Failed to zip directory ${dirPath}: ${error.message}`);
    }
  },

  async unzipFile(zipPath: string, extractPath: string): Promise<void> {
    try {
      await fs.mkdir(extractPath, { recursive: true });
      await this.runShellCommand(`powershell Expand-Archive -Path "${zipPath}" -DestinationPath "${extractPath}"`);
    } catch (error) {
      throw new Error(`Failed to unzip file ${zipPath}: ${error.message}`);
    }
  }
};

export type ToolName = keyof typeof agentTools;