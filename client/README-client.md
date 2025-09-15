# Client

A Next.js-based web client for the FHE Market that provides a user-friendly interface for submitting encrypted jobs and viewing results.

## Features

- **Mock FHE Operations**: Generate keys, encrypt prompts, decrypt results (using mock implementations)
- **Job Submission**: Upload encrypted jobs to the marketplace
- **Real-time Monitoring**: Track job progress and coprocessor commits
- **Result Retrieval**: Fetch and decrypt job results 
- **Activity Logging**: Detailed logs of all operations
- **Service Health**: Monitor relayer and service status

## Current Implementation (MVP Mock)

The client currently uses **mock implementations** for FHE components:

- ✅ Key generation UI and workflow
- ✅ Encryption/decryption user experience  
- ✅ Job submission and status tracking
- ✅ Integration with relayer API
- ⚠️ **MOCK**: FHE key generation (random values)
- ⚠️ **MOCK**: Encryption/decryption (base64 encoding)
- ⚠️ **MOCK**: Result processing

## Setup & Development

### Prerequisites

- Node.js 18+ 
- npm or yarn
- Running relayer service (see `../relayer/`)

### Installation

1. **Install dependencies:**
```bash
cd client
npm install
```

2. **Set environment variables:**
```bash
# Create .env.local file
echo "NEXT_PUBLIC_RELAYER_URL=http://localhost:3001" > .env.local
echo "NEXT_PUBLIC_BLOCKCHAIN_URL=http://localhost:8545" >> .env.local
```

3. **Start development server:**
```bash
npm run dev
```

4. **Open in browser:**
```
http://localhost:3000
```

### Production Build

```bash
npm run build
npm start
```

## Usage Flow

1. **Generate Keys**: Click "Generate Keys" to create FHE keypair (mock)
2. **Enter Prompt**: Type your question/prompt in the text area
3. **Submit Job**: Click "Encrypt & Submit Job" to:
   - Encrypt the prompt client-side
   - Upload ciphertext to relayer
   - Post job to smart contract (via relayer)
4. **Monitor Progress**: Watch real-time logs and job status updates
5. **View Results**: See decrypted results when coprocessors complete the job

## 🔧 Zama Integration TODOs

### Replace Mock Encryption with TFHE-rs WASM

Current mock implementation in `src/lib/encryptor.ts` needs to be replaced:

```typescript
// ZAMA-TODO: Replace with actual TFHE-rs WASM integration
import { TfheClientKey, TfhePublicKey, TfheCiphertext } from 'tfhe-wasm';

export function generateKeys(): KeyPair {
  const clientKey = TfheClientKey.generate();
  const publicKey = TfhePublicKey.from(clientKey);
  
  return {
    publicKey: publicKey.serialize(),
    privateKey: clientKey.serialize()
  };
}

export function encrypt(publicKey: string, plaintext: string): EncryptedData {
  const pk = TfhePublicKey.deserialize(publicKey);
  const encrypted = pk.encrypt_ascii(plaintext);
  
  return {
    ciphertext: encrypted.serialize(),
    publicKey: publicKey,
    nonce: encrypted.getNonce()
  };
}

export function decrypt(privateKey: string, encryptedData: EncryptedData): string {
  const clientKey = TfheClientKey.deserialize(privateKey);
  const ciphertext = TfheCiphertext.deserialize(encryptedData.ciphertext);
  
  return clientKey.decrypt_ascii(ciphertext);
}
```

### Integration Steps

1. **Add TFHE-rs WASM Package**:
   ```bash
   npm install tfhe-wasm
   ```

2. **WASM Loading**: Initialize WASM module on page load
   ```typescript
   import init, { TfheClientKey } from 'tfhe-wasm';
   
   useEffect(() => {
     init().then(() => {
       console.log('TFHE-rs WASM initialized');
     });
   }, []);
   ```

3. **Key Management**: Implement secure key storage (IndexedDB/localStorage)

4. **Performance**: Add loading states for WASM operations

5. **Error Handling**: Proper error handling for FHE operations

### References

