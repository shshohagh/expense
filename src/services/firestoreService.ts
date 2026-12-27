import { 
  Transaction, 
  Category, 
  Budget, 
  Loan, 
  LoanRepayment, 
  Client, 
  ClientLedger, 
  Project, 
  Subscription, 
  Receivable, 
  PaymentCollection, 
  Quotation, 
  QuotationItem, 
  Borrower, 
  Product 
} from '../types';

import { getAuthToken } from './authToken';

// Auth header utility
function getAuthHeaders(): HeadersInit {
  const token = getAuthToken();
  return {
    'Content-Type': 'application/json',
    ...(token ? { 'Authorization': `Bearer ${token}` } : {})
  };
}

// In-memory Pub/Sub event bus for reactive UI updates across all components
type Listener = () => void;
const eventBus: Record<string, Set<Listener>> = {};

function notify(topic: string) {
  if (eventBus[topic]) {
    eventBus[topic].forEach(listener => {
      try {
        listener();
      } catch (err) {
        console.warn(`Error in subscriber for ${topic}:`, err);
      }
    });
  }
}

function createSubscription<T>(
  topic: string,
  fetchFn: () => Promise<T>,
  callback: (data: T) => void
): () => void {
  let active = true;

  const runFetch = async () => {
    if (!active) return;
    try {
      const data = await fetchFn();
      if (active) {
        callback(data);
      }
    } catch (err) {
      console.warn(`Fetch error for ${topic}:`, err);
    }
  };

  if (!eventBus[topic]) {
    eventBus[topic] = new Set();
  }
  eventBus[topic].add(runFetch);

  // Initial immediate fetch
  runFetch();

  // Polling fallback every 6 seconds to capture any concurrent updates
  const intervalId = setInterval(runFetch, 6000);

  return () => {
    active = false;
    clearInterval(intervalId);
    if (eventBus[topic]) {
      eventBus[topic].delete(runFetch);
    }
  };
}

// --- Transactions ---
export const subscribeToTransactions = (
  userId: string | number, 
  callback: (transactions: Transaction[]) => void
) => {
  return createSubscription(
    'transactions',
    async () => {
      const res = await fetch('/api/transactions', { headers: getAuthHeaders() });
      if (!res.ok) throw new Error('Failed to load transactions');
      const data = await res.json();
      return (data || []).map((t: any) => ({
        ...t,
        id: String(t.id),
        amount: Number(t.amount) || 0
      })) as Transaction[];
    },
    callback
  );
};

export const getTransactions = async (userId: string | number): Promise<Transaction[]> => {
  const res = await fetch('/api/transactions', { headers: getAuthHeaders() });
  if (!res.ok) return [];
  const data = await res.json();
  return (data || []).map((t: any) => ({
    ...t,
    id: String(t.id),
    amount: Number(t.amount) || 0
  }));
};

export const addTransaction = async (transaction: Omit<Transaction, 'id' | 'created_at'>) => {
  const res = await fetch('/api/transactions', {
    method: 'POST',
    headers: getAuthHeaders(),
    body: JSON.stringify(transaction)
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'Failed to add transaction');
  }
  const result = await res.json();
  notify('transactions');
  notify('user_activity');
  return String(result.id);
};

export const updateTransaction = async (id: string | number, data: Partial<Transaction>) => {
  const res = await fetch(`/api/transactions/${id}`, {
    method: 'PUT',
    headers: getAuthHeaders(),
    body: JSON.stringify(data)
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'Failed to update transaction');
  }
  notify('transactions');
  notify('user_activity');
};

export const deleteTransaction = async (id: string | number) => {
  const res = await fetch(`/api/transactions/${id}`, {
    method: 'DELETE',
    headers: getAuthHeaders()
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'Failed to delete transaction');
  }
  notify('transactions');
  notify('user_activity');
};

