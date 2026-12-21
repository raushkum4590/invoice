import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ApiService } from '../../core/api.service';
import { apiError, InrPipe, nullify } from '../../core/format';
import { Client, ClientListItem } from '../../core/models';
import { ToastService } from '../../core/toast.service';
import { Icon } from '../../shared/icon';
import { Modal } from '../../shared/modal';

@Component({
  selector: 'app-clients',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, RouterLink, InrPipe, Icon, Modal],
  template: `
    <div class="flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 class="page-title">Clients</h1>
        <p class="page-sub">People and organisations you bill.</p>
      </div>
      <button class="btn-primary" (click)="open()"><app-icon name="plus" [size]="16" /> Add client</button>
    </div>

    <div class="card mt-6 overflow-x-auto">
      <table class="table">
        <thead>
          <tr>
            <th>Client</th>
            <th>Contact</th>
            <th class="text-right">Invoices</th>
            <th class="text-right">Billed</th>
            <th class="text-right">Outstanding</th>
            <th class="w-24"></th>
          </tr>
        </thead>
        <tbody>
          @for (c of rows(); track c.id) {
            <tr [class.opacity-60]="!c.isActive">
              <td>
                <p class="font-medium text-navy-900">{{ c.name }} @if (c.shortName) {<span class="text-slate-500">({{ c.shortName }})</span>}</p>
                @if (!c.isActive) {
                  <span class="text-xs text-slate-500">Inactive</span>
                }
                @if (c.gstin) {
                  <p class="text-xs text-slate-500">GSTIN {{ c.gstin }}</p>
                }
              </td>
              <td class="text-slate-600">
                <p>{{ c.contactPerson || '—' }}</p>
                <p class="text-xs text-slate-500">{{ c.email }}{{ c.email && c.phone ? ' · ' : '' }}{{ c.phone }}</p>
              </td>
              <td class="num text-right">
                <a [routerLink]="'/invoices'" class="hover:text-teal-700">{{ c.invoiceCount }}</a>
              </td>
              <td class="num text-right">{{ c.totalBilled | inr }}</td>
              <td class="num text-right font-medium">{{ c.outstanding | inr }}</td>
              <td class="text-right whitespace-nowrap">
                <button class="rounded p-1.5 text-slate-400 hover:bg-slate-100 hover:text-navy-800" (click)="open(c)" aria-label="Edit"><app-icon name="edit" [size]="16" /></button>
                <button class="rounded p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600" (click)="remove(c)" aria-label="Delete"><app-icon name="trash" [size]="16" /></button>
              </td>
            </tr>
          } @empty {
            <tr><td colspan="6" class="py-12 text-center text-slate-500">{{ loading() ? 'Loading…' : 'No clients yet.' }}</td></tr>
          }
        </tbody>
      </table>
    </div>

    @if (editing() !== undefined) {
      <app-modal [title]="editing() ? 'Edit client' : 'Add client'" width="max-w-2xl" (closed)="editing.set(undefined)">
        <form [formGroup]="form" (ngSubmit)="save()" class="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label class="label" for="name">Name *</label>
            <input id="name" class="input" formControlName="name" />
          </div>
          <div>
            <label class="label" for="shortName">Short name</label>
            <input id="shortName" class="input" formControlName="shortName" placeholder="e.g. NAF" />
          </div>
          <div>
            <label class="label" for="contactPerson">Contact person</label>
            <input id="contactPerson" class="input" formControlName="contactPerson" />
          </div>
          <div>
            <label class="label" for="email">Email</label>
            <input id="email" type="email" class="input" formControlName="email" />
          </div>
          <div>
            <label class="label" for="phone">Phone</label>
            <input id="phone" class="input" formControlName="phone" />
          </div>
          <div>
            <label class="label" for="state">State</label>
            <input id="state" class="input" formControlName="state" placeholder="Used for GST place of supply" />
          </div>
          <div class="sm:col-span-2">
            <label class="label" for="address">Billing address</label>
            <textarea id="address" class="input" rows="3" formControlName="address"></textarea>
          </div>
          <div>
            <label class="label" for="gstin">GSTIN</label>
            <input id="gstin" class="input uppercase" formControlName="gstin" placeholder="Only if the client has one" />
          </div>
          <div>
            <label class="label" for="pan">PAN</label>
            <input id="pan" class="input uppercase" formControlName="pan" />
          </div>
          <div class="sm:col-span-2">
            <label class="label" for="notes">Notes</label>
            <textarea id="notes" class="input" rows="2" formControlName="notes"></textarea>
          </div>
          <label class="flex items-center gap-2 text-sm sm:col-span-2">
            <input type="checkbox" class="h-4 w-4 accent-teal-600" formControlName="isActive" /> Active
          </label>
          <div class="flex justify-end gap-2 sm:col-span-2">
            <button type="button" class="btn-secondary" (click)="editing.set(undefined)">Cancel</button>
            <button type="submit" class="btn-primary" [disabled]="saving()">Save</button>
          </div>
        </form>
      </app-modal>
    }
  `,
})
export class ClientsPage {
  private api = inject(ApiService);
  private toast = inject(ToastService);
  private fb = inject(FormBuilder).nonNullable;

  protected readonly rows = signal<ClientListItem[]>([]);
  protected readonly loading = signal(true);
  protected readonly saving = signal(false);
  /** undefined = closed, null = new, Client = editing */
  protected readonly editing = signal<Client | null | undefined>(undefined);

  protected readonly form = this.fb.group({
    name: ['', [Validators.required, Validators.maxLength(200)]],
    shortName: [''],
    contactPerson: [''],
    email: ['', Validators.email],
    phone: [''],
    address: [''],
    state: [''],
    gstin: [''],
    pan: [''],
    notes: [''],
    isActive: [true],
  });

  constructor() {
    this.load();
  }

  private load() {
    this.api.listClients().subscribe({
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

  protected open(c?: Client) {
    this.form.reset();
    if (c) this.form.patchValue({ ...c, shortName: c.shortName ?? '', contactPerson: c.contactPerson ?? '', email: c.email ?? '', phone: c.phone ?? '', address: c.address ?? '', state: c.state ?? '', gstin: c.gstin ?? '', pan: c.pan ?? '', notes: c.notes ?? '' });
    this.editing.set(c ?? null);
  }

  protected save() {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const v = this.form.getRawValue();
    const body = nullify({ ...v, gstin: v.gstin.toUpperCase(), pan: v.pan.toUpperCase() });
    const current = this.editing();
    this.saving.set(true);
    (current ? this.api.updateClient(current.id, body) : this.api.createClient(body)).subscribe({
      next: () => {
        this.saving.set(false);
        this.editing.set(undefined);
        this.toast.success('Client saved');
        this.load();
      },
      error: (e) => {
        this.saving.set(false);
        this.toast.error(apiError(e));
      },
    });
  }

  protected remove(c: ClientListItem) {
    if (!confirm(`Delete ${c.name}?`)) return;
    this.api.deleteClient(c.id).subscribe({
      next: () => {
        this.toast.success('Client deleted');
        this.load();
      },
      error: (e) => this.toast.error(apiError(e)),
    });
  }
}
