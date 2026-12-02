import React, { useRef, useState } from 'react';
import { Check, FileText, ImagePlus, Loader2, Sparkles, X } from 'lucide-react';
import type { Product, WarrantyDurationUnit } from '../types';
import { updateProduct } from '../services/firestoreService';
import { extractWarrantyWithAI } from '../services/geminiService';
import {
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

interface WarrantyCardScannerModalProps {
  uid: string;
  product: Product;
  allProducts: Product[];
  onClose: () => void;
  onSaved: () => void;
}

export const WarrantyCardScannerModal: React.FC<WarrantyCardScannerModalProps> = ({
  uid,
  product,
  allProducts,
  onClose,
  onSaved,
}) => {
  const [targetProductId, setTargetProductId] = useState(product.id);
  const targetProduct = allProducts.find((p) => p.id === targetProductId) || product;

  const [fileData, setFileData] = useState<ProcessedUpload | null>(null);
  const [scanning, setScanning] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const [extractedName, setExtractedName] = useState(targetProduct.productName);
  const [brand, setBrand] = useState(targetProduct.brand);
  const [modelNumber, setModelNumber] = useState(targetProduct.modelNumber);
  const [warrantyProvider, setWarrantyProvider] = useState(targetProduct.warrantyProvider || '');
  const [warrantyType, setWarrantyType] = useState(targetProduct.warrantyType || 'Manufacturer');
  const [durationValue, setDurationValue] = useState(
    targetProduct.warrantyDurationValue ? String(targetProduct.warrantyDurationValue) : '1'
  );
  const [durationUnit, setDurationUnit] = useState<WarrantyDurationUnit>(
    targetProduct.warrantyDurationUnit === 'none' ? 'years' : targetProduct.warrantyDurationUnit
  );
  const [startDate, setStartDate] = useState(
    targetProduct.warrantyStartDate || targetProduct.purchaseDate || getTodayIsoDate()
  );
  const [expiryDate, setExpiryDate] = useState(targetProduct.warrantyExpiryDate || '');
  const [warrantyTerms, setWarrantyTerms] = useState(targetProduct.warrantyTerms || '');
  const [applyDetailsToProduct, setApplyDetailsToProduct] = useState(true);

  const imageInputRef = useRef<HTMLInputElement>(null);
  const pdfInputRef = useRef<HTMLInputElement>(null);

  const handleFilePicked = async (file: File | undefined) => {
    if (!file) return;
    setError('');
    try {
      const prepared = await prepareDocumentFile(file);
      setFileData(prepared);
      setScanning(true);

      const res = await extractWarrantyWithAI(prepared.aiDataUrl, prepared.aiMimeType);
      if (res.productName) setExtractedName(res.productName);
      if (res.brand) setBrand(res.brand);
      if (res.modelNumber) setModelNumber(res.modelNumber);
      if (res.warrantyProvider) setWarrantyProvider(res.warrantyProvider);
      if (res.warrantyType) setWarrantyType(res.warrantyType);
      if (res.warrantyTerms) setWarrantyTerms(res.warrantyTerms);

      const unit: WarrantyDurationUnit = res.warrantyDurationUnit || 'none';
      const val = Number(res.warrantyDurationValue) || 0;
      const start = isValidIsoDate(res.warrantyStartDate)
        ? res.warrantyStartDate
        : targetProduct.warrantyStartDate || targetProduct.purchaseDate || getTodayIsoDate();

      if (unit !== 'none' && val > 0) {
        setDurationUnit(unit);
        setDurationValue(String(val));
      }
      setStartDate(start);

      if (isValidIsoDate(res.warrantyExpiryDate)) {
        setExpiryDate(res.warrantyExpiryDate);
      } else if (unit !== 'none' && val > 0 && isValidIsoDate(start)) {
        setExpiryDate(calculateWarrantyExpiryDate(start, val, unit));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to extract warranty card details.');
    } finally {
      setScanning(false);
    }
  };

  const handleDurationChange = (nextVal: string, nextUnit: WarrantyDurationUnit, nextStart: string) => {
    setDurationValue(nextVal);
    setDurationUnit(nextUnit);
    setStartDate(nextStart);
    const num = Number(nextVal) || 0;
    if (nextUnit !== 'none' && nextUnit !== 'custom' && num > 0 && isValidIsoDate(nextStart)) {
      setExpiryDate(calculateWarrantyExpiryDate(nextStart, num, nextUnit));
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fileData) {
      setError('Please upload a warranty card image or PDF first.');
      return;
    }
    setError('');
    setSaving(true);
    try {
      const uploaded = await uploadUserDocument(uid, 'warranty', fileData, targetProduct.id);
      const nextDocs = [...(targetProduct.warrantyDocumentUrls || []), uploaded.url];

      if (applyDetailsToProduct) {
        const val = Math.max(0, Number(durationValue) || 0);
        await updateProduct(targetProduct.id, targetProduct, {
          brand: brand.trim() || targetProduct.brand,
          modelNumber: modelNumber.trim() || targetProduct.modelNumber,
          warrantyProvider: warrantyProvider.trim(),
          warrantyType: warrantyType || targetProduct.warrantyType,
          warrantyDurationValue: val,
          warrantyDurationUnit: durationUnit,
          warrantyDuration: formatDurationLabel(val, durationUnit, expiryDate),
          warrantyStartDate: startDate,
          warrantyExpiryDate: expiryDate,
          warrantyTerms: warrantyTerms.trim(),
          warrantyDocumentUrls: nextDocs,
        });
      } else {
        await updateProduct(targetProduct.id, targetProduct, {
          warrantyDocumentUrls: nextDocs,
        });
      }

      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save warranty document.');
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
      <div className="w-full sm:max-w-xl max-h-[92vh] rounded-t-3xl sm:rounded-3xl bg-white dark:bg-[#131C31] border border-slate-200 dark:border-slate-800 shadow-xl flex flex-col overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
          <div>
            <h2 className="text-lg font-bold text-[#0F1E3D] dark:text-white">
              Scan Warranty or Guarantee Card
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Extract warranty duration, expiry date, and terms automatically.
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

        <form id="warranty-scan-form" onSubmit={handleSave} className="flex-1 overflow-y-auto p-5 space-y-4">
          {error && (
            <div className="rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 p-3 text-xs text-red-700 dark:text-red-300">
              {error}
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Link to Product
            </label>
            <select
              value={targetProductId}
              onChange={(e) => setTargetProductId(e.target.value)}
              className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-white"
            >
              {allProducts.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.productName} {p.brand ? `(${p.brand})` : ''}
                </option>
              ))}
            </select>
          </div>

          <input
            ref={imageInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => handleFilePicked(e.target.files?.[0])}
          />
          <input
            ref={pdfInputRef}
            type="file"
            accept="application/pdf"
            className="hidden"
            onChange={(e) => handleFilePicked(e.target.files?.[0])}
          />

          <div className="rounded-2xl border border-dashed border-[#6C5CE7]/50 bg-[#6C5CE7]/[0.04] p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#0F1E3D] dark:text-white">
                <Sparkles className="w-4 h-4 text-[#6C5CE7]" />
                <span>Upload Warranty Card / Certificate</span>
              </div>
              {fileData && (
                <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 dark:text-emerald-400">
                  <Check className="w-3.5 h-3.5" />
                  {fileData.fileName}
                </span>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={scanning}
                onClick={() => imageInputRef.current?.click()}
                className="min-h-[44px] rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-200 flex items-center justify-center gap-1.5 hover:border-[#6C5CE7]"
              >
                <ImagePlus className="w-4 h-4 text-[#6C5CE7]" />
                Photo / Image
              </button>
              <button
                type="button"
                disabled={scanning}
                onClick={() => pdfInputRef.current?.click()}
                className="min-h-[44px] rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-200 flex items-center justify-center gap-1.5 hover:border-[#6C5CE7]"
              >
                <FileText className="w-4 h-4 text-[#6C5CE7]" />
                PDF Document
              </button>
            </div>

            {scanning && (
              <div className="flex items-center gap-2 text-xs font-medium text-[#6C5CE7] dark:text-[#9F95FF]">
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Extracting warranty terms with Gemini AI...</span>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Product Name (on card)
              </label>
              <input
                type="text"
                value={extractedName}
                onChange={(e) => setExtractedName(e.target.value)}
                className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-white"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Warranty Provider
              </label>
              <input
                type="text"
                value={warrantyProvider}
                onChange={(e) => setWarrantyProvider(e.target.value)}
                placeholder="e.g., Samsung Care+, AppleCare"
                className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-white"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Brand
              </label>
              <input
                type="text"
                value={brand}
                onChange={(e) => setBrand(e.target.value)}
                className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-white"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Model Number
              </label>
              <input
                type="text"
                value={modelNumber}
                onChange={(e) => setModelNumber(e.target.value)}
                className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-white"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Warranty Type
              </label>
              <select
                value={warrantyType}
                onChange={(e) => setWarrantyType(e.target.value)}
                className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-white"
              >
                <option value="Manufacturer">Manufacturer</option>
                <option value="Extended">Extended Warranty</option>
                <option value="Store">Store Guarantee</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Duration
              </label>
              <div className="flex gap-2">
                {durationUnit !== 'none' && durationUnit !== 'custom' && (
                  <input
                    type="number"
                    min="0"
                    value={durationValue}
                    onChange={(e) => handleDurationChange(e.target.value, durationUnit, startDate)}
                    className="w-20 min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm font-mono-num text-slate-900 dark:text-white"
                  />
                )}
                <select
                  value={durationUnit}
                  onChange={(e) =>
                    handleDurationChange(
                      durationValue,
                      e.target.value as WarrantyDurationUnit,
                      startDate
                    )
                  }
                  className="flex-1 min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-white"
                >
                  <option value="years">Years</option>
                  <option value="months">Months</option>
                  <option value="days">Days</option>
                  <option value="custom">Custom</option>
                  <option value="none">None</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Start Date
              </label>
              <input
                type="date"
                value={startDate}
                onChange={(e) => handleDurationChange(durationValue, durationUnit, e.target.value)}
                className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-white"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Expiry Date
              </label>
              <input
                type="date"
                value={expiryDate}
                onChange={(e) => setExpiryDate(e.target.value)}
                className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-white"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Terms & Important Conditions
              </label>
              <textarea
                rows={3}
                value={warrantyTerms}
                onChange={(e) => setWarrantyTerms(e.target.value)}
                placeholder="Coverage terms, service center helpline, exclusions..."
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-3 text-sm text-slate-900 dark:text-white"
              />
            </div>
          </div>

          <label className="flex items-center gap-2.5 text-xs text-slate-700 dark:text-slate-300">
            <input
              type="checkbox"
              checked={applyDetailsToProduct}
              onChange={(e) => setApplyDetailsToProduct(e.target.checked)}
              className="rounded border-slate-300 text-[#6C5CE7]"
            />
            Update product warranty dates and terms from this card
          </label>
        </form>

        <div className="px-5 py-4 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-3 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-200"
          >
            Cancel
          </button>
          <button
            type="submit"
            form="warranty-scan-form"
            disabled={saving || scanning || !fileData}
            className="min-h-[44px] px-5 rounded-xl bg-[#0F1E3D] dark:bg-[#6C5CE7] text-white text-sm font-semibold inline-flex items-center gap-2 hover:opacity-95 disabled:opacity-60"
          >
            {saving && <Loader2 className="w-4 h-4 animate-spin" />}
            Save Warranty Document
          </button>
        </div>
      </div>
    </div>
  );
};
