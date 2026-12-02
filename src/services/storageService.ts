import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  serverTimestamp,
  updateDoc,
} from 'firebase/firestore';
import { getDownloadURL, ref, uploadString } from 'firebase/storage';
import { db, handleFirestoreError, OperationType, storage } from '../firebase';
import type { UserFileRecord } from '../types';

export interface ProcessedUpload {
  aiDataUrl: string;
  aiMimeType: string;
  storageDataUrl: string;
  thumbnailDataUrl: string;
  fileName: string;
  mimeType: string;
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read selected file.'));
    reader.readAsDataURL(file);
  });
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Unable to decode image file.'));
    img.src = src;
  });
}

function renderScaledJpeg(img: HTMLImageElement, maxDimension: number, quality: number): string {
  const ratio = Math.min(1, maxDimension / Math.max(img.width, img.height));
  const width = Math.max(1, Math.round(img.width * ratio));
  const height = Math.max(1, Math.round(img.height * ratio));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(img, 0, 0, width, height);
  return canvas.toDataURL('image/jpeg', quality);
}

/**
 * Prepares any uploaded image or PDF for Gemini AI extraction + secure storage.
 * Images are scaled cleanly so receipts stay crisp while staying comfortably under Firestore limits.
 */
export async function prepareDocumentFile(file: File): Promise<ProcessedUpload> {
  const rawDataUrl = await readFileAsDataUrl(file);
  const mime = (file.type || 'application/octet-stream').toLowerCase();

  if (mime.startsWith('image/')) {
    const img = await loadImage(rawDataUrl);
    const aiDataUrl = renderScaledJpeg(img, 1600, 0.86) || rawDataUrl;
    let storageDataUrl = renderScaledJpeg(img, 1200, 0.78) || aiDataUrl;
    if (storageDataUrl.length > 820000) {
      storageDataUrl = renderScaledJpeg(img, 960, 0.65) || storageDataUrl;
    }
    const thumbnailDataUrl = renderScaledJpeg(img, 480, 0.72) || storageDataUrl;
    return {
      aiDataUrl,
      aiMimeType: 'image/jpeg',
      storageDataUrl,
      thumbnailDataUrl,
      fileName: file.name.slice(0, 180) || 'document.jpg',
      mimeType: 'image/jpeg',
    };
  }

  // PDF or non-raster file
  return {
    aiDataUrl: rawDataUrl,
    aiMimeType: mime === 'application/pdf' ? 'application/pdf' : mime,
    storageDataUrl: rawDataUrl,
    thumbnailDataUrl: '',
    fileName: file.name.slice(0, 180) || 'invoice.pdf',
    mimeType: mime,
  };
}

/**
 * Attempts Firebase Storage upload first (with a short timeout in case Storage bucket/CORS
 * is not provisioned), then falls back seamlessly to private Firestore `userFiles` storage.
 * Returns either an HTTPS Storage URL or a `doc://<fileId>` reference.
 */
export async function uploadUserDocument(
  uid: string,
  category: 'receipt' | 'warranty' | 'other',
  prepared: ProcessedUpload,
  productId = ''
): Promise<{ url: string; fileId?: string }> {
  const folder = category === 'receipt' ? 'receipts' : category === 'warranty' ? 'warranties' : 'documents';
  const safeName = prepared.fileName.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 80);
  const storagePath = `users/${uid}/${folder}/${Date.now()}_${safeName}`;

  try {
    const storageRef = ref(storage, storagePath);
    const uploadPromise = uploadString(storageRef, prepared.storageDataUrl, 'data_url').then(() =>
      getDownloadURL(storageRef)
    );
    const timeoutPromise = new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error('Storage timeout')), 4000)
    );
    const downloadUrl = await Promise.race([uploadPromise, timeoutPromise]);
    return { url: downloadUrl };
  } catch {
    // Fallback to private owner-only Firestore userFiles collection
    if (prepared.storageDataUrl.length > 880000) {
      throw new Error(
        'This PDF file exceeds the 650 KB vault limit. Please upload a compressed PDF or a photo of the document.'
      );
    }
    try {
      const docRef = await addDoc(collection(db, 'userFiles'), {
        userId: uid,
        productId: productId.slice(0, 128),
        fileName: prepared.fileName.slice(0, 200),
        mimeType: prepared.mimeType.slice(0, 100),
        docCategory: category,
        dataUrl: prepared.storageDataUrl,
        sizeBytes: prepared.storageDataUrl.length,
        createdAt: serverTimestamp(),
      });
      return { url: `doc://${docRef.id}`, fileId: docRef.id };
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'userFiles');
    }
  }
}

export async function linkFileToProduct(fileId: string, productId: string): Promise<void> {
  if (!fileId || !productId) return;
  try {
    await updateDoc(doc(db, 'userFiles', fileId), {
      productId: productId.slice(0, 128),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `userFiles/${fileId}`);
  }
}

const memoryDocCache = new Map<string, { dataUrl: string; mimeType: string; fileName: string }>();

export async function resolveDocumentUrl(
  urlOrRef: string
): Promise<{ dataUrl: string; mimeType: string; fileName: string } | null> {
  if (!urlOrRef) return null;
  if (urlOrRef.startsWith('data:')) {
    const mimeMatch = urlOrRef.match(/^data:([^;]+);/);
    return {
      dataUrl: urlOrRef,
      mimeType: mimeMatch?.[1] || 'application/octet-stream',
      fileName: 'document',
    };
  }
  if (urlOrRef.startsWith('http://') || urlOrRef.startsWith('https://') || urlOrRef.startsWith('/')) {
    return {
      dataUrl: urlOrRef,
      mimeType: urlOrRef.toLowerCase().includes('.pdf') ? 'application/pdf' : 'image/jpeg',
      fileName: 'document',
    };
  }
  if (urlOrRef.startsWith('doc://')) {
    const fileId = urlOrRef.replace('doc://', '');
    const cached = memoryDocCache.get(fileId);
    if (cached) return cached;
    try {
      const snap = await getDoc(doc(db, 'userFiles', fileId));
      if (!snap.exists()) return null;
      const data = snap.data() as UserFileRecord;
      const resolved = {
        dataUrl: data.dataUrl,
        mimeType: data.mimeType,
        fileName: data.fileName,
      };
      memoryDocCache.set(fileId, resolved);
      return resolved;
    } catch (err) {
      handleFirestoreError(err, OperationType.GET, `userFiles/${fileId}`);
    }
  }
  return null;
}

export async function deleteStoredFileRef(urlOrRef: string): Promise<void> {
  if (!urlOrRef || !urlOrRef.startsWith('doc://')) return;
  const fileId = urlOrRef.replace('doc://', '');
  memoryDocCache.delete(fileId);
  try {
    await deleteDoc(doc(db, 'userFiles', fileId));
  } catch {
    // Ignore if already deleted
  }
}
