import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormArray, FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { catchError, debounceTime, forkJoin, of, switchMap } from 'rxjs';
import { ApiService } from '../../core/api.service';
import { apiError, InrPipe, todayIso } from '../../core/format';
import {
  BusinessSettings,
  CalculatedTotals,
  ClientListItem,
  InvoiceDetail,
  InvoiceInput,
  Service,
  TAX_MODE_LABEL,
  TaxMode,
} from '../../core/models';
import { ToastService } from '../../core/toast.service';
import { Icon } from '../../shared/icon';

const DECIMAL = /^\d+(\.\d{1,2})?$/;

const lineAmount = (i: Record<string, unknown>): string => String(i['amount'] ?? '').trim();

@Component({
  selector: 'app-invoice-form',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, RouterLink, InrPipe, Icon],
  template: `
    <div class="flex flex-wrap items-end justify-between gap-4">
      <div>
        <a [routerLink]="id() ? ['/invoices', id()] : '/invoices'" class="mb-2 inline-flex items-center gap-1 text-sm text-slate-500 hover:text-navy-800">
          <app-icon name="back" [size]="16" /> Back
        </a>
        <h1 class="page-title">{{ id() ? 'Edit invoice' : 'New invoice' }}</h1>
        <p class="page-sub">
          @if (id()) {
            {{ existing()?.invoiceNumber }}
          } @else {
            Will be numbered <span class="font-medium text-navy-800">{{ nextNumber() || '…' }}</span> on save
          }
        </p>
      </div>
    </div>

    @if (loadError()) {
      <div class="card mt-6 border-red-200 bg-red-50 p-4 text-sm text-red-700">{{ loadError() }}</div>
    }

    <form [formGroup]="form" (ngSubmit)="save()" class="mt-6 grid grid-cols-1 gap-6 xl:grid-cols-3">
      <div class="space-y-6 xl:col-span-2">
        <!-- Details -->
        <section class="card p-5">
          <h2 class="font-semibold text-navy-900">Details</h2>
          <div class="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div class="sm:col-span-3">
              <label class="label" for="clientId">Client *</label>
              <select id="clientId" class="input" formControlName="clientId">
                <option [ngValue]="null" disabled>Select a client</option>
                @for (c of clients(); track c.id) {
                  <option [ngValue]="c.id">{{ c.name }}{{ c.shortName ? ' (' + c.shortName + ')' : '' }}</option>
                }
              </select>
              @if (form.controls.clientId.touched && form.controls.clientId.invalid) {
                <p class="field-error">Choose a client. <a routerLink="/clients" class="underline">Add clients here.</a></p>
              }
            </div>
            <div>
              <label class="label" for="invoiceNumber">Invoice number</label>
              <input
                id="invoiceNumber"
                class="input"
                formControlName="invoiceNumber"
                maxlength="60"
                [placeholder]="id() ? existing()?.invoiceNumber ?? '' : nextNumber() || 'Auto'"
              />
              @if (!id()) {
                <p class="mt-1 text-xs text-slate-500">Leave blank to use the next number automatically.</p>
              }
            </div>
            <div>
              <label class="label" for="issueDate">Invoice date *</label>
              <input id="issueDate" type="date" class="input" formControlName="issueDate" />
            </div>
          </div>
        </section>

        <!-- Items -->
        <section class="card p-5">
          <div class="flex flex-wrap items-center justify-between gap-3">
            <h2 class="font-semibold text-navy-900">Line items</h2>
            <div class="flex flex-wrap gap-2">
              <select class="input !w-auto !py-1.5 text-sm" #svc (change)="addService(svc.value); svc.value = ''">
                <option value="">+ Add from services…</option>
                @for (s of activeServices(); track s.id) {
                  <option [value]="s.id">{{ s.name }}</option>
                }
              </select>
              <button type="button" class="btn-secondary btn-sm" (click)="addItem()"><app-icon name="plus" [size]="14" /> Blank line</button>
            </div>
          </div>

          <div formArrayName="items" class="mt-4 space-y-4">
            @for (item of items.controls; track item; let i = $index) {
              <div [formGroupName]="i" class="rounded-xl border border-slate-200 p-4">
                <div class="flex items-start gap-3">
                  <span class="mt-2 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-navy-50 text-xs font-semibold text-navy-700">{{ i + 1 }}</span>
                  <div class="grid flex-1 grid-cols-2 gap-3 sm:grid-cols-12">
                    <div class="col-span-2 sm:col-span-8">
                      <label class="label">Service name *</label>
                      <input class="input" formControlName="title" placeholder="e.g. Donor Track Development" />
                    </div>
                    <div class="col-span-2 sm:col-span-4">
                      <label class="label">Amount (₹) *</label>
                      <input class="input num text-right font-semibold" inputmode="decimal" formControlName="amount" placeholder="0.00" />
                    </div>
                    <div class="col-span-2 sm:col-span-8">
                      <label class="label">Short description</label>
                      <textarea class="input" rows="2" formControlName="description" placeholder="Optional: scope, milestone, period…"></textarea>
                    </div>
                    <div class="col-span-2 sm:col-span-4">
                      <label class="label">SAC code</label>
                      <input class="input" formControlName="sacCode" placeholder="Optional" />
                    </div>
                  </div>
                  <button type="button" class="mt-6 rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600 disabled:opacity-30"
                    (click)="removeItem(i)" [disabled]="items.length === 1" aria-label="Remove line">
                    <app-icon name="trash" [size]="16" />
                  </button>
                </div>
                @if (item.touched && item.invalid) {
                  <p class="field-error ml-9">Service name and amount are required. The amount must be a number with at most 2 decimals.</p>
                }
              </div>
            }
          </div>
        </section>

        <!-- Notes -->
        <section class="card p-5">
          <h2 class="font-semibold text-navy-900">Notes & terms</h2>
          <div class="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label class="label" for="notes">Notes</label>
              <textarea id="notes" class="input" rows="4" formControlName="notes"></textarea>
            </div>
            <div>
              <label class="label" for="terms">Terms</label>
              <textarea id="terms" class="input" rows="4" formControlName="terms"></textarea>
            </div>
          </div>
        </section>
      </div>

      <!-- Sidebar: tax + totals -->
      <aside class="space-y-6">
        <section class="card p-5">
          <h2 class="font-semibold text-navy-900">Tax</h2>
          <div class="mt-4 space-y-4">
            <div>
              <label class="label" for="taxMode">Tax type</label>
              <select id="taxMode" class="input" formControlName="taxMode">
                @for (m of taxModes; track m) {
                  <option [value]="m">{{ taxModeLabel[m] }}</option>
                }
              </select>
            </div>
            @if (form.controls.taxMode.value !== 'none') {
              <div class="grid grid-cols-2 gap-3">
                <div>
                  <label class="label" for="taxRate">Rate (%)</label>
                  <input id="taxRate" class="input num text-right" inputmode="decimal" formControlName="taxRate" />
                </div>
                <div>
                  <label class="label" for="taxLabel">Label</label>
                  <input id="taxLabel" class="input" formControlName="taxLabel" />
                </div>
              </div>
              @if (!settings()?.gstRegistered) {
                <p class="rounded-lg bg-amber-50 p-3 text-xs text-amber-800">
                  GST registration is not set in <a routerLink="/settings" class="font-medium underline">Settings</a>. Only charge GST if you are registered.
                </p>
              }
              @if (form.controls.taxMode.value === 'cgst_sgst') {
                <p class="text-xs text-slate-500">Rate is the combined rate; it is split equally into CGST and SGST.</p>
              }
            }
          </div>
        </section>

        <section class="card overflow-hidden xl:sticky xl:top-6">
          <div class="space-y-2 p-5 text-sm">
            <div class="flex justify-between"><span class="text-slate-500">Subtotal</span><span class="num">{{ totals()?.subtotal ?? '0' | inr }}</span></div>
            @if (form.controls.taxMode.value === 'igst') {
              <div class="flex justify-between"><span class="text-slate-500">IGST</span><span class="num">{{ totals()?.igstAmount ?? '0' | inr }}</span></div>
            }
            @if (form.controls.taxMode.value === 'cgst_sgst') {
              <div class="flex justify-between"><span class="text-slate-500">CGST</span><span class="num">{{ totals()?.cgstAmount ?? '0' | inr }}</span></div>
              <div class="flex justify-between"><span class="text-slate-500">SGST</span><span class="num">{{ totals()?.sgstAmount ?? '0' | inr }}</span></div>
            }
          </div>
          <div class="flex items-center justify-between bg-navy-900 px-5 py-4 text-white">
            <span class="font-medium">Grand total</span>
            <span class="num text-xl font-semibold">{{ totals()?.total ?? '0' | inr }}</span>
          </div>
          @if (totals()?.amountInWords) {
            <p class="border-t border-slate-100 px-5 py-3 text-xs text-slate-500 italic">{{ totals()?.amountInWords }}</p>
          }
          @if (calcError()) {
            <p class="px-5 pb-3 text-xs text-red-600">{{ calcError() }}</p>
          }
          <div class="flex gap-2 border-t border-slate-100 p-4">
            <a [routerLink]="id() ? ['/invoices', id()] : '/invoices'" class="btn-secondary flex-1">Cancel</a>
            <button type="submit" class="btn-primary flex-1" [disabled]="saving()">{{ saving() ? 'Saving…' : 'Save invoice' }}</button>
          </div>
        </section>
      </aside>
    </form>
  `,
})
export class InvoiceFormPage implements OnInit {
  /** Bound from the route param when editing. */
  readonly id = input<string>();

