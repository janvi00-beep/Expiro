import React, { useEffect, useRef, useState } from 'react';
import {
  Camera,
  Check,
  FileText,
  ImagePlus,
  Loader2,
  Plus,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type {
  CurrencyCode,
  Product,
  ProductInput,
  UserProfile,
  WarrantyDurationUnit,
} from '../types';
import { createProduct, DEFAULT_REMINDER_INTERVALS, updateProduct } from '../services/firestoreService';
import { extractBillWithAI } from '../services/geminiService';
import {
  linkFileToProduct,
  prepareDocumentFile,
  type ProcessedUpload,
  uploadUserDocument,
} from '../services/storageService';
import {
  calculateWarrantyExpiryDate,
  formatDurationLabel,
  getTodayIsoDate,
  isValidIsoDate,
} from '../utils/warranty';

interface DraftProductForm {
  key: string;
  include: boolean;
  productName: string;
  brand: string;
  modelNumber: string;
  sellerName: string;
  purchaseDate: string;
  purchasePrice: string;
  currency: CurrencyCode | string;
  invoiceNumber: string;
  warrantyType: string;
  warrantyDurationValue: string;
  warrantyDurationUnit: WarrantyDurationUnit;
  warrantyStartDate: string;
  warrantyExpiryDate: string;
  warrantyExpiryManual: boolean;
  warrantyProvider: string;
  warrantyTerms: string;
  notes: string;
  confidenceNote: string;
}

function createEmptyDraft(currency: CurrencyCode): DraftProductForm {
  const today = getTodayIsoDate();
  return {
    key: Math.random().toString(36).slice(2),
    include: true,
    productName: '',
    brand: '',
    modelNumber: '',
    sellerName: '',
    purchaseDate: today,
    purchasePrice: '',
    currency,
    invoiceNumber: '',
    warrantyType: 'Manufacturer',
    warrantyDurationValue: '1',
    warrantyDurationUnit: 'years',
    warrantyStartDate: today,
    warrantyExpiryDate: calculateWarrantyExpiryDate(today, 1, 'years'),
    warrantyExpiryManual: false,
    warrantyProvider: '',
    warrantyTerms: '',
    notes: '',
    confidenceNote: '',
  };
}

function productToDraft(product: Product): DraftProductForm {
  return {
    key: product.id,
    include: true,
    productName: product.productName,
    brand: product.brand,
    modelNumber: product.modelNumber,
    sellerName: product.sellerName,
    purchaseDate: product.purchaseDate || getTodayIsoDate(),
    purchasePrice: product.purchasePrice ? String(product.purchasePrice) : '',
    currency: product.currency || 'INR',
    invoiceNumber: product.invoiceNumber,
    warrantyType: product.warrantyType || 'Manufacturer',
    warrantyDurationValue: product.warrantyDurationValue
      ? String(product.warrantyDurationValue)
      : '',
    warrantyDurationUnit: product.warrantyDurationUnit || 'none',
    warrantyStartDate: product.warrantyStartDate || product.purchaseDate || '',
    warrantyExpiryDate: product.warrantyExpiryDate || '',
    warrantyExpiryManual: product.warrantyDurationUnit === 'custom',
    warrantyProvider: product.warrantyProvider || '',
    warrantyTerms: product.warrantyTerms || '',
    notes: product.notes || '',
    confidenceNote: '',
  };
}

interface AddPurchaseModalProps {
  uid: string;
  profile: UserProfile | null;
  initialMode?: 'scan' | 'manual';
  editingProduct?: Product | null;
  onClose: () => void;
  onSaved: (createdProductId?: string) => void;
}

export const AddPurchaseModal: React.FC<AddPurchaseModalProps> = ({
  uid,
  profile,
  initialMode = 'scan',
  editingProduct = null,
  onClose,
  onSaved,
}) => {
  const defaultCurrency: CurrencyCode = profile?.currency || 'INR';
  const [mode, setMode] = useState<'scan' | 'manual'>(editingProduct ? 'manual' : initialMode);
  const [drafts, setDrafts] = useState<DraftProductForm[]>(() =>
    editingProduct ? [productToDraft(editingProduct)] : [createEmptyDraft(defaultCurrency)]
  );
  const [activeIndex, setActiveIndex] = useState(0);

  const [billFile, setBillFile] = useState<ProcessedUpload | null>(null);
  const [warrantyFile, setWarrantyFile] = useState<ProcessedUpload | null>(null);

  const [scanning, setScanning] = useState(false);
  const [scannedOnce, setScannedOnce] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const cameraInputRef = useRef<HTMLInputElement>(null);
  const galleryInputRef = useRef<HTMLInputElement>(null);
  const pdfInputRef = useRef<HTMLInputElement>(null);
  const warrantyInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (activeIndex >= drafts.length) {
      setActiveIndex(Math.max(0, drafts.length - 1));
    }
  }, [drafts.length, activeIndex]);

  const currentDraft = drafts[activeIndex] || drafts[0];

  const updateCurrentDraft = (patch: Partial<DraftProductForm>) => {
    setDrafts((prev) =>
      prev.map((d, idx) => {
        if (idx !== activeIndex) return d;
        const next = { ...d, ...patch };

        // Keep warrantyStartDate synced to purchaseDate if user hasn't explicitly diverged
        if (
          patch.purchaseDate !== undefined &&
          (!d.warrantyStartDate || d.warrantyStartDate === d.purchaseDate)
        ) {
          next.warrantyStartDate = patch.purchaseDate;
        }

        // Auto-recompute warrantyExpiryDate unless manually overridden or custom/none
        if (
          !next.warrantyExpiryManual &&
          next.warrantyDurationUnit !== 'custom' &&
          next.warrantyDurationUnit !== 'none'
        ) {
          const val = Number(next.warrantyDurationValue) || 0;
          const baseStart = next.warrantyStartDate || next.purchaseDate;
          if (val > 0 && isValidIsoDate(baseStart)) {
            next.warrantyExpiryDate = calculateWarrantyExpiryDate(
              baseStart,
              val,
              next.warrantyDurationUnit
            );
          } else {
            next.warrantyExpiryDate = '';
          }
        }

        if (patch.warrantyDurationUnit === 'none') {
          next.warrantyExpiryDate = '';
          next.warrantyDurationValue = '0';
          next.warrantyExpiryManual = false;
        }

        return next;
      })
    );
  };

  const handleBillSelected = async (file: File | undefined, runAI: boolean) => {
    if (!file) return;
    setError('');
    try {
      const prepared = await prepareDocumentFile(file);
      setBillFile(prepared);

      if (runAI) {
        setScanning(true);
        const extracted = await extractBillWithAI(prepared.aiDataUrl, prepared.aiMimeType);
        const items = extracted.items?.length
          ? extracted.items
          : [
              {
                productName: '',
                brand: '',
                modelNumber: '',
                purchasePrice: 0,
                warrantyDurationValue: 0,
                warrantyDurationUnit: 'none' as const,
                warrantyStartDate: '',
                warrantyExpiryDate: '',
                confidenceNote: 'No distinct line items detected. Fill product details below.',
              },
            ];

        const baseDate = isValidIsoDate(extracted.purchaseDate)
          ? extracted.purchaseDate
          : getTodayIsoDate();

        const mappedDrafts: DraftProductForm[] = items.map((item) => {
          const unit: WarrantyDurationUnit = item.warrantyDurationUnit || 'none';
          const val = Number(item.warrantyDurationValue) || 0;
          const start = isValidIsoDate(item.warrantyStartDate)
            ? item.warrantyStartDate
            : baseDate;
          let expiry = isValidIsoDate(item.warrantyExpiryDate) ? item.warrantyExpiryDate : '';
          if (!expiry && unit !== 'none' && val > 0) {
            expiry = calculateWarrantyExpiryDate(start, val, unit);
          }

          return {
            key: Math.random().toString(36).slice(2),
            include: true,
            productName: item.productName || '',
            brand: item.brand || '',
            modelNumber: item.modelNumber || '',
            sellerName: extracted.sellerName || '',
            purchaseDate: baseDate,
            purchasePrice: item.purchasePrice ? String(item.purchasePrice) : '',
            currency: (extracted.currency as CurrencyCode) || defaultCurrency,
            invoiceNumber: extracted.invoiceNumber || '',
            warrantyType: 'Manufacturer',
            warrantyDurationValue: val > 0 ? String(val) : unit === 'none' ? '0' : '1',
            warrantyDurationUnit: unit,
            warrantyStartDate: start,
            warrantyExpiryDate: expiry,
            warrantyExpiryManual: Boolean(item.warrantyExpiryDate),
            warrantyProvider: item.brand || '',
            warrantyTerms: '',
            notes: '',
            confidenceNote: item.confidenceNote || '',
          };
        });

        setDrafts(mappedDrafts);
        setActiveIndex(0);
        setScannedOnce(true);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to process purchase bill.');
    } finally {
      setScanning(false);
    }
  };

  const handleWarrantySelected = async (file: File | undefined) => {
    if (!file) return;
    setError('');
    try {
      const prepared = await prepareDocumentFile(file);
      setWarrantyFile(prepared);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load warranty document.');
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    const selectedDrafts = drafts.filter((d) => d.include);
    if (selectedDrafts.length === 0) {
      setError('Select at least one product to save.');
      return;
    }

    for (const d of selectedDrafts) {
      if (!d.productName.trim()) {
        setError('Every selected product must have a product name.');
        return;
      }
      if (d.purchaseDate && !isValidIsoDate(d.purchaseDate)) {
        setError(`Invalid purchase date for "${d.productName}".`);
        return;
      }
      if (d.warrantyExpiryDate && !isValidIsoDate(d.warrantyExpiryDate)) {
        setError(`Invalid warranty expiry date for "${d.productName}".`);
        return;
      }
    }

    setSaving(true);
    try {
      let receiptUrl = editingProduct?.receiptUrl || '';
      let thumbnailUrl = editingProduct?.thumbnailUrl || '';
      let uploadedReceiptFileId: string | undefined;

      if (billFile) {
        const res = await uploadUserDocument(uid, 'receipt', billFile, editingProduct?.id || '');
        receiptUrl = res.url;
        uploadedReceiptFileId = res.fileId;
        if (billFile.thumbnailDataUrl) {
          // Upload lightweight thumbnail or reuse receipt image reference
          thumbnailUrl = res.url;
        }
      }

      let warrantyUrl = '';
      let uploadedWarrantyFileId: string | undefined;
      if (warrantyFile) {
        const res = await uploadUserDocument(uid, 'warranty', warrantyFile, editingProduct?.id || '');
        warrantyUrl = res.url;
        uploadedWarrantyFileId = res.fileId;
      }

      if (editingProduct) {
        const d = selectedDrafts[0];
        const durationVal = Math.max(0, Number(d.warrantyDurationValue) || 0);
        const existingDocs = editingProduct.warrantyDocumentUrls || [];
        const updatedDocs = warrantyUrl ? [...existingDocs, warrantyUrl] : existingDocs;

        await updateProduct(editingProduct.id, editingProduct, {
          productName: d.productName.trim(),
          brand: d.brand.trim(),
          modelNumber: d.modelNumber.trim(),
          sellerName: d.sellerName.trim(),
          purchaseDate: d.purchaseDate,
          purchasePrice: Math.max(0, Number(d.purchasePrice) || 0),
          currency: d.currency || defaultCurrency,
          invoiceNumber: d.invoiceNumber.trim(),
          receiptUrl,
          thumbnailUrl,
          warrantyType: d.warrantyType,
          warrantyDurationValue: durationVal,
          warrantyDurationUnit: d.warrantyDurationUnit,
          warrantyDuration: formatDurationLabel(
            durationVal,
            d.warrantyDurationUnit,
            d.warrantyExpiryDate
          ),
          warrantyStartDate: d.warrantyStartDate,
          warrantyExpiryDate: d.warrantyExpiryDate,
          warrantyProvider: d.warrantyProvider.trim(),
          warrantyTerms: d.warrantyTerms.trim(),
          warrantyDocumentUrls: updatedDocs,
          notes: d.notes.trim(),
        });
        onSaved(editingProduct.id);
        return;
      }

      let firstCreatedId = '';
      for (const d of selectedDrafts) {
        const durationVal = Math.max(0, Number(d.warrantyDurationValue) || 0);
        const input: ProductInput = {
          productName: d.productName.trim(),
          brand: d.brand.trim(),
          modelNumber: d.modelNumber.trim(),
          sellerName: d.sellerName.trim(),
          purchaseDate: d.purchaseDate || getTodayIsoDate(),
          purchasePrice: Math.max(0, Number(d.purchasePrice) || 0),
          currency: d.currency || defaultCurrency,
          invoiceNumber: d.invoiceNumber.trim(),
          receiptUrl,
          thumbnailUrl,
          warrantyType: d.warrantyType,
          warrantyDurationValue: durationVal,
          warrantyDurationUnit: d.warrantyDurationUnit,
          warrantyDuration: formatDurationLabel(
            durationVal,
            d.warrantyDurationUnit,
            d.warrantyExpiryDate
          ),
          warrantyStartDate: d.warrantyStartDate,
          warrantyExpiryDate: d.warrantyExpiryDate,
          warrantyProvider: d.warrantyProvider.trim(),
          warrantyTerms: d.warrantyTerms.trim(),
          warrantyDocumentUrls: warrantyUrl ? [warrantyUrl] : [],
          notes: d.notes.trim(),
          isDemo: false,
          reminderIntervals: profile?.reminderIntervals?.length
            ? profile.reminderIntervals
            : [...DEFAULT_REMINDER_INTERVALS],
          sentReminders: [],
        };

        const createdId = await createProduct(uid, input);
        if (!firstCreatedId) {
          firstCreatedId = createdId;
          if (uploadedReceiptFileId) await linkFileToProduct(uploadedReceiptFileId, createdId);
          if (uploadedWarrantyFileId) await linkFileToProduct(uploadedWarrantyFileId, createdId);
        }
      }

      onSaved(firstCreatedId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save purchase.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-end sm:items-center justify-center sm:p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full sm:max-w-2xl max-h-[92vh] rounded-t-3xl sm:rounded-3xl bg-white dark:bg-[#131C31] border border-slate-200 dark:border-slate-800 shadow-xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
          <div>
            <h2 className="text-lg font-bold text-[#0F1E3D] dark:text-white">
              {editingProduct ? 'Edit Product' : 'Add Purchase'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {editingProduct
                ? 'Update purchase or warranty details.'
                : 'Scan a GST bill with AI or enter purchase details manually.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Mode Switcher (Hidden when editing existing product) */}
        {!editingProduct && (
          <div className="px-5 pt-3 shrink-0">
            <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-900">
              <button
                type="button"
                onClick={() => setMode('scan')}
                className={`min-h-[40px] rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors ${
                  mode === 'scan'
                    ? 'bg-white dark:bg-[#1B2742] text-[#0F1E3D] dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5 text-[#6C5CE7]" />
                AI Bill Scanner
              </button>
              <button
                type="button"
                onClick={() => setMode('manual')}
                className={`min-h-[40px] rounded-lg text-xs font-semibold transition-colors ${
                  mode === 'manual'
                    ? 'bg-white dark:bg-[#1B2742] text-[#0F1E3D] dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                Manual Entry
              </button>
            </div>
          </div>
        )}

        {/* Scrollable Form Body */}
        <form id="add-purchase-form" onSubmit={handleSave} className="flex-1 overflow-y-auto p-5 space-y-5">
          {error && (
            <div className="rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 p-3 text-xs text-red-700 dark:text-red-300">
              {error}
            </div>
          )}

          {/* Hidden File Inputs */}
          <input
            ref={cameraInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            className="hidden"
            onChange={(e) => handleBillSelected(e.target.files?.[0], mode === 'scan')}
          />
          <input
            ref={galleryInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => handleBillSelected(e.target.files?.[0], mode === 'scan')}
          />
          <input
            ref={pdfInputRef}
            type="file"
            accept="application/pdf"
            className="hidden"
            onChange={(e) => handleBillSelected(e.target.files?.[0], mode === 'scan')}
          />
          <input
            ref={warrantyInputRef}
            type="file"
            accept="image/*,application/pdf"
            className="hidden"
            onChange={(e) => handleWarrantySelected(e.target.files?.[0])}
          />

          {/* AI Bill Scanner Upload Zone */}
          {mode === 'scan' && !editingProduct && (
            <div className="rounded-2xl border border-dashed border-[#6C5CE7]/50 bg-[#6C5CE7]/[0.04] p-4 space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold text-[#0F1E3D] dark:text-white">
                    Upload purchase bill or GST invoice
                  </p>
                  <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                    Gemini AI extracts product details, price, invoice number, and any printed warranty terms.
                  </p>
                </div>
                {billFile && (
                  <span className="text-xs font-medium text-emerald-700 dark:text-emerald-400 inline-flex items-center gap-1 shrink-0">
                    <Check className="w-3.5 h-3.5" />
                    Attached
                  </span>
                )}
              </div>

              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  disabled={scanning}
                  onClick={() => cameraInputRef.current?.click()}
                  className="min-h-[44px] px-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-200 flex items-center justify-center gap-1.5 hover:border-[#6C5CE7] disabled:opacity-60"
                >
                  <Camera className="w-4 h-4 text-[#6C5CE7]" />
                  Camera
                </button>
                <button
                  type="button"
                  disabled={scanning}
                  onClick={() => galleryInputRef.current?.click()}
                  className="min-h-[44px] px-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-200 flex items-center justify-center gap-1.5 hover:border-[#6C5CE7] disabled:opacity-60"
                >
                  <ImagePlus className="w-4 h-4 text-[#6C5CE7]" />
                  Gallery
                </button>
                <button
                  type="button"
                  disabled={scanning}
                  onClick={() => pdfInputRef.current?.click()}
                  className="min-h-[44px] px-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-200 flex items-center justify-center gap-1.5 hover:border-[#6C5CE7] disabled:opacity-60"
                >
                  <FileText className="w-4 h-4 text-[#6C5CE7]" />
                  PDF Bill
                </button>
              </div>

              {scanning && (
                <div className="flex items-center gap-2.5 text-xs font-medium text-[#6C5CE7] dark:text-[#9F95FF] pt-1">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Reading invoice with Gemini AI...</span>
                </div>
              )}

              {billFile && !scanning && (
                <div className="flex items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-300 pt-1">
                  <span className="truncate">{billFile.fileName}</span>
                  <button
                    type="button"
                    onClick={() => setBillFile(null)}
                    className="text-red-600 dark:text-red-400 hover:underline shrink-0"
                  >
                    Remove
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Multi-product confirmation tabs (when bill has multiple items or user adds another) */}
          {!editingProduct && (drafts.length > 1 || scannedOnce) && (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Extracted Products ({drafts.filter((d) => d.include).length} selected)
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setDrafts((prev) => [...prev, createEmptyDraft(defaultCurrency)]);
                    setActiveIndex(drafts.length);
                  }}
                  className="text-xs font-semibold text-[#6C5CE7] dark:text-[#9F95FF] inline-flex items-center gap-1 hover:underline"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add another item
                </button>
              </div>
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                {drafts.map((d, idx) => (
                  <button
                    key={d.key}
                    type="button"
                    onClick={() => setActiveIndex(idx)}
                    className={`min-h-[38px] px-3 rounded-xl text-xs font-medium whitespace-nowrap shrink-0 border transition-colors ${
                      idx === activeIndex
                        ? 'bg-[#0F1E3D] dark:bg-[#6C5CE7] text-white border-transparent'
                        : 'bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                    } ${!d.include ? 'opacity-50 line-through' : ''}`}
                  >
                    {idx + 1}. {d.productName || 'New Item'}
                  </button>
                ))}
              </div>
              {drafts.length > 1 && (
                <div className="flex items-center justify-between text-xs pt-1">
                  <label className="inline-flex items-center gap-2 text-slate-700 dark:text-slate-300">
                    <input
                      type="checkbox"
                      checked={currentDraft.include}
                      onChange={(e) => updateCurrentDraft({ include: e.target.checked })}
                      className="rounded border-slate-300 text-[#6C5CE7] focus:ring-[#6C5CE7]"
                    />
                    Include this item when saving
                  </label>
                  <button
                    type="button"
                    onClick={() => setDrafts((prev) => prev.filter((_, i) => i !== activeIndex))}
                    className="inline-flex items-center gap-1 text-red-600 dark:text-red-400 hover:underline"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Remove item
                  </button>
                </div>
              )}
            </div>
          )}

          {currentDraft.confidenceNote && (
            <div className="rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 p-3 text-xs text-amber-900 dark:text-amber-200">
              AI Note: {currentDraft.confidenceNote}
            </div>
          )}

          {/* Product & Purchase Fields */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Product Name *
              </label>
              <input
                type="text"
                required
                value={currentDraft.productName}
                onChange={(e) => updateCurrentDraft({ productName: e.target.value })}
                placeholder="e.g., HP Pavilion 15 Laptop"
                className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#6C5CE7]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Brand
              </label>
              <input
                type="text"
                value={currentDraft.brand}
                onChange={(e) => updateCurrentDraft({ brand: e.target.value })}
                placeholder="e.g., HP, Samsung, Sony"
                className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#6C5CE7]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Model Number
              </label>
              <input
                type="text"
                value={currentDraft.modelNumber}
                onChange={(e) => updateCurrentDraft({ modelNumber: e.target.value })}
                placeholder="Optional"
                className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#6C5CE7]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Seller / Store Name
              </label>
              <input
                type="text"
                value={currentDraft.sellerName}
                onChange={(e) => updateCurrentDraft({ sellerName: e.target.value })}
                placeholder="e.g., Croma, Amazon India"
                className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#6C5CE7]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Invoice Number
              </label>
              <input
                type="text"
                value={currentDraft.invoiceNumber}
                onChange={(e) => updateCurrentDraft({ invoiceNumber: e.target.value })}
                placeholder="Optional"
                className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#6C5CE7]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Purchase Date
              </label>
              <input
                type="date"
                value={currentDraft.purchaseDate}
                onChange={(e) => updateCurrentDraft({ purchaseDate: e.target.value })}
                className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#6C5CE7]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Purchase Price ({currentDraft.currency})
              </label>
              <div className="flex gap-2">
                <select
                  value={currentDraft.currency}
                  onChange={(e) => updateCurrentDraft({ currency: e.target.value })}
                  className="min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 text-xs font-semibold text-slate-900 dark:text-white"
                >
                  <option value="INR">INR ₹</option>
                  <option value="USD">USD $</option>
                  <option value="EUR">EUR €</option>
                  <option value="GBP">GBP £</option>
                </select>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={currentDraft.purchasePrice}
                  onChange={(e) => updateCurrentDraft({ purchasePrice: e.target.value })}
                  placeholder="0"
                  className="flex-1 min-w-0 min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm font-mono-num text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#6C5CE7]"
                />
              </div>
            </div>
          </div>

          {/* Warranty Details Section */}
          <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-3.5">
            <h3 className="text-sm font-bold text-[#0F1E3D] dark:text-white">
              Warranty Details
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Warranty Type
                </label>
                <select
                  value={currentDraft.warrantyType}
                  onChange={(e) => updateCurrentDraft({ warrantyType: e.target.value })}
                  className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-white"
                >
                  <option value="Manufacturer">Manufacturer Warranty</option>
                  <option value="Extended">Extended Warranty</option>
                  <option value="Store">Store / Seller Guarantee</option>
                  <option value="None">No Warranty</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Warranty Duration
                </label>
                <div className="flex gap-2">
                  {currentDraft.warrantyDurationUnit !== 'none' &&
                    currentDraft.warrantyDurationUnit !== 'custom' && (
                      <input
                        type="number"
                        min="0"
                        value={currentDraft.warrantyDurationValue}
                        onChange={(e) =>
                          updateCurrentDraft({
                            warrantyDurationValue: e.target.value,
                            warrantyExpiryManual: false,
                          })
                        }
                        className="w-20 min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm font-mono-num text-slate-900 dark:text-white"
                      />
                    )}
                  <select
                    value={currentDraft.warrantyDurationUnit}
                    onChange={(e) =>
                      updateCurrentDraft({
                        warrantyDurationUnit: e.target.value as WarrantyDurationUnit,
                        warrantyExpiryManual: e.target.value === 'custom',
                      })
                    }
                    className="flex-1 min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-white"
                  >
                    <option value="years">Years</option>
                    <option value="months">Months</option>
                    <option value="days">Days</option>
                    <option value="custom">Custom Expiry Date</option>
                    <option value="none">No Warranty Info</option>
                  </select>
                </div>
              </div>

              {currentDraft.warrantyDurationUnit !== 'none' && (
                <>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Warranty Start Date
                    </label>
                    <input
                      type="date"
                      value={currentDraft.warrantyStartDate}
                      onChange={(e) =>
                        updateCurrentDraft({
                          warrantyStartDate: e.target.value,
                          warrantyExpiryManual: false,
                        })
                      }
                      className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Warranty Expiry Date {currentDraft.warrantyExpiryManual ? '(Manual)' : '(Auto)'}
                    </label>
                    <input
                      type="date"
                      value={currentDraft.warrantyExpiryDate}
                      onChange={(e) =>
                        updateCurrentDraft({
                          warrantyExpiryDate: e.target.value,
                          warrantyExpiryManual: true,
                        })
                      }
                      className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-white"
                    />
                  </div>
                </>
              )}
            </div>

            {/* Optional Manual Receipt / Warranty Document Uploads */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              {mode === 'manual' && (
                <button
                  type="button"
                  onClick={() => galleryInputRef.current?.click()}
                  className="min-h-[44px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 flex items-center justify-between hover:bg-slate-50 dark:hover:bg-slate-800/60"
                >
                  <span className="truncate">
                    {billFile ? `Receipt: ${billFile.fileName}` : 'Upload Purchase Receipt'}
                  </span>
                  <Upload className="w-4 h-4 text-slate-400 shrink-0 ml-2" />
                </button>
              )}

              <button
                type="button"
                onClick={() => warrantyInputRef.current?.click()}
                className="min-h-[44px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 flex items-center justify-between hover:bg-slate-50 dark:hover:bg-slate-800/60"
              >
                <span className="truncate">
                  {warrantyFile ? `Warranty: ${warrantyFile.fileName}` : 'Attach Warranty Card'}
                </span>
                <Upload className="w-4 h-4 text-slate-400 shrink-0 ml-2" />
              </button>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Additional Notes
              </label>
              <textarea
                rows={2}
                value={currentDraft.notes}
                onChange={(e) => updateCurrentDraft({ notes: e.target.value })}
                placeholder="Serial number, service center notes, or claim instructions..."
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-3 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#6C5CE7]"
              />
            </div>
          </div>
        </form>

        {/* Footer Actions */}
        <div className="px-5 py-4 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-3 shrink-0 bg-white dark:bg-[#131C31]">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            Cancel
          </button>
          <button
            type="submit"
            form="add-purchase-form"
            disabled={saving || scanning}
            className="min-h-[44px] px-5 rounded-xl bg-[#0F1E3D] dark:bg-[#6C5CE7] text-white text-sm font-semibold inline-flex items-center gap-2 hover:opacity-95 disabled:opacity-60"
          >
            {saving && <Loader2 className="w-4 h-4 animate-spin" />}
            {editingProduct
              ? 'Save Changes'
              : drafts.filter((d) => d.include).length > 1
              ? `Save ${drafts.filter((d) => d.include).length} Products`
              : 'Save Product'}
          </button>
        </div>
      </div>
    </div>
  );
};
