import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { db, handleFirestoreError, OperationType } from '../firebase';
import type { Product, ProductInput, UserProfile, WarrantyDurationUnit } from '../types';
import {
  calculateWarrantyExpiryDate,
  computeWarrantyStatus,
  formatDurationLabel,
} from '../utils/warranty';
import { deleteStoredFileRef } from './storageService';

export const DEFAULT_REMINDER_INTERVALS = [30, 15, 7, 3, 1, 0];

function clampStr(val: string | undefined | null, maxLen: number): string {
  return String(val ?? '').trim().slice(0, maxLen);
}

function clampList(list: string[] | undefined, maxItems: number, maxItemLen: number): string[] {
  if (!Array.isArray(list)) return [];
  return list
    .map((item) => String(item ?? '').trim().slice(0, maxItemLen))
    .filter(Boolean)
    .slice(0, maxItems);
}

function clampIntervals(list: number[] | undefined): number[] {
  if (!Array.isArray(list)) return [...DEFAULT_REMINDER_INTERVALS];
  const valid = Array.from(
    new Set(
      list
        .map((n) => Math.floor(Number(n)))
        .filter((n) => Number.isFinite(n) && n >= 0 && n <= 365)
    )
  ).sort((a, b) => b - a);
  return valid.slice(0, 10);
}

export async function ensureUserProfile(user: User): Promise<UserProfile> {
  const userRef = doc(db, 'users', user.uid);
  let snap;
  try {
    snap = await getDoc(userRef);
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `users/${user.uid}`);
  }

  if (snap.exists()) {
    const data = snap.data() as UserProfile;
    return {
      ...data,
      reminderIntervals: clampIntervals(data.reminderIntervals),
    };
  }

  const newProfile: Record<string, unknown> = {
    uid: user.uid,
    email: clampStr(user.email || `${user.uid}@user.local`, 254),
    displayName: clampStr(user.displayName || user.email?.split('@')[0] || 'DueWise User', 120),
    photoURL: clampStr(user.photoURL || '', 2000),
    currency: 'INR',
    darkMode: false,
    remindersEnabled: true,
    reminderIntervals: [...DEFAULT_REMINDER_INTERVALS],
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(userRef, newProfile);
    return {
      uid: user.uid,
      email: String(newProfile.email),
      displayName: String(newProfile.displayName),
      photoURL: String(newProfile.photoURL),
      currency: 'INR',
      darkMode: false,
      remindersEnabled: true,
      reminderIntervals: [...DEFAULT_REMINDER_INTERVALS],
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `users/${user.uid}`);
  }
}

export async function updateUserProfile(
  uid: string,
  updates: Partial<
    Pick<
      UserProfile,
      'displayName' | 'photoURL' | 'currency' | 'darkMode' | 'remindersEnabled' | 'reminderIntervals'
    >
  >
): Promise<void> {
  const userRef = doc(db, 'users', uid);
  const payload: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };

  if (updates.displayName !== undefined) payload.displayName = clampStr(updates.displayName, 120);
  if (updates.photoURL !== undefined) payload.photoURL = clampStr(updates.photoURL, 2000);
  if (updates.currency !== undefined) payload.currency = updates.currency;
  if (updates.darkMode !== undefined) payload.darkMode = Boolean(updates.darkMode);
  if (updates.remindersEnabled !== undefined) payload.remindersEnabled = Boolean(updates.remindersEnabled);
  if (updates.reminderIntervals !== undefined) {
    payload.reminderIntervals = clampIntervals(updates.reminderIntervals);
  }

  try {
    await updateDoc(userRef, payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
  }
}