  private api = inject(ApiService);
  private fb = inject(FormBuilder).nonNullable;
  private router = inject(Router);
  private toast = inject(ToastService);
  private destroyRef = inject(DestroyRef);

  protected readonly clients = signal<ClientListItem[]>([]);
  protected readonly services = signal<Service[]>([]);
  protected readonly settings = signal<BusinessSettings | null>(null);
  protected readonly existing = signal<InvoiceDetail | null>(null);
  protected readonly totals = signal<CalculatedTotals | null>(null);
  protected readonly nextNumber = signal('');
  protected readonly saving = signal(false);
  protected readonly loadError = signal<string | null>(null);
  protected readonly calcError = signal<string | null>(null);
  protected readonly activeServices = computed(() => this.services().filter((s) => s.isActive));

  protected readonly taxModes: TaxMode[] = ['none', 'igst', 'cgst_sgst'];
  protected readonly taxModeLabel = TAX_MODE_LABEL;

  protected readonly form = this.fb.group({
    invoiceNumber: ['', Validators.maxLength(60)],
    clientId: this.fb.control<number | null>(null, Validators.required),
    issueDate: [todayIso(), Validators.required],
    taxMode: this.fb.control<TaxMode>('none'),
    taxLabel: ['GST', Validators.required],
    taxRate: ['0', [Validators.required, Validators.pattern(DECIMAL), Validators.max(100)]],
    notes: [''],
    terms: [''],
    items: this.fb.array<FormGroup>([]),
  });

