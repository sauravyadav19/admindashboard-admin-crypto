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

export const deleteInvoice = async (id) => {
  try {
    const res = await fetch(`${API_BASE}/invoices/${id}`, {
      method: 'DELETE',
      credentials: 'include', // Crucial: Sends the admin JWT cookie
    });
    return await res.json();
  } catch (error) {
    console.error("Delete request error:", error);
    return { success: false, error: 'Network error or failed to delete invoice' };
  }
};

export const getDirectPayments = async () => {
  const res = await fetch(`${API_BASE}/direct-payments`, {
    method: 'GET',
    credentials: 'include',
  });
  return res.json();
};