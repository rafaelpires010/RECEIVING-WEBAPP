'use client';

import { useState } from 'react';
import { ReceivingTab } from '@/components/ReceivingTab';
import { BPRTab } from '@/components/BPRTab';
import { StatusPanel } from '@/components/StatusPanel';
import { Package, Upload, Settings, Menu, X, ClipboardList } from 'lucide-react';

type Tab = 'receiving' | 'bpr' | 'status';

export default function Home() {
  const [activeTab, setActiveTab] = useState<Tab>('receiving');
  const [showMenu, setShowMenu] = useState(false);

  return (
    <main className="min-h-screen bg-gray-100 flex flex-col">
      {/* Header - Mobile Optimized */}
      <header className="bg-blue-600 text-white sticky top-0 z-50 safe-area-top">
        <div className="px-4 py-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="bg-white/20 p-2 rounded-xl">
                <Package className="w-6 h-6" />
              </div>
              <div>
                <h1 className="text-lg font-bold">Receiving</h1>
                <p className="text-xs text-blue-100">Novaeo Automation</p>
              </div>
            </div>
            <button
              onClick={() => setShowMenu(!showMenu)}
              className="p-2 rounded-xl bg-white/10 active:bg-white/20 touch-manipulation"
            >
              {showMenu ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
            </button>
          </div>
        </div>

        {/* Dropdown Menu */}
        {showMenu && (
          <div className="absolute top-full left-0 right-0 bg-blue-700 border-t border-blue-500 shadow-lg">
            <div className="p-4 space-y-2">
              <a
                href="/api/health"
                target="_blank"
                className="block px-4 py-3 rounded-xl bg-blue-600 active:bg-blue-800"
              >
                Ver Status da API
              </a>
              <a
                href="https://docs.google.com/spreadsheets"
                target="_blank"
                className="block px-4 py-3 rounded-xl bg-blue-600 active:bg-blue-800"
              >
                Abrir Google Sheets
              </a>
            </div>
          </div>
        )}
      </header>

      {/* Main Content - Full Height */}
      <div className="flex-1 overflow-auto pb-20">
        <div className="p-4">
          {activeTab === 'receiving' && <ReceivingTab />}
          {activeTab === 'bpr' && <BPRTab />}
          {activeTab === 'status' && <StatusPanel />}
        </div>
      </div>

      {/* Bottom Navigation - Mobile Tab Bar */}
      <nav className="fixed bottom-0 left-0 right-0 bg-white border-t border-gray-200 safe-area-bottom z-50">
        <div className="flex justify-around items-center h-16">
          <button
            onClick={() => setActiveTab('receiving')}
            className={`flex flex-col items-center justify-center flex-1 h-full touch-manipulation ${
              activeTab === 'receiving' ? 'text-blue-600' : 'text-gray-500'
            }`}
          >
            <Upload className={`w-5 h-5 ${activeTab === 'receiving' ? 'scale-110' : ''} transition-transform`} />
            <span className="text-xs mt-1 font-medium">Receiving</span>
          </button>

          <button
            onClick={() => setActiveTab('bpr')}
            className={`flex flex-col items-center justify-center flex-1 h-full touch-manipulation ${
              activeTab === 'bpr' ? 'text-purple-600' : 'text-gray-500'
            }`}
          >
            <ClipboardList className={`w-5 h-5 ${activeTab === 'bpr' ? 'scale-110' : ''} transition-transform`} />
            <span className="text-xs mt-1 font-medium">BPR</span>
          </button>

          <button
            onClick={() => setActiveTab('status')}
            className={`flex flex-col items-center justify-center flex-1 h-full touch-manipulation ${
              activeTab === 'status' ? 'text-blue-600' : 'text-gray-500'
            }`}
          >
            <Settings className={`w-5 h-5 ${activeTab === 'status' ? 'scale-110' : ''} transition-transform`} />
            <span className="text-xs mt-1 font-medium">Status</span>
          </button>
        </div>
      </nav>
    </main>
  );
}
