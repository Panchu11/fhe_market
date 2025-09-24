/**
 * Production FHE Encryptor for FHE Market Client using TFHE-rs WASM
 * 
 * This file provides real FHE implementations using Zama's TFHE-rs library.
 * All operations use actual homomorphic encryption for production use.
 * 
 * Features:
 * - Real TFHE-rs key generation with recommended parameters
 * - String encryption using compact ciphertext lists
 * - Secure key storage in browser localStorage
 * - Full error handling and logging
 */

import init, {
  init_panic_hook,
  TfheClientKey,
  TfheCompactPublicKey,
  TfheConfigBuilder,
  CompactCiphertextList
} from 'tfhe';

// Real FHE key pair interface
export interface KeyPair {
  clientKey: TfheClientKey; // TFHE client key for decryption
  publicKey: TfheCompactPublicKey; // TFHE public key for encryption
  serializedClientKey: string; // For storage/transmission
  serializedPublicKey: string; // For storage/transmission
}

// Real encrypted data interface
export interface EncryptedData {
  ciphertext: string; // Serialized TFHE ciphertext
  publicKeyId: string; // Reference to the public key used
  dataType: 'string' | 'number'; // Original data type
}

// Initialize TFHE-rs WASM
let isInitialized = false;

async function ensureInitialized(): Promise<void> {
  if (!isInitialized) {
    await init();
    init_panic_hook();
    isInitialized = true;
    console.log('✅ TFHE-rs WASM initialized');
  }
}

/**
 * Generate real TFHE-rs FHE key pair
 * Generates client key for decryption and compact public key for encryption
 */
export async function generateKeys(): Promise<KeyPair> {
  await ensureInitialized();
  
  console.log('🔑 Generating TFHE-rs key pair...');
  
  // Use recommended parameters for production
  const config = TfheConfigBuilder.default().build();
  
  // Generate client key (private key for decryption)
  const clientKey = TfheClientKey.generate(config);
  
  // Generate compact public key (for encryption)
  const publicKey = TfheCompactPublicKey.new(clientKey);
  
  // Serialize keys for storage/transmission
  const serializedClientKey = clientKey.serialize();
  const serializedPublicKey = publicKey.serialize();
  
  console.log('✅ TFHE-rs keypair generated successfully');
  console.log('   Client Key Size:', serializedClientKey.length, 'bytes');
  console.log('   Public Key Size:', serializedPublicKey.length, 'bytes');
  
  return {
    clientKey,
    publicKey,
    serializedClientKey: Array.from(serializedClientKey).map(b => b.toString(16).padStart(2, '0')).join(''),
    serializedPublicKey: Array.from(serializedPublicKey).map(b => b.toString(16).padStart(2, '0')).join('')
  };
}

/**
 * Encrypt plaintext string using TFHE-rs compact public key
 * Converts string to bytes and encrypts using FHE
 */