  get items(): FormArray<FormGroup> {
    return this.form.controls.items;
  }

  ngOnInit() {
    const editId = this.id() ? Number(this.id()) : null;
    forkJoin({
      clients: this.api.listClients(),
      services: this.api.listServices(),
      settings: this.api.getSettings(),
      invoice: editId ? this.api.getInvoice(editId) : of(null),
    }).subscribe({
      next: ({ clients, services, settings, invoice }) => {
        this.clients.set(clients);
        this.services.set(services);
        this.settings.set(settings);
        if (invoice) this.patchFromInvoice(invoice);
        else this.applyDefaults(settings, clients);
        this.watchTotals();
      },
      error: (e) => this.loadError.set(apiError(e)),
    });

    if (!editId) {
      this.form.controls.issueDate.valueChanges
        .pipe(
          debounceTime(200),
          switchMap((d) => this.api.nextInvoiceNumber(d || undefined).pipe(catchError(() => of({ invoiceNumber: '' })))),
          takeUntilDestroyed(this.destroyRef),
        )
        .subscribe((r) => this.nextNumber.set(r.invoiceNumber));
      this.api.nextInvoiceNumber(this.form.controls.issueDate.value).subscribe({
        next: (r) => this.nextNumber.set(r.invoiceNumber),
        error: () => this.nextNumber.set(''),
      });
    }
  }

  private applyDefaults(s: BusinessSettings, clients: ClientListItem[]) {
    this.form.patchValue({
      issueDate: todayIso(),
      taxMode: s.defaultTaxMode,
      taxLabel: s.defaultTaxLabel,
      taxRate: s.defaultTaxRate,
      notes: s.defaultNotes ?? '',
      terms: s.defaultTerms ?? '',
      clientId: clients.filter((c) => c.isActive).length === 1 ? clients.find((c) => c.isActive)!.id : null,
    });
    this.addItem();
  }

