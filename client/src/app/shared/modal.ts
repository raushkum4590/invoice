import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { Icon } from './icon';

@Component({
  selector: 'app-modal',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon],
  host: { '(document:keydown.escape)': 'closed.emit()' },
  template: `
    <div class="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-navy-950/50 p-4 backdrop-blur-sm sm:items-center">
      <div class="absolute inset-0" (click)="closed.emit()"></div>
      <div
        class="relative my-8 w-full rounded-2xl bg-white shadow-xl"
        [class]="width()"
        role="dialog"
        aria-modal="true"
        [attr.aria-label]="title()"
      >
        <div class="flex items-center justify-between border-b border-slate-100 px-6 py-4">
          <h2 class="text-lg font-semibold text-navy-900">{{ title() }}</h2>
          <button type="button" class="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600" (click)="closed.emit()" aria-label="Close">
            <app-icon name="x" />
          </button>
        </div>
        <div class="px-6 py-5"><ng-content /></div>
      </div>
    </div>
  `,
})
export class Modal {
  readonly title = input.required<string>();
  readonly width = input('max-w-lg');
  readonly closed = output<void>();
}