export const bulkUpdateTransactionStatus = async (
  ids: (string | number)[], 
  status: 'ACTIVE' | 'INACTIVE'
) => {
  const res = await fetch('/api/transactions/bulk-status', {
    method: 'POST',
    headers: getAuthHeaders(),
    body: JSON.stringify({ ids, status })
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'Failed to bulk update transaction status');
  }
  notify('transactions');
};

export const bulkDeleteTransactions = async (ids: (string | number)[]) => {
  const res = await fetch('/api/transactions/bulk-delete', {
    method: 'POST',
    headers: getAuthHeaders(),
    body: JSON.stringify({ ids })
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'Failed to bulk delete transactions');
  }
  notify('transactions');
};

// --- Categories ---
export const subscribeToCategories = (
  userId: string | number | null, 
  callback: (categories: Category[]) => void
) => {
  return createSubscription(
    'categories',
    async () => {
      const res = await fetch('/api/categories', { headers: getAuthHeaders() });
      if (!res.ok) throw new Error('Failed to load categories');
      const data = await res.json();
      return (data || []).map((c: any) => ({
        ...c,
        id: String(c.id)
      })) as Category[];
    },
    callback
  );
};

export const addCategory = async (category: Omit<Category, 'id'>): Promise<string> => {
  const res = await fetch('/api/categories', {
    method: 'POST',
    headers: getAuthHeaders(),
    body: JSON.stringify(category)
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'Failed to add category');
  }
  const result = await res.json().catch(() => ({}));
  notify('categories');
  notify('user_activity');
  return String(result.id || Date.now());
};

export const updateCategory = async (id: string | number, data: Partial<Category>) => {
  const res = await fetch(`/api/categories/${id}`, {
    method: 'PUT',
    headers: getAuthHeaders(),
    body: JSON.stringify(data)
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'Failed to update category');
  }
  notify('categories');
  notify('transactions');
  notify('user_activity');
};

export const checkCategoryInUse = async (id: string | number) => {
  const transactions = await getTransactions(1);
  const count = transactions.filter(t => String(t.categoryId) === String(id)).length;
  return { inUse: count > 0, count };
};

export const deleteCategory = async (
  id: string | number, 
  optionsOrReassign?: boolean | { reassignTransactionsToUncategorized?: boolean; [key: string]: any }
) => {
  const shouldReassign = typeof optionsOrReassign === 'boolean'
    ? optionsOrReassign
    : Boolean(optionsOrReassign?.reassignTransactionsToUncategorized);

  const url = `/api/categories/${id}${shouldReassign ? '?reassign=true' : ''}`;
  const res = await fetch(url, {
    method: 'DELETE',
    headers: getAuthHeaders()
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'Failed to delete category');
  }
  notify('categories');
  notify('transactions');
  notify('user_activity');
};

export const seedDefaultCategories = async (categories: Omit<Category, 'id'>[]) => {
  for (const cat of categories) {
    try {
      await addCategory(cat);
    } catch (e) {}
  }
};

// --- Budgets ---
export const subscribeToBudgets = (
  userId: string | number, 
  callback: (budgets: Budget[]) => void
) => {
  return createSubscription(
    'budgets',
    async () => {
      const res = await fetch('/api/budgets', { headers: getAuthHeaders() });
      if (!res.ok) throw new Error('Failed to load budgets');
      const data = await res.json();
      return (data || []).map((b: any) => ({
        ...b,
        id: String(b.id),
        amount: Number(b.amount) || 0
      })) as Budget[];
    },
    callback
  );
};

export const addBudget = async (budget: Omit<Budget, 'id' | 'created_at'>) => {
  const res = await fetch('/api/budgets', {
    method: 'POST',
    headers: getAuthHeaders(),
    body: JSON.stringify(budget)
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'Failed to add budget');
  }
  notify('budgets');
  notify('user_activity');
};

export const updateBudget = async (id: string | number, data: Partial<Budget>) => {
  const res = await fetch(`/api/budgets/${id}`, {
    method: 'PUT',
    headers: getAuthHeaders(),
    body: JSON.stringify(data)
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'Failed to update budget');
  }
  notify('budgets');
  notify('user_activity');
};

