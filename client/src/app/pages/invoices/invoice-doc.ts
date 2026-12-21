import {
  AlignmentType,
  BorderStyle,
  Document,
  ImageRun,
  Packer,
  Paragraph,
  ShadingType,
  Tab,
  TabStopType,
  Table,
  TableCell,
  TableLayoutType,
  TableRow,
  TextRun,
  VerticalAlign,
  WidthType,
} from 'docx';
import { DmyPipe, InrPipe } from '../../core/format';
import { BusinessSettings, InvoiceDetail } from '../../core/models';

/**
 * Builds a Word (.docx) file for an invoice, mirroring the invoice sheet layout:
 * one bordered table on an A4 page with 0.5" margins.
 * Units: twips (1/20 pt) for widths; half-points for font sizes.
 */

const LINE = 'A3A3A3';
const MUTED = '444444';
const INK = '111111';
const BAND = 'F2F2F2';

const PAGE_W = 11906; // A4 width
const PAGE_H = 16838; // A4 height
const MARGIN = 720; // 0.5 inch
const W = PAGE_W - MARGIN * 2;
const CELL_PAD = 140;

// Grid columns: meta split at 50%, words/totals split at ~53.5%, amount column on the right.
const AMOUNT_W = 2200;
const C1 = Math.round(W * 0.5);
const C2 = Math.round(W * 0.535) - C1;
const C4 = AMOUNT_W;
const C3 = W - C1 - C2 - C4;

const inr = new InrPipe();
const dmy = new DmyPipe();

type RunOpts = { bold?: boolean; italics?: boolean; size?: number; color?: string };

/** Text run(s) — splits multi-line text into line breaks. */
const runs = (text: string, o: RunOpts = {}) =>
  text.split(/\r?\n/).map((line, i) => new TextRun({ text: line, break: i > 0 ? 1 : 0, ...o }));

const para = (text: string, o: RunOpts = {}, align?: (typeof AlignmentType)[keyof typeof AlignmentType]) =>
  new Paragraph({ children: runs(text, o), alignment: align });

const cell = (children: Paragraph[], span: number, opts: { fill?: string; valign?: 'top' | 'bottom' } = {}) =>
  new TableCell({
    children: children.length ? children : [new Paragraph('')],
    columnSpan: span > 1 ? span : undefined,
    shading: opts.fill ? { type: ShadingType.CLEAR, fill: opts.fill, color: 'auto' } : undefined,
    verticalAlign: opts.valign === 'bottom' ? VerticalAlign.BOTTOM : VerticalAlign.TOP,
  });

/** Label + tab + value line (used for meta and bank rows). */
const kv = (label: string, value: string, tabAt: number, boldValue: boolean) =>
  new Paragraph({
    tabStops: [{ type: TabStopType.LEFT, position: tabAt }],
    spacing: { after: 30 },
    children: [
      new TextRun({ text: label, color: MUTED }),
      new TextRun({ children: [new Tab(), boldValue ? `: ${value}` : value], bold: boldValue }),
    ],
  });

async function signatureRun(dataUrl: string | null | undefined): Promise<ImageRun | null> {
  const m = dataUrl?.match(/^data:image\/(png|jpe?g|gif|bmp);base64,(.+)$/);
  if (!m) return null;
  try {
    const bin = atob(m[2]);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const img = new Image();
    img.src = dataUrl!;
    await img.decode();
    const scale = Math.min(160 / img.naturalWidth, 56 / img.naturalHeight, 1);
    const type = m[1] === 'jpeg' ? 'jpg' : (m[1] as 'png' | 'jpg' | 'gif' | 'bmp');
    return new ImageRun({
      type,
      data: bytes,
      transformation: { width: Math.round(img.naturalWidth * scale), height: Math.round(img.naturalHeight * scale) },
    });
  } catch {
    return null; // skip a malformed image rather than failing the download
  }
}

