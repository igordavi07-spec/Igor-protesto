export interface Contact {
  id: string;
  name: string;
  document: string; // CPF or CNPJ (normalized)
  phone: string;
  createdAt: string;
}

export interface IntimationRecord {
  [key: string]: any; // Allows dynamic fields from CSV/Excel
}

export interface ProcessingResult {
  digital: IntimationRecord[];
  physical: IntimationRecord[];
  totalProcessed: number;
  fileNames: string[]; // List of processed files
  processedAt: string;
  matchedColumn: string; // The column name identified as the key (from the first file)
}

export type ViewState = 'dashboard' | 'contacts' | 'processor';

export enum DocumentType {
  CPF = 'CPF',
  CNPJ = 'CNPJ',
  UNKNOWN = 'UNKNOWN'
}