export const deleteBudget = async (id: string | number) => {
  const res = await fetch(`/api/budgets/${id}`, {
    method: 'DELETE',
    headers: getAuthHeaders()
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'Failed to delete budget');
  }
  notify('budgets');
  notify('user_activity');
};

// --- Recurring Transactions ---
export const subscribeToRecurringTransactions = (
  userId: string | number, 
  callback: (data: any[]) => void
) => {
  return createSubscription(
    'recurring_transactions',
    async () => {
      const res = await fetch('/api/recurring-transactions', { headers: getAuthHeaders() });
      if (!res.ok) throw new Error('Failed to load recurring transactions');
      const data = await res.json();
      return (data || []).map((r: any) => ({
        ...r,
        id: String(r.id),
        amount: Number(r.amount) || 0,
        active: Boolean(r.active)
      }));
    },
    callback
  );
};

export const addRecurringTransaction = async (data: any) => {
  const res = await fetch('/api/recurring-transactions', {
    method: 'POST',
    headers: getAuthHeaders(),
    body: JSON.stringify(data)
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'Failed to add recurring transaction');
  }
  notify('recurring_transactions');
  notify('user_activity');
};

export const updateRecurringTransaction = async (id: string | number, data: any) => {
  const res = await fetch(`/api/recurring-transactions/${id}`, {
    method: 'PUT',
    headers: getAuthHeaders(),
    body: JSON.stringify(data)
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'Failed to update recurring transaction');
  }
  notify('recurring_transactions');
  notify('user_activity');
};

export const deleteRecurringTransaction = async (id: string | number) => {
  const res = await fetch(`/api/recurring-transactions/${id}`, {
    method: 'DELETE',
    headers: getAuthHeaders()
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'Failed to delete recurring transaction');
  }
  notify('recurring_transactions');
  notify('user_activity');
};

export const processRecurringTransactions = async (userId: string | number) => {
  await fetch('/api/transactions', { headers: getAuthHeaders() });
  notify('transactions');
  notify('recurring_transactions');
};

// --- Loans ---
export const subscribeToLoans = (
  userId: string | number, 
  callback: (loans: Loan[]) => void
) => {
  return createSubscription(
    'loans',
    async () => {
      const res = await fetch('/api/loans', { headers: getAuthHeaders() });
      if (!res.ok) throw new Error('Failed to load loans');
      const data = await res.json();
      return (data || []).map((l: any) => ({
        ...l,
        id: String(l.id),
        amount: Number(l.amount) || 0
      })) as Loan[];
    },
    callback
  );
};

export const addLoan = async (loan: Omit<Loan, 'id' | 'created_at'>) => {
  const res = await fetch('/api/loans', {
    method: 'POST',
    headers: getAuthHeaders(),
    body: JSON.stringify(loan)
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'Failed to add loan');
  }
  notify('loans');
  notify('user_activity');
};

export const updateLoan = async (id: string | number, data: Partial<Loan>) => {
  const res = await fetch(`/api/loans/${id}`, {
    method: 'PUT',
    headers: getAuthHeaders(),
    body: JSON.stringify(data)
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'Failed to update loan');
  }
  notify('loans');
  notify('user_activity');
};

export const deleteLoan = async (id: string | number) => {
  const res = await fetch(`/api/loans/${id}`, {
    method: 'DELETE',
    headers: getAuthHeaders()
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'Failed to delete loan');
  }
  notify('loans');
  notify('user_activity');
};

// --- Loan Repayments ---
export const subscribeToRepayments = (
  userId: string | number, 
  callback: (repayments: LoanRepayment[]) => void
) => {
  return createSubscription(
    'loan_repayments',
    async () => {
      const res = await fetch('/api/repayments', { headers: getAuthHeaders() });
      if (!res.ok) throw new Error('Failed to load repayments');
      const data = await res.json();
      return (data || []).map((r: any) => ({
        ...r,
        id: String(r.id),
        loanId: String(r.loanId),
        repaymentAmount: Number(r.repaymentAmount) || 0
      })) as LoanRepayment[];
    },
    callback
  );
};

