import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ApiService } from '../../core/api.service';
import { apiError, nullify, todayIso } from '../../core/format';
import { BusinessSettings, TAX_MODE_LABEL, TaxMode } from '../../core/models';
import { ToastService } from '../../core/toast.service';

@Component({
  selector: 'app-settings',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule],
  template: `
    <div>
      <h1 class="page-title">Settings</h1>
      <p class="page-sub">Your business profile, tax configuration and invoice defaults. These appear on every invoice.</p>
    </div>

    <form [formGroup]="form" (ngSubmit)="save()" class="mt-6 space-y-6">
      <section class="card p-5">
        <h2 class="font-semibold text-navy-900">Business profile</h2>
        <div class="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label class="label" for="fn">Name *</label>
            <input id="fn" class="input" formControlName="freelancerName" />
          </div>
          <div>
            <label class="label" for="tag">Tagline</label>
            <input id="tag" class="input" formControlName="tagline" placeholder="e.g. Full-stack Developer" />
          </div>
          <div>
            <label class="label" for="em">Email</label>
            <input id="em" type="email" class="input" formControlName="email" />
          </div>
          <div>
            <label class="label" for="ph">Phone</label>
            <input id="ph" class="input" formControlName="phone" />
          </div>
          <div class="sm:col-span-2">
            <label class="label" for="addr">Address</label>
            <textarea id="addr" class="input" rows="3" formControlName="address"></textarea>
          </div>
          <div>
            <label class="label" for="pan">PAN</label>
            <input id="pan" class="input uppercase" formControlName="pan" />
          </div>
        </div>
      </section>

      <section class="card p-5">
        <h2 class="font-semibold text-navy-900">GST configuration</h2>
        <p class="mt-1 text-sm text-slate-500">Enter your real registration details. Nothing here is pre-filled.</p>
        <div class="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <label class="flex items-center gap-2 text-sm sm:col-span-2">
            <input type="checkbox" class="h-4 w-4 accent-teal-600" formControlName="gstRegistered" /> I am registered under GST
          </label>
          <div>
            <label class="label" for="gstin">GSTIN {{ form.controls.gstRegistered.value ? '*' : '' }}</label>
            <input id="gstin" class="input uppercase" formControlName="gstin" maxlength="15" />
          </div>
          <div></div>
          <div>
            <label class="label" for="dtm">Default tax type</label>
            <select id="dtm" class="input" formControlName="defaultTaxMode">
              @for (m of taxModes; track m) {
                <option [value]="m">{{ taxModeLabel[m] }}</option>
              }
            </select>
          </div>
          <div class="grid grid-cols-2 gap-3">
            <div>
              <label class="label" for="dtr">Default rate (%)</label>
              <input id="dtr" class="input num text-right" inputmode="decimal" formControlName="defaultTaxRate" />
            </div>
            <div>
              <label class="label" for="dtl">Label</label>
              <input id="dtl" class="input" formControlName="defaultTaxLabel" />
            </div>
          </div>
        </div>
      </section>

      <section class="card p-5">
        <h2 class="font-semibold text-navy-900">Invoice numbering & defaults</h2>
        <div class="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div>
            <label class="label" for="pre">Prefix *</label>
            <input id="pre" class="input" formControlName="invoicePrefix" />
          </div>
          <div>
            <label class="label" for="seq">Next number *</label>
            <input id="seq" type="number" min="1" class="input" formControlName="nextInvoiceSeq" />
          </div>
          <p class="text-xs text-slate-500 sm:col-span-3">
            Next invoice: <span class="font-medium text-navy-800">{{ preview() }}</span> · Format: PREFIX-YEAR-NNNN. Numbers already used are skipped automatically.
          </p>
          <div class="sm:col-span-3 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label class="label" for="dn">Default notes</label>
              <textarea id="dn" class="input" rows="3" formControlName="defaultNotes"></textarea>
            </div>
            <div>
              <label class="label" for="dt">Default terms</label>
              <textarea id="dt" class="input" rows="3" formControlName="defaultTerms"></textarea>
            </div>
          </div>
        </div>
      </section>

      <section class="card p-5">
        <h2 class="font-semibold text-navy-900">Payment details</h2>
        <p class="mt-1 text-sm text-slate-500">Shown on invoices. Leave blank to hide a line.</p>
        <div class="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div><label class="label" for="ban">Account name</label><input id="ban" class="input" formControlName="bankAccountName" /></div>
          <div><label class="label" for="bn">Bank name</label><input id="bn" class="input" formControlName="bankName" /></div>
          <div><label class="label" for="bac">Account number</label><input id="bac" class="input" formControlName="bankAccountNumber" /></div>
          <div><label class="label" for="ifsc">IFSC</label><input id="ifsc" class="input uppercase" formControlName="bankIfsc" /></div>
          <div><label class="label" for="br">Branch</label><input id="br" class="input" formControlName="bankBranch" /></div>
          <div><label class="label" for="upi">UPI ID</label><input id="upi" class="input" formControlName="upiId" /></div>
        </div>
      </section>

      <section class="card p-5">
        <h2 class="font-semibold text-navy-900">Authorized signature</h2>
        <div class="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div><label class="label" for="sn">Signatory name</label><input id="sn" class="input" formControlName="signatoryName" /></div>
          <div><label class="label" for="st">Title</label><input id="st" class="input" formControlName="signatoryTitle" placeholder="Authorized Signatory" /></div>
          <div class="sm:col-span-2">
            <label class="label" for="sig">Signature image (PNG/JPEG, max 500 KB)</label>
            <div class="flex flex-wrap items-center gap-4">
              <div class="flex h-20 w-56 items-center justify-center rounded-lg border border-dashed border-slate-300 bg-slate-50">
                @if (form.controls.signatureImage.value) {
                  <img [src]="form.controls.signatureImage.value" alt="Signature preview" class="max-h-16 max-w-52 object-contain" />
                } @else {
                  <span class="text-xs text-slate-400">No signature</span>
                }
              </div>
              <input id="sig" type="file" accept="image/png,image/jpeg" class="text-sm" (change)="onSignature($event)" />
              @if (form.controls.signatureImage.value) {
                <button type="button" class="btn-secondary btn-sm" (click)="form.controls.signatureImage.setValue(null); form.markAsDirty()">Remove</button>
              }
            </div>
          </div>
        </div>
      </section>

      <div class="sticky bottom-4 flex justify-end">
        <button type="submit" class="btn-primary shadow-lg" [disabled]="saving() || !loaded()">{{ saving() ? 'Saving…' : 'Save settings' }}</button>
      </div>
    </form>
  `,
})
export class SettingsPage {
  private api = inject(ApiService);
  private toast = inject(ToastService);
  private fb = inject(FormBuilder).nonNullable;

