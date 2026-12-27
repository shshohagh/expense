import { getAuthToken } from './authToken';

export interface ReceiptItem {
  name: string;
  price: number;
}

export interface ParsedReceiptData {
  merchant: string;
  date: string;
  totalAmount: number;
  currency?: string;
  description: string;
  suggestedCategory?: string;
  confidence?: 'HIGH' | 'MEDIUM' | 'LOW';
  items?: ReceiptItem[];
  taxAmount?: number | null;
}

export interface ParseReceiptResponse {
  success: boolean;
  data?: ParsedReceiptData;
  aiPowered?: boolean;
  error?: string;
}

/**
 * Sends a base64 encoded receipt image to the backend Gemini parsing endpoint.
 */
export async function parseReceiptImage(
  imageBase64: string,
  categories: Array<{ id: string | number; name: string }> = [],
  mimeType: string = 'image/jpeg'
): Promise<ParseReceiptResponse> {
  try {
    const token = getAuthToken() || '';
    const res = await fetch('/api/ai/parse-receipt', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { 'Authorization': `Bearer ${token}` } : {})
      },
      body: JSON.stringify({
        imageBase64,
        mimeType,
        categories
      })
    });

    const result = await res.json();

    if (!res.ok) {
      return {
        success: false,
        error: result.error || `Server responded with status ${res.status}`
      };
    }

    return {
      success: true,
      data: result.data,
      aiPowered: !!result.aiPowered
    };
  } catch (error: any) {
    console.error('Error calling /api/ai/parse-receipt:', error);
    return {
      success: false,
      error: error.message || 'Network error occurred while analyzing receipt.'
    };
  }
}