export const addRepayment = async (repayment: Omit<LoanRepayment, 'id' | 'created_at'>) => {
  const res = await fetch('/api/repayments', {
    method: 'POST',
    headers: getAuthHeaders(),
    body: JSON.stringify(repayment)
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'Failed to add repayment');
  }
  notify('loan_repayments');
  notify('loans');
  notify('user_activity');
};

export const updateRepayment = async (id: string | number, data: Partial<LoanRepayment>) => {
  notify('loan_repayments');
  notify('loans');
};

export const deleteRepayment = async (id: string | number) => {
  const res = await fetch(`/api/repayments/${id}`, {
    method: 'DELETE',
    headers: getAuthHeaders()
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'Failed to delete repayment');
  }
  notify('loan_repayments');
  notify('loans');
  notify('user_activity');
};

// --- Borrowers ---
export const subscribeToBorrowers = (
  ownerId: string | number, 
  callback: (borrowers: Borrower[]) => void
) => {
  return createSubscription(
    'borrowers',
    async () => {
      const res = await fetch('/api/borrowers', { headers: getAuthHeaders() });
      if (!res.ok) return [];
      const data = await res.json();
      return (data || []).map((b: any) => ({
        ...b,
        id: String(b.id)
      })) as Borrower[];
    },
    callback
  );
};

export const addBorrower = async (borrower: Omit<Borrower, 'id' | 'created_at' | 'updated_at'>) => {
  const res = await fetch('/api/borrowers', {
    method: 'POST',
    headers: getAuthHeaders(),
    body: JSON.stringify(borrower)
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'Failed to add borrower');
  }
  const result = await res.json();
  notify('borrowers');
  return String(result.id);
};

export const updateBorrower = async (id: string | number, data: Partial<Borrower>) => {
  const res = await fetch(`/api/borrowers/${id}`, {
    method: 'PUT',
    headers: getAuthHeaders(),
    body: JSON.stringify(data)
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'Failed to update borrower');
  }
  notify('borrowers');
};

export const deleteBorrower = async (id: string | number) => {
  const res = await fetch(`/api/borrowers/${id}`, {
    method: 'DELETE',
    headers: getAuthHeaders()
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'Failed to delete borrower');
  }
  notify('borrowers');
};

// --- Clients ---
export const subscribeToClients = (
  userId: string | number, 
  callback: (clients: Client[]) => void
) => {
  return createSubscription(
    'clients',
    async () => {
      const res = await fetch('/api/clients', { headers: getAuthHeaders() });
      if (!res.ok) return [];
      const data = await res.json();
      return (data || []).map((c: any) => ({
        ...c,
        id: String(c.id),
        balance: Number(c.balance) || 0
      })) as Client[];
    },
    callback
  );
};

export const addClient = async (client: Omit<Client, 'id' | 'created_at'>) => {
  const res = await fetch('/api/clients', {
    method: 'POST',
    headers: getAuthHeaders(),
    body: JSON.stringify(client)
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'Failed to add client');
  }
  const result = await res.json();
  notify('clients');
  return String(result.id);
};

export const updateClient = async (id: string | number, data: Partial<Client>) => {
  const res = await fetch(`/api/clients/${id}`, {
    method: 'PUT',
    headers: getAuthHeaders(),
    body: JSON.stringify(data)
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'Failed to update client');
  }
  notify('clients');
};

export const editClientAndAdjustOpeningBalance = async (
  ownerOrClientId: any,
  clientIdOrData?: any,
  dataOrEntry?: any,
  openingEntry?: any,
  oldBalance?: any
) => {
  const actualId = typeof clientIdOrData === 'string' ? clientIdOrData : (typeof ownerOrClientId === 'string' ? ownerOrClientId : '');
  const actualData = typeof clientIdOrData === 'object' ? clientIdOrData : (typeof dataOrEntry === 'object' ? dataOrEntry : {});
  if (actualId) {
    await updateClient(actualId, actualData);
  }
  notify('clients');
  notify('client_ledgers');
};