  protected readonly saving = signal(false);
  protected readonly loaded = signal(false);
  protected readonly taxModes: TaxMode[] = ['none', 'igst', 'cgst_sgst'];
  protected readonly taxModeLabel = TAX_MODE_LABEL;

  protected readonly form = this.fb.group({
    freelancerName: ['', Validators.required],
    tagline: [''],
    email: ['', Validators.email],
    phone: [''],
    address: [''],
    pan: [''],
    gstRegistered: [false],
    gstin: [''],
    defaultTaxMode: this.fb.control<TaxMode>('none'),
    defaultTaxRate: ['0', [Validators.required, Validators.pattern(/^\d+(\.\d{1,2})?$/), Validators.max(100)]],
    defaultTaxLabel: ['GST', Validators.required],
    invoicePrefix: ['INV', [Validators.required, Validators.pattern(/^[A-Za-z0-9/_-]+$/)]],
    nextInvoiceSeq: [1, [Validators.required, Validators.min(1)]],
    defaultDueDays: [15, [Validators.required, Validators.min(0), Validators.max(365)]],
    bankAccountName: [''],
    bankName: [''],
    bankAccountNumber: [''],
    bankIfsc: [''],
    bankBranch: [''],
    upiId: [''],
    defaultTerms: [''],
    defaultNotes: [''],
    signatoryName: [''],
    signatoryTitle: [''],
    signatureImage: this.fb.control<string | null>(null),
  });

  constructor() {
    this.api.getSettings().subscribe({
      next: (s) => {
        const blanks = Object.fromEntries(Object.entries(s).map(([k, v]) => [k, v ?? (k === 'signatureImage' ? null : '')]));
        this.form.patchValue(blanks as typeof this.form.value);
        this.loaded.set(true);
      },
      error: (e) => this.toast.error(apiError(e)),
    });
  }

  protected preview() {
    const v = this.form.getRawValue();
    return `${v.invoicePrefix || 'INV'}-${todayIso().slice(0, 4)}-${String(v.nextInvoiceSeq || 1).padStart(4, '0')}`;
  }

  protected onSignature(ev: Event) {
    const file = (ev.target as HTMLInputElement).files?.[0];
    if (!file) return;
    if (!['image/png', 'image/jpeg'].includes(file.type) || file.size > 500_000) {
      this.toast.error('Use a PNG or JPEG under 500 KB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      this.form.controls.signatureImage.setValue(reader.result as string);
      this.form.markAsDirty();
    };
    reader.readAsDataURL(file);
  }

  protected save() {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.toast.error('Please fix the highlighted fields.');
      return;
    }
    const v = this.form.getRawValue();
    const body = nullify({
      ...v,
      pan: v.pan.toUpperCase(),
      gstin: v.gstin.toUpperCase(),
      bankIfsc: v.bankIfsc.toUpperCase(),
      nextInvoiceSeq: Number(v.nextInvoiceSeq),
      defaultDueDays: Number(v.defaultDueDays),
    }) as unknown as BusinessSettings;
    // Required strings must not be nulled
    body.defaultTaxRate = v.defaultTaxRate;
    this.saving.set(true);
    this.api.saveSettings(body).subscribe({
      next: () => {
        this.saving.set(false);
        this.form.markAsPristine();
        this.toast.success('Settings saved');
      },
      error: (e) => {
        this.saving.set(false);
        this.toast.error(apiError(e));
      },
    });
  }
}
