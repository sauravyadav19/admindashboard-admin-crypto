import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { io } from 'socket.io-client';
import { ethers } from 'ethers';
import { LogOut, Plus, Clock, CheckCircle2, Copy, ShieldCheck, Activity, AlertTriangle, XCircle, Send, Share2 } from 'lucide-react';
import { getInvoices, createInvoice, logoutAdmin, getPayoutRequests, updatePayoutStatus } from '../utils/api';

export default function Dashboard() {
  const [activeTab, setActiveTab] = useState('invoices'); // 'invoices' | 'payouts'
  const [invoices, setInvoices] = useState([]);
  const [payouts, setPayouts] = useState([]);
  const [loading, setLoading] = useState(true);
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

  useEffect(() => {
    const fetchInitialData = async () => {
      try {
        const [invRes, payRes] = await Promise.all([
          getInvoices(),
          getPayoutRequests()
        ]);

        if (invRes.success) setInvoices(invRes.invoices);
        else throw new Error(invRes.error);

        if (payRes.success) setPayouts(payRes.requests);
        else throw new Error(payRes.error);

      } catch (error) {
        console.error('Failed to fetch data:', error);
        navigate('/login');
      } finally {
        setLoading(false);
      }
    };

    fetchInitialData();

    const socketUrl = import.meta.env.VITE_API_URL || '/';
    const socket = io(socketUrl, { withCredentials: true });

    socket.on('connect', () => console.log('Secure WebSocket connected'));
    
    socket.on('invoice_created', (newInvoice) => {
      setInvoices((prev) => [newInvoice, ...prev]);
      showToast(`Invoice ${newInvoice.invoiceNumber} created successfully.`, 'success');
    });

    socket.on('payment_verified', (data) => {
      setInvoices((prev) => prev.map((inv) => inv._id === data.invoice._id ? data.invoice : inv));
      showToast(`Payment verified for ${data.invoice.invoiceNumber}.`, 'success');
    });

    socket.on('payout_requested', (newRequest) => {
      setPayouts((prev) => [newRequest, ...prev]);
      showToast('New payout request received!', 'info');
    });

    return () => socket.disconnect();
  }, [navigate]);

  const showToast = (message, type = 'info') => {
    const id = Date.now();
    setToasts((prev) => [...prev, { id, message, type }]);
    setTimeout(() => setToasts((prev) => prev.filter((t) => t.id !== id)), 5000);
  };

  const handleLogout = async () => {
    await logoutAdmin();
    navigate('/login');
  };

  const copyToClipboard = (text) => {
    navigator.clipboard.writeText(text);
    showToast('Copied to clipboard!', 'success');
  };

  // --- NEW SHARE FUNCTION ---
  const handleShare = async (inv) => {
    const paymentLink = `${frontendUrl}/pay/${inv._id}`;
    
    if (navigator.share) {
      try {
        await navigator.share({
          title: `Invoice ${inv.invoiceNumber}`,
          text: `Here is your invoice for ${inv.description}. Amount due: ${inv.requestedAmountWei} ${inv.currency}. Click the link to securely pay via Web3:`,
          url: paymentLink,
        });
        showToast('Shared successfully.', 'success');
      } catch (error) {
        if (error.name !== 'AbortError') {
          showToast('Failed to share.', 'error');
        }
      }
    } else {
      // Fallback for browsers that don't support native share (e.g. older desktop browsers)
      copyToClipboard(paymentLink);
      showToast('Share not supported on this browser. Link copied instead!', 'info');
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

  const handleRejectPayout = async (id) => {
    try {
      setProcessingId(id);
      const res = await updatePayoutStatus(id, 'rejected');
      if (res.success) {
        setPayouts((prev) => prev.map((p) => p._id === id ? res.request : p));
        showToast('Request rejected.', 'success');
      } else {
        showToast(res.error, 'error');
      }
    } catch (error) {
      showToast('Failed to reject.', 'error');
    } finally {
      setProcessingId(null);
    }
  };

  const handleSettlePayout = async (request) => {
    try {
      setProcessingId(request._id);
      
      if (!window.ethereum) throw new Error('MetaMask is required to send funds.');
      
      const provider = new ethers.BrowserProvider(window.ethereum);
      const signer = await provider.getSigner();
      
      const tx = await signer.sendTransaction({
        to: request.requesterAddress,
        value: request.requestedAmountWei
      });

      showToast('Transaction submitted. Awaiting backend confirmation...', 'info');

      const res = await updatePayoutStatus(request._id, 'paid', tx.hash);
      
      if (res.success) {
        setPayouts((prev) => prev.map((p) => p._id === request._id ? res.request : p));
        showToast('Settlement successful!', 'success');
      } else {
        throw new Error(res.error);
      }

    } catch (error) {
      console.error(error);
      if (error.code === 'ACTION_REJECTED') {
        showToast('Transaction rejected in MetaMask.', 'error');
      } else {
        showToast(error.message || 'Settlement failed.', 'error');
      }
    } finally {
      setProcessingId(null);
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
          <button onClick={handleLogout} className="flex items-center gap-2 text-sm font-semibold text-slate-400 hover:text-white transition-colors">
            <LogOut className="w-4 h-4" /> Logout
          </button>
        </div>
      </nav>

      <div className="max-w-7xl mx-auto px-4 mt-10 grid grid-cols-1 lg:grid-cols-12 gap-8">
        
        {/* Form Column */}
        <div className="lg:col-span-4 space-y-6">
          <div className="bg-[#0D121D] border border-white/5 rounded-2xl p-6 shadow-xl">
            <h2 className="text-lg font-bold text-white mb-6 flex items-center gap-2">
              <Plus className="w-5 h-5 text-[#10B981]" /> Create New Invoice
            </h2>
            <form onSubmit={handleCreateInvoice} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">Client Wallet Address</label>
                <input type="text" required value={formData.clientAddress} onChange={(e) => setFormData({...formData, clientAddress: e.target.value})} className="w-full bg-[#131B2A] border border-white/10 rounded-xl px-4 py-3 text-sm text-white focus:outline-none focus:border-[#10B981]" placeholder="0x..." />
              </div>
              
              <div>
                <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">Description / Services</label>
                <input type="text" required maxLength={500} value={formData.description} onChange={(e) => setFormData({...formData, description: e.target.value})} className="w-full bg-[#131B2A] border border-white/10 rounded-xl px-4 py-3 text-sm text-white focus:outline-none focus:border-[#10B981]" placeholder="Web3 Consulting Services" />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">Amount (Raw Wei)</label>
                <input type="text" required value={formData.requestedAmountWei} onChange={(e) => setFormData({...formData, requestedAmountWei: e.target.value})} className="w-full bg-[#131B2A] border border-white/10 rounded-xl px-4 py-3 text-sm text-white focus:outline-none focus:border-[#10B981] font-mono" placeholder="1000000000000000000" />
              </div>
              
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-500 uppercase mb-2">Currency</label>
                  <select value={formData.currency} onChange={(e) => setFormData({...formData, currency: e.target.value})} className="w-full bg-[#131B2A] border border-white/10 rounded-xl px-4 py-3 text-sm text-white focus:outline-none focus:border-[#10B981]">
                    <option value="ETH">ETH</option>
                    <option value="MATIC">MATIC</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-500 uppercase mb-2">Network ID</label>
                  <select value={formData.networkChainId} onChange={(e) => setFormData({...formData, networkChainId: Number(e.target.value)})} className="w-full bg-[#131B2A] border border-white/10 rounded-xl px-4 py-3 text-sm text-white focus:outline-none focus:border-[#10B981]">
                    <option value={1}>1 (Mainnet)</option>
                    <option value={137}>137 (Polygon)</option>
                    <option value={11155111}>11155111 (Sepolia)</option>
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
            
            <div className="flex border-b border-white/5">
              <button onClick={() => setActiveTab('invoices')} className={`flex-1 py-4 text-sm font-bold tracking-wide transition-colors ${activeTab === 'invoices' ? 'text-[#10B981] border-b-2 border-[#10B981] bg-white/[0.02]' : 'text-slate-500 hover:text-slate-300'}`}>
                Accounts Receivable (Invoices)
              </button>
              <button onClick={() => setActiveTab('payouts')} className={`flex-1 py-4 text-sm font-bold tracking-wide transition-colors ${activeTab === 'payouts' ? 'text-[#10B981] border-b-2 border-[#10B981] bg-white/[0.02]' : 'text-slate-500 hover:text-slate-300'}`}>
                Accounts Payable (Payouts)
              </button>
            </div>
            
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-white/5 text-xs text-slate-500 uppercase tracking-wider bg-white/[0.01]">
                    <th className="p-5 font-semibold">Invoice / Details</th>
                    <th className="p-5 font-semibold">Amount</th>
                    <th className="p-5 font-semibold">Status</th>
                    <th className="p-5 font-semibold text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {activeTab === 'invoices' && (
                    invoices.length === 0 ? (
                      <tr><td colSpan="4" className="p-8 text-center text-slate-500">No invoices generated yet.</td></tr>
                    ) : (
                      invoices.map((inv) => (
                        <tr key={inv._id} className="border-b border-white/5 hover:bg-white/[0.02] transition-colors">
                          <td className="p-5">
                            <div className="font-bold text-white text-sm mb-1">{inv.invoiceNumber}</div>
                            <div className="text-xs text-slate-400 truncate max-w-[200px] mb-1">{inv.description}</div>
                            <span className="text-[10px] text-slate-500 font-mono">To: {inv.clientAddress.substring(0, 10)}...</span>
                          </td>
                          <td className="p-5">
                            <div className="font-bold text-white text-sm">{inv.requestedAmountWei}</div>
                            <div className="text-xs text-slate-500">{inv.currency}</div>
                          </td>
                          <td className="p-5">
                            {inv.status === 'paid' ? <span className="inline-flex items-center gap-1.5 bg-[#10B981]/10 text-[#10B981] px-3 py-1 rounded-full text-xs font-bold"><CheckCircle2 className="w-3.5 h-3.5" /> Paid</span> : <span className="inline-flex items-center gap-1.5 bg-yellow-500/10 text-yellow-500 px-3 py-1 rounded-full text-xs font-bold"><Clock className="w-3.5 h-3.5" /> Pending</span>}
                          </td>
                          <td className="p-5 text-right">
                            {/* Updated Actions Section with Copy AND Share buttons */}
                            <div className="flex items-center justify-end gap-2">
                              <button 
                                onClick={() => copyToClipboard(`${frontendUrl}/pay/${inv._id}`)} 
                                className="flex items-center gap-1.5 px-3 py-2 bg-[#131B2A] hover:bg-white/5 text-slate-300 text-xs font-bold rounded-lg transition-all border border-white/10"
                                title="Copy Link"
                              >
                                <Copy className="w-3.5 h-3.5" /> Copy
                              </button>
                              <button 
                                onClick={() => handleShare(inv)} 
                                className="flex items-center gap-1.5 px-3 py-2 bg-[#10B981]/10 hover:bg-[#10B981]/20 text-[#10B981] text-xs font-bold rounded-lg transition-all border border-[#10B981]/20"
                                title="Share Invoice"
                              >
                                <Share2 className="w-3.5 h-3.5" /> Share
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))
                    )
                  )}

                  {activeTab === 'payouts' && (
                    payouts.length === 0 ? (
                      <tr><td colSpan="4" className="p-8 text-center text-slate-500">No payout requests pending.</td></tr>
                    ) : (
                      payouts.map((req) => (
                        <tr key={req._id} className="border-b border-white/5 hover:bg-white/[0.02] transition-colors">
                          <td className="p-5">
                            <div className="flex items-center gap-2 mb-1">
                              <span className="font-mono text-white text-sm">{req._id.substring(0, 8)}...</span>
                              <button onClick={() => copyToClipboard(req._id)} className="text-slate-500 hover:text-[#10B981]"><Copy className="w-3 h-3" /></button>
                            </div>
                            <span className="text-xs text-slate-500 font-mono">{req.requesterAddress.substring(0, 8)}...</span>
                            {req.reason && <p className="mt-1 text-xs text-slate-400 italic max-w-[200px] truncate">"{req.reason}"</p>}
                          </td>
                          <td className="p-5">
                            <div className="font-bold text-white text-sm">{req.requestedAmountWei}</div>
                            <div className="text-xs text-slate-500">{req.currency}</div>
                          </td>
                          <td className="p-5">
                            {req.status === 'paid' && <span className="inline-flex items-center gap-1.5 bg-[#10B981]/10 text-[#10B981] px-3 py-1 rounded-full text-xs font-bold"><CheckCircle2 className="w-3.5 h-3.5" /> Paid</span>}
                            {req.status === 'pending' && <span className="inline-flex items-center gap-1.5 bg-yellow-500/10 text-yellow-500 px-3 py-1 rounded-full text-xs font-bold"><Clock className="w-3.5 h-3.5" /> Pending</span>}
                            {req.status === 'rejected' && <span className="inline-flex items-center gap-1.5 bg-red-500/10 text-red-500 px-3 py-1 rounded-full text-xs font-bold"><XCircle className="w-3.5 h-3.5" /> Rejected</span>}
                          </td>
                          <td className="p-5 text-right">
                            {req.status === 'pending' && (
                              <div className="flex items-center justify-end gap-2">
                                <button onClick={() => handleRejectPayout(req._id)} disabled={processingId === req._id} className="p-2 text-slate-400 hover:text-red-500 hover:bg-red-500/10 rounded-lg transition-all disabled:opacity-50">
                                  <XCircle className="w-4 h-4" />
                                </button>
                                <button onClick={() => handleSettlePayout(req)} disabled={processingId === req._id} className="flex items-center gap-1.5 px-3 py-2 bg-[#10B981] hover:bg-[#059669] text-black text-xs font-bold rounded-lg transition-all disabled:opacity-50">
                                  {processingId === req._id ? <Activity className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                                  Pay
                                </button>
                              </div>
                            )}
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