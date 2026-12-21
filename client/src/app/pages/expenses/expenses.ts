import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormBuilder, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { ApiService } from '../../core/api.service';
import { apiError, DmyPipe, InrPipe, nullify, todayIso } from '../../core/format';
import { Expense, PAYMENT_METHOD_LABEL, PaymentMethod } from '../../core/models';
import { ToastService } from '../../core/toast.service';
import { Icon } from '../../shared/icon';
import { Modal } from '../../shared/modal';

const SUGGESTED_CATEGORIES = ['Software & subscriptions', 'Hosting & domains', 'Hardware', 'Internet & phone', 'Travel', 'Professional fees', 'Office', 'Other'];

@Component({
  selector: 'app-expenses',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, FormsModule, InrPipe, DmyPipe, Icon, Modal],
  template: `
    <div class="flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 class="page-title">Expenses</h1>
        <p class="page-sub">{{ rows().length }} expense(s) · Total {{ total() | inr }}</p>
      </div>
      <button class="btn-primary" (click)="open()"><app-icon name="plus" [size]="16" /> Add expense</button>
    </div>

    <div class="card mt-6 flex flex-wrap items-end gap-3 p-4">
      <div class="min-w-48 flex-1">
        <label class="label" for="q">Search</label>
        <input id="q" class="input" placeholder="Description or vendor" [(ngModel)]="q" (ngModelChange)="reload()" />
      </div>
      <div class="w-52">
        <label class="label" for="cat">Category</label>
        <select id="cat" class="input" [(ngModel)]="category" (ngModelChange)="reload()">
          <option value="">All</option>
          @for (c of categories(); track c) {
            <option [value]="c">{{ c }}</option>
          }
        </select>
      </div>
      <div>
        <label class="label" for="from">From</label>
        <input id="from" type="date" class="input" [(ngModel)]="from" (ngModelChange)="reload()" />
      </div>
      <div>
        <label class="label" for="to">To</label>
        <input id="to" type="date" class="input" [(ngModel)]="to" (ngModelChange)="reload()" />
      </div>
    </div>

    <div class="card mt-4 overflow-x-auto">
      <table class="table">
        <thead>
          <tr>
            <th>Date</th>
            <th>Description</th>
            <th>Category</th>
            <th>Method</th>
            <th class="text-right">Amount</th>
            <th class="w-24"></th>
          </tr>
        </thead>
        <tbody>
          @for (e of rows(); track e.id) {
            <tr>
              <td class="whitespace-nowrap text-slate-500">{{ e.expenseDate | dmy }}</td>
              <td>
                <p class="font-medium text-navy-900">{{ e.description }}</p>
                @if (e.vendor) {
                  <p class="text-xs text-slate-500">{{ e.vendor }}</p>
                }
              </td>
              <td><span class="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700">{{ e.category }}</span></td>
              <td class="text-slate-600">{{ methodLabel[e.paymentMethod] }}</td>
              <td class="num text-right font-medium">{{ e.amount | inr }}</td>
              <td class="text-right whitespace-nowrap">
                <button class="rounded p-1.5 text-slate-400 hover:bg-slate-100 hover:text-navy-800" (click)="open(e)" aria-label="Edit"><app-icon name="edit" [size]="16" /></button>
                <button class="rounded p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600" (click)="remove(e)" aria-label="Delete"><app-icon name="trash" [size]="16" /></button>
              </td>
            </tr>
          } @empty {
            <tr><td colspan="6" class="py-12 text-center text-slate-500">{{ loading() ? 'Loading…' : 'No expenses recorded.' }}</td></tr>
          }
        </tbody>
      </table>
    </div>

    @if (editing() !== undefined) {
      <app-modal [title]="editing() ? 'Edit expense' : 'Add expense'" (closed)="editing.set(undefined)">
        <form [formGroup]="form" (ngSubmit)="save()" class="space-y-4">
          <div class="grid grid-cols-2 gap-4">
            <div>
              <label class="label" for="date">Date *</label>
              <input id="date" type="date" class="input" formControlName="expenseDate" />
            </div>
            <div>
              <label class="label" for="amount">Amount (₹) *</label>
              <input id="amount" class="input num text-right" inputmode="decimal" formControlName="amount" />
            </div>
          </div>
          <div>
            <label class="label" for="desc">Description *</label>
            <input id="desc" class="input" formControlName="description" />
          </div>
          <div class="grid grid-cols-2 gap-4">
            <div>
              <label class="label" for="category">Category *</label>
              <input id="category" class="input" formControlName="category" list="expense-categories" />
              <datalist id="expense-categories">
                @for (c of allCategories(); track c) {
                  <option [value]="c"></option>
                }
              </datalist>
            </div>
            <div>
              <label class="label" for="vendor">Vendor</label>
              <input id="vendor" class="input" formControlName="vendor" />
            </div>
          </div>
          <div class="grid grid-cols-2 gap-4">
            <div>
              <label class="label" for="method">Paid via</label>
              <select id="method" class="input" formControlName="paymentMethod">
                @for (m of methods; track m) {
                  <option [value]="m">{{ methodLabel[m] }}</option>
                }
              </select>
            </div>
            <div>
              <label class="label" for="ref">Reference</label>
              <input id="ref" class="input" formControlName="reference" />
            </div>
          </div>
          <div>
            <label class="label" for="notes">Notes</label>
            <textarea id="notes" class="input" rows="2" formControlName="notes"></textarea>
          </div>
          <div class="flex justify-end gap-2">
            <button type="button" class="btn-secondary" (click)="editing.set(undefined)">Cancel</button>
            <button type="submit" class="btn-primary" [disabled]="saving()">Save</button>
          </div>
        </form>
      </app-modal>
    }
  `,
})
export class ExpensesPage {
  private api = inject(ApiService);
  private toast = inject(ToastService);
  private fb = inject(FormBuilder).nonNullable;

