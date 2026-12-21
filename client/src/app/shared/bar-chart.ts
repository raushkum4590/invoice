import { ChangeDetectionStrategy, Component, computed, input, signal } from '@angular/core';
import { InrPipe, monthLabel } from '../core/format';

export interface BarDatum {
  key: string; // YYYY-MM
  value: string; // money string
}

/**
 * Single-series monthly bar chart. One series → no legend (the card title names it).
 * Thin bars with rounded data-ends, recessive grid, hover tooltip per bar.
 */
@Component({
  selector: 'app-bar-chart',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [InrPipe],
  template: `
    <div class="relative">
      <svg [attr.viewBox]="'0 0 ' + W + ' ' + H" class="h-56 w-full" role="img" [attr.aria-label]="ariaLabel()">
        @for (t of ticks(); track t.y) {
          <line [attr.x1]="padL" [attr.x2]="W - 8" [attr.y1]="t.y" [attr.y2]="t.y" stroke="#E2E8F0" stroke-width="1" />
          <text [attr.x]="padL - 8" [attr.y]="t.y + 4" text-anchor="end" class="fill-slate-400 text-[10px]">{{ t.label }}</text>
        }
        @for (b of bars(); track b.key) {
          <g (mouseenter)="hover.set(b)" (mouseleave)="hover.set(null)">
            <rect [attr.x]="b.slotX" [attr.y]="padT" [attr.width]="b.slotW" [attr.height]="plotH" fill="transparent" />
            @if (b.h > 0) {
              <path [attr.d]="b.path" [attr.fill]="hover()?.key === b.key ? '#0F766E' : '#0D9488'" />
            }
            <text [attr.x]="b.cx" [attr.y]="H - 6" text-anchor="middle" class="fill-slate-500 text-[10px]">{{ b.label }}</text>
          </g>
        }
        <line [attr.x1]="padL" [attr.x2]="W - 8" [attr.y1]="padT + plotH" [attr.y2]="padT + plotH" stroke="#CBD5E1" />
      </svg>
      @if (hover(); as h) {
        <div
          class="pointer-events-none absolute -translate-x-1/2 rounded-lg bg-navy-900 px-3 py-2 text-xs text-white shadow-lg"
          [style.left.%]="(h.cx / W) * 100"
          [style.top.px]="0"
        >
          <div class="font-medium">{{ h.label }}</div>
          <div class="num">{{ h.value | inr }}</div>
        </div>
      }
    </div>
  `,
})
export class BarChart {
  readonly data = input.required<BarDatum[]>();
  readonly ariaLabel = input('Bar chart');

  protected readonly W = 640;
  protected readonly H = 220;
  protected readonly padL = 56;
  protected readonly padT = 12;
  protected readonly plotH = this.H - this.padT - 26;
  protected readonly hover = signal<(BarDatum & { cx: number; label: string }) | null>(null);

  private readonly max = computed(() => {
    const m = Math.max(0, ...this.data().map((d) => Number(d.value)));
    if (m === 0) return 1;
    const mag = 10 ** Math.floor(Math.log10(m));
    return Math.ceil(m / mag) * mag;
  });

  protected readonly ticks = computed(() => {
    const max = this.max();
    const compact = new InrPipe();
    return [0, 0.25, 0.5, 0.75, 1].map((f) => ({
      y: this.padT + this.plotH - f * this.plotH,
      label: compact.transform(max * f, 'compact'),
    }));
  });

  protected readonly bars = computed(() => {
    const d = this.data();
    const plotW = this.W - this.padL - 8;
    const slotW = plotW / Math.max(d.length, 1);
    const barW = Math.min(28, slotW * 0.6);
    return d.map((datum, i) => {
      const h = (Number(datum.value) / this.max()) * this.plotH;
      const slotX = this.padL + i * slotW;
      const cx = slotX + slotW / 2;
      const x = cx - barW / 2;
      const y = this.padT + this.plotH - h;
      const r = Math.min(4, h, barW / 2);
      // Rounded top corners only; bar stays anchored to the baseline.
      const path = `M${x},${y + h} V${y + r} Q${x},${y} ${x + r},${y} H${x + barW - r} Q${x + barW},${y} ${x + barW},${y + r} V${y + h} Z`;
      return { ...datum, slotX, slotW, cx, h, path, label: monthLabel(datum.key) };
    });
  });
}
