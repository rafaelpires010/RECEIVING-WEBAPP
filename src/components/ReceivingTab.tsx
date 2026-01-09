'use client';

import { useState } from 'react';
import { NewReceiving } from './NewReceiving';
import { ScanReceiving } from './ScanReceiving';
import { DriveReceiving } from './DriveReceiving';
import { PlusCircle, ScanLine, FolderOpen, ArrowLeft } from 'lucide-react';

type Mode = 'menu' | 'new' | 'scan' | 'drive';

export function ReceivingTab() {
  const [mode, setMode] = useState<Mode>('menu');

  if (mode === 'new') {
    return (
      <div>
        <button
          onClick={() => setMode('menu')}
          className="flex items-center gap-2 text-blue-600 mb-4 active:text-blue-800 touch-manipulation"
        >
          <ArrowLeft className="w-5 h-5" />
          Back to Menu
        </button>
        <NewReceiving />
      </div>
    );
  }

  if (mode === 'scan') {
    return (
      <div>
        <button
          onClick={() => setMode('menu')}
          className="flex items-center gap-2 text-blue-600 mb-4 active:text-blue-800 touch-manipulation"
        >
          <ArrowLeft className="w-5 h-5" />
          Back to Menu
        </button>
        <ScanReceiving />
      </div>
    );
  }

  if (mode === 'drive') {
    return (
      <div>
        <button
          onClick={() => setMode('menu')}
          className="flex items-center gap-2 text-blue-600 mb-4 active:text-blue-800 touch-manipulation"
        >
          <ArrowLeft className="w-5 h-5" />
          Back to Menu
        </button>
        <DriveReceiving />
      </div>
    );
  }

  // Main menu
  return (
    <div className="space-y-4">
      <h2 className="text-xl font-bold text-gray-800 mb-6">Receiving</h2>

      <p className="text-gray-600 mb-6">
        Choose an option to process receivings:
      </p>

      <div className="space-y-4">
        {/* New Receiving */}
        <button
          onClick={() => setMode('new')}
          className="w-full bg-white rounded-2xl p-6 shadow-sm border border-gray-100 active:bg-gray-50 touch-manipulation text-left"
        >
          <div className="flex items-center gap-4">
            <div className="bg-green-100 p-4 rounded-xl">
              <PlusCircle className="w-8 h-8 text-green-600" />
            </div>
            <div className="flex-1">
              <h3 className="text-lg font-semibold text-gray-800">New Receiving</h3>
              <p className="text-sm text-gray-500 mt-1">
                Fill step-by-step form and generate PDF
              </p>
            </div>
          </div>
        </button>

        {/* Scan PDF */}
        <button
          onClick={() => setMode('scan')}
          className="w-full bg-white rounded-2xl p-6 shadow-sm border border-gray-100 active:bg-gray-50 touch-manipulation text-left"
        >
          <div className="flex items-center gap-4">
            <div className="bg-blue-100 p-4 rounded-xl">
              <ScanLine className="w-8 h-8 text-blue-600" />
            </div>
            <div className="flex-1">
              <h3 className="text-lg font-semibold text-gray-800">Scan Completed PDF</h3>
              <p className="text-sm text-gray-500 mt-1">
                Scan filled form and send to Baserow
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
                Search and process PDFs from Google Drive folder
              </p>
            </div>
          </div>
        </button>
      </div>
    </div>
  );
}
