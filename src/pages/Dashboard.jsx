import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { io } from 'socket.io-client';
import { ethers } from 'ethers';
import { LogOut, Plus, Clock, CheckCircle2, Copy, ShieldCheck, Activity, AlertTriangle, XCircle, Send, Share2, ExternalLink, Trash2, RefreshCw, ArrowDownLeft } from 'lucide-react';
import { getInvoices, createInvoice, logoutAdmin, getPayoutRequests, updatePayoutStatus, deleteInvoice, getDirectPayments } from '../utils/api';

// --- NEW: Universal Wallet Adapter Imports ---
import { useAppKit, useAppKitProvider } from '@reown/appkit/react';
import { useWallet } from '@tronweb3/tronwallet-adapter-react-hooks';
import { WalletActionButton } from '@tronweb3/tronwallet-adapter-react-ui';

// USDT & TRON Configuration Dictionaries
const USDT_CONFIG = {
  decimals: 6,
  addresses: {
    1: '0xdac17f958d2ee523a2206206994597c13d831ec7',
    137: '0xc2132d05d31c914a87c6611c10748aeb04b58e8f',
    11155111: '0x86CBA10A5fA10b9791399156eb3840bc9dEf101F',
  },
  abi: ["function transfer(address to, uint256 amount) returns (bool)"]
};

// TRC-20 USDT Mainnet Address
const TRON_USDT_ADDRESS = 'TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t';

