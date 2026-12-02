import express from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import { GoogleGenAI, Type } from '@google/genai';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function stripDataUrlPrefix(input: string): string {
  const commaIdx = input.indexOf(',');
  if (input.startsWith('data:') && commaIdx !== -1) {
    return input.slice(commaIdx + 1);
  }
  return input;
}

const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/heic',
  'image/heif',
  'application/pdf',
]);

async function startServer() {
  const app = express();
  const httpServer = http.createServer(app);
  app.use(express.json({ limit: '16mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  // Extract structured purchase bill / GST invoice items using Gemini multimodal AI
  app.post('/api/extract-bill', async (req, res) => {
    try {
      const { base64Data, mimeType } = req.body ?? {};
      if (typeof base64Data !== 'string' || !base64Data.trim()) {
        res.status(400).json({ error: 'Missing document payload.' });
        return;
      }
      const normalizedMime = typeof mimeType === 'string' ? mimeType.toLowerCase().trim() : '';
      if (!ALLOWED_MIME_TYPES.has(normalizedMime)) {
        res.status(400).json({ error: 'Unsupported file format. Upload a JPG, PNG, WebP, or PDF invoice.' });
        return;
      }

      const ai = getGeminiClient();
      const cleanBase64 = stripDataUrlPrefix(base64Data.trim());

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: {
          parts: [
            {
              inlineData: {
                mimeType: normalizedMime === 'image/jpg' ? 'image/jpeg' : normalizedMime,
                data: cleanBase64,
              },
            },
            {
              text: [
                'Extract purchase and warranty information from this bill, receipt, or Indian GST tax invoice.',
                'If the invoice lists multiple distinct purchased products (excluding tax rows, shipping fees, discounts, or round-off lines), extract each product as a separate item in the items array.',
                'STRICT RULES:',
                '1. Do NOT invent, guess, or fabricate any missing information.',
                '2. If a field is not present or illegible, return "" for strings and 0 or null where appropriate.',
                '3. Normalize dates to YYYY-MM-DD (e.g., 01/12/2026 or 01-Dec-2026 -> 2026-12-01). If only day/month/year is ambiguous, use DD/MM/YYYY interpretation for Indian GST bills.',
                '4. For currency, return "INR" if ₹, Rs, INR, or Indian GSTIN is present; otherwise "USD", "EUR", or "GBP" as shown.',
                '5. For purchasePrice per item, use the final line total (including GST if shown per item, or the item total price). Return numeric value only without currency symbols.',
                '6. Only populate warrantyDurationValue, warrantyDurationUnit, warrantyStartDate, or warrantyExpiryDate if warranty terms are explicitly printed on the bill.',
              ].join('\n'),
            },
          ],
        },
        config: {
          systemInstruction:
            'You are a precise document extraction engine for retail receipts, e-commerce invoices, and Indian GST tax bills. Never hallucinate missing data.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              sellerName: { type: Type.STRING, description: 'Retailer, store, or vendor name.' },
              purchaseDate: { type: Type.STRING, description: 'YYYY-MM-DD purchase/invoice date, or empty string.' },
              currency: { type: Type.STRING, description: '3-letter currency code such as INR, USD, EUR, GBP.' },
              invoiceNumber: { type: Type.STRING, description: 'Invoice or bill number, or empty string.' },
              items: {
                type: Type.ARRAY,
                description: 'Distinct purchased products extracted from the invoice.',
                items: {
                  type: Type.OBJECT,
                  properties: {
                    productName: { type: Type.STRING, description: 'Clear product name.' },
                    brand: { type: Type.STRING, description: 'Manufacturer brand if shown, else empty string.' },
                    modelNumber: { type: Type.STRING, description: 'Model/SKU/serial number if shown, else empty string.' },
                    purchasePrice: { type: Type.NUMBER, description: 'Numeric purchase price for this item, or 0 if not shown.' },
                    warrantyDurationValue: { type: Type.NUMBER, description: 'Numeric warranty length if explicitly printed, else 0.' },
                    warrantyDurationUnit: {
                      type: Type.STRING,
                      description: 'One of: days, months, years, none.',
                    },
                    warrantyStartDate: { type: Type.STRING, description: 'YYYY-MM-DD if explicitly stated, else empty string.' },
                    warrantyExpiryDate: { type: Type.STRING, description: 'YYYY-MM-DD if explicitly stated, else empty string.' },
                    confidenceNote: { type: Type.STRING, description: 'Brief note on any unclear field, or empty string.' },
                  },
                  required: ['productName', 'brand', 'modelNumber', 'purchasePrice', 'warrantyDurationValue', 'warrantyDurationUnit', 'warrantyStartDate', 'warrantyExpiryDate', 'confidenceNote'],
                },
              },
            },
            required: ['sellerName', 'purchaseDate', 'currency', 'invoiceNumber', 'items'],
          },
        },
      });

      const rawText = (response.text ?? '{}').trim();
      const parsed = JSON.parse(rawText);
      res.json(parsed);
    } catch (err) {
      console.error('Gemini extract-bill error:', err);
      const message = err instanceof Error ? err.message : 'Failed to analyze purchase bill.';
      res.status(502).json({ error: message });
    }
  });

  // Extract structured warranty card / guarantee certificate details using Gemini multimodal AI
  app.post('/api/extract-warranty', async (req, res) => {
    try {
      const { base64Data, mimeType } = req.body ?? {};
      if (typeof base64Data !== 'string' || !base64Data.trim()) {
        res.status(400).json({ error: 'Missing warranty document payload.' });
        return;
      }
      const normalizedMime = typeof mimeType === 'string' ? mimeType.toLowerCase().trim() : '';
      if (!ALLOWED_MIME_TYPES.has(normalizedMime)) {
        res.status(400).json({ error: 'Unsupported file format. Upload a JPG, PNG, WebP, or PDF warranty document.' });
        return;
      }

      const ai = getGeminiClient();
      const cleanBase64 = stripDataUrlPrefix(base64Data.trim());

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: {
          parts: [
            {
              inlineData: {
                mimeType: normalizedMime === 'image/jpg' ? 'image/jpeg' : normalizedMime,
                data: cleanBase64,
              },
            },
            {
              text: [
                'Extract structured details from this warranty card, guarantee card, extended warranty plan, or warranty certificate.',
                'STRICT RULES:',
                '1. Do NOT invent or guess missing values. Return "" for missing strings and 0 for missing numbers.',
                '2. Normalize any dates to YYYY-MM-DD.',
                '3. Summarize important coverage terms, claim conditions, or exclusions concisely in warrantyTerms.',
              ].join('\n'),
            },
          ],
        },
        config: {
          systemInstruction:
            'You are a precise warranty document parser. Extract only facts explicitly visible in the image or PDF.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              productName: { type: Type.STRING },
              brand: { type: Type.STRING },
              modelNumber: { type: Type.STRING },
              warrantyProvider: { type: Type.STRING, description: 'Manufacturer, insurer, or service provider.' },
              warrantyType: { type: Type.STRING, description: 'Manufacturer, Extended, Store, or Guarantee.' },
              warrantyDurationValue: { type: Type.NUMBER },
              warrantyDurationUnit: { type: Type.STRING, description: 'One of: days, months, years, none.' },
              warrantyStartDate: { type: Type.STRING, description: 'YYYY-MM-DD or empty string.' },
              warrantyExpiryDate: { type: Type.STRING, description: 'YYYY-MM-DD or empty string.' },
              warrantyTerms: { type: Type.STRING, description: 'Concise summary of key terms, exclusions, or helpline.' },
            },
            required: [
              'productName',
              'brand',
              'modelNumber',
              'warrantyProvider',
              'warrantyType',
              'warrantyDurationValue',
              'warrantyDurationUnit',
              'warrantyStartDate',
              'warrantyExpiryDate',
              'warrantyTerms',
            ],
          },
        },
      });

      const rawText = (response.text ?? '{}').trim();
      const parsed = JSON.parse(rawText);
      res.json(parsed);
    } catch (err) {
      console.error('Gemini extract-warranty error:', err);
      const message = err instanceof Error ? err.message : 'Failed to analyze warranty document.';
      res.status(502).json({ error: message });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`DueWise server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start DueWise server:', err);
  process.exit(1);
});