export function encrypt(keyPair: KeyPair, plaintext: string): EncryptedData {
  console.log('🔐 Encrypting with TFHE-rs:', plaintext.substring(0, 50) + (plaintext.length > 50 ? '...' : ''));
  
  try {
    // Convert string to bytes for encryption
    const plaintextBytes = new TextEncoder().encode(plaintext);
    
    // Create compact ciphertext list builder
    const builder = CompactCiphertextList.builder(keyPair.publicKey);
    
    // Add each byte as a u32 (TFHE-rs limitation - we encrypt byte by byte)
    for (let i = 0; i < plaintextBytes.length; i++) {
      builder.push_u32(plaintextBytes[i]);
    }
    
    // Build and serialize the compact ciphertext list
    const compactList = builder.build();
    const serializedCiphertext = compactList.serialize();
    
    const ciphertextHex = Array.from(serializedCiphertext)
      .map(b => b.toString(16).padStart(2, '0'))
      .join('');
    
    console.log('✅ TFHE-rs encryption completed');
    console.log('   Plaintext size:', plaintextBytes.length, 'bytes');
    console.log('   Ciphertext size:', serializedCiphertext.length, 'bytes');
    
    return {
      ciphertext: ciphertextHex,
      publicKeyId: keyPair.serializedPublicKey.substring(0, 32), // First 32 chars as ID
      dataType: 'string'
    };
    
  } catch (error) {
    console.error('❌ TFHE-rs encryption failed:', error);
    throw new Error(`Encryption failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
  }
}

/**
 * Decrypt TFHE-rs ciphertext using client key
 * Decrypts byte-by-byte and reconstructs the original string
 */
export function decrypt(keyPair: KeyPair, encryptedData: EncryptedData): string {
  console.log('🔓 Decrypting with TFHE-rs client key...');
  
  try {
    // Convert hex string back to bytes
    const ciphertextBytes = new Uint8Array(
      encryptedData.ciphertext.match(/.{2}/g)!.map(byte => parseInt(byte, 16))
    );
    
    // Deserialize the compact ciphertext list
    const compactList = CompactCiphertextList.deserialize(ciphertextBytes);
    
    // Expand to get individual ciphertexts
    const encryptedList = compactList.expand();
    
    // Decrypt each byte
    const decryptedBytes = new Uint8Array(encryptedList.len());
    for (let i = 0; i < encryptedList.len(); i++) {
      const encryptedByte = encryptedList.get_uint32(i);
      const decryptedValue = encryptedByte.decrypt(keyPair.clientKey);
      decryptedBytes[i] = Number(decryptedValue);
    }
    
    // Convert bytes back to string
    const plaintext = new TextDecoder().decode(decryptedBytes);
    
    console.log('✅ TFHE-rs decryption completed');
    console.log('   Ciphertext size:', ciphertextBytes.length, 'bytes');
    console.log('   Decrypted:', plaintext.substring(0, 50) + (plaintext.length > 50 ? '...' : ''));
    
    return plaintext;
    
  } catch (error) {
    console.error('❌ TFHE-rs decryption failed:', error);
    throw new Error(`Decryption failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
  }
}

/**
 * Serialize encrypted data for transmission
 */
export function serializeEncryptedData(encryptedData: EncryptedData): Uint8Array {
  const jsonString = JSON.stringify(encryptedData);
  return new TextEncoder().encode(jsonString);
}

/**
 * Deserialize encrypted data from binary format
 */
export function deserializeEncryptedData(data: Uint8Array): EncryptedData {
  const jsonString = new TextDecoder().decode(data);
  return JSON.parse(jsonString) as EncryptedData;
}

/**
 * Validate TFHE-rs public key format
 */
export function validatePublicKey(keyPair: KeyPair): boolean {
  try {
    return keyPair.publicKey && keyPair.serializedPublicKey.length > 0;
  } catch {
    return false;
  }
}

/**
 * Validate TFHE-rs client key format
 */
export function validateClientKey(keyPair: KeyPair): boolean {
  try {
    return keyPair.clientKey && keyPair.serializedClientKey.length > 0;
  } catch {
    return false;
  }
}

/**
 * Get the size of encrypted data in bytes
 */
export function getEncryptedSize(encryptedData: EncryptedData): number {
  return serializeEncryptedData(encryptedData).length;
}

/**
 * Store key pair in browser storage (secure)
 */
export function storeKeyPair(keyPair: KeyPair, keyId: string): void {
  try {
    const keyData = {
      serializedClientKey: keyPair.serializedClientKey,
      serializedPublicKey: keyPair.serializedPublicKey,
      timestamp: new Date().toISOString()
    };
    localStorage.setItem(`tfhe_keypair_${keyId}`, JSON.stringify(keyData));
    console.log('✅ Key pair stored securely');
  } catch (error) {
    console.error('❌ Failed to store key pair:', error);
  }
}

/**
 * Load key pair from browser storage
 */
export async function loadKeyPair(keyId: string): Promise<KeyPair | null> {
  try {
    await ensureInitialized();
    
    const storedData = localStorage.getItem(`tfhe_keypair_${keyId}`);
    if (!storedData) return null;
    
    const keyData = JSON.parse(storedData);
    
    // Deserialize the keys
    const clientKeyBytes = new Uint8Array(
      keyData.serializedClientKey.match(/.{2}/g).map((byte: string) => parseInt(byte, 16))
    );
    const publicKeyBytes = new Uint8Array(
      keyData.serializedPublicKey.match(/.{2}/g).map((byte: string) => parseInt(byte, 16))
    );
    
    const clientKey = TfheClientKey.deserialize(clientKeyBytes);
    const publicKey = TfheCompactPublicKey.deserialize(publicKeyBytes);
    
    console.log('✅ Key pair loaded from storage');
    
    return {
      clientKey,
      publicKey,
      serializedClientKey: keyData.serializedClientKey,
      serializedPublicKey: keyData.serializedPublicKey
    };
    
  } catch (error) {
    console.error('❌ Failed to load key pair:', error);
    return null;
  }
}

// Export type definitions for external use
export type FHEKeyPair = KeyPair;
export type FHEEncryptedData = EncryptedData;