export async function buildInvoiceDoc(inv: InvoiceDetail, s: BusinessSettings): Promise<Blob> {
  const title = s.gstRegistered && inv.taxMode !== 'none' ? 'TAX INVOICE' : 'INVOICE';
  const rows: TableRow[] = [];

  // ── Seller + title (title right-aligned on the last line via a tab stop) ──
  {
    const lines: Paragraph[] = [para(s.freelancerName, { bold: true, size: 30 })];
    const detail: [string, RunOpts][] = [];
    if (s.tagline) detail.push([s.tagline, { color: MUTED }]);
    if (s.gstRegistered && s.gstin) detail.push([s.gstin, {}]);
    if (s.address) detail.push([s.address, {}]);
    if (s.email) detail.push([s.email, {}]);
    if (s.phone) detail.push([s.phone, {}]);
    if (s.pan) detail.push([`PAN: ${s.pan}`, {}]);
    const last = detail.pop() ?? ['', {}];
    detail.forEach(([t, o]) => lines.push(para(t, o)));
    lines.push(
      new Paragraph({
        tabStops: [{ type: TabStopType.RIGHT, position: W - CELL_PAD * 2 }],
        children: [...runs(last[0], last[1]), new TextRun({ children: [new Tab(), title], size: 40 })],
      }),
    );
    rows.push(new TableRow({ children: [cell(lines, 4)] }));
  }

  // ── Invoice meta ──
  {
    const left = [kv('Invoice', inv.invoiceNumber, 2000, true), kv('Issue Date', dmy.transform(inv.issueDate), 2000, true)];
    const right: Paragraph[] = [];
    if (inv.client.state) right.push(kv('Place Of Supply', inv.client.state, 2000, true));
    if (inv.taxMode !== 'none') {
      right.push(kv('Tax', `${inv.taxMode === 'igst' ? 'IGST' : 'CGST+SGST'} ${Number(inv.taxRate)}%`, 2000, true));
    }
    rows.push(new TableRow({ children: [cell(left, 1), cell(right, 3)] }));
  }

  // ── Bill To ──
  {
    const c = inv.client;
    rows.push(new TableRow({ children: [cell([para('Bill To', { bold: true })], 4, { fill: BAND })] }));
    const lines = [para(c.name + (c.shortName ? ` (${c.shortName})` : ''), { bold: true, size: 23 })];
    if (c.gstin) lines.push(para(c.gstin));
    if (c.contactPerson) lines.push(para(`Attn: ${c.contactPerson}`));
    if (c.address) lines.push(para(c.address));
    if (c.state) lines.push(para(c.state));
    if (c.email) lines.push(para(c.email));
    if (c.phone) lines.push(para(c.phone));
    rows.push(new TableRow({ children: [cell(lines, 4)] }));
  }

  // ── Items ──
  rows.push(
    new TableRow({
      tableHeader: true,
      children: [
        cell([para('Item & Description', { bold: true })], 3, { fill: BAND }),
        cell([para('Amount', { bold: true }, AlignmentType.RIGHT)], 1, { fill: BAND }),
      ],
    }),
  );
  for (const it of inv.items) {
    const desc = [para(it.title)];
    if (it.description) desc.push(para(it.description, { color: MUTED, size: 19 }));
    rows.push(new TableRow({ children: [cell(desc, 3), cell([para(inr.transform(it.amount, 'plain'), {}, AlignmentType.RIGHT)], 1)] }));
  }

  // ── Total in words | totals ──
  {
    const textW = C3 + C4 - CELL_PAD * 2;
    const line = (label: string, value: string, o: RunOpts = {}) =>
      new Paragraph({
        tabStops: [
          { type: TabStopType.RIGHT, position: textW - 1800 },
          { type: TabStopType.RIGHT, position: textW },
        ],
        spacing: { after: 40 },
        children: [
          new TextRun({ children: [new Tab(), label], bold: o.bold }),
          new TextRun({ children: [new Tab(), value], ...o }),
        ],
      });
    const totals = [line('Sub Total', inr.transform(inv.subtotal, 'plain'))];
    if (inv.taxMode === 'igst') totals.push(line(`IGST (${Number(inv.taxRate)}%)`, inr.transform(inv.igstAmount, 'plain')));
    if (inv.taxMode === 'cgst_sgst') {
      const half = Number(inv.taxRate) / 2;
      totals.push(line(`CGST (${half}%)`, inr.transform(inv.cgstAmount, 'plain')));
      totals.push(line(`SGST (${half}%)`, inr.transform(inv.sgstAmount, 'plain')));
    }
    totals.push(line('Total', inr.transform(inv.total), { bold: true }));
    if (Number(inv.amountPaid) > 0) {
      totals.push(line('Payment Made', `(-) ${inr.transform(inv.amountPaid, 'plain')}`, { color: 'DC2626' }));
      totals.push(line('Balance Due', inr.transform(inv.balanceDue), { bold: true }));
    }
    const words = [para('Total In Words'), para(inv.amountInWords, { bold: true, italics: true })];
    rows.push(new TableRow({ children: [cell(words, 2), cell(totals, 2)] }));
  }

  // ── Bank / notes | signature ──
  {
    const left: Paragraph[] = [];
    const bank: [string, string | null][] = [
      ['Account Name', s.bankAccountName],
      ['Bank', s.bankName],
      ['Account No.', s.bankAccountNumber],
      ['IFSC', s.bankIfsc],
      ['Branch', s.bankBranch],
      ['UPI', s.upiId],
    ];
    const bankRows = bank.filter((r): r is [string, string] => !!r[1]);
    if (bankRows.length) {
      left.push(para('Bank Details', { bold: true }));
      bankRows.forEach(([k, v]) => left.push(kv(k, v, 1700, false)));
      left.push(new Paragraph(''));
    }
    if (inv.notes) left.push(para('Notes', { bold: true }), para(inv.notes), new Paragraph(''));
    if (inv.terms) left.push(para('Terms & Conditions', { bold: true }), para(inv.terms));

    const sig = await signatureRun(s.signatureImage);
    const right = [
      new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: 400 }, children: sig ? [sig] : [] }),
      para(s.signatoryName || s.freelancerName, { bold: true }, AlignmentType.CENTER),
      para(s.signatoryTitle || 'Authorized Signatory', { color: MUTED }, AlignmentType.CENTER),
    ];
    rows.push(new TableRow({ children: [cell(left, 2), cell(right, 2, { valign: 'bottom' })] }));
  }

  const border = { style: BorderStyle.SINGLE, size: 6, color: LINE };
  const table = new Table({
    width: { size: W, type: WidthType.DXA },
    columnWidths: [C1, C2, C3, C4],
    layout: TableLayoutType.FIXED,
    margins: { top: 100, bottom: 100, left: CELL_PAD, right: CELL_PAD },
    borders: { top: border, bottom: border, left: border, right: border, insideHorizontal: border, insideVertical: border },
    rows,
  });

  const doc = new Document({
    creator: s.freelancerName,
    title: `Invoice ${inv.invoiceNumber}`,
    styles: {
      default: {
        document: {
          run: { font: 'Arial', size: 20, color: INK },
          paragraph: { spacing: { after: 0, line: 264 } },
        },
      },
    },
    sections: [
      {
        properties: {
          page: {
            size: { width: PAGE_W, height: PAGE_H },
            margin: { top: MARGIN, right: MARGIN, bottom: MARGIN, left: MARGIN },
          },
        },
        children: [table],
      },
    ],
  });

  return Packer.toBlob(doc);
}
