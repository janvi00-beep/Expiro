import React, { useEffect, useState } from 'react';
import { AlertTriangle, FileText, Info, Package, ShieldCheck, XCircle } from 'lucide-react';
import type { Product } from '../types';
import { resolveDocumentUrl } from '../services/storageService';
import {
  formatCurrency,
  formatDaysRemainingLabel,
  formatDisplayDate,
  getDaysRemaining,
} from '../utils/warranty';

interface ProductCardProps {
  product: Product;
  onSelect: (product: Product) => void;
}

export const ProductCard: React.FC<ProductCardProps> = ({ product, onSelect }) => {
  const [thumbSrc, setThumbSrc] = useState<string>('');
  const [isPdf, setIsPdf] = useState(false);

  useEffect(() => {
    let active = true;
    const candidate = product.thumbnailUrl || product.receiptUrl || '';
    if (!candidate) {
      setThumbSrc('');
      setIsPdf(false);
      return;
    }

    if (candidate.startsWith('http') || candidate.startsWith('/') || candidate.startsWith('data:image')) {
      setThumbSrc(candidate);
      setIsPdf(false);
      return;
    }

    resolveDocumentUrl(candidate)
      .then((res) => {
        if (!active || !res) return;
        if (res.mimeType === 'application/pdf') {
          setIsPdf(true);
          setThumbSrc('');
        } else {
          setIsPdf(false);
          setThumbSrc(res.dataUrl);
        }
      })
      .catch(() => {
        if (active) setThumbSrc('');
      });

    return () => {
      active = false;
    };
  }, [product.thumbnailUrl, product.receiptUrl]);

  const daysRemaining = getDaysRemaining(product.warrantyExpiryDate);
  const status = product.warrantyStatus;

  const statusVisual = (() => {
    switch (status) {
      case 'Active':
        return {
          icon: <ShieldCheck className="w-4 h-4 shrink-0" />,
          textClass: 'text-emerald-700 dark:text-emerald-400',
          label: 'Active',
        };
      case 'Expiring Soon':
        return {
          icon: <AlertTriangle className="w-4 h-4 shrink-0" />,
          textClass: 'text-amber-700 dark:text-amber-400',
          label: 'Expiring Soon',
        };
      case 'Expired':
        return {
          icon: <XCircle className="w-4 h-4 shrink-0" />,
          textClass: 'text-red-700 dark:text-red-400',
          label: 'Expired',
        };
      default:
        return {
          icon: <Info className="w-4 h-4 shrink-0" />,
          textClass: 'text-slate-500 dark:text-slate-400',
          label: 'No Warranty Info',
        };
    }
  })();

  return (
    <button
      type="button"
      onClick={() => onSelect(product)}
      className="group w-full text-left rounded-2xl bg-white dark:bg-[#131C31] border border-slate-200 dark:border-slate-800 hover:border-[#6C5CE7]/60 dark:hover:border-[#7C6AF2]/60 p-4 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6C5CE7]"
    >
      <div className="flex items-start gap-3.5">
        {/* Product / Document Thumbnail */}
        <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-xl overflow-hidden bg-slate-100 dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700/60 shrink-0 flex items-center justify-center">
          {thumbSrc ? (
            <img
              src={thumbSrc}
              alt={product.productName}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          ) : isPdf ? (
            <div className="flex flex-col items-center justify-center text-slate-500 dark:text-slate-400">
              <FileText className="w-6 h-6 text-[#6C5CE7]" />
              <span className="mt-1 text-[10px] font-medium">PDF</span>
            </div>
          ) : (
            <Package className="w-6 h-6 text-slate-400 dark:text-slate-500" />
          )}
        </div>

        {/* Main Content */}
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <h3 className="font-display text-base font-semibold text-[#0F1E3D] dark:text-white truncate group-hover:text-[#6C5CE7] dark:group-hover:text-[#9F95FF] transition-colors">
              {product.productName}
            </h3>
            {product.purchasePrice > 0 && (
              <span className="font-mono-num text-xs font-medium text-slate-700 dark:text-slate-300 shrink-0">
                {formatCurrency(product.purchasePrice, product.currency)}
              </span>
            )}
          </div>

          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 truncate">
            {[
              product.brand || 'Brand N/A',
              product.sellerName || null,
              product.isDemo ? 'Sample' : null,
            ]
              .filter(Boolean)
              .join(' · ')}
          </p>

          <div className="mt-2.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-600 dark:text-slate-300">
            <span>Bought {formatDisplayDate(product.purchaseDate)}</span>
            <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">
              ·
            </span>
            <span>
              {product.warrantyExpiryDate
                ? `Expires ${formatDisplayDate(product.warrantyExpiryDate)}`
                : 'No expiry date'}
            </span>
          </div>

          <div className="mt-2.5 pt-2.5 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between gap-2">
            <span className={`inline-flex items-center gap-1.5 text-xs font-semibold ${statusVisual.textClass}`}>
              {statusVisual.icon}
              <span>{statusVisual.label}</span>
            </span>
            <span className="font-mono-num text-xs font-medium text-slate-700 dark:text-slate-300">
              {formatDaysRemainingLabel(daysRemaining)}
            </span>
          </div>
        </div>
      </div>
    </button>
  );
};
