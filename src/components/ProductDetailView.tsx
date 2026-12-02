import React, { useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CalendarPlus,
  Edit3,
  FilePlus2,
  Info,
  Loader2,
  ShieldCheck,
  Sparkles,
  Trash2,
  XCircle,
} from 'lucide-react';
import type { Product } from '../types';
import { deleteProduct, updateProduct } from '../services/firestoreService';
import { deleteStoredFileRef, prepareDocumentFile, uploadUserDocument } from '../services/storageService';
import {
  formatCurrency,
  formatDaysRemainingLabel,
  formatDisplayDate,
  generateIcsCalendarForProduct,
  getDaysRemaining,
  isValidIsoDate,
} from '../utils/warranty';
import { DocumentPreview } from './DocumentPreview';

interface ProductDetailViewProps {
  uid: string;
  product: Product;
  onBack: () => void;
  onEdit: (product: Product) => void;
  onScanWarranty: (product: Product) => void;
  onDeleted: () => void;
}

export const ProductDetailView: React.FC<ProductDetailViewProps> = ({
  uid,
  product,
  onBack,
  onEdit,
  onScanWarranty,
  onDeleted,
}) => {
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [uploadingExtra, setUploadingExtra] = useState(false);
  const [error, setError] = useState('');
  const extraDocInputRef = useRef<HTMLInputElement>(null);

  const daysRemaining = getDaysRemaining(product.warrantyExpiryDate);

  const statusVisual = (() => {
    switch (product.warrantyStatus) {
      case 'Active':
        return {
          icon: <ShieldCheck className="w-5 h-5" />,
          color: 'text-emerald-700 dark:text-emerald-400',
          barColor: 'bg-emerald-600 dark:bg-emerald-500',
        };
      case 'Expiring Soon':
        return {
          icon: <AlertTriangle className="w-5 h-5" />,
          color: 'text-amber-700 dark:text-amber-400',
          barColor: 'bg-amber-500',
        };
      case 'Expired':
        return {
          icon: <XCircle className="w-5 h-5" />,
          color: 'text-red-700 dark:text-red-400',
          barColor: 'bg-red-600',
        };
      default:
        return {
          icon: <Info className="w-5 h-5" />,
          color: 'text-slate-500 dark:text-slate-400',
          barColor: 'bg-slate-400',
        };
    }
  })();

  // Calculate coverage progress bar percentage
  const coverageProgress = (() => {
    if (!isValidIsoDate(product.warrantyStartDate) || !isValidIsoDate(product.warrantyExpiryDate)) {
      return 0;
    }
    const startMs = Date.parse(`${product.warrantyStartDate}T00:00:00Z`);
    const endMs = Date.parse(`${product.warrantyExpiryDate}T00:00:00Z`);
    const nowMs = Date.now();
    const total = endMs - startMs;
    if (total <= 0) return 100;
    const elapsed = Math.max(0, Math.min(total, nowMs - startMs));
    return Math.round((elapsed / total) * 100);
  })();

  const handleDownloadIcs = () => {
    const ics = generateIcsCalendarForProduct(product);
    if (!ics) return;
    const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${product.productName.replace(/[^a-zA-Z0-9]+/g, '_')}_warranty_reminders.ics`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handleUploadExtraDoc = async (file: File | undefined) => {
    if (!file) return;
    setError('');
    setUploadingExtra(true);
    try {
      const prepared = await prepareDocumentFile(file);
      const res = await uploadUserDocument(uid, 'other', prepared, product.id);
      await updateProduct(product.id, product, {
        warrantyDocumentUrls: [...(product.warrantyDocumentUrls || []), res.url],
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to attach document.');
    } finally {
      setUploadingExtra(false);
    }
  };

  const handleRemoveWarrantyDoc = async (docUrl: string) => {
    setError('');
    try {
      const updated = (product.warrantyDocumentUrls || []).filter((u) => u !== docUrl);
      await updateProduct(product.id, product, { warrantyDocumentUrls: updated });
      await deleteStoredFileRef(docUrl);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to remove attachment.');
    }
  };

  const handleDelete = async () => {
    setDeleting(true);
    setError('');
    try {
      await deleteProduct(product);
      onDeleted();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete product.');
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="min-h-[44px] px-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131C31] text-sm font-medium text-slate-700 dark:text-slate-200 inline-flex items-center gap-2 hover:bg-slate-50 dark:hover:bg-slate-800"
        >
          <ArrowLeft className="w-4 h-4" />
          Back
        </button>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onEdit(product)}
            className="min-h-[44px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131C31] text-sm font-medium text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <Edit3 className="w-4 h-4" />
            Edit
          </button>
          <button
            type="button"
            onClick={() => setConfirmDelete(true)}
            className="min-h-[44px] px-3.5 rounded-xl border border-red-200 dark:border-red-900/60 bg-white dark:bg-[#131C31] text-sm font-medium text-red-600 dark:text-red-400 inline-flex items-center gap-1.5 hover:bg-red-50 dark:hover:bg-red-950/40"
          >
            <Trash2 className="w-4 h-4" />
            Delete
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 p-3 text-xs text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      {/* Product Summary & Countdown Card */}
      <section className="rounded-3xl bg-white dark:bg-[#131C31] border border-slate-200 dark:border-slate-800 p-5 sm:p-7 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {[product.brand || 'Brand N/A', product.modelNumber || null, product.isDemo ? 'Sample Data' : null]
                .filter(Boolean)
                .join(' · ')}
            </p>
            <h1 className="mt-1 text-2xl sm:text-3xl font-bold text-[#0F1E3D] dark:text-white tracking-tight">
              {product.productName}
            </h1>
          </div>

          <div className="text-left sm:text-right shrink-0">
            <div className={`inline-flex items-center gap-1.5 text-sm font-bold ${statusVisual.color}`}>
              {statusVisual.icon}
              <span>{product.warrantyStatus}</span>
            </div>
            <p className="mt-1 font-mono-num text-lg font-bold text-[#0F1E3D] dark:text-white">
              {formatDaysRemainingLabel(daysRemaining)}
            </p>
          </div>
        </div>

        {product.warrantyExpiryDate && (
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
              <span>Start: {formatDisplayDate(product.warrantyStartDate || product.purchaseDate)}</span>
              <span>Expiry: {formatDisplayDate(product.warrantyExpiryDate)}</span>
            </div>
            <div className="h-2.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
              <div
                className={`h-full rounded-full transition-all ${statusVisual.barColor}`}
                style={{ width: `${coverageProgress}%` }}
              />
            </div>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2.5 pt-1">
          <button
            type="button"
            onClick={() => onScanWarranty(product)}
            className="min-h-[44px] px-4 rounded-xl bg-[#0F1E3D] dark:bg-[#6C5CE7] text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-2 hover:opacity-95"
          >
            <Sparkles className="w-4 h-4" />
            Upload / Scan Warranty Card
          </button>

          {product.warrantyExpiryDate && (
            <button
              type="button"
              onClick={handleDownloadIcs}
              className="min-h-[44px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-xs sm:text-sm font-medium inline-flex items-center gap-2 hover:bg-slate-50 dark:hover:bg-slate-800/60"
            >
              <CalendarPlus className="w-4 h-4 text-[#6C5CE7]" />
              Add Calendar Reminders (.ics)
            </button>
          )}
        </div>
      </section>

      {/* Two-Column Info Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Purchase Info */}
        <section className="rounded-2xl bg-white dark:bg-[#131C31] border border-slate-200 dark:border-slate-800 p-5 space-y-4">
          <h2 className="text-base font-bold text-[#0F1E3D] dark:text-white">Purchase Information</h2>
          <dl className="divide-y divide-slate-100 dark:divide-slate-800/80 text-sm">
            <div className="py-2.5 flex items-center justify-between gap-4">
              <dt className="text-slate-500 dark:text-slate-400">Seller / Shop</dt>
              <dd className="font-medium text-slate-900 dark:text-white text-right">
                {product.sellerName || 'Not specified'}
              </dd>
            </div>
            <div className="py-2.5 flex items-center justify-between gap-4">
              <dt className="text-slate-500 dark:text-slate-400">Purchase Date</dt>
              <dd className="font-medium text-slate-900 dark:text-white text-right">
                {formatDisplayDate(product.purchaseDate)}
              </dd>
            </div>
            <div className="py-2.5 flex items-center justify-between gap-4">
              <dt className="text-slate-500 dark:text-slate-400">Purchase Price</dt>
              <dd className="font-mono-num font-semibold text-slate-900 dark:text-white text-right">
                {product.purchasePrice > 0
                  ? formatCurrency(product.purchasePrice, product.currency)
                  : 'Not specified'}
              </dd>
            </div>
            <div className="py-2.5 flex items-center justify-between gap-4">
              <dt className="text-slate-500 dark:text-slate-400">Invoice Number</dt>
              <dd className="font-mono-num font-medium text-slate-900 dark:text-white text-right">
                {product.invoiceNumber || 'Not specified'}
              </dd>
            </div>
          </dl>
        </section>

        {/* Warranty Info */}
        <section className="rounded-2xl bg-white dark:bg-[#131C31] border border-slate-200 dark:border-slate-800 p-5 space-y-4">
          <h2 className="text-base font-bold text-[#0F1E3D] dark:text-white">Warranty Information</h2>
          <dl className="divide-y divide-slate-100 dark:divide-slate-800/80 text-sm">
            <div className="py-2.5 flex items-center justify-between gap-4">
              <dt className="text-slate-500 dark:text-slate-400">Warranty Type</dt>
              <dd className="font-medium text-slate-900 dark:text-white text-right">
                {product.warrantyType || 'Not specified'}
              </dd>
            </div>
            <div className="py-2.5 flex items-center justify-between gap-4">
              <dt className="text-slate-500 dark:text-slate-400">Provider</dt>
              <dd className="font-medium text-slate-900 dark:text-white text-right">
                {product.warrantyProvider || product.brand || 'Not specified'}
              </dd>
            </div>
            <div className="py-2.5 flex items-center justify-between gap-4">
              <dt className="text-slate-500 dark:text-slate-400">Duration</dt>
              <dd className="font-medium text-slate-900 dark:text-white text-right">
                {product.warrantyDuration || 'Not specified'}
              </dd>
            </div>
            <div className="py-2.5 flex items-center justify-between gap-4">
              <dt className="text-slate-500 dark:text-slate-400">Expiry Date</dt>
              <dd className="font-semibold text-slate-900 dark:text-white text-right">
                {product.warrantyExpiryDate
                  ? formatDisplayDate(product.warrantyExpiryDate)
                  : 'No warranty info'}
              </dd>
            </div>
          </dl>

          {product.warrantyTerms && (
            <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
              <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                Coverage Terms & Conditions
              </p>
              <p className="mt-1 text-xs text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-line">
                {product.warrantyTerms}
              </p>
            </div>
          )}

          {product.notes && (
            <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
              <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">Notes</p>
              <p className="mt-1 text-xs text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-line">
                {product.notes}
              </p>
            </div>
          )}
        </section>
      </div>

      {/* Documents Section: Receipt + Warranty Cards + Additional Docs */}
      <section className="rounded-2xl bg-white dark:bg-[#131C31] border border-slate-200 dark:border-slate-800 p-5 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-[#0F1E3D] dark:text-white">
              Receipts & Warranty Documents
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Original bills, warranty cards, and extended protection certificates.
            </p>
          </div>
          <div>
            <input
              ref={extraDocInputRef}
              type="file"
              accept="image/*,application/pdf"
              className="hidden"
              onChange={(e) => handleUploadExtraDoc(e.target.files?.[0])}
            />
            <button
              type="button"
              disabled={uploadingExtra}
              onClick={() => extraDocInputRef.current?.click()}
              className="min-h-[40px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-60"
            >
              {uploadingExtra ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <FilePlus2 className="w-3.5 h-3.5 text-[#6C5CE7]" />
              )}
              Attach Another File
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-2">
            <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Purchase Receipt / Invoice
            </h3>
            {product.receiptUrl ? (
              <DocumentPreview urlOrRef={product.receiptUrl} label="Purchase Receipt" />
            ) : product.thumbnailUrl ? (
              <DocumentPreview urlOrRef={product.thumbnailUrl} label="Product Image" />
            ) : (
              <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-700 p-5 text-xs text-slate-500 dark:text-slate-400">
                No purchase receipt uploaded yet. Click Edit to attach one.
              </div>
            )}
          </div>

          <div className="space-y-2">
            <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Warranty Cards & Additional Documents ({(product.warrantyDocumentUrls || []).length})
            </h3>
            {(product.warrantyDocumentUrls || []).length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-700 p-5 text-xs text-slate-500 dark:text-slate-400">
                No warranty card attached yet. Use &ldquo;Upload / Scan Warranty Card&rdquo; above.
              </div>
            ) : (
              <div className="space-y-3">
                {product.warrantyDocumentUrls.map((docUrl, idx) => (
                  <div key={`${docUrl}-${idx}`} className="space-y-1.5">
                    <DocumentPreview
                      urlOrRef={docUrl}
                      label={`Warranty Document ${idx + 1}`}
                    />
                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={() => handleRemoveWarrantyDoc(docUrl)}
                        className="text-xs text-red-600 dark:text-red-400 hover:underline"
                      >
                        Remove attachment
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Delete Confirmation Dialog */}
      {confirmDelete && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-sm rounded-2xl bg-white dark:bg-[#131C31] border border-slate-200 dark:border-slate-800 p-6 shadow-xl">
            <h3 className="text-lg font-bold text-[#0F1E3D] dark:text-white">Delete product?</h3>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
              This will permanently remove <strong>{product.productName}</strong> and its uploaded bills and warranty cards.
            </p>
            <div className="mt-5 flex items-center justify-end gap-2.5">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setConfirmDelete(false)}
                className="min-h-[44px] px-4 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-200"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={handleDelete}
                className="min-h-[44px] px-4 rounded-xl bg-red-600 text-white text-sm font-semibold inline-flex items-center gap-2 hover:bg-red-700 disabled:opacity-60"
              >
                {deleting && <Loader2 className="w-4 h-4 animate-spin" />}
                Delete Forever
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