export const deleteClient = async (id: string | number) => {
  const res = await fetch(`/api/clients/${id}`, {
    method: 'DELETE',
    headers: getAuthHeaders()
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'Failed to delete client');
  }
  notify('clients');
};

// --- Client Ledgers ---
export const subscribeToClientLedgers = (
  userId: string | number, 
  callback: (ledgers: ClientLedger[]) => void
) => {
  return createSubscription(
    'client_ledgers',
    async () => {
      const res = await fetch('/api/client-ledgers', { headers: getAuthHeaders() });
      if (!res.ok) return [];
      const data = await res.json();
      return (data || []).map((l: any) => ({
        ...l,
        id: String(l.id),
        debit: Number(l.debit) || 0,
        credit: Number(l.credit) || 0,
        runningBalance: Number(l.runningBalance) || 0
      })) as ClientLedger[];
    },
    callback
  );
};

export const addLedgerEntry = async (entry: Omit<ClientLedger, 'id' | 'created_at'>) => {
  const res = await fetch('/api/client-ledgers', {
    method: 'POST',
    headers: getAuthHeaders(),
    body: JSON.stringify(entry)
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'Failed to add ledger entry');
  }
  notify('client_ledgers');
  notify('clients');
};

export const deleteLedgerEntry = async (id: string | number) => {
  const res = await fetch(`/api/client-ledgers/${id}`, {
    method: 'DELETE',
    headers: getAuthHeaders()
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'Failed to delete ledger entry');
  }
  notify('client_ledgers');
};

// --- Projects ---
export const subscribeToProjects = (
  userId: string | number, 
  callback: (projects: Project[]) => void
) => {
  return createSubscription(
    'projects',
    async () => {
      const res = await fetch('/api/projects', { headers: getAuthHeaders() });
      if (!res.ok) return [];
      const data = await res.json();
      return (data || []).map((p: any) => ({
        ...p,
        id: String(p.id),
        totalAmount: Number(p.totalAmount) || 0,
        advanceAmount: Number(p.advanceAmount) || 0,
        dueAmount: Number(p.dueAmount) || 0
      })) as Project[];
    },
    callback
  );
};

export const addProject = async (project: Omit<Project, 'id' | 'created_at'>) => {
  const res = await fetch('/api/projects', {
    method: 'POST',
    headers: getAuthHeaders(),
    body: JSON.stringify(project)
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'Failed to add project');
  }
  notify('projects');
};

export const updateProject = async (id: string | number, data: Partial<Project>) => {
  const res = await fetch(`/api/projects/${id}`, {
    method: 'PUT',
    headers: getAuthHeaders(),
    body: JSON.stringify(data)
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'Failed to update project');
  }
  notify('projects');
};

export const editProjectAndSyncFinancials = async (
  projectId: string,
  updatedProjectData: Partial<Project>,
  existingProject?: any
) => {
  await updateProject(projectId, updatedProjectData);
  notify('projects');
  notify('clients');
  notify('client_ledgers');
};

export const deleteProject = async (id: string | number) => {
  const res = await fetch(`/api/projects/${id}`, {
    method: 'DELETE',
    headers: getAuthHeaders()
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'Failed to delete project');
  }
  notify('projects');
};

// --- Subscriptions ---
export const subscribeToSubscriptions = (
  userId: string | number, 
  callback: (subscriptions: Subscription[]) => void
) => {
  return createSubscription(
    'subscriptions',
    async () => {
      const res = await fetch('/api/subscriptions', { headers: getAuthHeaders() });
      if (!res.ok) return [];
      const data = await res.json();
      return (data || []).map((s: any) => ({
        ...s,
        id: String(s.id),
        amount: Number(s.amount) || 0
      })) as Subscription[];
    },
    callback
  );
};

