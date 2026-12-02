import React from 'react';
import { AlertTriangle, Bell, Camera, CheckCircle2, Plus, Sparkles, Trash2 } from 'lucide-react';
import type { Product } from '../types';
import type { ActiveReminderAlert } from '../services/notifications';
import { ProductCard } from './ProductCard';

interface HomeDashboardProps {
  products: Product[];
  loading: boolean;
  alerts: ActiveReminderAlert[];
  onSelectProduct: (product: Product) => void;
  onOpenAddPurchase: (initialMode?: 'scan' | 'manual') => void;
  onLoadDemo: () => Promise<void>;
  onClearDemo: () => Promise<void>;
  demoBusy: boolean;
  onViewAllProducts: () => void;
}

export const HomeDashboard: React.FC<HomeDashboardProps> = ({
  products,
  loading,
  alerts,
  onSelectProduct,
  onOpenAddPurchase,
  onLoadDemo,
  onClearDemo,
  demoBusy,
  onViewAllProducts,
}) => {
  const totalCount = products.length;
  const activeProducts = products.filter((p) => p.warrantyStatus === 'Active');
  const expiringSoonProducts = products.filter((p) => p.warrantyStatus === 'Expiring Soon');
  const expiredProducts = products.filter((p) => p.warrantyStatus === 'Expired');
  const recentProducts = products.slice(0, 6);
  const hasDemo = products.some((p) => p.isDemo);

  if (loading) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div
              key={i}
              className="h-24 rounded-2xl bg-white dark:bg-[#131C31] border border-slate-200 dark:border-slate-800"
            />
          ))}
        </div>
        <div className="h-44 rounded-2xl bg-white dark:bg-[#131C31] border border-slate-200 dark:border-slate-800" />
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {/* Top Hero Action Strip + Metrics */}
      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold text-[#0F1E3D] dark:text-white tracking-tight">
              Warranty Overview
            </h1>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              Track coverage dates, bills, and upcoming expirations in one place.
            </p>
          </div>
          <div className="hidden sm:flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => onOpenAddPurchase('scan')}
              className="min-h-[44px] px-4 rounded-xl bg-[#0F1E3D] dark:bg-[#6C5CE7] text-white text-sm font-semibold inline-flex items-center gap-2 hover:opacity-95 transition-opacity whitespace-nowrap"
            >
              <Camera className="w-4 h-4" />
              Scan Purchase Bill
            </button>
          </div>
        </div>

        {/* 4 Summary Metrics */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          <div className="rounded-2xl bg-white dark:bg-[#131C31] border border-slate-200 dark:border-slate-800 p-4 sm:p-5">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Total Products</p>
            <p className="mt-2 font-mono-num text-2xl sm:text-3xl font-bold text-[#0F1E3D] dark:text-white">
              {totalCount}
            </p>
          </div>
          <div className="rounded-2xl bg-white dark:bg-[#131C31] border border-slate-200 dark:border-slate-800 p-4 sm:p-5">
            <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
              Active Warranties
            </p>
            <p className="mt-2 font-mono-num text-2xl sm:text-3xl font-bold text-emerald-700 dark:text-emerald-400">
              {activeProducts.length}
            </p>
          </div>
          <div className="rounded-2xl bg-white dark:bg-[#131C31] border border-slate-200 dark:border-slate-800 p-4 sm:p-5">
            <p className="text-xs font-medium text-amber-700 dark:text-amber-400">Expiring Soon</p>
            <p className="mt-2 font-mono-num text-2xl sm:text-3xl font-bold text-amber-700 dark:text-amber-400">
              {expiringSoonProducts.length}
            </p>
          </div>
          <div className="rounded-2xl bg-white dark:bg-[#131C31] border border-slate-200 dark:border-slate-800 p-4 sm:p-5">
            <p className="text-xs font-medium text-red-700 dark:text-red-400">Expired Warranties</p>
            <p className="mt-2 font-mono-num text-2xl sm:text-3xl font-bold text-red-700 dark:text-red-400">
              {expiredProducts.length}
            </p>
          </div>
        </div>
      </section>

      {/* Due Reminder Alerts */}
      {alerts.length > 0 && (
        <section className="rounded-2xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 p-4 sm:p-5 space-y-2.5">
          <div className="flex items-center gap-2 text-sm font-semibold text-amber-900 dark:text-amber-200">
            <Bell className="w-4 h-4 shrink-0" />
            <span>Warranty Reminders Due Today</span>
          </div>
          <div className="space-y-2">
            {alerts.map((alert) => {
              const target = products.find((p) => p.id === alert.productId);
              return (
                <div
                  key={`${alert.productId}-${alert.key}`}
                  className="flex items-center justify-between gap-3 text-xs sm:text-sm text-amber-900 dark:text-amber-100"
                >
                  <span>{alert.message}</span>
                  {target && (
                    <button
                      type="button"
                      onClick={() => onSelectProduct(target)}
                      className="shrink-0 font-semibold text-[#0F1E3D] dark:text-[#9F95FF] hover:underline min-h-[36px] px-2"
                    >
                      Open
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Demo Data Callout when empty, or quiet clear bar when demo items present */}
      {totalCount === 0 ? (
        <section className="rounded-3xl bg-white dark:bg-[#131C31] border border-slate-200 dark:border-slate-800 p-6 sm:p-10 text-center">
          <div className="mx-auto w-12 h-12 rounded-2xl bg-[#6C5CE7]/12 text-[#6C5CE7] flex items-center justify-center">
            <Sparkles className="w-6 h-6" />
          </div>
          <h2 className="mt-4 text-xl font-bold text-[#0F1E3D] dark:text-white">
            Your warranty vault is ready
          </h2>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto">
            Scan your first purchase bill with Gemini AI, enter a product manually, or load sample products to explore how DueWise tracks warranties.
          </p>
          <div className="mt-6 flex flex-col sm:flex-row items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => onOpenAddPurchase('scan')}
              className="w-full sm:w-auto min-h-[46px] px-5 rounded-xl bg-[#0F1E3D] dark:bg-[#6C5CE7] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 hover:opacity-95"
            >
              <Plus className="w-4 h-4" />
              Scan Purchase Bill
            </button>
            <button
              type="button"
              disabled={demoBusy}
              onClick={onLoadDemo}
              className="w-full sm:w-auto min-h-[46px] px-5 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 text-sm font-medium hover:bg-slate-50 dark:hover:bg-slate-800/60 disabled:opacity-60"
            >
              {demoBusy ? 'Loading samples...' : 'Load 3 Sample Products'}
            </button>
          </div>
        </section>
      ) : (
        hasDemo && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-white dark:bg-[#131C31] border border-slate-200 dark:border-slate-800 px-4 py-3 text-xs sm:text-sm">
            <span className="text-slate-600 dark:text-slate-300">
              Showing sample demo products marked as <strong className="font-semibold">Sample</strong> for testing.
            </span>
            <button
              type="button"
              disabled={demoBusy}
              onClick={onClearDemo}
              className="inline-flex items-center gap-1.5 font-medium text-red-600 dark:text-red-400 hover:underline min-h-[36px] disabled:opacity-60"
            >
              <Trash2 className="w-3.5 h-3.5" />
              {demoBusy ? 'Removing...' : 'Remove Demo Products'}
            </button>
          </div>
        )
      )}

      {/* Section 1: Expiring Soon (<= 30 days) */}
      {totalCount > 0 && (
        <section className="space-y-3.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400" />
              <h2 className="text-lg font-bold text-[#0F1E3D] dark:text-white">Expiring Soon</h2>
              <span className="text-xs text-slate-500 dark:text-slate-400">Next 30 days</span>
            </div>
          </div>

          {expiringSoonProducts.length === 0 ? (
            <div className="rounded-2xl bg-white dark:bg-[#131C31] border border-slate-200 dark:border-slate-800 px-5 py-6 text-sm text-slate-500 dark:text-slate-400 flex items-center gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span>No warranties are expiring within the next 30 days.</span>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
              {expiringSoonProducts.map((product) => (
                <ProductCard key={product.id} product={product} onSelect={onSelectProduct} />
              ))}
            </div>
          )}
        </section>
      )}

      {/* Section 2: Recently Added */}
      {recentProducts.length > 0 && (
        <section className="space-y-3.5">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold text-[#0F1E3D] dark:text-white">Recently Added</h2>
            <button
              type="button"
              onClick={onViewAllProducts}
              className="text-xs font-semibold text-[#6C5CE7] dark:text-[#9F95FF] hover:underline min-h-[36px] px-1"
            >
              See all ({totalCount})
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {recentProducts.map((product) => (
              <ProductCard key={product.id} product={product} onSelect={onSelectProduct} />
            ))}
          </div>
        </section>
      )}

      {/* Section 3: Active Warranties */}
      {totalCount > 0 && (
        <section className="space-y-3.5">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold text-[#0F1E3D] dark:text-white">Active Warranties</h2>
            <span className="font-mono-num text-xs text-slate-500 dark:text-slate-400">
              {activeProducts.length} active
            </span>
          </div>
          {activeProducts.length === 0 ? (
            <div className="rounded-2xl bg-white dark:bg-[#131C31] border border-slate-200 dark:border-slate-800 px-5 py-6 text-sm text-slate-500 dark:text-slate-400">
              No active warranties beyond 30 days yet.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
              {activeProducts.map((product) => (
                <ProductCard key={product.id} product={product} onSelect={onSelectProduct} />
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
};
