import { Routes } from '@angular/router';

export const routes: Routes = [
  { path: '', loadComponent: () => import('./pages/dashboard/dashboard').then((m) => m.DashboardPage), title: 'Dashboard' },
  { path: 'invoices', loadComponent: () => import('./pages/invoices/invoice-list').then((m) => m.InvoiceListPage), title: 'Invoices' },
  { path: 'invoices/new', loadComponent: () => import('./pages/invoices/invoice-form').then((m) => m.InvoiceFormPage), title: 'New invoice' },
  { path: 'invoices/:id', loadComponent: () => import('./pages/invoices/invoice-view').then((m) => m.InvoiceViewPage), title: 'Invoice' },
  { path: 'invoices/:id/edit', loadComponent: () => import('./pages/invoices/invoice-form').then((m) => m.InvoiceFormPage), title: 'Edit invoice' },
  { path: 'payments', loadComponent: () => import('./pages/payments/payments').then((m) => m.PaymentsPage), title: 'Payments' },
  { path: 'clients', loadComponent: () => import('./pages/clients/clients').then((m) => m.ClientsPage), title: 'Clients' },
  { path: 'services', loadComponent: () => import('./pages/services/services').then((m) => m.ServicesPage), title: 'Services' },
  { path: 'expenses', loadComponent: () => import('./pages/expenses/expenses').then((m) => m.ExpensesPage), title: 'Expenses' },
  { path: 'reports', loadComponent: () => import('./pages/reports/reports').then((m) => m.ReportsPage), title: 'Reports' },
  { path: 'settings', loadComponent: () => import('./pages/settings/settings').then((m) => m.SettingsPage), title: 'Settings' },
  { path: '**', redirectTo: '' },
];
