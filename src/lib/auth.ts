import type { AIProvider, PaperDoc } from '../types';
import { SEALED_VAULT } from '../data/sealedVault';

export interface UnlockedVault {
  email: string;
  apiKey: string;
  provider: AIProvider;
  model: string;
  discipline: string;
  initialDoc: PaperDoc;
}

const SESSION_KEY = 'folio_auth_session_v1';

function b64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const arr = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    arr[i] = bin.charCodeAt(i);
  }
  return arr;
}

export async function authenticateAndUnlock(
  email: string,
  password: string
): Promise<UnlockedVault> {
  const normalizedEmail = email.trim().toLowerCase();
  if (!normalizedEmail || !password) {
    throw new Error('Enter both your email address and password.');
  }

  const encoder = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    encoder.encode(`${normalizedEmail}::${password}`),
    'PBKDF2',
    false,
    ['deriveKey']
  );

  const aesKey = await crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: b64ToBytes(SEALED_VAULT.saltB64) as BufferSource,
      iterations: SEALED_VAULT.iterations,
      hash: 'SHA-256',
    },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    false,
    ['decrypt']
  );

  try {
    const decryptedBuf = await crypto.subtle.decrypt(
      {
        name: 'AES-GCM',
        iv: b64ToBytes(SEALED_VAULT.ivB64) as BufferSource,
      },
      aesKey,
      b64ToBytes(SEALED_VAULT.dataB64) as BufferSource
    );

    const jsonStr = new TextDecoder().decode(decryptedBuf);
    const parsed = JSON.parse(jsonStr);
    return {
      email: normalizedEmail,
      apiKey: parsed.apiKey || '',
      provider: parsed.provider || 'gemini',
      model: parsed.model || 'gemini-3.5-flash-lite',
      discipline: parsed.discipline || 'Engineering & Physics',
      initialDoc: parsed.initialDoc,
    };
  } catch {
    throw new Error('Incorrect email or password. Please check your credentials and try again.');
  }
}

export function loadSavedSession(): { email: string } | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed.email === 'string' && parsed.email.length > 0) {
      return { email: parsed.email };
    }
  } catch {
    // ignore
  }
  return null;
}

export function saveSession(email: string) {
  try {
    localStorage.setItem(
      SESSION_KEY,
      JSON.stringify({ email: email.trim().toLowerCase(), signedInAt: Date.now() })
    );
  } catch {
    // ignore
  }
}

export function clearSession() {
  try {
    localStorage.removeItem(SESSION_KEY);
  } catch {
    // ignore
  }
}
