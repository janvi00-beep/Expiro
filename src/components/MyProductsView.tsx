import React, { useMemo, useState } from 'react';
import { Package, Search, X } from 'lucide-react';
import type { Product, ProductFilter } from '../types';
import { ProductCard } from './ProductCard';

interface MyProductsViewProps {
  products: Product[];
  onSelectProduct: (product: Product) => void;
  onOpenAddPurchase: () => void;
}

const FILTERS: ProductFilter[] = [
  'All Products',
  'Active Warranty',
  'Expiring Soon',
  'Expired Warranty',
  'No Warranty Information',
];

export const MyProductsView: React.FC<MyProductsViewProps> = ({
  products,
  onSelectProduct,
  onOpenAddPurchase,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [activeFilter, setActiveFilter] = useState<ProductFilter>('All Products');

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return products.filter((p) => {
      if (activeFilter === 'Active Warranty' && p.warrantyStatus !== 'Active') return false;
      if (activeFilter === 'Expiring Soon' && p.warrantyStatus !== 'Expiring Soon') return false;
      if (activeFilter === 'Expired Warranty' && p.warrantyStatus !== 'Expired') return false;
      if (activeFilter === 'No Warranty Information' && p.warrantyStatus !== 'No Warranty') return false;

      if (!q) return true;
      const haystack = [
        p.productName,
        p.brand,
        p.modelNumber,
        p.sellerName,
        p.invoiceNumber,
        p.warrantyProvider,
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [products, searchQuery, activeFilter]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-[#0F1E3D] dark:text-white tracking-tight">
            My Products
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Search bills, inspect warranty cards, and manage all saved purchases.
          </p>
        </div>
        <span className="font-mono-num text-xs font-medium text-slate-500 dark:text-slate-400">
          {filteredProducts.length} of {products.length} shown
        </span>
      </div>

      {/* Search Bar */}
      <div className="relative">
        <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="search"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Search by product name, brand, model, shop, or invoice number..."
          className="w-full min-h-[46px] rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131C31] pl-10 pr-10 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#6C5CE7]"
        />
        {searchQuery && (
          <button
            type="button"
            onClick={() => setSearchQuery('')}
            aria-label="Clear search"
            className="absolute right-2 top-1/2 -translate-y-1/2 min-h-[36px] min-w-[36px] flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Filter Tabs */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        {FILTERS.map((filter) => {
          const isActive = activeFilter === filter;
          return (
            <button
              key={filter}
              type="button"
              onClick={() => setActiveFilter(filter)}
              className={`min-h-[40px] px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                isActive
                  ? 'bg-[#0F1E3D] dark:bg-[#6C5CE7] text-white'
                  : 'bg-white dark:bg-[#131C31] border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/70'
              }`}
            >
              {filter}
            </button>
          );
        })}
      </div>

      {/* Product Grid */}
      {filteredProducts.length === 0 ? (
        <div className="rounded-2xl bg-white dark:bg-[#131C31] border border-slate-200 dark:border-slate-800 p-8 text-center">
          <Package className="w-8 h-8 text-slate-400 mx-auto" />
          <p className="mt-3 text-sm font-semibold text-slate-900 dark:text-white">
            No matching products found
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {products.length === 0
              ? 'Add your first purchase bill or warranty card to get started.'
              : 'Try adjusting your search query or status filter.'}
          </p>
          {products.length === 0 && (
            <button
              type="button"
              onClick={onOpenAddPurchase}
              className="mt-4 min-h-[44px] px-4 rounded-xl bg-[#0F1E3D] dark:bg-[#6C5CE7] text-white text-xs font-semibold"
            >
              + Add Purchase
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {filteredProducts.map((product) => (
            <ProductCard key={product.id} product={product} onSelect={onSelectProduct} />
          ))}
        </div>
      )}
    </div>
  );
};
