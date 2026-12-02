import type { ExtractedBillResponse, ExtractedWarrantyResponse } from '../types';

export async function extractBillWithAI(
  base64Data: string,
  mimeType: string
): Promise<ExtractedBillResponse> {
  const res = await fetch('/api/extract-bill', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ base64Data, mimeType }),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Could not extract information from the bill.');
  }

  return {
    sellerName: String(data.sellerName || ''),
    purchaseDate: String(data.purchaseDate || ''),
    currency: String(data.currency || 'INR'),
    invoiceNumber: String(data.invoiceNumber || ''),
    items: Array.isArray(data.items)
      ? data.items.map((item: Record<string, unknown>) => ({
          productName: String(item.productName || ''),
          brand: String(item.brand || ''),
          modelNumber: String(item.modelNumber || ''),
          purchasePrice: Number(item.purchasePrice) || 0,
          warrantyDurationValue: Number(item.warrantyDurationValue) || 0,
          warrantyDurationUnit:
            item.warrantyDurationUnit === 'days' ||
            item.warrantyDurationUnit === 'months' ||
            item.warrantyDurationUnit === 'years'
              ? item.warrantyDurationUnit
              : 'none',
          warrantyStartDate: String(item.warrantyStartDate || ''),
          warrantyExpiryDate: String(item.warrantyExpiryDate || ''),
          confidenceNote: String(item.confidenceNote || ''),
        }))
      : [],
  };
}

export async function extractWarrantyWithAI(
  base64Data: string,
  mimeType: string
): Promise<ExtractedWarrantyResponse> {
  const res = await fetch('/api/extract-warranty', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ base64Data, mimeType }),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Could not extract warranty details from the document.');
  }

  return {
    productName: String(data.productName || ''),
    brand: String(data.brand || ''),
    modelNumber: String(data.modelNumber || ''),
    warrantyProvider: String(data.warrantyProvider || ''),
    warrantyType: String(data.warrantyType || 'Manufacturer'),
    warrantyDurationValue: Number(data.warrantyDurationValue) || 0,
    warrantyDurationUnit:
      data.warrantyDurationUnit === 'days' ||
      data.warrantyDurationUnit === 'months' ||
      data.warrantyDurationUnit === 'years'
        ? data.warrantyDurationUnit
        : 'none',
    warrantyStartDate: String(data.warrantyStartDate || ''),
    warrantyExpiryDate: String(data.warrantyExpiryDate || ''),
    warrantyTerms: String(data.warrantyTerms || ''),
  };
}
