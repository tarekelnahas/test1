import React, { useState, useEffect } from 'react';
import { Folder, File, ArrowUp, Home } from 'lucide-react';

interface FileItem {
  name: string;
  path: string;
  type: 'file' | 'directory';
}

export function FileManager() {
  const [files, setFiles] = useState<FileItem[]>([]);
  const [currentPath, setCurrentPath] = useState<string>('');
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    loadDirectory(currentPath);
  }, [currentPath]);

  const loadDirectory = async (path: string) => {
    setIsLoading(true);
    try {
      const items = await window.electronAPI.file.readDirectory(path);
      setFiles(items);
    } catch (error) {
      console.error('Failed to load directory:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const handleDirectoryChange = (newPath: string) => {
    setCurrentPath(newPath);
  };

  const handleDirectoryUp = () => {
    const parentPath = currentPath.split('/').slice(0, -1).join('/');
    setCurrentPath(parentPath);
  };

  return (
    <div className="h-full flex flex-col bg-white border rounded-lg">
      <div className="p-4 border-b flex items-center gap-2">
        <button onClick={handleDirectoryUp} className="p-2 hover:bg-gray-100 rounded">
          <ArrowUp className="w-5 h-5" />
        </button>
        <button onClick={() => handleDirectoryChange('')} className="p-2 hover:bg-gray-100 rounded">
          <Home className="w-5 h-5" />
        </button>
        <span className="text-gray-600 truncate">{currentPath || '/'}</span>
      </div>

      <div className="flex-1 overflow-y-auto p-4">
        {isLoading ? (
          <div className="flex items-center justify-center h-full">
            <div className="animate-spin">
              <Folder className="w-12 h-12 text-gray-400" />
            </div>
          </div>
        ) : (
          <ul className="space-y-2">
            {files.map((file) => (
              <li
                key={file.path}
                onClick={() => file.type === 'directory' && handleDirectoryChange(file.path)}
                className="flex items-center gap-3 p-2 rounded-lg hover:bg-gray-100 cursor-pointer"
              >
                {file.type === 'directory' ? (
                  <Folder className="w-6 h-6 text-blue-500" />
                ) : (
                  <File className="w-6 h-6 text-gray-500" />
                )}
                <span className="text-gray-800">{file.name}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}