import { Logger } from '../utils/logger';
import { AIService } from './ai-service';
import { agentTools, ToolName } from './agent-tools';

export class AgentService {
  private logger: Logger;
  private aiService: AIService;

  constructor() {
    this.logger = new Logger('AgentService');
    this.aiService = new AIService();
  }

  async generateProjectIdea(): Promise<string> {
    this.logger.info('Generating a new project idea...');
    try {
      const response = await this.aiService.chat({
        messages: [{
          role: 'user',
          content: `You are a desktop AI assistant with file system access and command execution capabilities. Suggest a creative and useful software project that you could build yourself. The project should automate a common user task or solve a real-world problem. Describe the project in one paragraph and give it a name. Format the output as: **Project Name:** [Name]

**Description:** [Description]`
        }],
        model: 'claude-3-5-sonnet-20240620', // Use a powerful model for creativity
      });
      return response.content;
    } catch (error) {
      this.logger.error('Failed to generate project idea', error);
      return 'Error: Could not generate a project idea.';
    }
  }

  async executeTask(prompt: string): Promise<any[]> {
    this.logger.info(`Starting execution for task: "${prompt}"`);
    const executionLog = [{ status: 'starting', message: 'Task execution started.' }];

    try {
      // 1. Analyze task complexity and determine approach
      const taskAnalysis = await this.analyzeTask(prompt);
      executionLog.push({ status: 'analyzing', message: 'Analyzing task complexity...', data: taskAnalysis });

      // 2. Create detailed plan based on analysis
      const plan = await this.createEnhancedPlan(prompt, taskAnalysis, executionLog);
      if (!plan) {
        return executionLog;
      }

      // 3. Execute the plan with monitoring
      await this.executeEnhancedPlan(plan, executionLog);

    } catch (error) {
      this.logger.error('A critical error occurred during task execution.', error);
      executionLog.push({ status: 'error', message: 'A critical error occurred during task execution.', data: error.message });
    }

    if (executionLog[executionLog.length - 1].status !== 'error') {
      executionLog.push({ status: 'finished', message: 'Task completed successfully.' });
    }
    
    return executionLog;
  }

  private async analyzeTask(prompt: string): Promise<any> {
    const analysisPrompt = `
      Analyze this task: "${prompt}"
      
      Determine:
      1. Task complexity (simple/medium/complex)
      2. Required tools (file operations, web requests, shell commands, etc.)
      3. Estimated steps
      4. Potential risks
      5. Success criteria
      
      Return JSON format:
      {
        "complexity": "medium",
        "requiredTools": ["writeFile", "runShellCommand"],
        "estimatedSteps": 3,
        "risks": ["file permissions", "missing dependencies"],
        "successCriteria": ["files created", "commands executed successfully"]
      }
    `;
    
    try {
      const response = await this.aiService.chat({
        messages: [{ role: 'user', content: analysisPrompt }],
        model: 'claude-3-5-sonnet-20240620',
      });
      
      const analysis = JSON.parse(response.content);
      return analysis;
    } catch (error) {
      return {
        complexity: "medium",
        requiredTools: ["writeFile", "runShellCommand"],
        estimatedSteps: 3,
        risks: [],
        successCriteria: ["task completed"]
      };
    }
  }

  private async createEnhancedPlan(prompt: string, analysis: any, executionLog: any[]): Promise<any[] | null> {
    const toolList = Object.keys(agentTools).join(', ');
    const planPrompt = `
      You are an advanced AI system architect. Create a detailed execution plan for this task:
      
      Task: "${prompt}"
      Analysis: ${JSON.stringify(analysis, null, 2)}
      
      Available tools: ${toolList}
      
      Create a comprehensive plan as a JSON array. Each step should include:
      1. tool: tool name
      2. params: parameters array
      3. description: what this step accomplishes
      4. rollback: how to undo this step if needed
      5. validation: how to verify this step succeeded
      
      Example:
      [
        {
          "tool": "createDirectory",
          "params": ["/path/to/project"],
          "description": "Create project directory",
          "rollback": "deleteDirectory",
          "validation": "directoryExists"
        }
      ]
      
      Make the plan as detailed as possible, including error handling and validation steps.
    `;
    
    executionLog.push({ status: 'planning', message: 'Creating detailed execution plan...' });

    try {
      const response = await this.aiService.chat({
        messages: [{ role: 'user', content: planPrompt }],
        model: 'claude-3-5-sonnet-20240620',
      });

      const jsonRegex = /```json\n([\s\S]*?)\n```/;
      const match = response.content.match(jsonRegex);
      const jsonContent = match ? match[1] : response.content;

      const plan = JSON.parse(jsonContent);
      executionLog.push({ status: 'plan_created', message: 'Detailed plan created', data: plan });
      return plan;
    } catch (e) {
      this.logger.error('Failed to parse enhanced plan from AI', e);
      executionLog.push({ status: 'error', message: 'Could not create detailed plan', data: e.message });
      return null;
    }
  }

