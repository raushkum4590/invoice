import { ChangeDetectionStrategy, Component, input } from '@angular/core';

@Component({
  selector: 'app-stat-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="card p-5">
      <p class="text-xs font-semibold tracking-wide text-slate-500 uppercase">{{ label() }}</p>
      <p class="num mt-2 text-2xl font-semibold tracking-tight" [class]="tone()">{{ value() }}</p>
      @if (hint()) {
        <p class="mt-1 text-xs text-slate-500">{{ hint() }}</p>
      }
    </div>
  `,
})
export class StatCard {
  readonly label = input.required<string>();
  readonly value = input.required<string>();
  readonly hint = input<string>();
  readonly tone = input('text-navy-900');
}