- [TFHE-rs](https://github.com/zama-ai/tfhe-rs) - Core FHE library
- [TFHE-rs WASM](https://github.com/zama-ai/tfhe-rs/tree/main/tfhe-wasm) - WebAssembly bindings
- [Zama Documentation](https://docs.zama.ai/) - Integration guides

## Configuration

Environment variables (create `.env.local`):

```bash
# Relayer service URL
NEXT_PUBLIC_RELAYER_URL=http://localhost:3001

# Blockchain RPC URL  
NEXT_PUBLIC_BLOCKCHAIN_URL=http://localhost:8545

# Optional: Enable debug logging
NEXT_PUBLIC_DEBUG=true
```

## API Integration

The client integrates with the relayer service via `src/lib/relayer.ts`:

### Key Functions

- `uploadCiphertext()` - Upload encrypted job payload
- `postJob()` - Submit job to marketplace
- `getJobStatus()` - Check job progress and commits
- `fetchResult()` - Download encrypted results
- `pollJobCompletion()` - Wait for job completion with timeout

## User Interface

### Main Sections

1. **Key Management**
   - Generate FHE keypair
   - Display key information (truncated)
   - Key validation and storage

2. **Job Submission**
   - Prompt input text area
   - Encryption and upload workflow
   - Real-time progress feedback

3. **Job Monitoring**
   - Job status display (pending/fulfilled/error)
   - Commit count vs required minimum
   - Result display when available

4. **Activity Logs**
   - Detailed operation logs with timestamps
   - Success/error indicators
   - Log clearing functionality

5. **Service Status**
   - Relayer health indicator
   - Connection status monitoring
   - Refresh capability

## Styling

- **CSS-in-JS**: Uses Next.js styled-jsx for component styling
- **Responsive**: Mobile-friendly responsive design
- **Theme**: Dark gradient theme with glassmorphism effect
- **Accessibility**: Proper contrast ratios and focus indicators

## Development

### File Structure

```
client/
├── pages/
│   └── index.tsx           # Main application page
├── src/lib/
│   ├── encryptor.ts        # FHE operations (mock)
│   └── relayer.ts          # Relayer API client
├── package.json
├── next.config.js
├── tsconfig.json
└── README-client.md
```

### Scripts

```bash
npm run dev          # Start development server
npm run build        # Build for production
npm run start        # Start production server
npm run lint         # Run ESLint
npm run type-check   # Run TypeScript type checking
```

### Testing

```bash
# Unit tests (when implemented)
npm test

# E2E tests (when implemented)  
npm run test:e2e

# Manual testing checklist:
# 1. Generate keys successfully
# 2. Encrypt and submit job
# 3. Monitor job progress
# 4. Decrypt and display results
# 5. Handle error cases gracefully
```

## Deployment

### Docker (Optional)

```dockerfile
FROM node:18-alpine
WORKDIR /app
COPY package*.json ./
RUN npm ci --only=production
COPY . .
RUN npm run build
EXPOSE 3000
CMD ["npm", "start"]
```

### Production Considerations

1. **Environment Variables**: Set production URLs for relayer and blockchain
2. **Performance**: Enable Next.js optimizations and CDN
3. **Security**: Implement CSP headers and secure key storage
4. **Monitoring**: Add error tracking and analytics
5. **HTTPS**: Use HTTPS for production deployment

## Troubleshooting

**Common Issues:**

1. **WASM Loading Errors**: Ensure proper WASM initialization
2. **Connection Failures**: Check relayer service availability
3. **Key Generation Issues**: Verify TFHE-rs WASM compatibility
4. **Upload Failures**: Check file size limits and network connectivity

**Debug Mode:**
Set `NEXT_PUBLIC_DEBUG=true` for verbose logging:

```bash
# Enable debug logging
echo "NEXT_PUBLIC_DEBUG=true" >> .env.local
```

**Browser Console:**
Check browser console for client-side errors and FHE operation logs.

## Future Enhancements

- **Key Management**: Implement secure key derivation and storage
- **Batch Operations**: Support multiple job submissions
- **Result History**: Store and display previous job results
- **Advanced UI**: Add charts for job statistics and performance
- **Mobile App**: React Native version for mobile devices
- **PWA**: Progressive Web App capabilities for offline support

The client provides a complete user experience for the FHE marketplace and is ready for integration with real Zama FHE libraries.