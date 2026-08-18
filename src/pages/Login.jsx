import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ethers } from 'ethers';
import { ShieldCheck, Loader2, AlertTriangle } from 'lucide-react';
import { fetchNonce, verifySignature } from '../utils/api';

export default function Login() {
  const [status, setStatus] = useState('idle'); // 'idle' | 'loading' | 'error'
  const [errorMessage, setErrorMessage] = useState('');
  const navigate = useNavigate();

  const handleLogin = async () => {
    try {
      setStatus('loading');
      setErrorMessage('');

      if (!window.ethereum) {
        throw new Error('MetaMask is not installed. Please install it to access the admin panel.');
      }

      // Connect to MetaMask
      const provider = new ethers.BrowserProvider(window.ethereum);
      const accounts = await provider.send('eth_requestAccounts', []);
      const walletAddress = accounts[0];

      // Step 1: Request cryptographic challenge (nonce) from backend
      const nonceResponse = await fetchNonce(walletAddress);
      if (!nonceResponse.success) {
        throw new Error(nonceResponse.error || 'Failed to fetch authentication challenge. Unauthorized address.');
      }

      // Step 2: Prompt admin to sign the challenge
      const signer = await provider.getSigner();
      const signature = await signer.signMessage(nonceResponse.nonce);

      // Step 3: Send signature back for verification
      const verifyResponse = await verifySignature(walletAddress, signature);
      if (!verifyResponse.success) {
        throw new Error(verifyResponse.error || 'Signature verification failed.');
      }

      // Authentication successful, redirect to dashboard
      navigate('/dashboard');

    } catch (error) {
      console.error(error);
      setStatus('error');
      
      // Handle explicit user rejection in MetaMask
      if (error.code === 'ACTION_REJECTED' || error.info?.error?.code === 4001) {
        setErrorMessage('Signature request was rejected by the user.');
      } else {
        setErrorMessage(error.message || 'An unexpected error occurred during authentication.');
      }
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-[#0D121D] border border-white/10 rounded-3xl p-8 shadow-2xl relative overflow-hidden">
        
        {/* Background glow effect */}
        <div className="absolute top-0 left-1/2 -translate-x-1/2 w-32 h-32 bg-[#10B981]/20 blur-[60px] rounded-full pointer-events-none" />

        <div className="flex flex-col items-center text-center relative z-10">
          <div className="w-16 h-16 bg-gradient-to-br from-[#10B981] to-[#047857] rounded-2xl flex items-center justify-center shadow-lg mb-6">
            <ShieldCheck className="text-black w-8 h-8" />
          </div>
          
          <h1 className="text-2xl font-black text-white mb-2">Admin Portal</h1>
          <p className="text-slate-400 text-sm mb-8">
            Cryptographic signature required for access. Ensure your authorized Web3 wallet is active.
          </p>

          {status === 'error' && (
            <div className="w-full mb-6 p-4 bg-red-500/10 border border-red-500/20 rounded-xl flex items-start gap-3 text-left">
              <AlertTriangle className="w-5 h-5 text-red-500 shrink-0 mt-0.5" />
              <span className="text-red-400 text-sm leading-relaxed">{errorMessage}</span>
            </div>
          )}

          <button
            onClick={handleLogin}
            disabled={status === 'loading'}
            className="w-full bg-[#10B981] hover:bg-[#059669] text-black font-extrabold py-4 rounded-xl text-lg transition-all disabled:opacity-50 flex items-center justify-center gap-3"
          >
            {status === 'loading' ? (
              <>
                <Loader2 className="w-5 h-5 animate-spin" />
                Verifying Signature...
              </>
            ) : (
              'Connect Admin Wallet'
            )}
          </button>
        </div>

      </div>
    </div>
  );
}