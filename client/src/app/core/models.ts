/** Money values travel as fixed 2-decimal strings (e.g. "1250.00") to avoid float drift. */
export type Money = string;
export type TaxMode = 'none' | 'igst' | 'cgst_sgst';
export type InvoiceStatus = 'draft' | 'sent' | 'partially_paid' | 'paid' | 'cancelled';
export type PaymentMethod = 'bank_transfer' | 'upi' | 'cash' | 'cheque' | 'card' | 'other';

export interface BusinessSettings {
  freelancerName: string;
  tagline: string | null;
  email: string | null;
  phone: string | null;
  address: string | null;
  pan: string | null;
  gstRegistered: boolean;
  gstin: string | null;
  defaultTaxMode: TaxMode;
  defaultTaxRate: string;
  defaultTaxLabel: string;
  invoicePrefix: string;
  nextInvoiceSeq: number;
  defaultDueDays: number;
  bankAccountName: string | null;
  bankName: string | null;
  bankAccountNumber: string | null;
  bankIfsc: string | null;
  bankBranch: string | null;
  upiId: string | null;
  defaultTerms: string | null;
  defaultNotes: string | null;
  signatoryName: string | null;
  signatoryTitle: string | null;
  signatureImage: string | null;
}

export interface Client {
  id: number;
  name: string;
  shortName: string | null;
  contactPerson: string | null;
  email: string | null;
  phone: string | null;
  address: string | null;
  state: string | null;
  gstin: string | null;
  pan: string | null;
  notes: string | null;
  isActive: boolean;
}

export interface ClientListItem extends Client {
  invoiceCount: number;
  totalBilled: Money;
  outstanding: Money;
}

export interface Service {
  id: number;
  name: string;
  description: string | null;
  sacCode: string | null;
  defaultUnitPrice: Money;
  unitLabel: string | null;
  isActive: boolean;
}

/** An invoice line: service name, optional short description, and its total amount. */
export interface InvoiceItem {
  id?: number;
  serviceId: number | null;
  title: string;
  description: string | null;
  sacCode: string | null;
  amount: Money;
}

export interface Payment {
  id: number;
  invoiceId: number;
  paymentDate: string;
  amount: Money;
  method: PaymentMethod;
  reference: string | null;
  notes: string | null;
}

export interface PaymentListItem extends Payment {
  invoiceNumber: string;
  clientName: string;
}

export interface InvoiceListItem {
  id: number;
  invoiceNumber: string;
  clientId: number;
  clientName: string;
  issueDate: string;
  dueDate: string | null;
  status: InvoiceStatus;
  total: Money;
  amountPaid: Money;
  balanceDue: Money;
  isOverdue: boolean;
}

export interface InvoiceDetail {
  id: number;
  invoiceNumber: string;
  clientId: number;
  client: Client;
  issueDate: string;
  dueDate: string | null;
  status: InvoiceStatus;
  taxMode: TaxMode;
  taxLabel: string;
  taxRate: string;
  subtotal: Money;
  cgstAmount: Money;
  sgstAmount: Money;
  igstAmount: Money;
  taxTotal: Money;
  total: Money;
  amountPaid: Money;
  balanceDue: Money;
  amountInWords: string;
  isOverdue: boolean;
  notes: string | null;
  terms: string | null;
  items: InvoiceItem[];
  payments: Payment[];
}

export interface InvoiceInput {
  invoiceNumber?: string | null;
  clientId: number;
  issueDate: string;
  dueDate: string | null;
  taxMode: TaxMode;
  taxLabel: string;
  taxRate: string;
  notes: string | null;
  terms: string | null;
  items: Omit<InvoiceItem, 'id'>[];
}

export interface CalculatedTotals {
  lines: { amount: Money }[];
  subtotal: Money;
  cgstAmount: Money;
  sgstAmount: Money;
  igstAmount: Money;
  taxTotal: Money;
  total: Money;
  amountInWords: string;
}

export interface Expense {
  id: number;
  expenseDate: string;
  category: string;
  description: string;
  vendor: string | null;
  amount: Money;
  paymentMethod: PaymentMethod;
  reference: string | null;
  notes: string | null;
}

export interface MonthlyRow {
  month: string;
  invoiced: Money;
  received: Money;
  expenses: Money;
  net: Money;
}

export interface Dashboard {
  totals: {
    invoiced: Money;
    invoiceCount: number;
    received: Money;
    outstanding: Money;
    overdue: Money;
    overdueCount: number;
    expenses: Money;
    net: Money;
  };
  statusCounts: Partial<Record<InvoiceStatus, number>>;
  recentInvoices: (Omit<InvoiceListItem, 'clientId'>)[];
  monthly: MonthlyRow[];
}

export interface RevenueReport {
  from: string;
  to: string;
  summary: { invoiced: Money; received: Money; expenses: Money; net: Money };
  tax: { subtotal: Money; cgst: Money; sgst: Money; igst: Money; taxTotal: Money; total: Money };
  monthly: MonthlyRow[];
  byClient: { clientId: number; clientName: string; invoiceCount: number; invoiced: Money; received: Money }[];
  byService: { title: string; lineCount: number; amount: Money }[];
  expensesByCategory: { category: string; amount: Money; count: number }[];
}

export const STATUS_LABEL: Record<InvoiceStatus, string> = {
  draft: 'Draft',
  sent: 'Sent',
  partially_paid: 'Partially paid',
  paid: 'Paid',
  cancelled: 'Cancelled',
};

export const PAYMENT_METHOD_LABEL: Record<PaymentMethod, string> = {
  bank_transfer: 'Bank transfer',
  upi: 'UPI',
  cash: 'Cash',
  cheque: 'Cheque',
  card: 'Card',
  other: 'Other',
};

export const TAX_MODE_LABEL: Record<TaxMode, string> = {
  none: 'No tax',
  igst: 'IGST (inter-state)',
  cgst_sgst: 'CGST + SGST (intra-state)',
};
