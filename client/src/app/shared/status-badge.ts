import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { InvoiceStatus, STATUS_LABEL } from '../core/models';

const STYLES: Record<InvoiceStatus | 'overdue', string> = {
  draft: 'bg-slate-100 text-slate-700 ring-slate-200',
  sent: 'bg-navy-50 text-navy-700 ring-navy-200',
  partially_paid: 'bg-amber-50 text-amber-800 ring-amber-200',
  paid: 'bg-teal-50 text-teal-800 ring-teal-200',
  cancelled: 'bg-slate-50 text-slate-500 ring-slate-200 line-through',
  overdue: 'bg-red-50 text-red-700 ring-red-200',
};

@Component({
  selector: 'app-status-badge',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<span
    class="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset whitespace-nowrap"
    [class]="cls()"
  >
    <span class="h-1.5 w-1.5 rounded-full bg-current opacity-70"></span>{{ label() }}
  </span>`,
})
export class StatusBadge {
  readonly status = input.required<InvoiceStatus>();
  readonly overdue = input(false);
  protected readonly key = computed(() => (this.overdue() ? 'overdue' : this.status()));
  protected readonly cls = computed(() => STYLES[this.key()]);
  protected readonly label = computed(() => (this.overdue() ? 'Overdue' : STATUS_LABEL[this.status()]));
}
