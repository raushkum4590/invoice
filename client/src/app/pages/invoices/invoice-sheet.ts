import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { DmyPipe, InrPipe } from '../../core/format';
import { BusinessSettings, InvoiceDetail } from '../../core/models';

/**
 * A4 invoice used for on-screen preview and browser printing.
 * Plain white, bordered layout (no colour bands). Mirrors the server PDF layout.
 */
@Component({
  selector: 'app-invoice-sheet',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [InrPipe, DmyPipe],
  styles: `
    .sheet {
      width: 210mm;
      min-height: 297mm;
      padding: 12mm;
      background: #fff;
      color: #111;
      font-size: 12.5px;
      line-height: 1.45;
    }
    @media print {
      /* Page margins come from @page; let the sheet fit inside them. */
      .sheet {
        width: auto;
        min-height: 0;
      }
    }
    .box {
      border: 1px solid #a3a3a3;
    }
    .bt {
      border-top: 1px solid #a3a3a3;
    }
    .bl {
      border-left: 1px solid #a3a3a3;
    }
    .band {
      background: #f2f2f2;
    }
    .items th,
    .items td {
      border-left: 1px solid #a3a3a3;
      padding: 5px 8px;
      vertical-align: top;
    }
    .items th:first-child,
    .items td:first-child {
      border-left: 0;
    }
    .items thead th {
      background: #f2f2f2;
      border-bottom: 1px solid #a3a3a3;
      font-weight: 600;
    }
    .muted {
      color: #444;
    }
  `,
  template: `
    @let inv = invoice();
    @let s = settings();
    <article class="sheet print-area mx-auto shadow-md">
      <div class="box">
        <!-- Seller + title -->
        <div class="flex items-end justify-between gap-6 px-3 py-3">
          <div>
            <p class="text-[20px] font-bold leading-tight">{{ s.freelancerName }}</p>
            @if (s.tagline) {
              <p class="muted">{{ s.tagline }}</p>
            }
            @if (s.gstRegistered && s.gstin) {
              <p>{{ s.gstin }}</p>
            }
            @if (s.address) {
              <p class="whitespace-pre-line">{{ s.address }}</p>
            }
            @if (s.email) {
              <p>{{ s.email }}</p>
            }
            @if (s.phone) {
              <p>{{ s.phone }}</p>
            }
            @if (s.pan) {
              <p>PAN: {{ s.pan }}</p>
            }
          </div>
          <p class="text-[26px] leading-none whitespace-nowrap">{{ title() }}</p>
        </div>

        <!-- Invoice meta -->
        <div class="bt grid grid-cols-2">
          <dl class="grid grid-cols-[1fr_1.2fr] gap-y-0.5 px-3 py-2">
            <dt class="muted">Invoice</dt>
            <dd class="font-bold">: {{ inv.invoiceNumber }}</dd>
            <dt class="muted">Issue Date</dt>
            <dd class="font-bold">: {{ inv.issueDate | dmy }}</dd>
          </dl>
          <dl class="bl grid grid-cols-[1fr_1.2fr] content-start gap-y-0.5 px-3 py-2">
            @if (inv.client.state) {
              <dt class="muted">Place Of Supply</dt>
              <dd class="font-bold">: {{ inv.client.state }}</dd>
            }
            @if (inv.taxMode !== 'none') {
              <dt class="muted">Tax</dt>
              <dd class="font-bold">: {{ taxText() }}</dd>
            }
          </dl>
        </div>

        <!-- Bill To -->
        <div class="bt band px-3 py-1 font-semibold">Bill To</div>
        <div class="bt px-3 py-2">
          <p class="text-[14px] font-bold">
            {{ inv.client.name }}{{ inv.client.shortName ? ' (' + inv.client.shortName + ')' : '' }}
          </p>
          @if (inv.client.gstin) {
            <p>{{ inv.client.gstin }}</p>
          }
          @if (inv.client.contactPerson) {
            <p>Attn: {{ inv.client.contactPerson }}</p>
          }
          @if (inv.client.address) {
            <p class="whitespace-pre-line">{{ inv.client.address }}</p>
          }
          @if (inv.client.state) {
            <p>{{ inv.client.state }}</p>
          }
          @if (inv.client.email) {
            <p>{{ inv.client.email }}</p>
          }
          @if (inv.client.phone) {
            <p>{{ inv.client.phone }}</p>
          }
        </div>

        <!-- Items -->
        <table class="items bt w-full border-collapse">
          <thead>
            <tr>
              <th class="text-left">Item &amp; Description</th>
              <th class="w-36 text-right">Amount</th>
            </tr>
          </thead>
          <tbody>
            @for (it of inv.items; track $index) {
              <tr>
                <td>
                  <p>{{ it.title }}</p>
                  @if (it.description) {
                    <p class="muted whitespace-pre-line">{{ it.description }}</p>
                  }
                </td>
                <td class="num text-right">{{ it.amount | inr: 'plain' }}</td>
              </tr>
            }
          </tbody>
        </table>

        <!-- Words + totals -->
        <div class="bt grid grid-cols-[1.15fr_1fr]">
          <div class="px-3 py-3">
            <p>Total In Words</p>
            <p class="font-bold italic">{{ inv.amountInWords }}</p>
          </div>
          <dl class="bl grid grid-cols-[1fr_auto] gap-x-6 gap-y-1 px-3 py-2 text-right">
            <dt>Sub Total</dt>
            <dd class="num">{{ inv.subtotal | inr: 'plain' }}</dd>
            @if (inv.taxMode === 'igst') {
              <dt>IGST ({{ +inv.taxRate }}%)</dt>
              <dd class="num">{{ inv.igstAmount | inr: 'plain' }}</dd>
            }
            @if (inv.taxMode === 'cgst_sgst') {
              <dt>CGST ({{ +inv.taxRate / 2 }}%)</dt>
              <dd class="num">{{ inv.cgstAmount | inr: 'plain' }}</dd>
              <dt>SGST ({{ +inv.taxRate / 2 }}%)</dt>
              <dd class="num">{{ inv.sgstAmount | inr: 'plain' }}</dd>
            }
            <dt class="font-bold">Total</dt>
            <dd class="num font-bold">{{ inv.total | inr }}</dd>
            @if (+inv.amountPaid > 0) {
              <dt>Payment Made</dt>
              <dd class="num text-red-600">(-) {{ inv.amountPaid | inr: 'plain' }}</dd>
              <dt class="font-bold">Balance Due</dt>
              <dd class="num font-bold">{{ inv.balanceDue | inr }}</dd>
            }
          </dl>
        </div>

        <!-- Bank / notes + signature -->
        <div class="bt grid grid-cols-[1.15fr_1fr]">
          <div class="space-y-3 px-3 py-3">
            @if (bankRows().length) {
              <div>
                <p class="font-semibold">Bank Details</p>
                <dl class="mt-1 grid grid-cols-[110px_1fr] gap-y-0.5">
                  @for (r of bankRows(); track r[0]) {
                    <dt class="muted">{{ r[0] }}</dt>
                    <dd>{{ r[1] }}</dd>
                  }
                </dl>
              </div>
            }
            @if (inv.notes) {
              <div>
                <p class="font-semibold">Notes</p>
                <p class="whitespace-pre-line">{{ inv.notes }}</p>
              </div>
            }
            @if (inv.terms) {
              <div>
                <p class="font-semibold">Terms &amp; Conditions</p>
                <p class="whitespace-pre-line">{{ inv.terms }}</p>
              </div>
            }
          </div>
          <div class="bl flex flex-col items-center justify-end px-3 py-3 text-center">
            <div class="flex h-[64px] items-center">
              @if (s.signatureImage) {
                <img [src]="s.signatureImage" alt="Signature" class="max-h-[56px] max-w-[160px] object-contain" />
              }
            </div>
            <p class="font-semibold">{{ s.signatoryName || s.freelancerName }}</p>
            <p class="muted">{{ s.signatoryTitle || 'Authorized Signatory' }}</p>
          </div>
        </div>
      </div>
    </article>
  `,
})
export class InvoiceSheet {
  readonly invoice = input.required<InvoiceDetail>();
  readonly settings = input.required<BusinessSettings>();

  protected readonly title = computed(() =>
    this.settings().gstRegistered && this.invoice().taxMode !== 'none' ? 'TAX INVOICE' : 'INVOICE',
  );
  protected readonly taxText = computed(() => {
    const inv = this.invoice();
    const mode = inv.taxMode === 'igst' ? 'IGST' : 'CGST+SGST';
    return `${mode} ${Number(inv.taxRate)}%`;
  });
  protected readonly bankRows = computed(() => {
    const s = this.settings();
    const rows: [string, string | null][] = [
      ['Account Name', s.bankAccountName],
      ['Bank', s.bankName],
      ['Account No.', s.bankAccountNumber],
      ['IFSC', s.bankIfsc],
      ['Branch', s.bankBranch],
      ['UPI', s.upiId],
    ];
    return rows.filter((r): r is [string, string] => !!r[1]);
  });
}
