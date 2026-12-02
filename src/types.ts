export type CurrencyCode = 'INR' | 'USD' | 'EUR' | 'GBP';

export type WarrantyDurationUnit = 'days' | 'months' | 'years' | 'custom' | 'none';

export type WarrantyStatus = 'Active' | 'Expiring Soon' | 'Expired' | 'No Warranty';

export type AppTab = 'home' | 'products' | 'settings';

export type ProductFilter =
  | 'All Products'
  | 'Active Warranty'
  | 'Expiring Soon'
  | 'Expired Warranty'
  | 'No Warranty Information';

export interface UserProfile {
  uid: string;
  email: string;
  displayName?: string;
  photoURL?: string;
  currency: CurrencyCode;
  darkMode: boolean;
  remindersEnabled: boolean;
  reminderIntervals: number[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Product {
  id: string;
  userId: string;
  productName: string;
  brand: string;
  modelNumber: string;
  sellerName: string;
  purchaseDate: string;
  purchasePrice: number;
  currency: CurrencyCode | string;
  invoiceNumber: string;
  receiptUrl: string;
  thumbnailUrl: string;
  warrantyType: string;
  warrantyDuration: string;
  warrantyDurationValue: number;
  warrantyDurationUnit: WarrantyDurationUnit;
  warrantyStartDate: string;
  warrantyExpiryDate: string;
  warrantyStatus: WarrantyStatus;
  warrantyProvider: string;
  warrantyTerms: string;
  warrantyDocumentUrls: string[];
  notes: string;
  isDemo: boolean;
  reminderIntervals: number[];
  sentReminders: string[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ProductInput {
  productName: string;
  brand: string;
  modelNumber: string;
  sellerName: string;
  purchaseDate: string;
  purchasePrice: number;
  currency: CurrencyCode | string;
  invoiceNumber: string;
  receiptUrl: string;
  thumbnailUrl: string;
  warrantyType: string;
  warrantyDuration: string;
  warrantyDurationValue: number;
  warrantyDurationUnit: WarrantyDurationUnit;
  warrantyStartDate: string;
  warrantyExpiryDate: string;
  warrantyProvider: string;
  warrantyTerms: string;
  warrantyDocumentUrls: string[];
  notes: string;
  isDemo?: boolean;
  reminderIntervals: number[];
  sentReminders?: string[];
}

export interface UserFileRecord {
  id: string;
  userId: string;
  productId: string;
  fileName: string;
  mimeType: string;
  docCategory: 'receipt' | 'warranty' | 'other';
  dataUrl: string;
  sizeBytes: number;
}

export interface ExtractedBillItem {
  productName: string;
  brand: string;
  modelNumber: string;
  purchasePrice: number;
  warrantyDurationValue: number;
  warrantyDurationUnit: 'days' | 'months' | 'years' | 'none';
  warrantyStartDate: string;
  warrantyExpiryDate: string;
  confidenceNote: string;
}

export interface ExtractedBillResponse {
  sellerName: string;
  purchaseDate: string;
  currency: string;
  invoiceNumber: string;
  items: ExtractedBillItem[];
}

export interface ExtractedWarrantyResponse {
  productName: string;
  brand: string;
  modelNumber: string;
  warrantyProvider: string;
  warrantyType: string;
  warrantyDurationValue: number;
  warrantyDurationUnit: 'days' | 'months' | 'years' | 'none';
  warrantyStartDate: string;
  warrantyExpiryDate: string;
  warrantyTerms: string;
}