export const addSubscription = async (sub: Omit<Subscription, 'id' | 'created_at'>) => {
  const res = await fetch('/api/subscriptions', {
    method: 'POST',
    headers: getAuthHeaders(),
    body: JSON.stringify(sub)
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'Failed to add subscription');
  }
  notify('subscriptions');
};

export const updateSubscription = async (id: string | number, data: Partial<Subscription>) => {
  const res = await fetch(`/api/subscriptions/${id}`, {
    method: 'PUT',
    headers: getAuthHeaders(),
    body: JSON.stringify(data)
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'Failed to update subscription');
  }
  notify('subscriptions');
};

export const deleteSubscription = async (id: string | number) => {
  const res = await fetch(`/api/subscriptions/${id}`, {
    method: 'DELETE',
    headers: getAuthHeaders()
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'Failed to delete subscription');
  }
  notify('subscriptions');
};

// --- Products ---
export const subscribeToProducts = (
  ownerId: string | number, 
  callback: (products: Product[]) => void
) => {
  return createSubscription(
    'products',
    async () => {
      const res = await fetch('/api/products', { headers: getAuthHeaders() });
      if (!res.ok) return [];
      const data = await res.json();
      return (data || []).map((p: any) => ({
        ...p,
        id: String(p.id),
        monthlyPrice: Number(p.monthlyPrice) || 0,
        yearlyPrice: Number(p.yearlyPrice) || 0,
        price: Number(p.price) || 0,
        stock: Number(p.stock) || 0
      })) as Product[];
    },
    callback
  );
};

export const addProduct = async (product: Omit<Product, 'id' | 'created_at'>): Promise<string> => {
  const res = await fetch('/api/products', {
    method: 'POST',
    headers: getAuthHeaders(),
    body: JSON.stringify(product)
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'Failed to add product');
  }
  const result = await res.json().catch(() => ({}));
  notify('products');
  return String(result.id || Date.now());
};

export const updateProduct = async (id: string | number, data: Partial<Product>) => {
  const res = await fetch(`/api/products/${id}`, {
    method: 'PUT',
    headers: getAuthHeaders(),
    body: JSON.stringify(data)
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'Failed to update product');
  }
  notify('products');
};

export const deleteProduct = async (id: string | number) => {
  const res = await fetch(`/api/products/${id}`, {
    method: 'DELETE',
    headers: getAuthHeaders()
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'Failed to delete product');
  }
  notify('products');
};

// --- Receivables ---
export const subscribeToReceivables = (
  userId: string | number, 
  callback: (receivables: Receivable[]) => void
) => {
  return createSubscription(
    'receivables',
    async () => {
      const res = await fetch('/api/receivables', { headers: getAuthHeaders() });
      if (!res.ok) return [];
      const data = await res.json();
      return (data || []).map((r: any) => ({
        ...r,
        id: String(r.id),
        totalAmount: Number(r.totalAmount) || 0,
        paidAmount: Number(r.paidAmount) || 0,
        dueAmount: Number(r.dueAmount) || 0
      })) as Receivable[];
    },
    callback
  );
};

export const addReceivable = async (receivable: Omit<Receivable, 'id' | 'created_at'>) => {
  const res = await fetch('/api/receivables', {
    method: 'POST',
    headers: getAuthHeaders(),
    body: JSON.stringify(receivable)
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'Failed to add receivable');
  }
  notify('receivables');
};

export const updateReceivable = async (id: string | number, data: Partial<Receivable>) => {
  const res = await fetch(`/api/receivables/${id}`, {
    method: 'PUT',
    headers: getAuthHeaders(),
    body: JSON.stringify(data)
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'Failed to update receivable');
  }
  notify('receivables');
};

export const deleteReceivable = async (id: string | number) => {
  const res = await fetch(`/api/receivables/${id}`, {
    method: 'DELETE',
    headers: getAuthHeaders()
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'Failed to delete receivable');
  }
  notify('receivables');
};

