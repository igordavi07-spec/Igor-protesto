import React, { useState } from 'react';
import Navbar from './components/Navbar';
import Dashboard from './components/Dashboard';
import ContactManager from './components/ContactManager';
import FileProcessor from './components/FileProcessor';
import { ViewState, ProcessingResult } from './types';

function App() {
  const [currentView, setCurrentView] = useState<ViewState>('dashboard');
  const [processingResult, setProcessingResult] = useState<ProcessingResult | null>(null);

  const renderView = () => {
    switch (currentView) {
      case 'dashboard':
        return <Dashboard setView={setCurrentView} />;
      case 'contacts':
        return <ContactManager />;
      case 'processor':
        return <FileProcessor savedResult={processingResult} onResultChange={setProcessingResult} />;
      default:
        return <Dashboard setView={setCurrentView} />;
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col font-sans">
      <Navbar currentView={currentView} setView={setCurrentView} />
      
      <main className="flex-grow max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {renderView()}
      </main>

      <footer className="bg-white border-t border-slate-200 py-6">
        <div className="max-w-7xl mx-auto px-4 text-center text-slate-400 text-sm">
          &copy; {new Date().getFullYear()} Intimações Manager. Todos os direitos reservados.
        </div>
      </footer>
    </div>
  );
}

export default App;