export function subscribeUserProducts(
  uid: string,
  onData: (products: Product[]) => void,
  onError: (err: Error) => void
): Unsubscribe {
  const q = query(collection(db, 'products'), where('userId', '==', uid));
  return onSnapshot(
    q,
    (snapshot) => {
      const list: Product[] = snapshot.docs.map((docSnap) => {
        const raw = docSnap.data() as Omit<Product, 'id'>;
        // Recompute real-time status relative to today's date
        const computedStatus = computeWarrantyStatus(raw.warrantyExpiryDate || '');
        return {
          ...raw,
          id: docSnap.id,
          warrantyStatus: computedStatus,
          warrantyDocumentUrls: Array.isArray(raw.warrantyDocumentUrls)
            ? raw.warrantyDocumentUrls
            : [],
          reminderIntervals: Array.isArray(raw.reminderIntervals)
            ? raw.reminderIntervals
            : [...DEFAULT_REMINDER_INTERVALS],
          sentReminders: Array.isArray(raw.sentReminders) ? raw.sentReminders : [],
        };
      });

      list.sort((a, b) => {
        const aTime = (a.createdAt as { toMillis?: () => number })?.toMillis?.() ?? 0;
        const bTime = (b.createdAt as { toMillis?: () => number })?.toMillis?.() ?? 0;
        if (bTime !== aTime) return bTime - aTime;
        return (b.purchaseDate || '').localeCompare(a.purchaseDate || '');
      });

      onData(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, 'products');
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

function buildSanitizedProductPayload(uid: string, input: ProductInput, isDemo: boolean) {
  const durationUnit: WarrantyDurationUnit = input.warrantyDurationUnit || 'none';
  const durationVal = Math.max(0, Number(input.warrantyDurationValue) || 0);
  const startDate = clampStr(input.warrantyStartDate || input.purchaseDate, 10);

  let expiryDate = clampStr(input.warrantyExpiryDate, 10);
  if (!expiryDate && durationUnit !== 'none' && durationUnit !== 'custom' && startDate && durationVal > 0) {
    expiryDate = calculateWarrantyExpiryDate(startDate, durationVal, durationUnit);
  }

  const durationText =
    clampStr(input.warrantyDuration, 60) ||
    formatDurationLabel(durationVal, durationUnit, expiryDate);

  const status = computeWarrantyStatus(expiryDate);

  return {
    userId: uid,
    productName: clampStr(input.productName, 200) || 'Untitled Product',
    brand: clampStr(input.brand, 120),
    modelNumber: clampStr(input.modelNumber, 120),
    sellerName: clampStr(input.sellerName, 160),
    purchaseDate: clampStr(input.purchaseDate, 10),
    purchasePrice: Math.max(0, Number(input.purchasePrice) || 0),
    currency: clampStr(input.currency, 6) || 'INR',
    invoiceNumber: clampStr(input.invoiceNumber, 100),
    receiptUrl: clampStr(input.receiptUrl, 2000),
    thumbnailUrl: clampStr(input.thumbnailUrl, 2000),
    warrantyType: clampStr(input.warrantyType || 'Manufacturer', 60),
    warrantyDuration: durationText,
    warrantyDurationValue: durationVal,
    warrantyDurationUnit: durationUnit,
    warrantyStartDate: durationUnit === 'none' && !expiryDate ? '' : startDate,
    warrantyExpiryDate: expiryDate,
    warrantyStatus: status,
    warrantyProvider: clampStr(input.warrantyProvider, 160),
    warrantyTerms: clampStr(input.warrantyTerms, 2000),
    warrantyDocumentUrls: clampList(input.warrantyDocumentUrls, 10, 2000),
    notes: clampStr(input.notes, 2000),
    isDemo: Boolean(isDemo),
    reminderIntervals: clampIntervals(input.reminderIntervals),
    sentReminders: clampList(input.sentReminders, 30, 60),
  };
}

export async function createProduct(uid: string, input: ProductInput): Promise<string> {
  const sanitized = buildSanitizedProductPayload(uid, input, Boolean(input.isDemo));
  try {
    const docRef = await addDoc(collection(db, 'products'), {
      ...sanitized,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return docRef.id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, 'products');
  }
}

export async function updateProduct(
  productId: string,
  existingProduct: Product,
  updates: Partial<ProductInput>
): Promise<void> {
  const merged: ProductInput = {
    productName: updates.productName ?? existingProduct.productName,
    brand: updates.brand ?? existingProduct.brand,
    modelNumber: updates.modelNumber ?? existingProduct.modelNumber,
    sellerName: updates.sellerName ?? existingProduct.sellerName,
    purchaseDate: updates.purchaseDate ?? existingProduct.purchaseDate,
    purchasePrice: updates.purchasePrice ?? existingProduct.purchasePrice,
    currency: updates.currency ?? existingProduct.currency,
    invoiceNumber: updates.invoiceNumber ?? existingProduct.invoiceNumber,
    receiptUrl: updates.receiptUrl ?? existingProduct.receiptUrl,
    thumbnailUrl: updates.thumbnailUrl ?? existingProduct.thumbnailUrl,
    warrantyType: updates.warrantyType ?? existingProduct.warrantyType,
    warrantyDuration: updates.warrantyDuration ?? existingProduct.warrantyDuration,
    warrantyDurationValue: updates.warrantyDurationValue ?? existingProduct.warrantyDurationValue,
    warrantyDurationUnit: updates.warrantyDurationUnit ?? existingProduct.warrantyDurationUnit,
    warrantyStartDate: updates.warrantyStartDate ?? existingProduct.warrantyStartDate,
    warrantyExpiryDate: updates.warrantyExpiryDate ?? existingProduct.warrantyExpiryDate,
    warrantyProvider: updates.warrantyProvider ?? existingProduct.warrantyProvider,
    warrantyTerms: updates.warrantyTerms ?? existingProduct.warrantyTerms,
    warrantyDocumentUrls: updates.warrantyDocumentUrls ?? existingProduct.warrantyDocumentUrls,
    notes: updates.notes ?? existingProduct.notes,
    isDemo: existingProduct.isDemo,
    reminderIntervals: updates.reminderIntervals ?? existingProduct.reminderIntervals,
    sentReminders:
      updates.warrantyExpiryDate && updates.warrantyExpiryDate !== existingProduct.warrantyExpiryDate
        ? [] // Reset sent reminders if expiry date changed so reminders reschedule cleanly
        : updates.sentReminders ?? existingProduct.sentReminders,
  };

  const sanitized = buildSanitizedProductPayload(
    existingProduct.userId,
    merged,
    existingProduct.isDemo
  );

  try {
    await updateDoc(doc(db, 'products', productId), {
      productName: sanitized.productName,
      brand: sanitized.brand,
      modelNumber: sanitized.modelNumber,
      sellerName: sanitized.sellerName,
      purchaseDate: sanitized.purchaseDate,
      purchasePrice: sanitized.purchasePrice,
      currency: sanitized.currency,
      invoiceNumber: sanitized.invoiceNumber,
      receiptUrl: sanitized.receiptUrl,
      thumbnailUrl: sanitized.thumbnailUrl,
      warrantyType: sanitized.warrantyType,
      warrantyDuration: sanitized.warrantyDuration,
      warrantyDurationValue: sanitized.warrantyDurationValue,
      warrantyDurationUnit: sanitized.warrantyDurationUnit,
      warrantyStartDate: sanitized.warrantyStartDate,
      warrantyExpiryDate: sanitized.warrantyExpiryDate,
      warrantyStatus: sanitized.warrantyStatus,
      warrantyProvider: sanitized.warrantyProvider,
      warrantyTerms: sanitized.warrantyTerms,
      warrantyDocumentUrls: sanitized.warrantyDocumentUrls,
      notes: sanitized.notes,
      reminderIntervals: sanitized.reminderIntervals,
      sentReminders: sanitized.sentReminders,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `products/${productId}`);
  }
}

export async function markProductReminderSent(
  productId: string,
  sentReminders: string[]
): Promise<void> {
  try {
    await updateDoc(doc(db, 'products', productId), {
      sentReminders: clampList(sentReminders, 30, 60),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `products/${productId}`);
  }
}

export async function deleteProduct(product: Product): Promise<void> {
  try {
    if (product.receiptUrl) await deleteStoredFileRef(product.receiptUrl);
    for (const url of product.warrantyDocumentUrls || []) {
      await deleteStoredFileRef(url);
    }
    await deleteDoc(doc(db, 'products', product.id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `products/${product.id}`);
  }
}

export async function seedDemoProducts(uid: string): Promise<void> {
  const demos: ProductInput[] = [
    {
      productName: 'Samsung Washing Machine',
      brand: 'Samsung',
      modelNumber: 'WW70T502DAN',
      sellerName: 'Croma Electronics',
      purchaseDate: '2025-12-01',
      purchasePrice: 25000,
      currency: 'INR',
      invoiceNumber: 'CRM-2025-88412',
      receiptUrl: '',
      thumbnailUrl: '/src/assets/images/demo_washing_machine_1796209536194.jpg',
      warrantyType: 'Manufacturer',
      warrantyDuration: '2 years',
      warrantyDurationValue: 2,
      warrantyDurationUnit: 'years',
      warrantyStartDate: '2025-12-01',
      warrantyExpiryDate: calculateWarrantyExpiryDate('2025-12-01', 2, 'years'),
      warrantyProvider: 'Samsung India Electronics',
      warrantyTerms: '2 years comprehensive warranty on unit; 10 years on digital inverter motor.',
      warrantyDocumentUrls: [],
      notes: 'Sample demo item — front load EcoBubble 7kg.',
      isDemo: true,
      reminderIntervals: [...DEFAULT_REMINDER_INTERVALS],
      sentReminders: [],
    },
    {
      productName: 'HP Laptop',
      brand: 'HP',
      modelNumber: 'Pavilion 15-eg3027TU',
      sellerName: 'Reliance Digital',
      purchaseDate: '2026-06-15',
      purchasePrice: 55000,
      currency: 'INR',
      invoiceNumber: 'RD-2026-44109',
      receiptUrl: '',
      thumbnailUrl: '/src/assets/images/demo_laptop_1796209536529.jpg',
      warrantyType: 'Manufacturer',
      warrantyDuration: '1 year',
      warrantyDurationValue: 1,
      warrantyDurationUnit: 'years',
      warrantyStartDate: '2026-06-15',
      warrantyExpiryDate: calculateWarrantyExpiryDate('2026-06-15', 1, 'years'),
      warrantyProvider: 'HP India Care',
      warrantyTerms: '1 year onsite carry-in hardware warranty excluding physical/liquid damage.',
      warrantyDocumentUrls: [],
      notes: 'Sample demo item — 16GB RAM / 512GB SSD.',
      isDemo: true,
      reminderIntervals: [...DEFAULT_REMINDER_INTERVALS],
      sentReminders: [],
    },
    {
      productName: 'Sony Headphones',
      brand: 'Sony',
      modelNumber: 'WH-CH720N',
      sellerName: 'Amazon India',
      purchaseDate: '2026-09-01',
      purchasePrice: 4999,
      currency: 'INR',
      invoiceNumber: 'IN-AMZ-993012',
      receiptUrl: '',
      thumbnailUrl: '/src/assets/images/demo_headphones_1796209537095.jpg',
      warrantyType: 'Manufacturer',
      warrantyDuration: '6 months',
      warrantyDurationValue: 6,
      warrantyDurationUnit: 'months',
      warrantyStartDate: '2026-09-01',
      warrantyExpiryDate: calculateWarrantyExpiryDate('2026-09-01', 6, 'months'),
      warrantyProvider: 'Sony India Authorized Service',
      warrantyTerms: '6 months limited warranty on electronics and battery.',
      warrantyDocumentUrls: [],
      notes: 'Sample demo item — wireless noise cancelling.',
      isDemo: true,
      reminderIntervals: [...DEFAULT_REMINDER_INTERVALS],
      sentReminders: [],
    },
  ];

  await Promise.all(demos.map((d) => createProduct(uid, d)));
}

export async function clearDemoProducts(products: Product[]): Promise<void> {
  const demoItems = products.filter((p) => p.isDemo);
  await Promise.all(demoItems.map((p) => deleteProduct(p)));
}

export async function deleteAllUserData(uid: string): Promise<void> {
  try {
    const prodSnap = await getDocs(query(collection(db, 'products'), where('userId', '==', uid)));
    await Promise.all(prodSnap.docs.map((d) => deleteDoc(d.ref)));

    const fileSnap = await getDocs(query(collection(db, 'userFiles'), where('userId', '==', uid)));
    await Promise.all(fileSnap.docs.map((d) => deleteDoc(d.ref)));

    await deleteDoc(doc(db, 'users', uid));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `users/${uid}`);
  }
}
