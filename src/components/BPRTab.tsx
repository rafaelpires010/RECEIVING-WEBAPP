'use client';

import { useState } from 'react';
import { BPRUpload } from './BPRUpload';
import { BPRDrive } from './BPRDrive';
import { Camera, FolderOpen, ArrowLeft } from 'lucide-react';

type Mode = 'menu' | 'upload' | 'drive';

export function BPRTab() {
  const [mode, setMode] = useState<Mode>('menu');

  if (mode === 'upload') {
    return (
      <div>
        <button
          onClick={() => setMode('menu')}
          className="flex items-center gap-2 text-purple-600 mb-4 active:text-purple-800 touch-manipulation"
        >
          <ArrowLeft className="w-5 h-5" />
          Back to Menu
        </button>
        <BPRUpload />
      </div>
    );
  }

  if (mode === 'drive') {
    return (
      <div>
        <button
          onClick={() => setMode('menu')}
          className="flex items-center gap-2 text-purple-600 mb-4 active:text-purple-800 touch-manipulation"
        >
          <ArrowLeft className="w-5 h-5" />
          Back to Menu
        </button>
        <BPRDrive />
      </div>
    );
  }

  // Main menu
  return (
    <div className="space-y-4">
      <h2 className="text-xl font-bold text-gray-800 mb-6">BPR - Batch Production Record</h2>

      <p className="text-gray-600 mb-6">
        Choose an option to process BPRs:
      </p>

      <div className="space-y-4">
        {/* Scan/Upload BPR */}
        <button
          onClick={() => setMode('upload')}
          className="w-full bg-white rounded-2xl p-6 shadow-sm border border-gray-100 active:bg-gray-50 touch-manipulation text-left"
        >
          <div className="flex items-center gap-4">
            <div className="bg-purple-100 p-4 rounded-xl">
              <Camera className="w-8 h-8 text-purple-600" />
            </div>
            <div className="flex-1">
              <h3 className="text-lg font-semibold text-gray-800">Scan BPR</h3>
              <p className="text-sm text-gray-500 mt-1">
                Take a photo or upload a BPR document
              </p>
            </div>
          </div>
        </button>

        {/* Process from Drive */}
        <button
          onClick={() => setMode('drive')}
          className="w-full bg-white rounded-2xl p-6 shadow-sm border border-gray-100 active:bg-gray-50 touch-manipulation text-left"
        >
          <div className="flex items-center gap-4">
            <div className="bg-purple-100 p-4 rounded-xl">
              <FolderOpen className="w-8 h-8 text-purple-600" />
            </div>
            <div className="flex-1">
              <h3 className="text-lg font-semibold text-gray-800">Process from Drive</h3>
              <p className="text-sm text-gray-500 mt-1">
                Search and process BPRs from Google Drive folder
              </p>
            </div>
          </div>
        </button>
      </div>
    </div>
  );
}