// --- Payment Collections ---
export const subscribeToPayments = (
  userId: string | number, 
  callback: (payments: PaymentCollection[]) => void
) => {
  return createSubscription(
    'payments',
    async () => {
      const res = await fetch('/api/payments', { headers: getAuthHeaders() });
      if (!res.ok) return [];
      const data = await res.json();
      return (data || []).map((p: any) => ({
        ...p,
        id: String(p.id),
        amount: Number(p.amount) || 0
      })) as PaymentCollection[];
    },
    callback
  );
};

export const addPayment = async (pay: Omit<PaymentCollection, 'id' | 'created_at'>) => {
  const res = await fetch('/api/payments', {
    method: 'POST',
    headers: getAuthHeaders(),
    body: JSON.stringify(pay)
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'Failed to add payment');
  }
  notify('payments');
};

export const deletePayment = async (id: string | number) => {
  const res = await fetch(`/api/payments/${id}`, {
    method: 'DELETE',
    headers: getAuthHeaders()
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'Failed to delete payment');
  }
  notify('payments');
};

// --- Quotations & Quotation Items ---
export const subscribeToQuotations = (
  userId: string | number, 
  callback: (quotations: Quotation[]) => void
) => {
  return createSubscription(
    'quotations',
    async () => {
      const res = await fetch('/api/quotations', { headers: getAuthHeaders() });
      if (!res.ok) return [];
      const data = await res.json();
      return (data || []).map((q: any) => ({
        ...q,
        id: String(q.id),
        subtotal: Number(q.subtotal) || 0,
        discount: Number(q.discount) || 0,
        tax: Number(q.tax) || 0,
        totalAmount: Number(q.totalAmount) || 0
      })) as Quotation[];
    },
    callback
  );
};

export const subscribeToAllQuotationItems = (
  userId: string | number, 
  callback: (items: QuotationItem[]) => void
) => {
  return createSubscription(
    'quotation_items',
    async () => {
      const res = await fetch('/api/quotation-items', { headers: getAuthHeaders() });
      if (!res.ok) return [];
      const data = await res.json();
      return (data || []).map((it: any) => ({
        ...it,
        id: String(it.id),
        quotationId: String(it.quotationId),
        quantity: Number(it.quantity) || 1,
        unitPrice: Number(it.unitPrice) || 0,
        total: Number(it.total) || 0
      })) as QuotationItem[];
    },
    callback
  );
};

export const addQuotation = async (
  quotation: Omit<Quotation, 'id' | 'created_at'>,
  items: Omit<QuotationItem, 'id' | 'quotationId' | 'userId' | 'created_at'>[]
) => {
  const res = await fetch('/api/quotations', {
    method: 'POST',
    headers: getAuthHeaders(),
    body: JSON.stringify({ ...quotation, items })
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'Failed to add quotation');
  }
  const result = await res.json();
  notify('quotations');
  notify('quotation_items');
  return String(result.id);
};

export const updateQuotation = async (
  id: string,
  quotationData: Partial<Quotation>,
  items?: Omit<QuotationItem, 'id' | 'quotationId' | 'userId' | 'created_at'>[]
) => {
  const res = await fetch(`/api/quotations/${id}`, {
    method: 'PUT',
    headers: getAuthHeaders(),
    body: JSON.stringify({ ...quotationData, items })
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'Failed to update quotation');
  }
  notify('quotations');
  notify('quotation_items');
};

export const deleteQuotation = async (id: string | number) => {
  const res = await fetch(`/api/quotations/${id}`, {
    method: 'DELETE',
    headers: getAuthHeaders()
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'Failed to delete quotation');
  }
  notify('quotations');
  notify('quotation_items');
};

// --- Activity Logs ---
export const subscribeToActivityLogs = (
  userId: string | number, 
  callback: (data: any[]) => void
) => {
  return createSubscription(
    'user_activity',
    async () => {
      const res = await fetch('/api/user/activity', { headers: getAuthHeaders() });
      if (!res.ok) return [];
      return await res.json();
    },
    callback
  );
};

