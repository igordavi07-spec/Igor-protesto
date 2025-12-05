import React, { useEffect, useState } from 'react';
import { Users, FileSpreadsheet, ArrowRight, ShieldCheck, Database } from 'lucide-react';
import { ViewState } from '../types';
import { getContacts } from '../services/storageService';

interface DashboardProps {
  setView: (view: ViewState) => void;
}

const Dashboard: React.FC<DashboardProps> = ({ setView }) => {
  const [stats, setStats] = useState({ count: 0 });

  useEffect(() => {
    setStats({ count: getContacts().length });
  }, []);

  return (
    <div className="space-y-8 animate-fade-in">
      <div className="text-center py-10 bg-gradient-to-br from-primary-600 to-primary-800 rounded-2xl text-white shadow-xl">
        <h1 className="text-3xl font-bold mb-2">Bem-vindo ao Intimações Manager</h1>
        <p className="text-primary-100 max-w-xl mx-auto">
          Simplifique o envio de intimações. Classifique automaticamente seus arquivos entre envios Digitais e Físicos.
        </p>
      </div>

      <div className="grid md:grid-cols-2 gap-6">
        {/* Action Card: Contacts */}
        <div 
          onClick={() => setView('contacts')}
          className="bg-white p-6 rounded-xl shadow-sm border border-slate-200 hover:border-primary-400 hover:shadow-md transition-all cursor-pointer group"
        >
          <div className="flex items-center justify-between mb-4">
            <div className="p-3 bg-blue-50 text-blue-600 rounded-lg group-hover:bg-blue-100 transition-colors">
              <Users className="h-6 w-6" />
            </div>
            <ArrowRight className="h-5 w-5 text-slate-300 group-hover:text-primary-500 transition-colors" />
          </div>
          <h3 className="text-lg font-semibold text-slate-800 mb-1">Base de Contatos</h3>
          <p className="text-slate-500 text-sm mb-4">Gerencie os telefones vinculados a CPFs e CNPJs.</p>
          <div className="flex items-center gap-2 text-sm text-slate-600 bg-slate-50 p-2 rounded">
            <Database className="h-4 w-4" />
            <span className="font-semibold">{stats.count}</span> contatos cadastrados
          </div>
        </div>

        {/* Action Card: Process */}
        <div 
          onClick={() => setView('processor')}
          className="bg-white p-6 rounded-xl shadow-sm border border-slate-200 hover:border-primary-400 hover:shadow-md transition-all cursor-pointer group"
        >
          <div className="flex items-center justify-between mb-4">
            <div className="p-3 bg-purple-50 text-purple-600 rounded-lg group-hover:bg-purple-100 transition-colors">
              <FileSpreadsheet className="h-6 w-6" />
            </div>
            <ArrowRight className="h-5 w-5 text-slate-300 group-hover:text-primary-500 transition-colors" />
          </div>
          <h3 className="text-lg font-semibold text-slate-800 mb-1">Processar Arquivo</h3>
          <p className="text-slate-500 text-sm mb-4">Faça upload de CSV/Excel para classificar intimações.</p>
          <div className="flex items-center gap-2 text-sm text-green-700 bg-green-50 p-2 rounded">
            <ShieldCheck className="h-4 w-4" />
            Separação automática Digital/Físico
          </div>
        </div>
      </div>
    </div>
  );
};

export default Dashboard;