export default function Dashboard() {
  // --- Universal Wallet Hooks ---
  const { open: openAppKit } = useAppKit();
  const { walletProvider } = useAppKitProvider('eip155'); // Secures the active EVM provider
  const { connected: isTronConnected } = useWallet(); // Checks if a Tron wallet is active

  const [activeTab, setActiveTab] = useState('invoices'); 
  const [invoices, setInvoices] = useState([]);
  const [payouts, setPayouts] = useState([]);
  const [directPayments, setDirectPayments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [processingId, setProcessingId] = useState(null);
  const [toasts, setToasts] = useState([]);
  
  const [formData, setFormData] = useState({
    clientAddress: '',
    requestedAmountWei: '',
    currency: 'ETH',
    networkChainId: 1,
    description: '',
  });
  
  const navigate = useNavigate();
  const frontendUrl = import.meta.env.VITE_FRONTEND_URL || 'https://crytpo-digitaldost-f.vercel.app';

  const fetchInitialData = useCallback(async () => {
    try {
      const [invRes, payRes, directRes] = await Promise.all([
        getInvoices(),
        getPayoutRequests(),
        getDirectPayments()
      ]);

      if (invRes.success) setInvoices(invRes.invoices);
      if (payRes.success) setPayouts(payRes.requests);
      if (directRes.success) setDirectPayments(directRes.payments);
    } catch (error) {
      console.error('Failed to fetch data:', error);
      navigate('/login');
    }
  }, [navigate]);

  useEffect(() => {
    const load = async () => {
      await fetchInitialData();
      setLoading(false);
    };
    load();

    const socketUrl = import.meta.env.VITE_API_URL || '/';
    const socket = io(socketUrl, { withCredentials: true });

    socket.on('connect', () => console.log('Secure WebSocket connected'));
    
    socket.on('invoice_created', (newInvoice) => {
      setInvoices((prev) => [newInvoice, ...prev]);
      showToast(`Invoice ${newInvoice.invoiceNumber} created.`, 'success');
    });

    socket.on('payment_verified', (data) => {
      setInvoices((prev) => prev.map((inv) => inv._id === data.invoice._id ? data.invoice : inv));
      showToast(`Payment verified for ${data.invoice.invoiceNumber}.`, 'success');
    });

    socket.on('payout_requested', (newRequest) => {
      setPayouts((prev) => [newRequest, ...prev]);
      showToast('New payout request received!', 'info');
    });

    socket.on('direct_payment_received', (payment) => {
      setDirectPayments((prev) => [payment, ...prev]);
      showToast('New direct deposit received!', 'success');
    });

    return () => socket.disconnect();
  }, [fetchInitialData, navigate]);

  const showToast = (message, type = 'info') => {
    const id = Date.now();
    setToasts((prev) => [...prev, { id, message, type }]);
    setTimeout(() => setToasts((prev) => prev.filter((t) => t.id !== id)), 5000);
  };

  const handleLogout = async () => {
    await logoutAdmin();
    navigate('/login');
  };

  const copyToClipboard = (text, label = 'Copied!') => {
    navigator.clipboard.writeText(text);
    showToast(label, 'success');
  };

  const handleRefresh = async () => {
    setIsRefreshing(true);
    await fetchInitialData();
    setIsRefreshing(false);
    showToast('Dashboard synced with blockchain.', 'success');
  };

  const getExplorerUrl = (chainId, txHash) => {
    if (!txHash) return '#';
    if (chainId === 'TRON') return `https://tronscan.org/#/transaction/${txHash}`;
    switch (Number(chainId)) {
      case 1: return `https://etherscan.io/tx/${txHash}`;
      case 137: return `https://polygonscan.com/tx/${txHash}`;
      case 11155111: return `https://sepolia.etherscan.io/tx/${txHash}`;
      default: return '#';
    }
  };

  const handleShare = async (inv) => {
    const paymentLink = `${frontendUrl}/pay/${inv._id}`;
    if (navigator.share) {
      try {
        await navigator.share({
          title: `Invoice ${inv.invoiceNumber}`,
          text: `Invoice for ${inv.description}. Amount due: ${formatDisplayAmount(inv.requestedAmountWei, inv.currency)} ${inv.currency}.`,
          url: paymentLink,
        });
      } catch (error) {
        if (error.name !== 'AbortError') showToast('Failed to share.', 'error');
      }
    } else {
      copyToClipboard(paymentLink, 'Payment Link Copied!');
    }
  };

  const handleCreateInvoice = async (e) => {
    e.preventDefault();
    setIsSubmitting(true);
    try {
      const response = await createInvoice(formData);
      if (response.success) {
        setFormData({ clientAddress: '', requestedAmountWei: '', currency: 'ETH', networkChainId: 1, description: '' });
      } else {
        showToast(response.error, 'error');
      }
    } catch (error) {
      showToast('Server error.', 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteInvoice = async (id) => {
    if (!window.confirm('Are you sure you want to permanently delete this invoice?')) return;
    try {
      setProcessingId(id);
      const response = await deleteInvoice(id);
      if (response.success) {
        setInvoices((prev) => prev.filter((inv) => inv._id !== id));
        showToast('Invoice deleted successfully.', 'success');
      } else {
        showToast(response.error, 'error');
      }
    } catch (error) {
      showToast('Failed to delete invoice.', 'error');
    } finally {
      setProcessingId(null);
    }
  };

  const handleRejectPayout = async (id) => {
    try {
      setProcessingId(id);
      const res = await updatePayoutStatus(id, 'rejected');
      if (res.success) {
        setPayouts((prev) => prev.map((p) => p._id === id ? res.request : p));
        showToast('Request rejected.', 'success');
      }
    } finally {
      setProcessingId(null);
    }
  };

  // --- UPGRADED: Universal Wallet Adapter Settlement ---
  const handleSettlePayout = async (request) => {
    try {
      setProcessingId(request._id);
      const isTronNetwork = request.networkChainId === 'TRON';
      let txHash = '';

      // ----------------------------------------
      // LANE A: TRON EXECUTION
      // ----------------------------------------
      if (isTronNetwork) {
        if (!isTronConnected || !window.tronWeb || !window.tronWeb.defaultAddress.base58) {
          throw new Error('Please connect your Tron wallet using the button in the top right to settle Tron requests.');
        }

        const tronAmountStr = request.requestedAmountWei; 

        if (request.currency.toUpperCase() === 'USDT') {
          const trc20Contract = await window.tronWeb.contract().at(TRON_USDT_ADDRESS);
          txHash = await trc20Contract.transfer(request.requesterAddress, tronAmountStr).send({
            feeLimit: 1500000000
          });
        } else {
          const tx = await window.tronWeb.trx.sendTransaction(request.requesterAddress, tronAmountStr);
          if (!tx.result) throw new Error("Tron transaction failed to broadcast.");
          txHash = tx.txid || tx.transaction.txID;
        }
        
        showToast('Tron transaction submitted. Awaiting confirmation...', 'info');
        await new Promise(resolve => setTimeout(resolve, 3000));

      } 
      // ----------------------------------------
      // LANE B: EVM EXECUTION
      // ----------------------------------------
      else {
        if (!walletProvider) throw new Error('Please connect your EVM wallet using the button in the top right.');
        
        const provider = new ethers.BrowserProvider(walletProvider);
        
        const network = await provider.getNetwork();
        if (Number(network.chainId) !== request.networkChainId) {
          try {
            await walletProvider.request({
              method: 'wallet_switchEthereumChain',
              params: [{ chainId: ethers.toQuantity(request.networkChainId) }],
            });
          } catch (switchError) {
            throw new Error(`Please switch your wallet to Chain ID ${request.networkChainId}`);
          }
        }

        const updatedProvider = new ethers.BrowserProvider(walletProvider);
        const signer = await updatedProvider.getSigner();
        
        let txResponse;

        if (request.currency.toUpperCase() === 'USDT') {
          const usdtAddress = USDT_CONFIG.addresses[request.networkChainId];
          if (!usdtAddress) throw new Error(`USDT not configured for network ${request.networkChainId}`);
          
          const usdtContract = new ethers.Contract(usdtAddress, USDT_CONFIG.abi, signer);
          txResponse = await usdtContract.transfer(request.requesterAddress, request.requestedAmountWei);
        } else {
          txResponse = await signer.sendTransaction({
            to: request.requesterAddress,
            value: request.requestedAmountWei
          });
        }

        showToast('EVM transaction submitted. Awaiting confirmation...', 'info');
        await txResponse.wait(1);
        txHash = txResponse.hash;
      }

      // --- COMMON: Update Database ---
      const res = await updatePayoutStatus(request._id, 'paid', txHash);
      if (res.success) {
        setPayouts((prev) => prev.map((p) => p._id === request._id ? res.request : p));
        showToast('Settlement successful!', 'success');
      }

    } catch (error) {
      if (error.code === 'ACTION_REJECTED' || (error.message && error.message.includes('declined'))) {
        showToast('Transaction rejected by admin in wallet extension.', 'error');
      } else {
        showToast(error.message || 'Settlement failed.', 'error');
      }
    } finally {
      setProcessingId(null);
    }
  };

  const formatDisplayAmount = (amountWei, currency = 'ETH') => {
    if (!amountWei) return '0.00';
    const str = amountWei.toString();
    
    if (str.includes('.')) return str;
    
    if (currency.toUpperCase() === 'USDT' || currency.toUpperCase() === 'TRX') {
      if (str.length >= 6) {
        return ethers.formatUnits(str, 6);
      }
      return str; 
    } else {
      if (str.length < 12) return str;
      return ethers.formatEther(str);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#06080C]">
        <Activity className="w-8 h-8 text-[#10B981] animate-spin" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#06080C] text-slate-300 font-sans pb-20">
      <nav className="border-b border-white/5 bg-[#0D121D] sticky top-0 z-40">
        <div className="max-w-7xl mx-auto px-4 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <ShieldCheck className="w-6 h-6 text-[#10B981]" />
            <span className="font-bold text-white tracking-wide">TRUST Admin</span>
          </div>
          
          {/* NEW: Universal Connect Buttons In Navbar */}
          <div className="flex items-center gap-4">
            <button 
              onClick={() => openAppKit()} 
              className="px-3 py-1.5 bg-blue-600/10 hover:bg-blue-600/20 text-blue-400 border border-blue-500/20 rounded-lg text-xs font-bold transition-all"
            >
              {walletProvider ? 'EVM Connected' : 'Connect EVM'}
            </button>
            
            <div className="scale-90 origin-right">
              <WalletActionButton />
            </div>

            <div className="w-px h-6 bg-white/10 mx-2"></div>

            <button onClick={handleLogout} className="flex items-center gap-2 text-sm font-semibold text-slate-400 hover:text-white transition-colors">
              <LogOut className="w-4 h-4" /> Logout
            </button>
          </div>
        </div>
      </nav>

      <div className="max-w-7xl mx-auto px-4 mt-10 grid grid-cols-1 lg:grid-cols-12 gap-8">
        
        {/* Form Column */}
        <div className="lg:col-span-4 space-y-6">
          <div className="bg-[#0D121D] border border-white/5 rounded-2xl p-6 shadow-xl">
            <h2 className="text-lg font-bold text-white mb-6 flex items-center gap-2">
              <Plus className="w-5 h-5 text-[#10B981]" /> Create Invoice
            </h2>
            <form onSubmit={handleCreateInvoice} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-500 uppercase mb-2">Client Wallet Address</label>
                <input type="text" required value={formData.clientAddress} onChange={(e) => setFormData({...formData, clientAddress: e.target.value})} className="w-full bg-[#131B2A] border border-white/10 rounded-xl px-4 py-3 text-sm text-white focus:outline-none focus:border-[#10B981]" placeholder="0x..." />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-500 uppercase mb-2">Description</label>
                <input type="text" required maxLength={500} value={formData.description} onChange={(e) => setFormData({...formData, description: e.target.value})} className="w-full bg-[#131B2A] border border-white/10 rounded-xl px-4 py-3 text-sm text-white focus:outline-none focus:border-[#10B981]" placeholder="Consulting Services" />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-500 uppercase mb-2">Amount (Raw Wei or Decimal)</label>
                <input type="text" required value={formData.requestedAmountWei} onChange={(e) => setFormData({...formData, requestedAmountWei: e.target.value})} className="w-full bg-[#131B2A] border border-white/10 rounded-xl px-4 py-3 text-sm text-white focus:outline-none focus:border-[#10B981] font-mono" placeholder="0.5 or 500000" />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-500 uppercase mb-2">Currency</label>
                  <select value={formData.currency} onChange={(e) => setFormData({...formData, currency: e.target.value})} className="w-full bg-[#131B2A] border border-white/10 rounded-xl px-4 py-3 text-sm text-white focus:outline-none focus:border-[#10B981]">
                    <option value="ETH">ETH</option>
                    <option value="MATIC">MATIC</option>
                    <option value="USDT">USDT</option>
                    <option value="TRX">TRX</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-500 uppercase mb-2">Network ID</label>
                  <select value={formData.networkChainId} onChange={(e) => setFormData({...formData, networkChainId: e.target.value === 'TRON' ? 'TRON' : Number(e.target.value)})} className="w-full bg-[#131B2A] border border-white/10 rounded-xl px-4 py-3 text-sm text-white focus:outline-none focus:border-[#10B981]">
                    <option value={1}>1 (Mainnet)</option>
                    <option value={137}>137 (Polygon)</option>
                    <option value={11155111}>11155111 (Sepolia)</option>
                    <option value="TRON">TRON (TronGrid)</option>
                  </select>
                </div>
              </div>
              <button type="submit" disabled={isSubmitting} className="w-full bg-[#10B981] hover:bg-[#059669] text-black font-bold py-3 rounded-xl transition-all disabled:opacity-50 mt-4">
                {isSubmitting ? 'Generating...' : 'Generate Invoice'}
              </button>
            </form>
          </div>
        </div>

        {/* Ledger Column */}
        <div className="lg:col-span-8">
          <div className="bg-[#0D121D] border border-white/5 rounded-2xl shadow-xl overflow-hidden">
            
            <div className="flex items-center justify-between border-b border-white/5 pr-4 bg-white/[0.01]">
              <div className="flex flex-1 overflow-x-auto">
                <button onClick={() => setActiveTab('invoices')} className={`px-6 py-4 text-sm font-bold tracking-wide transition-colors whitespace-nowrap ${activeTab === 'invoices' ? 'text-[#10B981] border-b-2 border-[#10B981] bg-white/[0.02]' : 'text-slate-500 hover:text-slate-300'}`}>
                  Accounts Receivable
                </button>
                <button onClick={() => setActiveTab('payouts')} className={`px-6 py-4 text-sm font-bold tracking-wide transition-colors whitespace-nowrap ${activeTab === 'payouts' ? 'text-[#10B981] border-b-2 border-[#10B981] bg-white/[0.02]' : 'text-slate-500 hover:text-slate-300'}`}>
                  Accounts Payable
                </button>
                <button onClick={() => setActiveTab('direct')} className={`px-6 py-4 text-sm font-bold tracking-wide transition-colors whitespace-nowrap ${activeTab === 'direct' ? 'text-[#10B981] border-b-2 border-[#10B981] bg-white/[0.02]' : 'text-slate-500 hover:text-slate-300'}`}>
                  Direct Deposits
                </button>
              </div>
              <button onClick={handleRefresh} disabled={isRefreshing} className="p-2 ml-4 text-slate-400 hover:text-white transition-all rounded-lg hover:bg-white/5 shrink-0">
                <RefreshCw className={`w-4 h-4 ${isRefreshing ? 'animate-spin text-[#10B981]' : ''}`} />
              </button>
            </div>
            
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-white/5 text-xs text-slate-500 uppercase tracking-wider bg-[#0D121D]">
                    <th className="p-5 font-semibold">Details / ID</th>
                    <th className="p-5 font-semibold">Amount</th>
                    <th className="p-5 font-semibold">Status / Tx</th>
                    <th className="p-5 font-semibold text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {/* INVOICES TAB */}
                  {activeTab === 'invoices' && (
                    invoices.length === 0 ? (
                      <tr><td colSpan="4" className="p-8 text-center text-slate-500">No invoices generated yet.</td></tr>
                    ) : (
                      invoices.map((inv) => (
                        <tr key={inv._id} className="border-b border-white/5 hover:bg-white/[0.02] transition-colors group">
                          <td className="p-5">
                            <div className="font-bold text-white text-sm mb-1">{inv.invoiceNumber}</div>
                            <div className="text-xs text-slate-400 truncate max-w-[200px] mb-1">{inv.description}</div>
                            <div className="flex items-center gap-1.5 text-[10px] text-slate-500 font-mono">
                              To: {inv.clientAddress.substring(0, 10)}...
                              <button onClick={() => copyToClipboard(inv.clientAddress, 'Address Copied')} className="hover:text-white"><Copy className="w-3 h-3" /></button>
                            </div>
                          </td>
                          <td className="p-5">
                            <div className="font-bold text-white text-sm">{formatDisplayAmount(inv.requestedAmountWei, inv.currency)}</div>
                            <div className="text-xs text-slate-500">{inv.currency}</div>
                          </td>
                          <td className="p-5">
                            {inv.status === 'paid' ? (
                              <div className="flex flex-col gap-2">
                                <span className="inline-flex w-fit items-center gap-1.5 bg-[#10B981]/10 text-[#10B981] px-3 py-1 rounded-full text-xs font-bold">
                                  <CheckCircle2 className="w-3.5 h-3.5" /> Paid
                                </span>
                                {inv.txHash && (
                                  <a href={getExplorerUrl(inv.networkChainId, inv.txHash)} target="_blank" rel="noreferrer" className="flex items-center gap-1 text-[10px] text-blue-400 hover:text-blue-300">
                                    <ExternalLink className="w-3 h-3" /> View Tx
                                  </a>
                                )}
                              </div>
                            ) : (
                              <span className="inline-flex items-center gap-1.5 bg-yellow-500/10 text-yellow-500 px-3 py-1 rounded-full text-xs font-bold">
                                <Clock className="w-3.5 h-3.5" /> Pending
                              </span>
                            )}
                          </td>
                          <td className="p-5 text-right">
                            <div className="flex items-center justify-end gap-2">
                              {inv.status !== 'paid' && (
                                <button onClick={() => handleDeleteInvoice(inv._id)} disabled={processingId === inv._id} className="p-2 text-slate-500 hover:bg-red-500/10 hover:text-red-500 rounded-lg transition-all" title="Delete Invoice">
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              )}
                              <button onClick={() => copyToClipboard(`${frontendUrl}/pay/${inv._id}`, 'Link Copied')} className="flex items-center gap-1.5 px-3 py-2 bg-[#131B2A] hover:bg-white/5 text-slate-300 text-xs font-bold rounded-lg transition-all border border-white/10" title="Copy Link">
                                <Copy className="w-3.5 h-3.5" /> Copy
                              </button>
                              <button onClick={() => handleShare(inv)} className="flex items-center gap-1.5 px-3 py-2 bg-[#10B981]/10 hover:bg-[#10B981]/20 text-[#10B981] text-xs font-bold rounded-lg transition-all border border-[#10B981]/20" title="Share">
                                <Share2 className="w-3.5 h-3.5" /> Share
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))
                    )
                  )}

                  {/* PAYOUTS TAB */}
                  {activeTab === 'payouts' && (
                    payouts.length === 0 ? (
                      <tr><td colSpan="4" className="p-8 text-center text-slate-500">No payout requests pending.</td></tr>
                    ) : (
                      payouts.map((req) => (
                        <tr key={req._id} className="border-b border-white/5 hover:bg-white/[0.02] transition-colors">
                          <td className="p-5">
                            <div className="flex items-center gap-2 mb-1">
                              <span className="font-mono text-white text-sm">{req._id.substring(0, 8)}...</span>
                              <button onClick={() => copyToClipboard(req._id, 'ID Copied')} className="text-slate-500 hover:text-white"><Copy className="w-3 h-3" /></button>
                            </div>
                            <div className="flex items-center gap-1.5 text-xs text-slate-500 font-mono">
                              {req.requesterAddress.substring(0, 8)}...
                              <button onClick={() => copyToClipboard(req.requesterAddress, 'Address Copied')} className="hover:text-white"><Copy className="w-3 h-3" /></button>
                            </div>
                            {req.reason && <p className="mt-1 text-xs text-slate-400 italic max-w-[200px] truncate">"{req.reason}"</p>}
                          </td>
                          <td className="p-5">
                            <div className="font-bold text-white text-sm">{formatDisplayAmount(req.requestedAmountWei, req.currency)}</div>
                            <div className="text-xs text-slate-500">{req.currency}</div>
                          </td>
                          <td className="p-5">
                            {req.status === 'paid' && (
                              <div className="flex flex-col gap-2">
                                <span className="inline-flex w-fit items-center gap-1.5 bg-[#10B981]/10 text-[#10B981] px-3 py-1 rounded-full text-xs font-bold"><CheckCircle2 className="w-3.5 h-3.5" /> Paid</span>
                                {req.settlementTxHash && (
                                  <a href={getExplorerUrl(req.networkChainId, req.settlementTxHash)} target="_blank" rel="noreferrer" className="flex items-center gap-1 text-[10px] text-blue-400 hover:text-blue-300">
                                    <ExternalLink className="w-3 h-3" /> View Tx
                                  </a>
                                )}
                              </div>
                            )}
                            {req.status === 'pending' && <span className="inline-flex items-center gap-1.5 bg-yellow-500/10 text-yellow-500 px-3 py-1 rounded-full text-xs font-bold"><Clock className="w-3.5 h-3.5" /> Pending</span>}
                            {req.status === 'rejected' && <span className="inline-flex items-center gap-1.5 bg-red-500/10 text-red-500 px-3 py-1 rounded-full text-xs font-bold"><XCircle className="w-3.5 h-3.5" /> Rejected</span>}
                          </td>
                          <td className="p-5 text-right">
                            {req.status === 'pending' && (
                              <div className="flex items-center justify-end gap-2">
                                <button onClick={() => handleRejectPayout(req._id)} disabled={processingId === req._id} className="p-2 text-slate-400 hover:text-red-500 hover:bg-red-500/10 rounded-lg transition-all">
                                  <XCircle className="w-4 h-4" />
                                </button>
                                <button 
                                  onClick={() => handleSettlePayout(req)} 
                                  disabled={processingId === req._id} 
                                  className={`flex items-center gap-1.5 px-3 py-2 ${request.networkChainId === 'TRON' ? 'bg-red-500 hover:bg-red-600 text-white' : 'bg-[#10B981] hover:bg-[#059669] text-black'} text-xs font-bold rounded-lg transition-all`}
                                >
                                  {processingId === req._id ? <Activity className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />} Pay
                                </button>
                              </div>
                            )}
                          </td>
                        </tr>
                      ))
                    )
                  )}

                  {/* DIRECT PAYMENTS TAB */}
                  {activeTab === 'direct' && (
                    directPayments.length === 0 ? (
                      <tr><td colSpan="4" className="p-8 text-center text-slate-500">No direct deposits recorded yet.</td></tr>
                    ) : (
                      directPayments.map((pay) => (
                        <tr key={pay._id} className="border-b border-white/5 hover:bg-white/[0.02] transition-colors">
                          <td className="p-5">
                            <div className="flex items-center gap-1.5 text-sm font-mono text-white mb-1">
                              <ArrowDownLeft className="w-4 h-4 text-[#10B981]" />
                              {pay.senderAddress.substring(0, 12)}...
                              <button onClick={() => copyToClipboard(pay.senderAddress, 'Sender Address Copied')} className="text-slate-500 hover:text-white"><Copy className="w-3 h-3" /></button>
                            </div>
                            {pay.message && <div className="text-xs text-slate-400 italic max-w-[250px] truncate">"{pay.message}"</div>}
                          </td>
                          <td className="p-5">
                            {/* Updated formatter applied here */}
                            <div className="font-bold text-white text-sm">{formatDisplayAmount(pay.amountWei, pay.currency)}</div>
                            <div className="text-xs text-slate-500">{pay.currency}</div>
                          </td>
                          <td className="p-5">
                            <div className="flex flex-col gap-2">
                              <span className="inline-flex w-fit items-center gap-1.5 bg-[#10B981]/10 text-[#10B981] px-3 py-1 rounded-full text-xs font-bold">
                                <CheckCircle2 className="w-3.5 h-3.5" /> Verified
                              </span>
                            </div>
                          </td>
                          <td className="p-5 text-right">
                            <a href={getExplorerUrl(pay.networkChainId, pay.txHash)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 px-3 py-2 bg-[#131B2A] hover:bg-white/5 text-slate-300 text-xs font-bold rounded-lg transition-all border border-white/10">
                              <ExternalLink className="w-3.5 h-3.5" /> View on Explorer
                            </a>
                          </td>
                        </tr>
                      ))
                    )
                  )}

                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>

      <div className="fixed bottom-6 right-6 z-50 flex flex-col gap-3 pointer-events-none">
        {toasts.map((toast) => (
          <div key={toast.id} className={`pointer-events-auto px-5 py-3 rounded-xl shadow-2xl text-sm font-semibold flex items-center gap-3 transform transition-all duration-300 ${toast.type === 'error' ? 'bg-red-500/90 text-white' : toast.type === 'info' ? 'bg-blue-500 text-white' : 'bg-[#10B981] text-black'}`}>
            {toast.type === 'error' ? <AlertTriangle className="w-4 h-4" /> : <CheckCircle2 className="w-4 h-4" />}
            {toast.message}
          </div>
        ))}
      </div>
    </div>
  );
}