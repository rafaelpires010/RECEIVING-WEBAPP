'use client';

import { useState, useEffect } from 'react';
import { FolderOpen, RefreshCw, Play, FileText, Clock, CheckCircle, XCircle, Loader2, AlertCircle } from 'lucide-react';
import { formatDistanceToNow } from 'date-fns';
import { ptBR } from 'date-fns/locale';

interface DriveFile {
  id: string;
  name: string;
  mimeType: string;
  createdTime: string;
  webViewLink: string;
}

interface ProcessingResult {
  fileName: string;
  success: boolean;
  error?: string;
  sheetRow?: number;
}

export function DriveMonitor() {
  const [files, setFiles] = useState<DriveFile[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [processingFileId, setProcessingFileId] = useState<string | null>(null);
  const [lastCheck, setLastCheck] = useState<Date | null>(null);
  const [results, setResults] = useState<ProcessingResult[]>([]);
  const [error, setError] = useState<string | null>(null);

  const fetchFiles = async () => {
    setIsLoading(true);
    setError(null);

    try {
      const response = await fetch('/api/drive');
      const data = await response.json();

      if (data.success) {
        setFiles(data.files || []);
        setLastCheck(new Date());
      } else {
        setError(data.error || 'Erro ao buscar arquivos');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro de conexão');
    } finally {
      setIsLoading(false);
    }
  };

  const processAllFiles = async () => {
    if (files.length === 0) return;

    setIsProcessing(true);
    setResults([]);

    try {
      const response = await fetch('/api/drive', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });

      const data = await response.json();

      if (data.results) {
        setResults(data.results);
      }

      await fetchFiles();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao processar');
    } finally {
      setIsProcessing(false);
    }
  };

  const processFile = async (fileId: string) => {
    setProcessingFileId(fileId);
    setIsProcessing(true);

    try {
      const response = await fetch('/api/drive', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fileId }),
      });

      const data = await response.json();

      if (data.result) {
        setResults([{
          fileName: data.result.fileName,
          success: data.success,
          error: data.result.error,
          sheetRow: data.result.sheetRow,
        }]);
      }

      await fetchFiles();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao processar');
    } finally {
      setIsProcessing(false);
      setProcessingFileId(null);
    }
  };

  useEffect(() => {
    fetchFiles();
  }, []);

  return (
    <div className="space-y-4">
      {/* Header Card */}
      <div className="bg-white rounded-2xl p-5">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 bg-blue-100 rounded-xl flex items-center justify-center">
              <FolderOpen className="w-6 h-6 text-blue-600" />
            </div>
            <div>
              <h2 className="text-lg font-semibold">Google Drive</h2>
              {lastCheck && (
                <p className="text-sm text-gray-500 flex items-center gap-1">
                  <Clock className="w-3 h-3" />
                  {formatDistanceToNow(lastCheck, { addSuffix: true, locale: ptBR })}
                </p>
              )}
            </div>
          </div>

          <button
            onClick={fetchFiles}
            disabled={isLoading}
            className="w-12 h-12 rounded-xl bg-gray-100 flex items-center justify-center active:bg-gray-200 touch-manipulation transition-colors disabled:opacity-50"
          >
            <RefreshCw className={`w-5 h-5 text-gray-600 ${isLoading ? 'animate-spin' : ''}`} />
          </button>
        </div>

        {/* Process All Button */}
        {files.length > 0 && (
          <button
            onClick={processAllFiles}
            disabled={isProcessing}
            className={`
              w-full py-4 rounded-xl font-semibold flex items-center justify-center gap-3 touch-manipulation transition-all
              ${isProcessing
                ? 'bg-gray-300 text-gray-500 cursor-not-allowed'
                : 'bg-green-600 text-white active:bg-green-700'}
            `}
          >
            {isProcessing && !processingFileId ? (
              <>
                <Loader2 className="w-6 h-6 animate-spin" />
                <span>Processando Todos...</span>
              </>
            ) : (
              <>
                <Play className="w-6 h-6" />
                <span>Processar {files.length} Arquivo(s)</span>
              </>
            )}
          </button>
        )}
      </div>

      {/* Error Alert */}
      {error && (
        <div className="bg-red-50 border-2 border-red-200 rounded-2xl p-4 flex items-start gap-3">
          <AlertCircle className="w-6 h-6 text-red-600 flex-shrink-0" />
          <div className="flex-1">
            <p className="font-medium text-red-800">Erro</p>
            <p className="text-red-700 text-sm">{error}</p>
          </div>
        </div>
      )}

      {/* Files List */}
      {files.length === 0 && !isLoading ? (
        <div className="bg-white rounded-2xl p-8 text-center">
          <div className="w-20 h-20 bg-gray-100 rounded-full flex items-center justify-center mx-auto mb-4">
            <FileText className="w-10 h-10 text-gray-400" />
          </div>
          <p className="text-lg font-medium text-gray-600">Nenhum arquivo pendente</p>
          <p className="text-gray-500 mt-1">Os arquivos do Drive aparecerão aqui</p>
        </div>
      ) : (
        <div className="space-y-3">
          {files.map((file) => (
            <div
              key={file.id}
              className="bg-white rounded-2xl p-4 flex items-center gap-4"
            >
              <div className="w-12 h-12 bg-gray-100 rounded-xl flex items-center justify-center flex-shrink-0">
                <FileText className="w-6 h-6 text-gray-500" />
              </div>

              <div className="flex-1 min-w-0">
                <p className="font-medium truncate">{file.name}</p>
                <p className="text-sm text-gray-500">
                  {formatDistanceToNow(new Date(file.createdTime), {
                    addSuffix: true,
                    locale: ptBR,
                  })}
                </p>
              </div>

              <button
                onClick={() => processFile(file.id)}
                disabled={isProcessing}
                className={`
                  py-3 px-5 rounded-xl font-medium touch-manipulation transition-all flex items-center gap-2
                  ${isProcessing
                    ? 'bg-gray-200 text-gray-500 cursor-not-allowed'
                    : 'bg-blue-100 text-blue-700 active:bg-blue-200'}
                `}
              >
                {processingFileId === file.id ? (
                  <Loader2 className="w-5 h-5 animate-spin" />
                ) : (
                  <span>Processar</span>
                )}
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Processing Results */}
      {results.length > 0 && (
        <div className="space-y-3">
          <h3 className="font-semibold text-gray-700 px-1">Resultados</h3>
          {results.map((result, index) => (
            <div
              key={index}
              className={`rounded-2xl p-4 flex items-center gap-4 ${
                result.success ? 'bg-green-50 border-2 border-green-200' : 'bg-red-50 border-2 border-red-200'
              }`}
            >
              <div className={`w-12 h-12 rounded-full flex items-center justify-center flex-shrink-0 ${
                result.success ? 'bg-green-200' : 'bg-red-200'
              }`}>
                {result.success ? (
                  <CheckCircle className="w-6 h-6 text-green-600" />
                ) : (
                  <XCircle className="w-6 h-6 text-red-600" />
                )}
              </div>

              <div className="flex-1 min-w-0">
                <p className="font-medium truncate">{result.fileName}</p>
                {result.success ? (
                  <p className="text-sm text-green-700">
                    Salvo no Baserow (ID: {result.sheetRow})
                  </p>
                ) : (
                  <p className="text-sm text-red-700">{result.error}</p>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