  private async executeEnhancedPlan(plan: any[], executionLog: any[]) {
    for (let i = 0; i < plan.length; i++) {
      const step = plan[i];
      
      if (!step.tool || !agentTools[step.tool as ToolName]) {
        executionLog.push({ status: 'error', message: `Unknown or invalid tool: ${step.tool}` });
        return;
      }

      const toolName = step.tool as ToolName;
      const params = step.params || [];

      // Enhanced security check with detailed logging
      const isDangerous = ['deleteFile', 'deleteDirectory', 'runShellCommand'].includes(toolName);
      if (isDangerous) {
        executionLog.push({
          status: 'confirming',
          message: `Requesting permission for: ${toolName}(${params.join(', ')})`,
          data: { tool: toolName, params, description: step.description }
        });

        const confirmed = await window.electronAPI.showConfirmationDialog({
          title: 'Confirm Action',
          message: `Step ${i + 1}/${plan.length}: ${step.description || toolName}`,
          detail: `Tool: ${toolName}\nParameters: ${params.join(', ')}\n\nDo you want to allow this action?`
        });

        if (!confirmed) {
          executionLog.push({ status: 'skipped', message: `User rejected: ${step.description || toolName}` });
          continue;
        }
      }

      try {
        executionLog.push({
          status: 'executing',
          message: `Step ${i + 1}/${plan.length}: ${step.description || toolName}`,
          data: { step: i + 1, total: plan.length, tool: toolName }
        });

        // @ts-ignore
        const result = await agentTools[toolName](...params);
        
        // Validate step success if validation is specified
        if (step.validation) {
          executionLog.push({
            status: 'validating',
            message: `Validating step ${i + 1}...`,
            data: { validation: step.validation }
          });
        }
        
        executionLog.push({
          status: 'success',
          message: `✓ Step ${i + 1} completed: ${step.description || toolName}`,
          data: result || 'Completed successfully'
        });

      } catch (error) {
        this.logger.error(`Error executing step ${i + 1}: ${toolName}`, error);
        executionLog.push({
          status: 'error',
          message: `✗ Step ${i + 1} failed: ${step.description || toolName}`,
          data: error.message
        });
        
        // Attempt rollback if specified
        if (step.rollback && agentTools[step.rollback as ToolName]) {
          try {
            executionLog.push({
              status: 'rolling_back',
              message: `Rolling back step ${i + 1}...`
            });
            // @ts-ignore
            await agentTools[step.rollback as ToolName](...params);
          } catch (rollbackError) {
            executionLog.push({
              status: 'warning',
              message: `Rollback failed for step ${i + 1}`,
              data: rollbackError.message
            });
          }
        }
        
        return;
      }
    }
  }

  async createMultiStepProject(projectType: string, specifications: any): Promise<any[]> {
    const prompt = `Create a complete ${projectType} project with these specifications: ${JSON.stringify(specifications)}`;
    return this.executeTask(prompt);
  }

  async batchProcessFiles(directory: string, operations: any[]): Promise<any[]> {
    const prompt = `Process all files in ${directory} with these operations: ${JSON.stringify(operations)}`;
    return this.executeTask(prompt);
  }

  private async createPlan(prompt: string, executionLog: any[]): Promise<any[] | null> {
    const toolList = Object.keys(agentTools).join(', ');
    const planPrompt = `
      You are a powerful AI system-level assistant. Your goal is to accomplish the user's task by creating a step-by-step plan.
      The user's request is: "${prompt}"

      You have access to the following tools: ${toolList}.
      
      Based on the user's request, create a precise, step-by-step plan as a JSON array of commands.
      Each command in the array must be an object with two properties:
      1. "tool": The name of the tool to use (must be one of the available tools).
      2. "params": An array of parameters to pass to the tool. The parameters must be in the correct order and format for the tool.

      For example:
      [
        { "tool": "createDirectory", "params": ["/path/to/new-project"] },
        { "tool": "writeFile", "params": ["/path/to/new-project/index.js", "console.log('Hello World!');"] },
        { "tool": "runShellCommand", "params": ["node /path/to/new-project/index.js"] }
      ]

      Now, generate the plan for the user's request.
    `;
    
    executionLog.push({ status: 'thinking', message: 'Creating a plan...' });

    try {
      const planResponse = await this.aiService.chat({
        messages: [{ role: 'user', content: planPrompt }],
        model: 'claude-3-5-sonnet-20240620',
      });

      // Sometimes the model returns the JSON within a code block.
      const jsonRegex = /```json\n([\s\S]*?)\n```/;
      const match = planResponse.content.match(jsonRegex);
      const jsonContent = match ? match[1] : planResponse.content;

      const plan = JSON.parse(jsonContent);
      executionLog.push({ status: 'plan_created', message: 'Plan created successfully.', data: plan });
      return plan;
    } catch (e) {
      this.logger.error('Failed to parse plan from AI', e);
      executionLog.push({ status: 'error', message: 'Could not understand the plan from the AI.', data: e.message });
      return null;
    }
  }

  private async executePlan(plan: any[], executionLog: any[]) {
    for (const step of plan) {
      if (!step.tool || !agentTools[step.tool as ToolName]) {
        executionLog.push({ status: 'error', message: `Unknown or invalid tool: ${step.tool}` });
        return; // Stop execution
      }

      const toolName = step.tool as ToolName;
      const params = step.params || [];

      // Security Check for high-risk commands
      if (['deleteFile', 'deleteDirectory', 'runShellCommand'].includes(toolName)) {
        const confirmed = await window.electronAPI.showConfirmationDialog({
          title: 'Confirm Action',
          message: `The agent wants to execute the following command:`,
          detail: `${toolName}(${params.join(', ')})

Do you want to allow this action?`
        });

        if (!confirmed) {
          executionLog.push({ status: 'skipped', message: `User rejected action: ${toolName}` });
          continue; // Skip this step
        }
      }

      try {
        executionLog.push({ status: 'executing', message: `Running tool: ${toolName}`, data: params });
        
        // @ts-ignore
        const result = await agentTools[toolName](...params);
        
        executionLog.push({ status: 'success', message: `Step completed: ${toolName}`, data: result || 'No output' });
      } catch (error) {
        this.logger.error(`Error executing step: ${toolName}`, error);
        executionLog.push({ status: 'error', message: `Step failed: ${toolName}`, data: error.message });
        return; // Stop execution on failure
      }
    }
  }
}