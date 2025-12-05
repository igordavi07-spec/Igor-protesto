import React, { useState, useRef } from 'react';
import * as XLSX from 'xlsx';
import { Upload, CheckCircle, AlertCircle, Download, RefreshCw, Smartphone, Mail, SearchX, Database, Info, FolderPlus, FilePlus, Copy, Check, Filter, UserCheck, FileText, User } from 'lucide-react';
import { ProcessingResult, IntimationRecord } from '../types';
import { getContacts } from '../services/storageService';
import { findDocumentColumn, findNameColumn, normalizeDocument, normalizeName, formatPhone } from '../utils/formatters';

interface FileProcessorProps {
  savedResult: ProcessingResult | null;
  onResultChange: (result: ProcessingResult | null) => void;
}

const FileProcessor: React.FC<FileProcessorProps> = ({ savedResult, onResultChange }) => {
  const [isProcessing, setIsProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'digital' | 'physical'>('digital');
  const [copiedColumn, setCopiedColumn] = useState<string | null>(null);
  const [copiedRowIndex, setCopiedRowIndex] = useState<number | null>(null);
  const [matchPriority, setMatchPriority] = useState<'doc' | 'name'>('doc');
  
  const mainFileInputRef = useRef<HTMLInputElement>(null);
  const appendFileInputRef = useRef<HTMLInputElement>(null);

  // Use props instead of local state for persistence
  const result = savedResult;
  const setResult = onResultChange;

  const parseTxtContent = (content: string): IntimationRecord[] => {
    // Remove BOM (Byte Order Mark)
    const cleanContent = content.replace(/^\uFEFF/, '');
    
    const lines = cleanContent.split(/\r?\n/).filter(line => line.trim().length > 0);
    if (lines.length === 0) return [];

    const headerLine = lines[0];
    const delimiters = [';', '|', '\t', ','];
    let bestDelimiter = ';';
    let maxCount = 0;

    delimiters.forEach(d => {
      const count = headerLine.split(d).length;
      if (count > maxCount) {
        maxCount = count;
        bestDelimiter = d;
      }
    });

    const headers = headerLine.split(bestDelimiter).map(h => h.trim().replace(/^"|"$/g, ''));
    
    const data: IntimationRecord[] = [];

    for (let i = 1; i < lines.length; i++) {
      const line = lines[i];
      if (!line.trim()) continue;

      const values = line.split(bestDelimiter).map(v => v.trim().replace(/^"|"$/g, ''));
      
      const row: IntimationRecord = {};
      let hasData = false;
      
      headers.forEach((header, index) => {
        const val = values[index] || '';
        if (val) hasData = true;
        row[header] = val;
      });

      if (hasData) {
        data.push(row);
      }
    }

    return data;
  };

  const readFileData = (file: File): Promise<IntimationRecord[]> => {
    return new Promise((resolve, reject) => {
      const isTxt = file.name.toLowerCase().endsWith('.txt') || file.name.toLowerCase().endsWith('.csv');
      const reader = new FileReader();

      reader.onload = (e) => {
        try {
          const content = e.target?.result;
          let jsonData: IntimationRecord[] = [];

          if (isTxt && typeof content === 'string') {
            jsonData = parseTxtContent(content);
          } else {
            const workbook = XLSX.read(content, { type: 'binary' });
            const sheetName = workbook.SheetNames[0];
            const sheet = workbook.Sheets[sheetName];
            jsonData = XLSX.utils.sheet_to_json<IntimationRecord>(sheet);
          }
          resolve(jsonData);
        } catch (err) {
          reject(err);
        }
      };

      reader.onerror = () => reject(new Error(`Erro ao ler o arquivo ${file.name}`));

      if (isTxt) {
        reader.readAsText(file);
      } else {
        reader.readAsBinaryString(file);
      }
    });
  };

  const classifyRecords = (data: IntimationRecord[], lookup: { docMap: Map<string, string>, nameMap: Map<string, string> }, priority: 'doc' | 'name') => {
    const digital: IntimationRecord[] = [];
    const physical: IntimationRecord[] = [];
    let matchedColumn = '';

    if (data.length > 0) {
      matchedColumn = findDocumentColumn(data[0]) || '';
    }

    data.forEach(row => {
      const docKey = findDocumentColumn(row) || matchedColumn;
      const nameKey = findNameColumn(row);
      
      let phone = '';
      let matchType = '';

      const tryDocMatch = () => {
        if (!docKey) return false;
        const docValue = row[docKey];
        const normalizedDoc = normalizeDocument(docValue);
        
        if (normalizedDoc.length >= 4) {
          const found = lookup.docMap.get(normalizedDoc) || lookup.docMap.get(String(Number(normalizedDoc)));
          if (found) {
            phone = found;
            matchType = 'DOC';
            return true;
          }
        }
        return false;
      };

      const tryNameMatch = () => {
        if (!nameKey) return false;
        const nameValue = row[nameKey];
        const normalizedName = normalizeName(nameValue);
        if (normalizedName.length > 3) {
          const found = lookup.nameMap.get(normalizedName);
          if (found) {
            phone = found;
            matchType = 'NAME';
            return true;
          }
        }
        return false;
      };

      if (priority === 'doc') {
        // Priority 1: Doc, Priority 2: Name
        if (!tryDocMatch()) {
          tryNameMatch();
        }
      } else {
        // Priority 1: Name, Priority 2: Doc
        if (!tryNameMatch()) {
          tryDocMatch();
        }
      }

      if (phone) {
        digital.push({
          ...row,
          _system_phone: phone,
          _system_status: 'DIGITAL',
          _system_match_type: matchType
        });
      } else {
        // If we have doc key but no phone, or no doc key and no phone
        if (docKey) {
           physical.push({ ...row, _system_status: 'PHYSICAL' });
        } else {
           physical.push({ ...row, _system_status: 'PHYSICAL_NO_KEY' });
        }
      }
    });

    return { digital, physical, matchedColumn };
  };

  const getLookupMaps = () => {
    const savedContacts = getContacts();
    const docMap = new Map<string, string>();
    const nameMap = new Map<string, string>();

    savedContacts.forEach(c => {
      // Build Doc Map
      const cleanDoc = normalizeDocument(c.document);
      if (cleanDoc) {
        docMap.set(cleanDoc, c.phone);
        const numericDoc = String(Number(cleanDoc));
        if (numericDoc !== cleanDoc) {
          docMap.set(numericDoc, c.phone);
        }
      }

      // Build Name Map
      const cleanName = normalizeName(c.name);
      if (cleanName) {
        nameMap.set(cleanName, c.phone);
      }
    });
    return { docMap, nameMap };
  };

  const handleProcessFiles = async (files: FileList | null, isAppend: boolean = false) => {
    if (!files || files.length === 0) return;

    setIsProcessing(true);
    setError(null);

    try {
      const lookup = getLookupMaps();

      const processedFiles: string[] = [];
      let newDigital: IntimationRecord[] = [];
      let newPhysical: IntimationRecord[] = [];
      let lastMatchedColumn = '';

      // Process each file
      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        const data = await readFileData(file);
        
        if (data.length > 0) {
          const { digital, physical, matchedColumn } = classifyRecords(data, lookup, matchPriority);
          newDigital = [...newDigital, ...digital];
          newPhysical = [...newPhysical, ...physical];
          if (matchedColumn) lastMatchedColumn = matchedColumn;
          processedFiles.push(file.name);
        }
      }

      setResult(prev => {
        if (isAppend && prev) {
          return {
            digital: [...prev.digital, ...newDigital],
            physical: [...prev.physical, ...newPhysical],
            totalProcessed: prev.totalProcessed + newDigital.length + newPhysical.length,
            fileNames: [...prev.fileNames, ...processedFiles],
            processedAt: new Date().toLocaleString(),
            matchedColumn: prev.matchedColumn || lastMatchedColumn
          };
        } else {
          return {
            digital: newDigital,
            physical: newPhysical,
            totalProcessed: newDigital.length + newPhysical.length,
            fileNames: processedFiles,
            processedAt: new Date().toLocaleString(),
            matchedColumn: lastMatchedColumn
          };
        }
      });

    } catch (err: any) {
      setError(err.message || "Erro durante o processamento.");
    } finally {
      setIsProcessing(false);
      // Reset inputs
      if (mainFileInputRef.current) mainFileInputRef.current.value = '';
      if (appendFileInputRef.current) appendFileInputRef.current.value = '';
    }
  };

  const handleReclassify = () => {
    if (!result) return;
    setIsProcessing(true);
    
    try {
      const lookup = getLookupMaps();
      
      // Combine all existing records to re-evaluate
      const allRecords = [...result.digital, ...result.physical].map(r => {
        const clean = { ...r };
        delete clean._system_phone;
        delete clean._system_status;
        delete clean._system_match_type;
        return clean;
      });

      // Keep using the currently selected priority in state
      const { digital, physical } = classifyRecords(allRecords, lookup, matchPriority);

      setResult({
        ...result,
        digital,
        physical,
        processedAt: new Date().toLocaleString()
      });

    } catch (err: any) {
      setError("Erro ao reclassificar: " + err.message);
    } finally {
      setIsProcessing(false);
    }
  };

  const exportList = (type: 'digital' | 'physical') => {
    if (!result) return;
    
    const data = type === 'digital' ? result.digital : result.physical;
    
    const cleanData = data.map(row => {
      const newRow: any = { ...row };
      if (type === 'digital' && newRow._system_phone) {
        newRow['TELEFONE_VINCULADO'] = formatPhone(newRow._system_phone);
        newRow['TIPO_VINCULO'] = newRow._system_match_type === 'NAME' ? 'POR NOME' : 'POR CPF/CNPJ';
      }
      Object.keys(newRow).forEach(key => {
        if (key.startsWith('_')) delete newRow[key];
      });
      return newRow;
    });
    
    const ws = XLSX.utils.json_to_sheet(cleanData);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Resultados");
    
    const timestamp = new Date().toISOString().slice(0, 10);
    XLSX.writeFile(wb, `Intimacoes_${type.toUpperCase()}_${timestamp}.xlsx`);
  };

  const handleCopyColumn = (key: string) => {
    if (!result) return;
    const data = result[activeTab];
    const textToCopy = data.map(row => row[key] || '').join('\n');
    
    navigator.clipboard.writeText(textToCopy).then(() => {
      setCopiedColumn(key);
      setTimeout(() => setCopiedColumn(null), 2000);
    }).catch(err => {
      console.error('Failed to copy: ', err);
    });
  };

  const handleCopyPhone = (phone: string, index: number) => {
    const textToCopy = phone.replace(/\D/g, ''); // Copy raw numbers
    navigator.clipboard.writeText(textToCopy).then(() => {
      setCopiedRowIndex(index);
      setTimeout(() => setCopiedRowIndex(null), 2000);
    });
  };

  const getDisplayHeaders = (data: IntimationRecord[]) => {
    if (data.length === 0) return [];

    const sampleRow = data[0];
    const allKeys = Object.keys(sampleRow).filter(k => !k.startsWith('_'));
    
    // Define the specific groups we want to show, in order
    const groups = [
        // 1. Devedor (Nome)
        { 
            id: 'devedor', 
            terms: ['devedor', 'sacado', 'nome', 'cliente', 'razao', 'razão'],
            avoid: []
        },
        // 2. Apontamento 
        { 
            id: 'apontamento', 
            terms: ['nº apont', 'nr apont', 'nr. apont', 'num apont', 'apont', 'apontamento', 'protocolo'],
            avoid: ['dt', 'data', 'vencimento', 'motivo']
        },
        // 3. Título / Seu Número
        { 
            id: 'titulo', 
            terms: [
              'nº título', 'nº titulo', 'no titulo', 'no título', 
              'nr título', 'nr titulo', 'nr. título', 'nr. titulo',
              'num título', 'num titulo', 'número título', 'numero titulo',
              'seu numero', 'seu_numero', 
              'titulo', 'título', 
              'documento'
            ],
            // Added 'id ', 'id_' to avoid picking up database IDs like 'ID Título'
            avoid: ['dt', 'data', 'valor', 'vencimento', 'natureza', 'motivo', 'id ', 'id_'] 
        }
    ];

    const selectedHeaders: string[] = [];
    const usedKeys = new Set<string>();

    groups.forEach(group => {
        let match: string | undefined;
        
        for (const term of group.terms) {
            match = allKeys.find(key => {
                const lowerKey = key.toLowerCase();
                // Must include term
                if (!lowerKey.includes(term)) return false;
                // Must not be already used
                if (usedKeys.has(key)) return false;
                // Must not include avoid words
                if (group.avoid && group.avoid.some(bad => lowerKey.includes(bad))) return false;
                
                return true;
            });
            if (match) break; // Stop at the first (highest priority) term match
        }

        if (match) {
            selectedHeaders.push(match);
            usedKeys.add(match);
        }
    });

    // If we found nothing relevant (edge case), default to first few columns
    if (selectedHeaders.length === 0) {
        return allKeys.slice(0, 5);
    }

    return selectedHeaders;
  };

  if (!result) {
    return (
      <div className="max-w-2xl mx-auto space-y-6 animate-fade-in">
        <div className="text-center space-y-2">
          <h2 className="text-2xl font-bold text-slate-800">Processamento de Arquivo</h2>
          <p className="text-slate-500">
            Selecione como deseja vincular os contatos e envie seus arquivos.
          </p>
        </div>

        {/* Priority Selection */}
        <div className="bg-white rounded-xl shadow-sm border border-slate-200 p-4">
          <h3 className="text-sm font-semibold text-slate-700 mb-3 text-center uppercase tracking-wide">
            Critério de Vínculo (Prioridade)
          </h3>
          <div className="grid grid-cols-2 gap-4">
            <button
              onClick={() => setMatchPriority('doc')}
              className={`flex flex-col items-center justify-center p-4 rounded-lg border-2 transition-all ${
                matchPriority === 'doc'
                  ? 'border-primary-500 bg-primary-50 text-primary-700'
                  : 'border-slate-100 bg-slate-50 text-slate-500 hover:bg-slate-100 hover:border-slate-200'
              }`}
            >
              <FileText className="h-6 w-6 mb-2" />
              <span className="font-medium">CPF / CNPJ</span>
              <span className="text-xs mt-1 opacity-75">Priorizar Documento</span>
            </button>
            <button
              onClick={() => setMatchPriority('name')}
              className={`flex flex-col items-center justify-center p-4 rounded-lg border-2 transition-all ${
                matchPriority === 'name'
                  ? 'border-indigo-500 bg-indigo-50 text-indigo-700'
                  : 'border-slate-100 bg-slate-50 text-slate-500 hover:bg-slate-100 hover:border-slate-200'
              }`}
            >
              <User className="h-6 w-6 mb-2" />
              <span className="font-medium">Nome do Devedor</span>
              <span className="text-xs mt-1 opacity-75">Priorizar Nome</span>
            </button>
          </div>
        </div>

        <div className="bg-white rounded-xl shadow-lg border-2 border-dashed border-slate-300 p-12 text-center hover:border-primary-500 transition-colors cursor-pointer group"
             onClick={() => mainFileInputRef.current?.click()}>
          <input 
            type="file" 
            ref={mainFileInputRef} 
            className="hidden" 
            multiple
            accept=".txt, .csv, .xlsx, .xls"
            onChange={(e) => handleProcessFiles(e.target.files, false)}
          />
          <div className="w-20 h-20 bg-primary-50 text-primary-600 rounded-full flex items-center justify-center mx-auto mb-6 group-hover:scale-110 transition-transform">
             {isProcessing ? <RefreshCw className="h-10 w-10 animate-spin" /> : <Upload className="h-10 w-10" />}
          </div>
          <h3 className="text-lg font-semibold text-slate-700">
            {isProcessing ? 'Processando...' : 'Clique para selecionar arquivos'}
          </h3>
          <p className="text-sm text-slate-400 mt-2">Suporta múltiplos arquivos TXT, CSV e Excel</p>
        </div>

        {error && (
          <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg flex items-center">
            <AlertCircle className="h-5 w-5 mr-2" />
            {error}
          </div>
        )}
      </div>
    );
  }

  const displayHeaders = getDisplayHeaders(result[activeTab]);

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header Summary */}
      <div className="bg-white p-6 rounded-xl shadow-sm border border-slate-200 flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-800 flex items-center gap-2">
            <CheckCircle className="text-green-500 h-6 w-6" />
            Processamento Concluído
          </h2>
          <div className="flex flex-col gap-1 mt-2 text-sm text-slate-500">
             <p>Arquivos ({result.fileNames.length}): <span className="font-medium text-slate-700 truncate max-w-md inline-block align-bottom">{result.fileNames.join(', ')}</span></p>
             <p>Total Registros: <span className="font-medium text-slate-700">{result.totalProcessed}</span></p>
             <p className="flex items-center gap-1">
               Prioridade: 
               {matchPriority === 'doc' ? (
                 <span className="bg-blue-100 text-blue-700 text-xs px-2 py-0.5 rounded font-medium flex items-center gap-1"><FileText className="h-3 w-3"/> CPF/CNPJ</span>
               ) : (
                 <span className="bg-indigo-100 text-indigo-700 text-xs px-2 py-0.5 rounded font-medium flex items-center gap-1"><User className="h-3 w-3"/> Nome</span>
               )}
             </p>
          </div>
        </div>
        
        <div className="flex flex-wrap items-center gap-3 w-full md:w-auto">
           {/* Reclassify Button */}
           <button 
             onClick={handleReclassify}
             disabled={isProcessing}
             className="w-full md:w-auto text-indigo-700 bg-indigo-50 hover:bg-indigo-100 px-4 py-2 border border-indigo-200 rounded-lg transition-colors flex items-center justify-center gap-2 disabled:opacity-50"
             title={`Revisar classificação usando a prioridade atual: ${matchPriority === 'doc' ? 'CPF/CNPJ' : 'Nome'}`}
           >
             {isProcessing ? <RefreshCw className="h-4 w-4 animate-spin" /> : <Filter className="h-4 w-4" />}
             Revisar Classificação
           </button>

           {/* Add File Button */}
           <div className="relative">
              <input 
                type="file" 
                ref={appendFileInputRef} 
                className="hidden"
                multiple
                accept=".txt, .csv, .xlsx, .xls"
                onChange={(e) => handleProcessFiles(e.target.files, true)}
              />
              <button 
                onClick={() => appendFileInputRef.current?.click()}
                disabled={isProcessing}
                className="w-full md:w-auto text-primary-700 bg-primary-50 hover:bg-primary-100 px-4 py-2 border border-primary-200 rounded-lg transition-colors flex items-center justify-center gap-2 disabled:opacity-50"
              >
                {isProcessing ? <RefreshCw className="h-4 w-4 animate-spin" /> : <FolderPlus className="h-4 w-4" />}
                Adicionar Arquivo
              </button>
           </div>

          <button 
            onClick={() => setResult(null)} 
            className="w-full md:w-auto text-slate-600 hover:text-slate-900 px-4 py-2 border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors flex items-center justify-center gap-2"
          >
            <RefreshCw className="h-4 w-4" />
            Limpar / Novo
          </button>
        </div>
      </div>

      {/* Tabs & Content */}
      <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden min-h-[500px] flex flex-col">
        {/* Tab Headers */}
        <div className="flex border-b border-slate-200">
          <button 
            onClick={() => setActiveTab('digital')}
            className={`flex-1 py-4 text-center font-medium text-sm flex items-center justify-center gap-2 transition-colors border-b-2 ${
              activeTab === 'digital' 
                ? 'border-primary-500 text-primary-700 bg-primary-50/50' 
                : 'border-transparent text-slate-500 hover:text-slate-700 hover:bg-slate-50'
            }`}
          >
            <Smartphone className="h-4 w-4" />
            Digitais ({result.digital.length})
          </button>
          <button 
            onClick={() => setActiveTab('physical')}
            className={`flex-1 py-4 text-center font-medium text-sm flex items-center justify-center gap-2 transition-colors border-b-2 ${
              activeTab === 'physical' 
                ? 'border-amber-500 text-amber-700 bg-amber-50/50' 
                : 'border-transparent text-slate-500 hover:text-slate-700 hover:bg-slate-50'
            }`}
          >
            <Mail className="h-4 w-4" />
            Físicas ({result.physical.length})
          </button>
        </div>

        {/* Toolbar */}
        <div className="p-4 bg-slate-50 border-b border-slate-100 flex flex-col md:flex-row justify-between items-center gap-4">
          <p className="text-sm text-slate-500 hidden md:block">
            Selecione a lista para baixar o relatório Excel (.xlsx) ou use o ícone na tabela para copiar os dados.
          </p>
          <div className="flex flex-col sm:flex-row gap-3 w-full md:w-auto">
            <button 
              onClick={() => exportList('digital')}
              disabled={result.digital.length === 0}
              className="flex items-center justify-center gap-2 bg-green-600 text-white px-4 py-2 rounded-lg hover:bg-green-700 transition-colors text-sm font-medium disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <Download className="h-4 w-4" />
              Baixar Digitais ({result.digital.length})
            </button>
            <button 
              onClick={() => exportList('physical')}
              disabled={result.physical.length === 0}
              className="flex items-center justify-center gap-2 bg-amber-600 text-white px-4 py-2 rounded-lg hover:bg-amber-700 transition-colors text-sm font-medium disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <Download className="h-4 w-4" />
              Baixar Físicas ({result.physical.length})
            </button>
          </div>
        </div>

        {/* Table Preview */}
        <div className="flex-1 overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 text-slate-500 text-xs uppercase font-semibold">
                 {displayHeaders.map(key => (
                      <th key={key} className={`px-6 py-4 border-b border-slate-100 ${key === result.matchedColumn ? 'bg-blue-50 text-blue-700' : ''}`}>
                        <div className="flex items-center justify-between gap-2 group">
                          <span className="truncate">
                            {key} {key === result.matchedColumn && '(Chave)'}
                          </span>
                          <button 
                            onClick={() => handleCopyColumn(key)}
                            className="text-slate-400 hover:text-primary-600 opacity-0 group-hover:opacity-100 transition-opacity p-1 rounded hover:bg-slate-200"
                            title="Copiar todos os valores desta coluna para a área de transferência"
                          >
                            {copiedColumn === key ? <Check className="h-4 w-4 text-green-500" /> : <Copy className="h-4 w-4" />}
                          </button>
                        </div>
                      </th>
                    ))
                 }
                 {activeTab === 'digital' && <th className="px-6 py-4 border-b border-slate-100 bg-green-50 text-green-700">Telefone (Banco)</th>}
              </tr>
            </thead>
            <tbody>
              {result[activeTab].length === 0 ? (
                <tr>
                  <td colSpan={displayHeaders.length + 1} className="px-6 py-12 text-center text-slate-400">
                    <div className="flex flex-col items-center gap-2">
                      <SearchX className="h-8 w-8 opacity-50" />
                      Nenhum registro encontrado nesta categoria.
                    </div>
                  </td>
                </tr>
              ) : (
                result[activeTab].slice(0, 50).map((row, idx) => (
                  <tr key={idx} className="hover:bg-slate-50/80 border-b border-slate-50">
                    {displayHeaders.map((key) => (
                        <td key={key} className={`px-6 py-3 text-sm text-slate-600 truncate max-w-xs ${key === result.matchedColumn ? 'font-medium text-slate-900 bg-blue-50/30' : ''}`} title={String(row[key] || '')}>
                          {String(row[key] || '-')}
                        </td>
                      ))
                    }
                    {activeTab === 'digital' && (
                      <td className="px-6 py-3 text-sm text-green-700 font-medium bg-green-50/30">
                        <div className="flex flex-col items-start">
                          <button 
                            onClick={() => handleCopyPhone(row._system_phone, idx)}
                            className="flex items-center gap-2 group hover:bg-green-100 px-2 py-1 rounded transition-colors text-left"
                            title="Copiar apenas os números do telefone"
                          >
                            <Database className="h-3 w-3 opacity-50" />
                            <span>{formatPhone(row._system_phone)}</span>
                            {copiedRowIndex === idx ? (
                                <Check className="h-3 w-3 text-green-600" />
                            ) : (
                                <Copy className="h-3 w-3 opacity-0 group-hover:opacity-100 text-slate-400 hover:text-green-600" />
                            )}
                          </button>
                          {row._system_match_type === 'NAME' ? (
                             <span className="text-[10px] bg-indigo-100 text-indigo-700 px-1 rounded inline-block w-fit mt-1 flex items-center gap-1">
                               <UserCheck className="h-3 w-3" /> Por Nome
                             </span>
                          ) : (
                             <span className="text-[10px] bg-blue-100 text-blue-700 px-1 rounded inline-block w-fit mt-1 flex items-center gap-1">
                               <FileText className="h-3 w-3" /> Por CPF
                             </span>
                          )}
                        </div>
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
          {result[activeTab].length > 50 && (
            <div className="p-4 text-center text-slate-400 text-sm bg-slate-50 border-t border-slate-100">
              Exibindo os primeiros 50 registros. Exporte o arquivo Excel para ver todos os registros de todos os arquivos.
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default FileProcessor;