import { Contact } from '../types';
import { normalizeDocument } from '../utils/formatters';

const STORAGE_KEY_CONTACTS = 'intimacoes_contacts';

// Helper to generate ID if missing
const generateId = () => Date.now().toString(36) + Math.random().toString(36).substr(2);

export const getContacts = (): Contact[] => {
  try {
    const stored = localStorage.getItem(STORAGE_KEY_CONTACTS);
    if (!stored) return [];
    
    const contacts: Contact[] = JSON.parse(stored);
    
    // Self-healing: Ensure all contacts have an ID (for legacy data support)
    let modified = false;
    const validContacts = contacts.map(c => {
      if (!c.id) {
        c.id = generateId();
        modified = true;
      }
      return c;
    });

    if (modified) {
      localStorage.setItem(STORAGE_KEY_CONTACTS, JSON.stringify(validContacts));
    }

    return validContacts;
  } catch (e) {
    console.error("Failed to load contacts", e);
    return [];
  }
};

export const saveContact = (contact: Contact): void => {
  const contacts = getContacts();
  // Normalize document before checking/saving
  contact.document = normalizeDocument(contact.document);
  
  const existingIndex = contacts.findIndex(c => c.document === contact.document);
  
  if (existingIndex >= 0) {
    // Update - preserve ID if not provided in update (though it should be)
    const existing = contacts[existingIndex];
    contacts[existingIndex] = { ...existing, ...contact, id: existing.id };
  } else {
    // Create
    if (!contact.id) contact.id = generateId();
    contacts.push(contact);
  }
  
  localStorage.setItem(STORAGE_KEY_CONTACTS, JSON.stringify(contacts));
};

// Changed to delete by ID for safety
export const deleteContact = (id: string): void => {
  const contacts = getContacts();
  const filtered = contacts.filter(c => c.id !== id);
  localStorage.setItem(STORAGE_KEY_CONTACTS, JSON.stringify(filtered));
};

export const deleteAllContacts = (): void => {
  localStorage.removeItem(STORAGE_KEY_CONTACTS);
  // Also explicitly set to empty array to ensure consistency
  localStorage.setItem(STORAGE_KEY_CONTACTS, '[]'); 
};

export const findContactByDocument = (document: string): Contact | undefined => {
  const contacts = getContacts();
  const normalizedDoc = normalizeDocument(document);
  return contacts.find(c => c.document === normalizedDoc);
};

export const bulkImportContacts = (newContacts: Contact[]) => {
    const current = getContacts();
    // Create a map for faster lookup/merge
    const map = new Map(current.map(c => [c.document, c]));
    
    newContacts.forEach(c => {
        c.document = normalizeDocument(c.document);
        if(c.document) {
            // Ensure imported contacts have IDs
            if (!c.id) c.id = generateId();
            
            // If updating, preserve original ID
            const existing = map.get(c.document);
            if (existing) {
                map.set(c.document, { ...c, id: existing.id });
            } else {
                map.set(c.document, c);
            }
        }
    });
    
    localStorage.setItem(STORAGE_KEY_CONTACTS, JSON.stringify(Array.from(map.values())));
}