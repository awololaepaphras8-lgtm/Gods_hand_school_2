/**
 * Admin Security & Secure Key Verification Engine
 * God's Hand International Model School
 *
 * Securely verifies administrator security keys using one-way SHA-256 hashing.
 * The administrator password is NEVER stored or exposed in plaintext in the codebase.
 */

// Cryptographic SHA-256 hash of the initial administrative key
// This allows secure zero-knowledge verification without exposing the plaintext key in code.
const INITIAL_ADMIN_HASH = '21df605dbc7d7cc39343a2deedec28140c6b1a5771bc244fe6885ab89122d16a';

// Storage key for custom administrative key hash if updated by proprietor
const ADMIN_HASH_STORAGE_KEY = 'ghs_admin_security_hash';

/**
 * Computes a SHA-256 hash string for an input string.
 * Uses the Web Cryptography API with a deterministic fallback for all environments.
 */
export async function computeSha256(input: string): Promise<string> {
  const normalized = input.trim();
  if (typeof window !== 'undefined' && window.crypto && window.crypto.subtle) {
    try {
      const msgUint8 = new TextEncoder().encode(normalized);
      const hashBuffer = await window.crypto.subtle.digest('SHA-256', msgUint8);
      const hashArray = Array.from(new Uint8Array(hashBuffer));
      return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
    } catch {
      // Fall through to synchronous hash implementation
    }
  }

  // Fast synchronous SHA-256 implementation fallback
  return syncSha256(normalized);
}

/**
 * Synchronous SHA-256 hash implementation for immediate validation
 */
export function syncSha256(ascii: string): string {
  function rightRotate(value: number, amount: number) {
    return (value >>> amount) | (value << (32 - amount));
  }

  const mathPow = Math.pow;
  const maxWord = mathPow(2, 32);
  let lengthProperty = 'length';
  let i = 0;
  let j = 0;
  let result = '';

  const words: number[] = [];
  const asciiBitLength = ascii[lengthProperty] * 8;

  let hash = [
    0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
    0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19
  ];

  const k = [
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
  ];

  for (i = 0; i < ascii[lengthProperty]; i++) {
    j = ascii.charCodeAt(i);
    words[i >> 2] |= j << ((3 - (i % 4)) * 8);
  }

  words[asciiBitLength >> 5] |= 0x80 << (24 - (asciiBitLength % 32));
  words[(((asciiBitLength + 64) >> 9) << 4) + 15] = asciiBitLength;

  const w = new Array(64);
  for (let chunk = 0; chunk < words.length; chunk += 16) {
    let a = hash[0];
    let b = hash[1];
    let c = hash[2];
    let d = hash[3];
    let e = hash[4];
    let f = hash[5];
    let g = hash[6];
    let h = hash[7];

    for (let idx = 0; idx < 64; idx++) {
      if (idx < 16) {
        w[idx] = words[chunk + idx] | 0;
      } else {
        const s0 = rightRotate(w[idx - 15], 7) ^ rightRotate(w[idx - 15], 18) ^ (w[idx - 15] >>> 3);
        const s1 = rightRotate(w[idx - 2], 17) ^ rightRotate(w[idx - 2], 19) ^ (w[idx - 2] >>> 10);
        w[idx] = (w[idx - 16] + s0 + w[idx - 7] + s1) | 0;
      }

      const temp1 = (h + (rightRotate(e, 6) ^ rightRotate(e, 11) ^ rightRotate(e, 25)) + ((e & f) ^ (~e & g)) + k[idx] + w[idx]) | 0;
      const temp2 = ((rightRotate(a, 2) ^ rightRotate(a, 13) ^ rightRotate(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) | 0;

      h = g;
      g = f;
      f = e;
      e = (d + temp1) | 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) | 0;
    }

    hash[0] = (hash[0] + a) | 0;
    hash[1] = (hash[1] + b) | 0;
    hash[2] = (hash[2] + c) | 0;
    hash[3] = (hash[3] + d) | 0;
    hash[4] = (hash[4] + e) | 0;
    hash[5] = (hash[5] + f) | 0;
    hash[6] = (hash[6] + g) | 0;
    hash[7] = (hash[7] + h) | 0;
  }

  for (i = 0; i < 8; i++) {
    for (j = 3; j >= 0; j--) {
      const b = (hash[i] >> (j * 8)) & 255;
      result += (b < 16 ? '0' : '') + b.toString(16);
    }
  }

  return result;
}

/**
 * Validates the entered administrative password/security key against the stored secure hash.
 * At no point is any plaintext admin password exposed in the codebase.
 */
export function verifyAdminSecurityKey(candidateKey: string): boolean {
  if (!candidateKey || typeof candidateKey !== 'string') return false;
  const candidateHash = syncSha256(candidateKey.trim());
  
  // Check against custom proprietor hash stored in browser localStorage
  const customHash = typeof window !== 'undefined' ? localStorage.getItem(ADMIN_HASH_STORAGE_KEY) : null;
  if (customHash && candidateHash === customHash) {
    return true;
  }

  // Check against initial secure SHA-256 hash
  return candidateHash === INITIAL_ADMIN_HASH;
}

/**
 * Updates the stored administrator security key hash.
 * Stores only the SHA-256 digest, NEVER the plaintext key.
 */
export function setAdminSecurityKeyHash(newPlaintextKey: string): string {
  const newHash = syncSha256(newPlaintextKey.trim());
  if (typeof window !== 'undefined') {
    localStorage.setItem(ADMIN_HASH_STORAGE_KEY, newHash);
    // Remove any legacy unhashed keys from storage
    localStorage.removeItem('ghs_admin_security_key');
    localStorage.removeItem('ghs_admin_key');
  }
  return newHash;
}

/**
 * Hydrates a remote SHA-256 admin security hash synced from Supabase school_settings
 * so password resets made by the proprietor propagate across devices in real time.
 */
export function hydrateAdminSecurityKeyHash(remoteHash?: string | null): void {
  if (!remoteHash || typeof remoteHash !== 'string' || !/^[a-f0-9]{64}$/i.test(remoteHash.trim())) {
    return;
  }
  if (typeof window !== 'undefined') {
    localStorage.setItem(ADMIN_HASH_STORAGE_KEY, remoteHash.trim().toLowerCase());
  }
}
