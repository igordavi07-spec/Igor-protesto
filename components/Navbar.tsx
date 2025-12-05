import React from 'react';
import { LayoutDashboard, Users, FileSpreadsheet, Scale } from 'lucide-react';
import { ViewState } from '../types';

interface NavbarProps {
  currentView: ViewState;
  setView: (view: ViewState) => void;
}

const Navbar: React.FC<NavbarProps> = ({ currentView, setView }) => {
  const navClass = (view: ViewState) => 
    `flex items-center space-x-2 px-4 py-2 rounded-md transition-colors ${
      currentView === view 
        ? 'bg-primary-600 text-white shadow-sm' 
        : 'text-slate-600 hover:bg-slate-200'
    }`;

  return (
    <nav className="bg-white border-b border-slate-200 sticky top-0 z-50">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex justify-between h-16">
          <div className="flex items-center">
            <Scale className="h-8 w-8 text-primary-600 mr-3" />
            <span className="font-bold text-xl text-slate-800 tracking-tight">
              Intimações Manager
            </span>
          </div>
          
          <div className="flex items-center space-x-2">
            <button 
              onClick={() => setView('dashboard')}
              className={navClass('dashboard')}
            >
              <LayoutDashboard className="h-4 w-4" />
              <span className="hidden sm:inline">Início</span>
            </button>
            
            <button 
              onClick={() => setView('contacts')}
              className={navClass('contacts')}
            >
              <Users className="h-4 w-4" />
              <span className="hidden sm:inline">Contatos</span>
            </button>
            
            <button 
              onClick={() => setView('processor')}
              className={navClass('processor')}
            >
              <FileSpreadsheet className="h-4 w-4" />
              <span className="hidden sm:inline">Processar Arquivo</span>
            </button>
          </div>
        </div>
      </div>
    </nav>
  );
};

export default Navbar;