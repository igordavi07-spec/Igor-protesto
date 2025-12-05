import React, { useState, useEffect, useRef } from 'react';
import * as XLSX from 'xlsx';
import { Plus, Search, Trash2, Edit2, Phone, User, FileText, Save, X, Upload, AlertTriangle } from 'lucide-react';
import { Contact } from '../types';
import { getContacts, saveContact, deleteContact, deleteAllContacts, bulkImportContacts } from '../services/storageService';
import { formatDocument, formatPhone, normalizeDocument, detectColumnsByContent, findDocumentColumn, findNameColumn, findPhoneColumn } from '../utils/formatters';

const ContactManager: React.FC = () => {
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [search, setSearch] = useState('');
  
  // Modal States
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingContact, setEditingContact] = useState<Contact | null>(null);
  
  // Delete Confirmation State
  const [deleteModal, setDeleteModal] = useState<{
    isOpen: boolean;
    type: 'single' | 'all';
    contactId?: string;
    contactName?: string;
  }>({ isOpen: false, type: 'single' });

  const [isImporting, setIsImporting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Form State
  const [formData, setFormData] = useState({
    name: '',
    document: '',
    phone: ''
  });

  const loadContacts = () => {
    setContacts(getContacts());
  };

  useEffect(() => {
    loadContacts();
  }, []);

  const generateId = () => {
    return Date.now().toString(36) + Math.random().toString(36).substr(2);
  };

  const handleOpenForm = (contact?: Contact) => {
    if (contact) {
      setEditingContact(contact);
      setFormData({
        name: contact.name,
        document: formatDocument(contact.document),
        phone: contact.phone
      });
    } else {
      setEditingContact(null);
      setFormData({ name: '', document: '', phone: '' });
    }
    setIsFormOpen(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!formData.document || !formData.name) return;

    const newContact: Contact = {
      id: editingContact ? editingContact.id : generateId(),
      name: formData.name,
      document: normalizeDocument(formData.document),
      phone: formData.phone,
      createdAt: editingContact ? editingContact.createdAt : new Date().toISOString()
    };

    saveContact(newContact);
    loadContacts();
    setIsFormOpen(false);
  };

  // --- DELETE HANDLERS ---

  const requestDeleteSingle = (contact: Contact) => {
    setDeleteModal({
      isOpen: true,
      type: 'single',
      contactId: contact.id,
      contactName: contact.name
    });
  };

  const requestDeleteAll = () => {
    if (contacts.length === 0) return;
    setDeleteModal({
      isOpen: true,
      type: 'all'
    });
  };

  const confirmDelete = () => {
    if (deleteModal.type === 'all') {
      deleteAllContacts();
      setContacts([]); // Visual update
    } else if (deleteModal.type === 'single' && deleteModal.contactId) {
      deleteContact(deleteModal.contactId);
      loadContacts(); // Reload from storage
    }
    setDeleteModal({ ...deleteModal, isOpen: false });
  };

  const cancelDelete = () => {
    setDeleteModal({ ...deleteModal, isOpen: false });
  };

  // --- IMPORT HANDLERS ---

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsImporting(true);
    const reader = new FileReader();

    reader.readAsArrayBuffer(file);

    reader.onload = (evt) => {
      try {
        const buffer = evt.target?.result;
        const wb = XLSX.read(buffer, { type: 'array' });
        const wsname = wb.SheetNames[0];
        const ws = wb.Sheets[wsname];
        
        const data = XLSX.utils.sheet_to_json<any>(ws, { defval: "" });

        if (data.length === 0) {
          alert("O arquivo parece estar vazio.");
          setIsImporting(false);
          return;
        }

        const firstRow = data[0];
        let docCol = findDocumentColumn(firstRow);
        let nameCol = findNameColumn(firstRow);
        let phoneCol = findPhoneColumn(firstRow);

        if (!docCol || !phoneCol) {
            console.log("Header detection partial/failed, trying content analysis...");
            const contentAnalysis = detectColumnsByContent(data);
            if (!docCol) docCol = contentAnalysis.docCol;
            if (!phoneCol) phoneCol = contentAnalysis.phoneCol;
            if (!nameCol) nameCol = contentAnalysis.nameCol;
        }

        if (!docCol) {
          alert("Não foi possível identificar a coluna de CPF/CNPJ. \n\nCertifique-se que o arquivo tem cabeçalhos ou dados claros de CPF.");
          setIsImporting(false);
          return;
        }

        let importedCount = 0;
        const newContacts: Contact[] = [];

        data.forEach(row => {
          const rawDoc = row[docCol!];
          if (!rawDoc) return;

          const doc = normalizeDocument(rawDoc);
          if (doc.length < 5) return;

          const name = nameCol ? String(row[nameCol] || '').trim() : 'Sem Nome';
          
          let phone = '';
          if (phoneCol) {
             const rawPhone = String(row[phoneCol] || '');
             phone = rawPhone.replace(/[^0-9]/g, ''); 
          }

          if (doc) {
            newContacts.push({
              id: generateId(),
              document: doc,
              name: name || 'Importado',
              phone: phone,
              createdAt: new Date().toISOString()
            });
            importedCount++;
          }
        });

        if (newContacts.length > 0) {
          bulkImportContacts(newContacts);
          loadContacts();
          alert(`${importedCount} contatos importados com sucesso!`);
        } else {
          alert("Nenhum contato válido encontrado no arquivo.");
        }

      } catch (error) {
        console.error(error);
        alert("Erro ao processar o arquivo.");
      } finally {
        setIsImporting(false);
        if (fileInputRef.current) fileInputRef.current.value = '';
      }
    };
  };

  const filteredContacts = contacts.filter(c => 
    c.name.toLowerCase().includes(search.toLowerCase()) ||
    c.document.includes(search) ||
    c.phone.includes(search)
  );

  return (
    <div className="space-y-6 animate-fade-in relative">
      {/* Header Actions */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h2 className="text-2xl font-bold text-slate-800">Gerenciar Contatos</h2>
          <p className="text-slate-500 text-sm">Base de dados de telefones vinculados a CPF/CNPJ.</p>
        </div>
        
        <div className="flex flex-wrap gap-2">
           <input 
            type="file" 
            ref={fileInputRef} 
            onChange={handleFileUpload} 
            className="hidden" 
            accept=".csv, .xlsx, .xls, .txt"
          />
          
          {contacts.length > 0 && (
            <button 
              type="button"
              onClick={requestDeleteAll}
              className="flex items-center space-x-2 bg-white hover:bg-red-50 text-red-600 border border-red-200 px-4 py-2 rounded-lg shadow-sm transition-all"
            >
               <Trash2 className="h-4 w-4" />
               <span className="hidden sm:inline">Excluir Tudo</span>
            </button>
          )}

          <button 
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={isImporting}
            className="flex items-center space-x-2 bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 rounded-lg shadow transition-all disabled:opacity-70"
          >
             {isImporting ? <div className="h-5 w-5 border-2 border-white/30 border-t-white rounded-full animate-spin" /> : <Upload className="h-5 w-5" />}
             <span>Importar Lista</span>
          </button>

          <button 
            type="button"
            onClick={() => handleOpenForm()}
            className="flex items-center space-x-2 bg-primary-600 hover:bg-primary-700 text-white px-4 py-2 rounded-lg shadow transition-all"
          >
            <Plus className="h-5 w-5" />
            <span>Novo Contato</span>
          </button>
        </div>
      </div>

      {/* Main Table Card */}
      <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
        {/* Search Bar */}
        <div className="p-4 border-b border-slate-100 bg-slate-50/50 flex justify-between items-center gap-4">
          <div className="relative max-w-md w-full">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <input 
              type="text" 
              placeholder="Pesquisar por nome, CPF ou telefone..." 
              className="w-full pl-10 pr-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500 outline-none transition-all"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <div className="text-sm text-slate-500 whitespace-nowrap hidden sm:block">
            Total: <strong>{filteredContacts.length}</strong>
          </div>
        </div>

        {/* List */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 text-slate-500 text-xs uppercase font-semibold">
                <th className="px-6 py-4">Nome</th>
                <th className="px-6 py-4">CPF/CNPJ</th>
                <th className="px-6 py-4">Telefone</th>
                <th className="px-6 py-4 text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredContacts.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-6 py-12 text-center text-slate-400">
                    Nenhum contato encontrado.
                  </td>
                </tr>
              ) : (
                filteredContacts.slice(0, 100).map(contact => (
                  <tr key={contact.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="px-6 py-4 font-medium text-slate-900">{contact.name}</td>
                    <td className="px-6 py-4 text-slate-600 font-mono text-sm">{formatDocument(contact.document)}</td>
                    <td className="px-6 py-4 text-slate-600">{formatPhone(contact.phone)}</td>
                    <td className="px-6 py-4 text-right space-x-2">
                      <button 
                        type="button"
                        onClick={() => handleOpenForm(contact)}
                        className="text-primary-600 hover:text-primary-800 p-1 rounded hover:bg-primary-50 transition-colors"
                        title="Editar"
                      >
                        <Edit2 className="h-4 w-4" />
                      </button>
                      <button 
                        type="button"
                        onClick={() => requestDeleteSingle(contact)}
                        className="text-red-500 hover:text-red-700 p-1 rounded hover:bg-red-50 transition-colors"
                        title="Excluir"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
          {filteredContacts.length > 100 && (
             <div className="p-4 text-center text-slate-400 text-sm bg-slate-50 border-t border-slate-100">
               Mostrando 100 de {filteredContacts.length} contatos. Use a busca para encontrar contatos específicos.
             </div>
          )}
        </div>
      </div>

      {/* CONFIRMATION MODAL (Custom Implementation) */}
      {deleteModal.isOpen && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/40 backdrop-blur-sm p-4 animate-in fade-in duration-200">
          <div className="bg-white rounded-2xl shadow-2xl max-w-sm w-full p-6 animate-in zoom-in-95 duration-200 border border-slate-200">
            <div className="flex flex-col items-center text-center">
              <div className="w-12 h-12 bg-red-100 rounded-full flex items-center justify-center mb-4">
                <AlertTriangle className="h-6 w-6 text-red-600" />
              </div>
              
              <h3 className="text-xl font-bold text-slate-800 mb-2">
                {deleteModal.type === 'all' ? 'Excluir TUDO?' : 'Excluir Contato?'}
              </h3>
              
              <p className="text-slate-600 mb-6">
                {deleteModal.type === 'all' 
                  ? 'Você está prestes a apagar TODOS os contatos cadastrados. Esta ação é irreversível.'
                  : `Tem certeza que deseja remover "${deleteModal.contactName}" da lista?`
                }
              </p>
              
              <div className="flex gap-3 w-full">
                <button
                  onClick={cancelDelete}
                  className="flex-1 px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg font-medium transition-colors"
                >
                  Cancelar
                </button>
                <button
                  onClick={confirmDelete}
                  className="flex-1 px-4 py-2 bg-red-600 hover:bg-red-700 text-white rounded-lg font-medium shadow-sm transition-colors"
                >
                  Sim, Excluir
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Form Modal */}
      {isFormOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
          <div className="bg-white rounded-xl shadow-xl max-w-md w-full overflow-hidden animate-fade-in">
            <div className="px-6 py-4 border-b border-slate-100 flex justify-between items-center bg-slate-50">
              <h3 className="font-semibold text-lg text-slate-800">
                {editingContact ? 'Editar Contato' : 'Novo Contato'}
              </h3>
              <button type="button" onClick={() => setIsFormOpen(false)} className="text-slate-400 hover:text-slate-600">
                <X className="h-5 w-5" />
              </button>
            </div>
            
            <form onSubmit={handleSave} className="p-6 space-y-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Nome Completo</label>
                <div className="relative">
                  <User className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                  <input
                    type="text"
                    required
                    className="w-full pl-10 pr-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-primary-500 outline-none"
                    placeholder="Nome da pessoa ou empresa"
                    value={formData.name}
                    onChange={e => setFormData({...formData, name: e.target.value})}
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">CPF ou CNPJ</label>
                <div className="relative">
                  <FileText className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                  <input
                    type="text"
                    required
                    disabled={!!editingContact}
                    className={`w-full pl-10 pr-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-primary-500 outline-none ${editingContact ? 'bg-slate-100 cursor-not-allowed' : ''}`}
                    placeholder="000.000.000-00"
                    value={formData.document}
                    onChange={e => setFormData({...formData, document: e.target.value})}
                  />
                </div>
                {editingContact && <p className="text-xs text-slate-400 mt-1">O CPF/CNPJ não pode ser alterado.</p>}
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Telefone</label>
                <div className="relative">
                  <Phone className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                  <input
                    type="text"
                    className="w-full pl-10 pr-3 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-primary-500 outline-none"
                    placeholder="(00) 00000-0000"
                    value={formData.phone}
                    onChange={e => setFormData({...formData, phone: e.target.value})}
                  />
                </div>
              </div>

              <div className="pt-4 flex justify-end space-x-3">
                <button
                  type="button"
                  onClick={() => setIsFormOpen(false)}
                  className="px-4 py-2 text-slate-700 hover:bg-slate-100 rounded-lg transition-colors"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-primary-600 hover:bg-primary-700 text-white rounded-lg shadow transition-colors flex items-center space-x-2"
                >
                  <Save className="h-4 w-4" />
                  <span>Salvar</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default ContactManager;