  private patchFromInvoice(inv: InvoiceDetail) {
    this.existing.set(inv);
    this.form.patchValue({
      invoiceNumber: inv.invoiceNumber,
      clientId: inv.clientId,
      issueDate: inv.issueDate,
      taxMode: inv.taxMode,
      taxLabel: inv.taxLabel,
      taxRate: inv.taxRate,
      notes: inv.notes ?? '',
      terms: inv.terms ?? '',
    });
    for (const it of inv.items) this.items.push(this.itemGroup(it));
    if (inv.status === 'cancelled') this.form.disable();
  }

  private itemGroup(v: Partial<{ serviceId: number | null; title: string; description: string | null; sacCode: string | null; amount: string }> = {}) {
    return this.fb.group({
      serviceId: this.fb.control<number | null>(v.serviceId ?? null),
      title: [v.title ?? '', [Validators.required, Validators.maxLength(200)]],
      description: [v.description ?? ''],
      sacCode: [v.sacCode ?? ''],
      amount: [v.amount ?? '', [Validators.required, Validators.pattern(DECIMAL)]],
    });
  }

  protected addItem() {
    this.items.push(this.itemGroup());
  }

  protected addService(id: string) {
    const s = this.services().find((x) => x.id === Number(id));
    if (!s) return;
    // Replace the first empty line instead of appending, if there is one.
    const blank = this.items.controls.findIndex((g) => !g.value.title);
    const group = this.itemGroup({
      serviceId: s.id,
      title: s.name,
      description: s.description,
      sacCode: s.sacCode,
      // Leave a ₹0 default blank so the user types the real amount.
      amount: Number(s.defaultUnitPrice) > 0 ? s.defaultUnitPrice : '',
    });
    if (blank >= 0) this.items.setControl(blank, group);
    else this.items.push(group);
  }

  protected removeItem(i: number) {
    if (this.items.length > 1) this.items.removeAt(i);
  }

  /** Ask the server for authoritative totals whenever amounts or tax change. */
  private watchTotals() {
    const calc = () => {
      const v = this.form.getRawValue();
      // Only valid amounts are sent; blank/invalid lines count as 0 in the preview.
      const items = v.items.map((i) => ({ amount: lineAmount(i) })).filter((i) => DECIMAL.test(i.amount));
      const rate = DECIMAL.test(v.taxRate) ? v.taxRate : '0';
      return this.api.calculate({ taxMode: v.taxMode, taxRate: rate, items }).pipe(
        catchError((e) => {
          this.calcError.set(apiError(e));
          return of(null);
        }),
      );
    };
    this.form.valueChanges
      .pipe(debounceTime(300), switchMap(calc), takeUntilDestroyed(this.destroyRef))
      .subscribe((t) => {
        if (t) {
          this.calcError.set(null);
          this.totals.set(t);
        }
      });
    calc().subscribe((t) => t && this.totals.set(t));
  }

  protected save() {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.toast.error('Please fix the highlighted fields.');
      return;
    }
    const v = this.form.getRawValue();
    const body: InvoiceInput = {
      invoiceNumber: v.invoiceNumber.trim() || null,
      clientId: v.clientId!,
      issueDate: v.issueDate,
      dueDate: null,
      taxMode: v.taxMode,
      taxLabel: v.taxLabel,
      taxRate: v.taxMode === 'none' ? '0' : v.taxRate,
      notes: v.notes || null,
      terms: v.terms || null,
      items: v.items.map((i) => ({
        serviceId: i['serviceId'] ?? null,
        title: i['title'],
        description: i['description'] || null,
        sacCode: i['sacCode'] || null,
        amount: lineAmount(i),
      })),
    };
    this.saving.set(true);
    const editId = this.id() ? Number(this.id()) : null;
    const req = editId ? this.api.updateInvoice(editId, body) : this.api.createInvoice(body);
    req.subscribe({
      next: (inv) => {
        this.toast.success(`Invoice ${inv.invoiceNumber} saved`);
        this.router.navigate(['/invoices', inv.id]);
      },
      error: (e) => {
        this.saving.set(false);
        this.toast.error(apiError(e));
      },
    });
  }
}
