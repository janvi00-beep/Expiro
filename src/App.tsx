import { useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  Home,
  Loader2,
  Package,
  Plus,
  Settings,
  ShieldCheck,
  WifiOff,
} from 'lucide-react';
import { AddPurchaseModal } from './components/AddPurchaseModal';
import { AuthFlow } from './components/AuthFlow';
import { HomeDashboard } from './components/HomeDashboard';
import { MyProductsView } from './components/MyProductsView';
import { ProductDetailView } from './components/ProductDetailView';
import { SettingsView } from './components/SettingsView';
import { WarrantyCardScannerModal } from './components/WarrantyCardScannerModal';
import { auth } from './firebase';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import {
  clearDemoProducts,
  ensureUserProfile,
  seedDemoProducts,
  subscribeUserProducts,
} from './services/firestoreService';
import {
  evaluateDueReminders,
  type ActiveReminderAlert,
} from './services/notifications';
import type { AppTab, Product, UserProfile } from './types';

export default function App() {
  const isOnline = useOnlineStatus();

  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [, setAuthRefreshTick] = useState(0);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [productsLoading, setProductsLoading] = useState(true);
  const [fatalError, setFatalError] = useState<Error | null>(null);

  const [activeTab, setActiveTab] = useState<AppTab>('home');
  const [selectedProductId, setSelectedProductId] = useState<string | null>(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('productId');
  });

  const [addModalOpen, setAddModalOpen] = useState(false);
  const [addModalMode, setAddModalMode] = useState<'scan' | 'manual'>('scan');
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [warrantyScanProduct, setWarrantyScanProduct] = useState<Product | null>(null);

  const [demoBusy, setDemoBusy] = useState(false);
  const [dueAlerts, setDueAlerts] = useState<ActiveReminderAlert[]>([]);

  // Surface async Firestore errors to ErrorBoundary
  if (fatalError) {
    throw fatalError;
  }

  // Listen to Firebase Auth state
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => {
      setUser(u);
      setAuthReady(true);
      if (!u) {
        setProfile(null);
        setProducts([]);
        setProductsLoading(false);
        document.documentElement.classList.remove('dark');
      }
    });
    return () => unsub();
  }, []);

  // Load profile & subscribe to user's private products once authenticated & verified
  useEffect(() => {
    if (!authReady || !user || !user.emailVerified) return;

    let cancelled = false;
    setProductsLoading(true);

    ensureUserProfile(user)
      .then((prof) => {
        if (!cancelled) {
          setProfile(prof);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setFatalError(err instanceof Error ? err : new Error(String(err)));
        }
      });

    const unsub = subscribeUserProducts(
      user.uid,
      (list) => {
        if (!cancelled) {
          setProducts(list);
          setProductsLoading(false);
        }
      },
      (err) => {
        if (!cancelled) {
          setFatalError(err);
        }
      }
    );

    return () => {
      cancelled = true;
      unsub();
    };
  }, [authReady, user, user?.emailVerified]);

  // Sync Dark Mode class on <html>
  useEffect(() => {
    const isDark = Boolean(profile?.darkMode);
    document.documentElement.classList.toggle('dark', isDark);
  }, [profile?.darkMode]);

  // Evaluate and schedule warranty reminders
  useEffect(() => {
    if (!profile || products.length === 0) {
      setDueAlerts([]);
      return;
    }

    let active = true;
    const runCheck = async () => {
      try {
        const alerts = await evaluateDueReminders(products, profile);
        if (active && alerts.length > 0) {
          setDueAlerts((prev) => {
            const seen = new Set(prev.map((a) => `${a.productId}:${a.key}`));
            const merged = [...prev];
            for (const a of alerts) {
              if (!seen.has(`${a.productId}:${a.key}`)) merged.push(a);
            }
            return merged;
          });
        }
      } catch (err) {
        console.error('Reminder evaluation failed:', err);
      }
    };

    runCheck();
    const timer = window.setInterval(runCheck, 5 * 60 * 1000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [products, profile]);

  // Listen to notification click deep-links
  useEffect(() => {
    const handleOpen = (e: Event) => {
      const detail = (e as CustomEvent<{ productId?: string }>).detail;
      if (detail?.productId) {
        setSelectedProductId(detail.productId);
        setActiveTab('products');
      }
    };
    window.addEventListener('duewise:open-product', handleOpen);
    return () => window.removeEventListener('duewise:open-product', handleOpen);
  }, []);

  const selectedProduct = useMemo(
    () => products.find((p) => p.id === selectedProductId) || null,
    [products, selectedProductId]
  );

  const handleOpenAddPurchase = (mode: 'scan' | 'manual' = 'scan') => {
    setEditingProduct(null);
    setAddModalMode(mode);
    setAddModalOpen(true);
  };

  const handleSelectProduct = (product: Product) => {
    setSelectedProductId(product.id);
    const url = new URL(window.location.href);
    url.searchParams.set('productId', product.id);
    window.history.replaceState({}, '', url.toString());
  };

  const handleClearSelection = () => {
    setSelectedProductId(null);
    const url = new URL(window.location.href);
    url.searchParams.delete('productId');
    window.history.replaceState({}, '', url.toString());
  };

  const handleLoadDemo = async () => {
    if (!user) return;
    setDemoBusy(true);
    try {
      await seedDemoProducts(user.uid);
    } finally {
      setDemoBusy(false);
    }
  };

  const handleClearDemo = async () => {
    setDemoBusy(true);
    try {
      await clearDemoProducts(products);
      if (selectedProduct?.isDemo) {
        handleClearSelection();
      }
    } finally {
      setDemoBusy(false);
    }
  };

  // Loading state before Firebase Auth resolves
  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#F5F7FA] dark:bg-[#0B1220] flex items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <Loader2 className="w-7 h-7 animate-spin text-[#0F1E3D] dark:text-[#7C6AF2]" />
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Loading DueWise...</p>
        </div>
      </div>
    );
  }

  // Unauthenticated or unverified email gate
  if (!user) {
    return <AuthFlow />;
  }

  if (!user.emailVerified) {
    return (
      <AuthFlow
        unverifiedUser={user}
        onRefreshUser={async () => {
          await user.reload();
          if (auth.currentUser) {
            setUser(auth.currentUser);
          }
          setAuthRefreshTick((t) => t + 1);
        }}
      />
    );
  }

  return (
    <div className="min-h-screen bg-[#F5F7FA] dark:bg-[#0B1220] text-slate-900 dark:text-slate-100 flex flex-col">
      {/* Top Bar (3-zone contract on desktop, compact 52px header on mobile) */}
      <header className="sticky top-0 z-30 h-[56px] bg-white/90 dark:bg-[#131C31]/90 backdrop-blur-md border-b border-slate-200 dark:border-slate-800">
        <div className="mx-auto max-w-7xl h-full px-4 sm:px-6 flex items-center justify-between gap-8">
          {/* Zone 1: Brand Title */}
          <button
            type="button"
            onClick={() => {
              handleClearSelection();
              setActiveTab('home');
            }}
            className="flex items-center gap-2.5 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6C5CE7] rounded-lg"
          >
            <span className="w-8 h-8 rounded-xl bg-[#0F1E3D] dark:bg-[#6C5CE7] text-white flex items-center justify-center">
              <ShieldCheck className="w-4 h-4" />
            </span>
            <span className="font-display text-lg font-bold tracking-tight text-[#0F1E3D] dark:text-white">
              DueWise
            </span>
          </button>

          {/* Zone 2: Desktop Navigation Links */}
          <nav className="hidden lg:flex items-center gap-7 text-sm font-medium">
            {(
              [
                { id: 'home', label: 'Home' },
                { id: 'products', label: 'My Products' },
                { id: 'settings', label: 'Settings' },
              ] as const
            ).map((item) => {
              const active = activeTab === item.id && !selectedProduct;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    handleClearSelection();
                    setActiveTab(item.id);
                  }}
                  className={`whitespace-nowrap shrink-0 py-1.5 border-b-2 transition-colors ${
                    active
                      ? 'border-[#0F1E3D] dark:border-[#7C6AF2] text-[#0F1E3D] dark:text-white font-semibold'
                      : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Primary Action */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => handleOpenAddPurchase('scan')}
              className="hidden sm:inline-flex min-h-[40px] px-4 rounded-xl bg-[#0F1E3D] dark:bg-[#6C5CE7] text-white text-xs font-semibold items-center gap-1.5 hover:opacity-95 transition-opacity whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              Add Purchase
            </button>
          </div>
        </div>
      </header>

      {/* Main Scrollable Viewport */}
      <main className="flex-1 mx-auto w-full max-w-7xl px-4 sm:px-6 pt-5 sm:pt-8 pb-28 lg:pb-12">
        {selectedProduct ? (
          <ProductDetailView
            uid={user.uid}
            product={selectedProduct}
            onBack={handleClearSelection}
            onEdit={(prod) => {
              setEditingProduct(prod);
              setAddModalMode('manual');
              setAddModalOpen(true);
            }}
            onScanWarranty={(prod) => setWarrantyScanProduct(prod)}
            onDeleted={handleClearSelection}
          />
        ) : activeTab === 'home' ? (
          <HomeDashboard
            products={products}
            loading={productsLoading}
            alerts={dueAlerts}
            onSelectProduct={handleSelectProduct}
            onOpenAddPurchase={handleOpenAddPurchase}
            onLoadDemo={handleLoadDemo}
            onClearDemo={handleClearDemo}
            demoBusy={demoBusy}
            onViewAllProducts={() => setActiveTab('products')}
          />
        ) : activeTab === 'products' ? (
          <MyProductsView
            products={products}
            onSelectProduct={handleSelectProduct}
            onOpenAddPurchase={() => handleOpenAddPurchase('scan')}
          />
        ) : (
          profile && (
            <SettingsView
              user={user}
              profile={profile}
              products={products}
              onProfileChange={setProfile}
              onLoadDemo={handleLoadDemo}
              onClearDemo={handleClearDemo}
              demoBusy={demoBusy}
            />
          )
        )}
      </main>

      {/* Prominent Floating Action Button (+ Add Purchase) */}
      {!addModalOpen && !warrantyScanProduct && (
        <button
          type="button"
          onClick={() => handleOpenAddPurchase('scan')}
          className="fixed right-4 bottom-20 lg:bottom-8 lg:right-8 z-30 min-h-[48px] px-5 rounded-full bg-[#0F1E3D] dark:bg-[#6C5CE7] text-white text-sm font-semibold shadow-lg shadow-[#0F1E3D]/25 dark:shadow-[#6C5CE7]/30 inline-flex items-center gap-2 hover:scale-[1.02] active:scale-[0.98] transition-transform"
        >
          <Plus className="w-5 h-5" />
          <span>Add Purchase</span>
        </button>
      )}

      {/* Mobile Bottom Navigation Bar (3 Destinations: Home, My Products, Settings) */}
      <nav
        aria-label="Primary Mobile Navigation"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-30 h-16 pb-safe bg-white/95 dark:bg-[#131C31]/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 grid grid-cols-3 items-center"
      >
        {(
          [
            { id: 'home', label: 'Home', icon: Home },
            { id: 'products', label: 'My Products', icon: Package },
            { id: 'settings', label: 'Settings', icon: Settings },
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id && !selectedProduct;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                handleClearSelection();
                setActiveTab(item.id);
              }}
              className={`min-h-[48px] flex flex-col items-center justify-center gap-0.5 transition-colors ${
                active
                  ? 'text-[#0F1E3D] dark:text-[#9F95FF] font-semibold'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              <Icon className="w-5 h-5" strokeWidth={active ? 2.4 : 1.8} />
              <span className="text-[11px] leading-tight">{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Offline Mode Indicator */}
      {!isOnline && (
        <div className="fixed bottom-20 lg:bottom-6 left-4 z-40 rounded-xl bg-amber-600 text-white px-3.5 py-2 text-xs font-medium shadow-lg inline-flex items-center gap-2">
          <WifiOff className="w-3.5 h-3.5" />
          <span>Offline Mode — Cached data active</span>
        </div>
      )}

      {/* Add / Edit Purchase Modal */}
      {addModalOpen && (
        <AddPurchaseModal
          uid={user.uid}
          profile={profile}
          initialMode={addModalMode}
          editingProduct={editingProduct}
          onClose={() => {
            setAddModalOpen(false);
            setEditingProduct(null);
          }}
          onSaved={(createdId) => {
            setAddModalOpen(false);
            setEditingProduct(null);
            if (createdId && !editingProduct) {
              setSelectedProductId(createdId);
              setActiveTab('products');
            }
          }}
        />
      )}

      {/* Warranty Card Scanner Modal */}
      {warrantyScanProduct && (
        <WarrantyCardScannerModal
          uid={user.uid}
          product={warrantyScanProduct}
          allProducts={products}
          onClose={() => setWarrantyScanProduct(null)}
          onSaved={() => setWarrantyScanProduct(null)}
        />
      )}
    </div>
  );
}
