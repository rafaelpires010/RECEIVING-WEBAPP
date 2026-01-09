'use client';

import { useState, useEffect } from 'react';
import { Activity, RefreshCw, CheckCircle, XCircle, Wifi, WifiOff } from 'lucide-react';

interface HealthStatus {
  status: string;
  timestamp: string;
  services: {
    baserow: string;
  };
  env: {
    hasAnthropicKey: boolean;
    hasBaserowToken: boolean;
    hasReceivingLogTableId: boolean;
    hasDriveFolderId: boolean;
  };
}

interface StatusItemProps {
  label: string;
  ok: boolean;
  detail?: string;
}

function StatusItem({ label, ok, detail }: StatusItemProps) {
  return (
    <div className={`rounded-2xl p-4 border-2 ${ok ? 'bg-green-50 border-green-200' : 'bg-red-50 border-red-200'}`}>
      <div className="flex items-center gap-3">
        <div className={`w-10 h-10 rounded-full flex items-center justify-center ${ok ? 'bg-green-200' : 'bg-red-200'}`}>
          {ok ? (
            <CheckCircle className="w-5 h-5 text-green-600" />
          ) : (
            <XCircle className="w-5 h-5 text-red-600" />
          )}
        </div>
        <div className="flex-1">
          <p className="font-medium">{label}</p>
          <p className={`text-sm ${ok ? 'text-green-700' : 'text-red-700'}`}>
            {detail || (ok ? 'Connected' : 'Disconnected')}
          </p>
        </div>
      </div>
    </div>
  );
}

export function StatusPanel() {
  const [health, setHealth] = useState<HealthStatus | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const checkHealth = async () => {
    setIsLoading(true);
    setError(null);

    try {
      const response = await fetch('/api/health');
      const data = await response.json();
      setHealth(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error checking status');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    checkHealth();
  }, []);

  if (isLoading) {
    return (
      <div className="bg-white rounded-2xl p-8 flex flex-col items-center justify-center">
        <RefreshCw className="w-12 h-12 animate-spin text-blue-600 mb-4" />
        <p className="text-gray-600 font-medium">Checking status...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="bg-white rounded-2xl p-6">
        <div className="flex items-center gap-4 mb-4">
          <div className="w-14 h-14 bg-red-100 rounded-full flex items-center justify-center">
            <WifiOff className="w-7 h-7 text-red-600" />
          </div>
          <div>
            <p className="font-semibold text-lg text-red-800">Connection Error</p>
            <p className="text-red-600">{error}</p>
          </div>
        </div>
        <button
          onClick={checkHealth}
          className="w-full py-4 rounded-xl font-semibold bg-blue-600 text-white active:bg-blue-700 touch-manipulation transition-colors"
        >
          Try Again
        </button>
      </div>
    );
  }

  const isOnline = health?.status === 'ok';

  return (
    <div className="space-y-4">
      {/* Overall Status Card */}
      <div className={`rounded-2xl p-6 ${isOnline ? 'bg-green-600' : 'bg-red-600'}`}>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-4">
            <div className="w-14 h-14 bg-white/20 rounded-full flex items-center justify-center">
              {isOnline ? (
                <Wifi className="w-7 h-7 text-white" />
              ) : (
                <WifiOff className="w-7 h-7 text-white" />
              )}
            </div>
            <div className="text-white">
              <p className="text-xl font-bold">{isOnline ? 'System Online' : 'System Offline'}</p>
              <p className="text-white/80">
                {health?.timestamp && new Date(health.timestamp).toLocaleString('en-US')}
              </p>
            </div>
          </div>
          <button
            onClick={checkHealth}
            className="w-12 h-12 rounded-xl bg-white/20 flex items-center justify-center active:bg-white/30 touch-manipulation transition-colors"
          >
            <RefreshCw className="w-6 h-6 text-white" />
          </button>
        </div>
      </div>

      {/* Services Grid */}
      <div className="grid grid-cols-1 gap-3">
        <StatusItem
          label="Baserow"
          ok={health?.services.baserow === 'connected'}
          detail={health?.services.baserow === 'connected' ? 'Connected' : 'Disconnected'}
        />

        <StatusItem
          label="Claude Vision (OCR)"
          ok={health?.env.hasAnthropicKey || false}
          detail={health?.env.hasAnthropicKey ? 'API configured' : 'API not configured'}
        />

        <StatusItem
          label="Baserow Token"
          ok={health?.env.hasBaserowToken || false}
          detail={health?.env.hasBaserowToken ? 'Token configured' : 'Token missing'}
        />

        <StatusItem
          label="Receiving Log Table"
          ok={health?.env.hasReceivingLogTableId || false}
          detail={health?.env.hasReceivingLogTableId ? 'Table configured' : 'ID not configured'}
        />

        <StatusItem
          label="Google Drive"
          ok={health?.env.hasDriveFolderId || false}
          detail={health?.env.hasDriveFolderId ? 'Folder configured' : 'Folder not configured'}
        />
      </div>

      {/* Info */}
      <div className="bg-blue-50 rounded-2xl p-4 border-2 border-blue-200">
        <div className="flex items-start gap-3">
          <Activity className="w-6 h-6 text-blue-600 flex-shrink-0 mt-0.5" />
          <div>
            <p className="font-medium text-blue-800">Automatic Processing</p>
            <p className="text-sm text-blue-700 mt-1">
              The system checks the Google Drive folder every 5 minutes and automatically processes files found.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
