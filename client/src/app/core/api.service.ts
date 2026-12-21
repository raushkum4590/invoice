import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';
import {
  BusinessSettings,
  CalculatedTotals,
  Client,
  ClientListItem,
  Dashboard,
  Expense,
  InvoiceDetail,
  InvoiceInput,
  InvoiceListItem,
  PaymentListItem,
  RevenueReport,
  Service,
  TaxMode,
} from './models';

type Params = Record<string, string | number | undefined | null>;

/** Thin typed wrapper over the Express REST API. The browser never talks to the database. */
@Injectable({ providedIn: 'root' })
export class ApiService {
  private http = inject(HttpClient);
  private base = environment.apiBase;

  private params(p: Params = {}): HttpParams {
    let hp = new HttpParams();
    for (const [k, v] of Object.entries(p)) if (v !== undefined && v !== null && v !== '') hp = hp.set(k, String(v));
    return hp;
  }

  // Settings
  getSettings() {
    return this.http.get<BusinessSettings>(`${this.base}/settings`);
  }
  saveSettings(body: BusinessSettings) {
    return this.http.put<BusinessSettings>(`${this.base}/settings`, body);
  }

  // Clients
  listClients(q?: string) {
    return this.http.get<ClientListItem[]>(`${this.base}/clients`, { params: this.params({ q }) });
  }
  createClient(body: Partial<Client>) {
    return this.http.post<Client>(`${this.base}/clients`, body);
  }
  updateClient(id: number, body: Partial<Client>) {
    return this.http.put<Client>(`${this.base}/clients/${id}`, body);
  }
  deleteClient(id: number) {
    return this.http.delete<void>(`${this.base}/clients/${id}`);
  }

  // Services
  listServices() {
    return this.http.get<Service[]>(`${this.base}/services`);
  }
  createService(body: Partial<Service>) {
    return this.http.post<Service>(`${this.base}/services`, body);
  }
  updateService(id: number, body: Partial<Service>) {
    return this.http.put<Service>(`${this.base}/services/${id}`, body);
  }
  deleteService(id: number) {
    return this.http.delete<void>(`${this.base}/services/${id}`);
  }

  // Invoices
  listInvoices(filters: Params = {}) {
    return this.http.get<InvoiceListItem[]>(`${this.base}/invoices`, { params: this.params(filters) });
  }
  getInvoice(id: number) {
    return this.http.get<InvoiceDetail>(`${this.base}/invoices/${id}`);
  }
  nextInvoiceNumber(date?: string) {
    return this.http.get<{ invoiceNumber: string }>(`${this.base}/invoices/next-number`, {
      params: this.params({ date }),
    });
  }
  calculate(body: { taxMode: TaxMode; taxRate: string; items: { amount: string }[] }) {
    return this.http.post<CalculatedTotals>(`${this.base}/invoices/calculate`, body);
  }
  createInvoice(body: InvoiceInput) {
    return this.http.post<InvoiceDetail>(`${this.base}/invoices`, body);
  }
  updateInvoice(id: number, body: InvoiceInput) {
    return this.http.put<InvoiceDetail>(`${this.base}/invoices/${id}`, body);
  }
  setInvoiceStatus(id: number, status: 'draft' | 'sent' | 'cancelled') {
    return this.http.patch<InvoiceDetail>(`${this.base}/invoices/${id}/status`, { status });
  }
  deleteInvoice(id: number) {
    return this.http.delete<void>(`${this.base}/invoices/${id}`);
  }
  downloadInvoicePdf(id: number): Observable<Blob> {
    return this.http.get(`${this.base}/invoices/${id}/pdf`, { responseType: 'blob' });
  }

  // Payments
  addPayment(invoiceId: number, body: { paymentDate: string; amount: string; method: string; reference: string | null; notes: string | null }) {
    return this.http.post<InvoiceDetail>(`${this.base}/invoices/${invoiceId}/payments`, body);
  }
  listPayments(filters: Params = {}) {
    return this.http.get<PaymentListItem[]>(`${this.base}/payments`, { params: this.params(filters) });
  }
  deletePayment(id: number) {
    return this.http.delete<void>(`${this.base}/payments/${id}`);
  }

  // Expenses
  listExpenses(filters: Params = {}) {
    return this.http.get<Expense[]>(`${this.base}/expenses`, { params: this.params(filters) });
  }
  expenseCategories() {
    return this.http.get<string[]>(`${this.base}/expenses/categories`);
  }
  createExpense(body: Partial<Expense>) {
    return this.http.post<Expense>(`${this.base}/expenses`, body);
  }
  updateExpense(id: number, body: Partial<Expense>) {
    return this.http.put<Expense>(`${this.base}/expenses/${id}`, body);
  }
  deleteExpense(id: number) {
    return this.http.delete<void>(`${this.base}/expenses/${id}`);
  }

  // Reports
  dashboard() {
    return this.http.get<Dashboard>(`${this.base}/reports/dashboard`);
  }
  revenue(from?: string, to?: string) {
    return this.http.get<RevenueReport>(`${this.base}/reports/revenue`, { params: this.params({ from, to }) });
  }
}
