'use client';

import { useState, useEffect, useCallback } from 'react';
import { RefreshCw, FileText, Loader2, CheckCircle, AlertCircle, Play, Eye, Folder, ArrowLeft, Home } from 'lucide-react';

interface DriveFile {
  id: string;
  name: string;
  mimeType: string;
  createdTime: string;
  webViewLink?: string;
}

interface FolderPath {
  id: string;
  name: string;
}

interface ProcessResult {
  fileId: string;
  fileName: string;
  success: boolean;
  error?: string;
  extractedData?: Record<string, string>;
}

type Status = 'idle' | 'loading' | 'processing' | 'success' | 'error';

const ROOT_FOLDER_ID = process.env.NEXT_PUBLIC_RECEIVING_DRIVE_FOLDER_ID || '';

export function DriveReceiving() {
  const [files, setFiles] = useState<DriveFile[]>([]);
  const [folders, setFolders] = useState<DriveFile[]>([]);
  const [currentFolderId, setCurrentFolderId] = useState<string>('');
  const [folderPath, setFolderPath] = useState<FolderPath[]>([]);
  const [status, setStatus] = useState<Status>('idle');
  const [error, setError] = useState<string | null>(null);
  const [processing, setProcessing] = useState<Set<string>>(new Set());
  const [results, setResults] = useState<ProcessResult[]>([]);
  const [selectedFiles, setSelectedFiles] = useState<Set<string>>(new Set());

  const fetchFiles = useCallback(async (folderId?: string) => {
    setStatus('loading');
    setError(null);
    setSelectedFiles(new Set());

    try {
      const targetFolderId = folderId || currentFolderId || '';
      const url = `/api/drive/receiving-files${targetFolderId ? `?folderId=${targetFolderId}` : ''}`;

      const response = await fetch(url);
      const data = await response.json();

      if (data.success) {
        // Separar pastas e arquivos
        const allItems = data.files || [];
        const folderItems = allItems.filter((f: DriveFile) => f.mimeType === 'application/vnd.google-apps.folder');
        const fileItems = allItems.filter((f: DriveFile) => f.mimeType !== 'application/vnd.google-apps.folder');

        setFolders(folderItems);
        setFiles(fileItems);
        setStatus('idle');
      } else {
        setError(data.error || 'Error fetching files');
        setStatus('error');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Connection error');
      setStatus('error');
    }
  }, [currentFolderId]);

  useEffect(() => {
    fetchFiles();
  }, []);

  const navigateToFolder = (folder: DriveFile) => {
    setFolderPath([...folderPath, { id: folder.id, name: folder.name }]);
    setCurrentFolderId(folder.id);
    fetchFiles(folder.id);
  };

  const navigateBack = () => {
    if (folderPath.length === 0) return;

    const newPath = [...folderPath];
    newPath.pop();
    setFolderPath(newPath);

    const parentId = newPath.length > 0 ? newPath[newPath.length - 1].id : '';
    setCurrentFolderId(parentId);
    fetchFiles(parentId);
  };

  const navigateToRoot = () => {
    setFolderPath([]);
    setCurrentFolderId('');
    fetchFiles('');
  };

  const navigateToPathIndex = (index: number) => {
    const newPath = folderPath.slice(0, index + 1);
    setFolderPath(newPath);

    const targetId = newPath[index].id;
    setCurrentFolderId(targetId);
    fetchFiles(targetId);
  };

  const toggleSelect = (fileId: string) => {
    const newSelected = new Set(selectedFiles);
    if (newSelected.has(fileId)) {
      newSelected.delete(fileId);
    } else {
      newSelected.add(fileId);
    }
    setSelectedFiles(newSelected);
  };

  const selectAll = () => {
    if (selectedFiles.size === files.length) {
      setSelectedFiles(new Set());
    } else {
      setSelectedFiles(new Set(files.map(f => f.id)));
    }
  };

  const processFile = async (file: DriveFile): Promise<ProcessResult> => {
    try {
      const response = await fetch('/api/drive/process-receiving', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fileId: file.id, fileName: file.name }),
      });

      const data = await response.json();

      return {
        fileId: file.id,
        fileName: file.name,
        success: data.success,
        error: data.error,
        extractedData: data.extractedData,
      };
    } catch (err) {
      return {
        fileId: file.id,
        fileName: file.name,
        success: false,
        error: err instanceof Error ? err.message : 'Connection error',
      };
    }
  };

  const processSelected = async () => {
    if (selectedFiles.size === 0) return;

    setStatus('processing');
    setResults([]);
    const newProcessing = new Set(selectedFiles);
    setProcessing(newProcessing);

    const filesToProcess = files.filter(f => selectedFiles.has(f.id));
    const newResults: ProcessResult[] = [];

    for (const file of filesToProcess) {
      const result = await processFile(file);
      newResults.push(result);
      setResults([...newResults]);

      newProcessing.delete(file.id);
      setProcessing(new Set(newProcessing));
    }

    setStatus('success');
    setSelectedFiles(new Set());

    // Atualizar lista após processamento
    setTimeout(() => fetchFiles(currentFolderId), 2000);
  };

  const formatDate = (dateString: string) => {
    try {
      return new Date(dateString).toLocaleDateString('en-US', {
        month: '2-digit',
        day: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return dateString;
    }
  };

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-2xl p-6 shadow-sm">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-lg font-semibold text-gray-800">
            Drive Files
          </h3>
          <button
            onClick={() => fetchFiles(currentFolderId)}
            disabled={status === 'loading'}
            className="p-2 text-blue-600 hover:bg-blue-50 rounded-xl active:bg-blue-100 touch-manipulation disabled:opacity-50"
          >
            <RefreshCw className={`w-5 h-5 ${status === 'loading' ? 'animate-spin' : ''}`} />
          </button>
        </div>

        {/* Breadcrumb de navegação */}
        <div className="flex items-center gap-2 mb-4 overflow-x-auto pb-2">
          <button
            onClick={navigateToRoot}
            className={`flex items-center gap-1 px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${
              folderPath.length === 0
                ? 'bg-blue-100 text-blue-700'
                : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
            }`}
          >
            <Home className="w-4 h-4" />
            Receiving
          </button>

          {folderPath.map((folder, index) => (
            <div key={folder.id} className="flex items-center gap-2">
              <span className="text-gray-400">/</span>
              <button
                onClick={() => navigateToPathIndex(index)}
                className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${
                  index === folderPath.length - 1
                    ? 'bg-blue-100 text-blue-700'
                    : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                }`}
              >
                {folder.name}
              </button>
            </div>
          ))}
        </div>

        {/* Back Button */}
        {folderPath.length > 0 && (
          <button
            onClick={navigateBack}
            className="flex items-center gap-2 text-blue-600 mb-4 active:text-blue-800 touch-manipulation"
          >
            <ArrowLeft className="w-4 h-4" />
            Back
          </button>
        )}

        {status === 'loading' && files.length === 0 && folders.length === 0 ? (
          <div className="text-center py-8">
            <Loader2 className="w-8 h-8 text-blue-600 animate-spin mx-auto mb-2" />
            <p className="text-gray-500">Fetching files...</p>
          </div>
        ) : files.length === 0 && folders.length === 0 ? (
          <div className="text-center py-8">
            <FileText className="w-12 h-12 text-gray-300 mx-auto mb-2" />
            <p className="text-gray-500">No files found in this folder</p>
          </div>
        ) : (
          <>
            {/* Folders List */}
            {folders.length > 0 && (
              <div className="mb-4">
                <p className="text-sm text-gray-500 mb-2">Folders ({folders.length})</p>
                <div className="space-y-2">
                  {folders.map((folder) => (
                    <button
                      key={folder.id}
                      onClick={() => navigateToFolder(folder)}
                      className="w-full flex items-center gap-3 p-3 rounded-xl border border-gray-100 bg-gray-50 hover:bg-blue-50 hover:border-blue-200 transition-colors text-left"
                    >
                      <div className="bg-yellow-100 p-2 rounded-lg">
                        <Folder className="w-5 h-5 text-yellow-600" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="font-medium text-gray-800 truncate">
                          {folder.name}
                        </p>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Files List */}
            {files.length > 0 && (
              <>
                <div className="flex items-center justify-between mb-3">
                  <p className="text-sm text-gray-500">Files ({files.length})</p>
                  <button
                    onClick={selectAll}
                    className="text-sm text-blue-600 active:text-blue-800"
                  >
                    {selectedFiles.size === files.length ? 'Deselect all' : 'Select all'}
                  </button>
                </div>

                <div className="space-y-2 max-h-60 overflow-auto">
                  {files.map((file) => (
                    <div
                      key={file.id}
                      className={`flex items-center gap-3 p-3 rounded-xl border transition-colors ${
                        selectedFiles.has(file.id)
                          ? 'border-blue-500 bg-blue-50'
                          : 'border-gray-100 bg-gray-50'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={selectedFiles.has(file.id)}
                        onChange={() => toggleSelect(file.id)}
                        className="w-5 h-5 rounded"
                        disabled={processing.has(file.id)}
                      />
                      <div className="flex-1 min-w-0">
                        <p className="font-medium text-gray-800 truncate">
                          {file.name}
                        </p>
                        <p className="text-xs text-gray-500">
                          {formatDate(file.createdTime)}
                        </p>
                      </div>
                      {processing.has(file.id) && (
                        <Loader2 className="w-5 h-5 text-blue-600 animate-spin" />
                      )}
                      {file.webViewLink && (
                        <a
                          href={file.webViewLink}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="p-2 text-gray-500 hover:text-blue-600"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <Eye className="w-4 h-4" />
                        </a>
                      )}
                    </div>
                  ))}
                </div>
              </>
            )}
          </>
        )}
      </div>

      {/* Process Button */}
      {files.length > 0 && (
        <button
          onClick={processSelected}
          disabled={selectedFiles.size === 0 || status === 'processing'}
          className="w-full py-4 bg-green-600 text-white rounded-2xl font-semibold flex items-center justify-center gap-3 active:bg-green-700 disabled:opacity-50 disabled:cursor-not-allowed touch-manipulation"
        >
          {status === 'processing' ? (
            <>
              <Loader2 className="w-6 h-6 animate-spin" />
              Processing...
            </>
          ) : (
            <>
              <Play className="w-6 h-6" />
              Process {selectedFiles.size > 0 ? `(${selectedFiles.size})` : 'Selected'}
            </>
          )}
        </button>
      )}

      {/* Results */}
      {results.length > 0 && (
        <div className="bg-white rounded-2xl p-6 shadow-sm">
          <h3 className="text-lg font-semibold text-gray-800 mb-4">
            Processing Results
          </h3>
          <div className="space-y-3">
            {results.map((result) => (
              <div
                key={result.fileId}
                className={`flex items-center gap-3 p-3 rounded-xl ${
                  result.success ? 'bg-green-50' : 'bg-red-50'
                }`}
              >
                {result.success ? (
                  <CheckCircle className="w-5 h-5 text-green-600 flex-shrink-0" />
                ) : (
                  <AlertCircle className="w-5 h-5 text-red-600 flex-shrink-0" />
                )}
                <div className="flex-1 min-w-0">
                  <p className="font-medium text-gray-800 truncate">
                    {result.fileName}
                  </p>
                  {result.error && (
                    <p className="text-xs text-red-600">{result.error}</p>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Global Error */}
      {error && status === 'error' && (
        <div className="bg-red-50 border border-red-200 rounded-xl p-4 flex items-start gap-3">
          <AlertCircle className="w-5 h-5 text-red-600 flex-shrink-0 mt-0.5" />
          <div>
            <p className="text-red-800 font-medium">Error fetching files</p>
            <p className="text-red-600 text-sm">{error}</p>
          </div>
        </div>
      )}
    </div>
  );
}
