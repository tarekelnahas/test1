export interface ValidationResult {
  valid: boolean;
  errors: string[];
}

export class InputValidator {
  static validateFileName(fileName: string): ValidationResult {
    const errors: string[] = [];
    
    if (!fileName || fileName.trim().length === 0) {
      errors.push('File name is required');
      return { valid: false, errors };
    }

    // Check for dangerous characters
    const dangerousChars = /[<>:\"/\\|?*]/g;
    if (dangerousChars.test(fileName)) {
      errors.push('File name contains invalid characters: < > : " / \\ | ? *');
    }

    // Check for reserved names
    const reservedNames = ['CON', 'PRN', 'AUX', 'NUL', 'COM1', 'COM2', 'COM3', 'COM4', 'COM5', 'COM6', 'COM7', 'COM8', 'COM9', 'LPT1', 'LPT2', 'LPT3', 'LPT4', 'LPT5', 'LPT6', 'LPT7', 'LPT8', 'LPT9'];
    const nameWithoutExt = fileName.split('.')[0].toUpperCase();
    if (reservedNames.includes(nameWithoutExt)) {
      errors.push('File name is reserved by the system');
    }

    // Check length
    if (fileName.length > 255) {
      errors.push('File name is too long (max 255 characters)');
    }

    // Check for spaces at start/end
    if (fileName !== fileName.trim()) {
      errors.push('File name cannot start or end with spaces');
    }

    return { valid: errors.length === 0, errors };
  }

  static validateDirectoryName(dirName: string): ValidationResult {
    const errors: string[] = [];
    
    if (!dirName || dirName.trim().length === 0) {
      errors.push('Directory name is required');
      return { valid: false, errors };
    }

    // Similar checks as file name
    const dangerousChars = /[<>:\"/\\|?*]/g;
    if (dangerousChars.test(dirName)) {
      errors.push('Directory name contains invalid characters');
    }

    const reservedNames = ['CON', 'PRN', 'AUX', 'NUL', 'COM1', 'COM2', 'COM3', 'COM4', 'COM5', 'COM6', 'COM7', 'COM8', 'COM9', 'LPT1', 'LPT2', 'LPT3', 'LPT4', 'LPT5', 'LPT6', 'LPT7', 'LPT8', 'LPT9'];
    if (reservedNames.includes(dirName.toUpperCase())) {
      errors.push('Directory name is reserved by the system');
    }

    if (dirName.length > 255) {
      errors.push('Directory name is too long (max 255 characters)');
    }

    if (dirName !== dirName.trim()) {
      errors.push('Directory name cannot start or end with spaces');
    }

    return { valid: errors.length === 0, errors };
  }

  static validateChatInput(input: string): ValidationResult {
    const errors: string[] = [];
    
    if (!input || input.trim().length === 0) {
      errors.push('Message is required');
      return { valid: false, errors };
    }

    if (input.length > 10000) {
      errors.push('Message is too long (max 10000 characters)');
    }

    // Check for potential XSS
    const xssPatterns = [
      /<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi,
      /javascript:/gi,
      /on\w+\s*=/gi,
      /<iframe\b[^<]*(?:(?!<\/iframe>)<[^<]*)*<\/iframe>/gi,
      /<object\b[^<]*(?:(?!<\/object>)<[^<]*)*<\/object>/gi,
      /<embed\b[^<]*(?:(?!<\/embed>)<[^<]*)*<\/embed>/gi
    ];

    for (const pattern of xssPatterns) {
      if (pattern.test(input)) {
        errors.push('Message contains potentially dangerous content');
        break;
      }
    }

    return { valid: errors.length === 0, errors };
  }

  static validateAutomationRule(rule: any): ValidationResult {
    const errors: string[] = [];
    
    if (!rule) {
      errors.push('Rule is required');
      return { valid: false, errors };
    }

    if (!rule.name || rule.name.trim().length === 0) {
      errors.push('Rule name is required');
    } else if (rule.name.length > 100) {
      errors.push('Rule name is too long (max 100 characters)');
    }

    if (!rule.pattern || rule.pattern.trim().length === 0) {
      errors.push('Rule pattern is required');
    }

    if (!rule.action || rule.action.trim().length === 0) {
      errors.push('Rule action is required');
    }

    if (rule.conditions && !Array.isArray(rule.conditions)) {
      errors.push('Rule conditions must be an array');
    }

    return { valid: errors.length === 0, errors };
  }

  static validateFileUpload(file: {
    name: string;
    size: number;
    type?: string;
  }, options: {
    maxSizeMB?: number;
    allowedTypes?: string[];
    allowedExtensions?: string[];
  } = {}): ValidationResult {
    const errors: string[] = [];
    const { maxSizeMB = 100, allowedTypes = [], allowedExtensions = [] } = options;

    if (!file) {
      errors.push('File is required');
      return { valid: false, errors };
    }

    // Validate file name
    if (file.name) {
      const nameValidation = this.validateFileName(file.name);
      if (!nameValidation.valid) {
        errors.push(...nameValidation.errors);
      }
    } else {
      errors.push('File name is required');
    }

    // Validate file size
    if (file.size && typeof file.size === 'number') {
      const maxSizeBytes = maxSizeMB * 1024 * 1024;
      if (file.size > maxSizeBytes) {
        errors.push(`File size exceeds ${maxSizeMB}MB limit`);
      }
    }

    // Validate file extension
    if (file.name) {
      const extension = file.name.split('.').pop()?.toLowerCase();
      if (allowedExtensions.length > 0 && extension && !allowedExtensions.includes(extension)) {
        errors.push(`File extension .${extension} is not allowed`);
      }
    }

    // Validate MIME type
    if (file.type && allowedTypes.length > 0 && !allowedTypes.includes(file.type)) {
      errors.push(`File type ${file.type} is not allowed`);
    }

    return { valid: errors.length === 0, errors };
  }

  static sanitizeInput(input: string): string {
    // Remove potentially dangerous characters
    return input
      .replace(/[<>]/g, '')
      .replace(/javascript:/gi, '')
      .replace(/on\w+\s*=/gi, '')
      .trim();
  }

  static sanitizeFileName(fileName: string): string {
    // Remove dangerous characters and normalize
    return fileName
      .replace(/[<>:\"/\\|?*]/g, '_')
      .replace(/\s+/g, '_')
      .replace(/_{2,}/g, '_')
      .trim();
  }
}