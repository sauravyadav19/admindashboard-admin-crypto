const API_BASE = import.meta.env.VITE_API_URL + '/api';

export const fetchNonce = async (walletAddress) => {
  const res = await fetch(`${API_BASE}/auth/nonce`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ walletAddress }),
  });
  return res.json();
};

export const verifySignature = async (walletAddress, signature) => {
  const res = await fetch(`${API_BASE}/auth/verify`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include', 
    body: JSON.stringify({ walletAddress, signature }),
  });
  return res.json();
};

export const getInvoices = async () => {
  const res = await fetch(`${API_BASE}/invoices`, {
    method: 'GET',
    credentials: 'include',
  });
  return res.json();
};

export const createInvoice = async (invoiceData) => {
  const res = await fetch(`${API_BASE}/invoices`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify(invoiceData),
  });
  return res.json();
};

export const logoutAdmin = async () => {
  const res = await fetch(`${API_BASE}/auth/logout`, {
    method: 'POST',
    credentials: 'include',
  });
  return res.json();
};


export const getPayoutRequests = async () => {
  const res = await fetch(`${API_BASE}/payouts`, {
    method: 'GET',
    credentials: 'include',
  });
  return res.json();
};

export const updatePayoutStatus = async (id, status, settlementTxHash = null) => {
  const res = await fetch(`${API_BASE}/payouts/${id}/status`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
    body: JSON.stringify({ status, settlementTxHash }),
  });
  return res.json();
};

export const deleteInvoice = async (req, res) => {
  try {
    const { id } = req.params;
    const invoice = await Invoice.findById(id);
    
    if (!invoice) return res.status(404).json({ success: false, error: 'Invoice not found' });
    if (invoice.status === 'paid') return res.status(400).json({ success: false, error: 'Cannot delete a paid invoice' });

    await Invoice.findByIdAndDelete(id);
    return res.status(200).json({ success: true, message: 'Invoice deleted' });
  } catch (error) {
    return res.status(500).json({ success: false, error: 'Failed to delete invoice' });
  }
};