  protected readonly rows = signal<Expense[]>([]);
  protected readonly categories = signal<string[]>([]);
  protected readonly loading = signal(true);
  protected readonly saving = signal(false);
  protected readonly editing = signal<Expense | null | undefined>(undefined);
  protected readonly methodLabel = PAYMENT_METHOD_LABEL;
  protected readonly methods = Object.keys(PAYMENT_METHOD_LABEL) as PaymentMethod[];
  protected readonly allCategories = computed(() => [...new Set([...SUGGESTED_CATEGORIES, ...this.categories()])].sort());
  protected readonly total = computed(() => this.rows().reduce((s, r) => s + Math.round(Number(r.amount) * 100), 0) / 100);

  protected q = '';
  protected category = '';
  protected from = '';
  protected to = '';
  private timer?: ReturnType<typeof setTimeout>;

  protected readonly form = this.fb.group({
    expenseDate: [todayIso(), Validators.required],
    category: ['', Validators.required],
    description: ['', Validators.required],
    vendor: [''],
    amount: ['', [Validators.required, Validators.pattern(/^\d+(\.\d{1,2})?$/)]],
    paymentMethod: this.fb.control<PaymentMethod>('bank_transfer'),
    reference: [''],
    notes: [''],
  });

  constructor() {
    this.load();
  }

  protected reload() {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.load(), 250);
  }

  private load() {
    // Only feeds the category suggestions; a failure here shows up via listExpenses below.
    this.api.expenseCategories().subscribe({ next: (c) => this.categories.set(c), error: () => this.categories.set([]) });
    this.api.listExpenses({ q: this.q, category: this.category, from: this.from, to: this.to }).subscribe({
      next: (r) => {
        this.rows.set(r);
        this.loading.set(false);
      },
      error: (e) => {
        this.loading.set(false);
        this.toast.error(apiError(e));
      },
    });
  }

  protected open(e?: Expense) {
    this.form.reset({ expenseDate: todayIso(), paymentMethod: 'bank_transfer' });
    if (e) this.form.patchValue({ ...e, vendor: e.vendor ?? '', reference: e.reference ?? '', notes: e.notes ?? '' });
    this.editing.set(e ?? null);
  }

  protected save() {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const body = nullify(this.form.getRawValue());
    const current = this.editing();
    this.saving.set(true);
    (current ? this.api.updateExpense(current.id, body) : this.api.createExpense(body)).subscribe({
      next: () => {
        this.saving.set(false);
        this.editing.set(undefined);
        this.toast.success('Expense saved');
        this.load();
      },
      error: (err) => {
        this.saving.set(false);
        this.toast.error(apiError(err));
      },
    });
  }

  protected remove(e: Expense) {
    if (!confirm(`Delete expense "${e.description}"?`)) return;
    this.api.deleteExpense(e.id).subscribe({
      next: () => {
        this.toast.success('Expense deleted');
        this.load();
      },
      error: (err) => this.toast.error(apiError(err)),
    });
  }
}
