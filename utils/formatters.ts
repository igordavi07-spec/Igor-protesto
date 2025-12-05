export const normalizeDocument = (doc: string | number | undefined): string => {
  if (doc === undefined || doc === null) return '';
  return String(doc).replace(/[^0-9]/g, '');
};

export const normalizeName = (name: string | undefined): string => {
  if (!name) return '';
  return String(name).trim().toUpperCase().replace(/\s+/g, ' ');
};

export const formatDocument = (doc: string): string => {
  const cleaned = normalizeDocument(doc);
  
  if (cleaned.length === 11) {
    // CPF
    return cleaned.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4');
  } else if (cleaned.length === 14) {
    // CNPJ
    return cleaned.replace(/(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})/, '$1.$2.$3/$4-$5');
  }
  
  return doc;
};

export const formatPhone = (phone: string): string => {
  const cleaned = phone.replace(/\D/g, '');
  if (cleaned.length === 11) {
    return cleaned.replace(/(\d{2})(\d{5})(\d{4})/, '($1) $2-$3');
  } else if (cleaned.length === 10) {
    return cleaned.replace(/(\d{2})(\d{4})(\d{4})/, '($1) $2-$3');
  }
  return phone;
};

// Heuristic to find the document column in a row object based on HEADER NAME
export const findDocumentColumn = (row: any): string | null => {
  if (!row) return null;
  const keys = Object.keys(row);
  const searchTerms = [
    'cpf', 'cnpj', 'cpf/cnpj', 'cpf_cnpj', 'documento', 'doc', 
    'identificacao', 'id_pessoa', 'cgc', 'cic', 'ni', 'n_documento',
    'cpf_cliente', 'cnpj_cliente', 'devedor_cpf', 'devedor_cnpj'
  ];
  
  // 1. Exact match (insensitive)
  for (const key of keys) {
    if (searchTerms.includes(key.toLowerCase().trim())) {
      return key;
    }
  }
  
  // 2. Partial match (starts with or contains distinct terms)
  for (const key of keys) {
    const lowerKey = key.toLowerCase();
    if (
      (lowerKey.includes('cpf') || lowerKey.includes('cnpj')) && 
      !lowerKey.includes('data') // Avoid 'data_documento'
    ) {
      return key;
    }
  }
  
  return null;
};

export const findPhoneColumn = (row: any): string | null => {
  if (!row) return null;
  const keys = Object.keys(row);
  const searchTerms = ['telefone', 'celular', 'fone', 'cel', 'tel', 'whatsapp', 'contato', 'movel', 'phone', 'mobile'];
  
  for (const key of keys) {
    const lowerKey = key.toLowerCase().trim();
    if (searchTerms.some(term => lowerKey.includes(term))) {
      return key;
    }
  }
  return null;
};

export const findNameColumn = (row: any): string | null => {
  if (!row) return null;
  const keys = Object.keys(row);
  const searchTerms = ['nome', 'razao', 'razão', 'cliente', 'devedor', 'sacado', 'pessoa', 'empresa', 'name', 'nom'];
  
  for (const key of keys) {
    const lowerKey = key.toLowerCase().trim();
    if (searchTerms.some(term => lowerKey.includes(term)) && !lowerKey.includes('arquivo')) {
      return key;
    }
  }
  return null;
};

// ADVANCED: Detect columns by analyzing the CONTENT of the first few rows
// Returns the best matching key for doc and phone
export const detectColumnsByContent = (data: any[]): { docCol: string | null, phoneCol: string | null, nameCol: string | null } => {
  if (!data || data.length === 0) return { docCol: null, phoneCol: null, nameCol: null };

  const keys = Object.keys(data[0]);
  const sampleSize = Math.min(data.length, 10);
  const sample = data.slice(0, sampleSize);

  const scores: Record<string, { doc: number, phone: number, name: number }> = {};

  keys.forEach(key => {
    scores[key] = { doc: 0, phone: 0, name: 0 };
    
    sample.forEach(row => {
      const val = String(row[key] || '').trim();
      const cleanVal = val.replace(/\D/g, '');

      // Check for Document (CPF/CNPJ)
      // 11 or 14 digits, usually.
      if (cleanVal.length === 11 || cleanVal.length === 14) {
        scores[key].doc += 2; // Strong signal
      } else if (cleanVal.length > 8 && cleanVal.length < 15) {
         scores[key].doc += 1; // Weak signal
      }

      // Check for Phone
      // 10 or 11 digits, often starts with 8 or 9 (cell) or area code
      // Must distinguish from CPF. CPFs usually don't start with 0 in file exports (int) but strings might.
      // Phones often have specific formatting characters like () or - different from dots.
      if ((cleanVal.length === 10 || cleanVal.length === 11)) {
        // If it looks like a phone (starts with 1-9)
        scores[key].phone += 1;
        if (val.includes('(') || val.includes('-')) {
             scores[key].phone += 2; // formatting suggests phone
        }
      }

      // Check for Name
      // Contains letters, spaces, length > 3, few numbers
      if (val.length > 3 && /[a-zA-Z]/.test(val) && !/\d{4,}/.test(val)) {
          scores[key].name += 1;
      }
    });
  });

  // Find highest scores
  let bestDocKey = null;
  let maxDocScore = 0;
  
  let bestPhoneKey = null;
  let maxPhoneScore = 0;

  let bestNameKey = null;
  let maxNameScore = 0;

  keys.forEach(key => {
    if (scores[key].doc > maxDocScore) {
      maxDocScore = scores[key].doc;
      bestDocKey = key;
    }
    // Only consider it a phone if it's NOT the best doc key (avoid conflict)
    // We'll re-evaluate conflicts after
    if (scores[key].phone > maxPhoneScore) {
      maxPhoneScore = scores[key].phone;
      bestPhoneKey = key;
    }

    if (scores[key].name > maxNameScore) {
        maxNameScore = scores[key].name;
        bestNameKey = key;
    }
  });

  // Conflict resolution: If Doc and Phone selected the same key, give priority to Doc (stricter length)
  if (bestDocKey === bestPhoneKey && bestDocKey !== null) {
      // Find second best phone
      let secondBestPhoneKey = null;
      let secondMaxPhoneScore = 0;
      keys.forEach(key => {
          if (key !== bestDocKey && scores[key].phone > secondMaxPhoneScore) {
              secondMaxPhoneScore = scores[key].phone;
              secondBestPhoneKey = key;
          }
      });
      bestPhoneKey = secondBestPhoneKey;
  }

  // Fallback to name match if scores are low (content detection failed, trust headers)
  if (maxDocScore < 2) bestDocKey = findDocumentColumn(data[0]);
  if (maxPhoneScore < 2) bestPhoneKey = findPhoneColumn(data[0]);
  if (maxNameScore < 2) bestNameKey = findNameColumn(data[0]);

  return { docCol: bestDocKey, phoneCol: bestPhoneKey, nameCol: bestNameKey };
};