export const subscribeToAllActivityLogs = (callback: (data: any[]) => void) => {
  return createSubscription(
    'admin_activity',
    async () => {
      const res = await fetch('/api/admin/activity', { headers: getAuthHeaders() });
      if (!res.ok) return [];
      return await res.json();
    },
    callback
  );
};

export const logActivity = async (
  userId: string | number, 
  userName: string, 
  userEmail: string, 
  action: string, 
  details: string
) => {
  // Activity is automatically logged by backend SQLite endpoints
};

// --- User Management (Admin) ---
export const subscribeToUsers = (callback: (data: any[]) => void) => {
  return createSubscription(
    'admin_users',
    async () => {
      const res = await fetch('/api/admin/users', { headers: getAuthHeaders() });
      if (!res.ok) return [];
      const data = await res.json();
      return (data || []).map((u: any) => ({
        ...u,
        id: String(u.id)
      }));
    },
    callback
  );
};

export const updateUserStatus = async (userId: string | number, status: string) => {
  const res = await fetch(`/api/admin/users/${userId}/status`, {
    method: 'PUT',
    headers: getAuthHeaders(),
    body: JSON.stringify({ status })
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'Failed to update user status');
  }
  notify('admin_users');
  notify('admin_activity');
};

export const adminCreateUser = async (userData: any) => {
  const res = await fetch('/api/admin/users', {
    method: 'POST',
    headers: getAuthHeaders(),
    body: JSON.stringify(userData)
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'Failed to create user');
  }
  notify('admin_users');
  notify('admin_activity');
};

export const adminUpdateUser = async (userId: string | number, userData: any) => {
  const res = await fetch(`/api/admin/users/${userId}`, {
    method: 'PUT',
    headers: getAuthHeaders(),
    body: JSON.stringify(userData)
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'Failed to update user');
  }
  notify('admin_users');
  notify('admin_activity');
};

export const adminDeleteUser = async (userId: string | number) => {
  const res = await fetch(`/api/admin/users/${userId}`, {
    method: 'DELETE',
    headers: getAuthHeaders()
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'Failed to delete user');
  }
  notify('admin_users');
  notify('admin_activity');
};

// --- Role Permissions ---
export const subscribeToRolePermissions = (callback: (data: any[]) => void) => {
  return createSubscription(
    'role_permissions',
    async () => {
      const res = await fetch('/api/admin/role-permissions', { headers: getAuthHeaders() });
      if (!res.ok) return [];
      return await res.json();
    },
    callback
  );
};

export const updateRolePermissions = async (role: string, permissions: string[]) => {
  const res = await fetch(`/api/admin/role-permissions/${encodeURIComponent(role)}`, {
    method: 'PUT',
    headers: getAuthHeaders(),
    body: JSON.stringify({ permissions })
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'Failed to update role permissions');
  }
  notify('role_permissions');
};

export const deleteRole = async (role: string) => {
  const res = await fetch(`/api/admin/role-permissions/${encodeURIComponent(role)}`, {
    method: 'DELETE',
    headers: getAuthHeaders()
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'Failed to delete role');
  }
  notify('role_permissions');
};

export const renameRole = async (oldRole: string, newRole: string) => {
  const res = await fetch(`/api/admin/role-permissions/rename/${encodeURIComponent(oldRole)}`, {
    method: 'PUT',
    headers: getAuthHeaders(),
    body: JSON.stringify({ newRole })
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'Failed to rename role');
  }
  notify('role_permissions');
  notify('admin_users');
};

// --- Demo Data ---
export const loadDemoData = async (userId: string | number) => {
  const res = await fetch('/api/demo/load', {
    method: 'POST',
    headers: getAuthHeaders()
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'Failed to load demo data');
  }
  notify('transactions');
  notify('budgets');
  notify('categories');
};

export const deleteDemoData = async (userId: string | number) => {
  const res = await fetch('/api/demo/clear', {
    method: 'POST',
    headers: getAuthHeaders()
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'Failed to clear demo data');
  }
  notify('transactions');
};
