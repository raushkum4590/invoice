import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ApiService } from '../../core/api.service';
import { apiError, InrPipe, nullify } from '../../core/format';
import { Service } from '../../core/models';
import { ToastService } from '../../core/toast.service';
import { Icon } from '../../shared/icon';
import { Modal } from '../../shared/modal';

@Component({
  selector: 'app-services',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, InrPipe, Icon, Modal],
  template: `
    <div class="flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 class="page-title">Services</h1>
        <p class="page-sub">Reusable line items. Editing a service never changes past invoices.</p>
      </div>
      <button class="btn-primary" (click)="open()"><app-icon name="plus" [size]="16" /> Add service</button>
    </div>

    <div class="mt-6 grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
      @for (s of rows(); track s.id) {
        <div class="card flex flex-col p-5" [class.opacity-60]="!s.isActive">
          <div class="flex items-start justify-between gap-3">
            <h3 class="font-semibold text-navy-900">{{ s.name }}</h3>
            <div class="flex shrink-0">
              <button class="rounded p-1.5 text-slate-400 hover:bg-slate-100 hover:text-navy-800" (click)="open(s)" aria-label="Edit"><app-icon name="edit" [size]="16" /></button>
              <button class="rounded p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600" (click)="remove(s)" aria-label="Delete"><app-icon name="trash" [size]="16" /></button>
            </div>
          </div>
          <p class="mt-1 flex-1 text-sm text-slate-500">{{ s.description || 'No description' }}</p>
          <div class="mt-4 flex items-end justify-between border-t border-slate-100 pt-3">
            <div class="text-xs text-slate-500">
              @if (s.sacCode) { SAC {{ s.sacCode }} · }
              {{ s.isActive ? 'Active' : 'Inactive' }}            </div>
            <p class="num font-semibold text-teal-700">
              @if (+s.defaultUnitPrice > 0) {
                {{ s.defaultUnitPrice | inr }}<span class="text-xs font-normal text-slate-500">{{ s.unitLabel ? ' / ' + s.unitLabel : '' }}</span>
              } @else {
                <span class="text-xs font-normal text-slate-500">Amount set per invoice</span>
              }
            </p>
          </div>
        </div>
      } @empty {
        <p class="text-sm text-slate-500">{{ loading() ? 'Loading…' : 'No services yet.' }}</p>
      }
    </div>

    @if (editing() !== undefined) {
      <app-modal [title]="editing() ? 'Edit service' : 'Add service'" (closed)="editing.set(undefined)">
        <form [formGroup]="form" (ngSubmit)="save()" class="space-y-4">
          <div>
            <label class="label" for="name">Name *</label>
            <input id="name" class="input" formControlName="name" />
          </div>
          <div>
            <label class="label" for="description">Default description</label>
            <textarea id="description" class="input" rows="3" formControlName="description"></textarea>
          </div>
          <div class="grid grid-cols-3 gap-3">
            <div>
              <label class="label" for="price">Default amount (₹)</label>
              <input id="price" class="input num text-right" inputmode="decimal" formControlName="defaultUnitPrice" />
            </div>
            <div>
              <label class="label" for="unit">Unit</label>
              <input id="unit" class="input" formControlName="unitLabel" placeholder="month, hour…" />
            </div>
            <div>
              <label class="label" for="sac">SAC code</label>
              <input id="sac" class="input" formControlName="sacCode" />
            </div>
          </div>
          <label class="flex items-center gap-2 text-sm">
            <input type="checkbox" class="h-4 w-4 accent-teal-600" formControlName="isActive" /> Active (shown when creating invoices)
          </label>
          <div class="flex justify-end gap-2">
            <button type="button" class="btn-secondary" (click)="editing.set(undefined)">Cancel</button>
            <button type="submit" class="btn-primary" [disabled]="saving()">Save</button>
          </div>
        </form>
      </app-modal>
    }
  `,
})
export class ServicesPage {
  private api = inject(ApiService);
  private toast = inject(ToastService);
  private fb = inject(FormBuilder).nonNullable;

  protected readonly rows = signal<Service[]>([]);
  protected readonly loading = signal(true);
  protected readonly saving = signal(false);
  protected readonly editing = signal<Service | null | undefined>(undefined);

  protected readonly form = this.fb.group({
    name: ['', [Validators.required, Validators.maxLength(200)]],
    description: [''],
    sacCode: [''],
    defaultUnitPrice: ['0', [Validators.required, Validators.pattern(/^\d+(\.\d{1,2})?$/)]],
    unitLabel: [''],
    isActive: [true],
  });

  constructor() {
    this.load();
  }

  private load() {
    this.api.listServices().subscribe({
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

  protected open(s?: Service) {
    this.form.reset();
    if (s) this.form.patchValue({ ...s, description: s.description ?? '', sacCode: s.sacCode ?? '', unitLabel: s.unitLabel ?? '' });
    this.editing.set(s ?? null);
  }

  protected save() {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const body = nullify(this.form.getRawValue());
    const current = this.editing();
    this.saving.set(true);
    (current ? this.api.updateService(current.id, body) : this.api.createService(body)).subscribe({
      next: () => {
        this.saving.set(false);
        this.editing.set(undefined);
        this.toast.success('Service saved');
        this.load();
      },
      error: (e) => {
        this.saving.set(false);
        this.toast.error(apiError(e));
      },
    });
  }

  protected remove(s: Service) {
    if (!confirm(`Delete "${s.name}"? Existing invoices keep their copy of this line.`)) return;
    this.api.deleteService(s.id).subscribe({
      next: () => {
        this.toast.success('Service deleted');
        this.load();
      },
      error: (e) => this.toast.error(apiError(e)),
    });
  }
}
