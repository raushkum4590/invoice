import PDFDocument from 'pdfkit';
import type { BusinessSettings } from '../db/schema.js';
import { formatDisplayDate } from '../lib/dates.js';
import type { InvoiceDetail } from './invoice.service.js';

/** Plain white, bordered layout — black text, grey grid lines, light grey header bands. */
const INK = '#111111';
const MUTED = '#444444';
const LINE = '#A3A3A3';
const BAND = '#F2F2F2';
const RED = '#DC2626';

const PAGE_MARGIN = 34;
const A4_WIDTH = 595.28;
const A4_HEIGHT = 841.89;
const W = A4_WIDTH - PAGE_MARGIN * 2;
const PAD = 8;

/** Built-in PDF fonts have no ₹ glyph, so amounts are shown as plain numbers. */
const fmt = (v: string) =>
  new Intl.NumberFormat('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(Number(v));

const TAX_MODE_LABEL = { none: '', igst: 'IGST', cgst_sgst: 'CGST+SGST' } as const;

const present = (l: string | null | undefined): l is string => !!l && l.trim().length > 0;

export function renderInvoicePdf(inv: InvoiceDetail, s: BusinessSettings): PDFKit.PDFDocument {
  const doc = new PDFDocument({
    size: 'A4',
    margins: { top: PAGE_MARGIN, bottom: PAGE_MARGIN, left: PAGE_MARGIN, right: PAGE_MARGIN },
    info: { Title: `Invoice ${inv.invoiceNumber}`, Author: s.freelancerName, Subject: `Invoice for ${inv.client.name}` },
    bufferPages: true,
  });

  const x0 = PAGE_MARGIN;
  const hasTax = inv.taxMode !== 'none';
  const title = s.gstRegistered && hasTax ? 'TAX INVOICE' : 'INVOICE';
  let y = PAGE_MARGIN;

  const vline = (x: number, y1: number, y2: number) =>
    doc.moveTo(x, y1).lineTo(x, y2).lineWidth(0.75).strokeColor(LINE).stroke();
  const box = (top: number, h: number, fill?: string) => {
    if (fill) doc.rect(x0, top, W, h).fill(fill);
    doc.rect(x0, top, W, h).lineWidth(0.75).strokeColor(LINE).stroke();
  };
  const measure = (text: string, font: string, size: number, width: number) => {
    doc.font(font).fontSize(size);
    return doc.heightOfString(text, { width });
  };
  /** Height of a stack: first line bold at `firstSize`, the rest regular 9.5pt. */
  const stackHeight = (first: string, firstSize: number, rest: string[], width: number) =>
    measure(first, 'Helvetica-Bold', firstSize, width) + 2 + rest.reduce((h, l) => h + measure(l, 'Helvetica', 9.5, width) + 1, 0);
  const drawStack = (first: string, firstSize: number, rest: string[], x: number, top: number, width: number) => {
    doc.font('Helvetica-Bold').fontSize(firstSize).fillColor(INK).text(first, x, top, { width });
    let cy = doc.y + 2;
    for (const l of rest) {
      doc.font('Helvetica').fontSize(9.5).fillColor(INK).text(l, x, cy, { width });
      cy = doc.y + 1;
    }
  };
  const ensureSpace = (needed: number, onNewPage?: () => void) => {
    if (y + needed > A4_HEIGHT - PAGE_MARGIN - 16) {
      doc.addPage();
      y = PAGE_MARGIN;
      onNewPage?.();
    }
  };

  // ── Seller + title ─────────────────────────────────────────────────────────
  {
    const sellerW = W - 210;
    const lines = [
      s.tagline,
      s.gstRegistered && s.gstin ? s.gstin : null,
      s.address,
      s.email,
      s.phone,
      s.pan ? `PAN: ${s.pan}` : null,
    ].filter(present);
    const h = Math.max(70, PAD * 2 + stackHeight(s.freelancerName, 15, lines, sellerW));
    box(y, h);
    drawStack(s.freelancerName, 15, lines, x0 + PAD, y + PAD, sellerW);
    doc.font('Helvetica').fontSize(22).fillColor(INK).text(title, x0, y + h - PAD - 20, { width: W - PAD, align: 'right', lineBreak: false });
    y += h;
  }

  // ── Invoice meta: Invoice # / Issue Date | Place of supply / Tax ─────────────
  {
    const left: [string, string][] = [
      ['Invoice', inv.invoiceNumber],
      ['Issue Date', formatDisplayDate(inv.issueDate)],
    ];
    const right: [string, string][] = [];
    if (inv.client.state) right.push(['Place Of Supply', inv.client.state]);
    if (hasTax) right.push(['Tax', `${TAX_MODE_LABEL[inv.taxMode]} ${Number(inv.taxRate)}%`]);
    const rowH = 15;
    const h = Math.max(left.length, right.length) * rowH + PAD * 2 - 2;
    const half = W / 2;
    box(y, h);
    vline(x0 + half, y, y + h);
    const drawRows = (rows: [string, string][], x: number) =>
      rows.forEach(([k, v], i) => {
        const ry = y + PAD + i * rowH;
        const labelW = half * 0.45;
        doc.font('Helvetica').fontSize(9.5).fillColor(MUTED).text(k, x + PAD, ry, { width: labelW, lineBreak: false });
        doc.font('Helvetica-Bold').fontSize(9.5).fillColor(INK).text(`: ${v}`, x + PAD + labelW, ry, {
          width: half - labelW - PAD * 2,
          lineBreak: false,
          ellipsis: true,
        });
      });
    drawRows(left, x0);
    drawRows(right, x0 + half);
    y += h;
  }

  // ── Bill To ───────────────────────────────────────────────────────────────
  {
    box(y, 18, BAND);
    doc.font('Helvetica-Bold').fontSize(9.5).fillColor(INK).text('Bill To', x0 + PAD, y + 5);
    y += 18;
    const c = inv.client;
    const name = c.shortName ? `${c.name} (${c.shortName})` : c.name;
    const lines = [
      c.gstin,
      c.contactPerson ? `Attn: ${c.contactPerson}` : null,
      c.address,
      c.state,
      c.email,
      c.phone,
    ].filter(present);
    const bw = W - PAD * 2;
    const h = PAD * 2 + stackHeight(name, 11, lines, bw);
    box(y, h);
    drawStack(name, 11, lines, x0 + PAD, y + PAD, bw);
    y += h;
  }

  // ── Items: Item & Description | Amount ────────────────────────────────────
  const amtW = 110;
  const descW = W - amtW;
  const cx = {
    desc: x0,
    amt: x0 + descW,
  };
  const colLines = (top: number, h: number) => {
    vline(cx.amt, top, top + h);
  };
  const drawItemsHeader = () => {
    const h = 20;
    box(y, h, BAND);
    colLines(y, h);
    doc.font('Helvetica-Bold').fontSize(9.5).fillColor(INK);
    const ty = y + 6;
    doc.text('Item & Description', cx.desc + PAD, ty, { width: descW - PAD * 2 });
    doc.text('Amount', cx.amt, ty, { width: amtW - PAD, align: 'right' });
    y += h;
  };

  ensureSpace(60);
  drawItemsHeader();
  inv.items.forEach((item) => {
    const textW = descW - PAD * 2;
    const titleH = measure(item.title, 'Helvetica', 9.5, textW);
    const subH = item.description ? measure(item.description, 'Helvetica', 8.5, textW) + 1 : 0;
    const rowH = Math.max(20, titleH + subH + 10);
    ensureSpace(rowH, drawItemsHeader);
    box(y, rowH);
    colLines(y, rowH);
    const ty = y + 5;
    doc.font('Helvetica').fontSize(9.5).fillColor(INK);
    doc.text(item.title, cx.desc + PAD, ty, { width: textW });
    if (item.description) {
      doc.font('Helvetica').fontSize(8.5).fillColor(MUTED).text(item.description, cx.desc + PAD, ty + titleH + 1, { width: textW });
    }
    doc.font('Helvetica').fontSize(9.5).fillColor(INK);
    doc.text(fmt(item.amount), cx.amt, ty, { width: amtW - PAD, align: 'right' });
    y += rowH;
  });

  // Left/right split used by the totals and footer sections (matches the web sheet).
  const leftW = (W * 1.15) / 2.15;
  const rightX = x0 + leftW;
  const rightW = W - leftW;

  // ── Total in words | totals ───────────────────────────────────────────────
  {
    const rows: { label: string; value: string; bold?: boolean; red?: boolean }[] = [
      { label: 'Sub Total', value: fmt(inv.subtotal) },
    ];
    const half = Number(inv.taxRate) / 2;
    if (inv.taxMode === 'igst') rows.push({ label: `IGST (${Number(inv.taxRate)}%)`, value: fmt(inv.igstAmount) });
    if (inv.taxMode === 'cgst_sgst') {
      rows.push({ label: `CGST (${half}%)`, value: fmt(inv.cgstAmount) });
      rows.push({ label: `SGST (${half}%)`, value: fmt(inv.sgstAmount) });
    }
    rows.push({ label: 'Total', value: `Rs. ${fmt(inv.total)}`, bold: true });
    if (Number(inv.amountPaid) > 0) {
      rows.push({ label: 'Payment Made', value: `(-) ${fmt(inv.amountPaid)}`, red: true });
      rows.push({ label: 'Balance Due', value: `Rs. ${fmt(inv.balanceDue)}`, bold: true });
    }
    const rowH = 16;
    const wordsTextW = leftW - PAD * 2;
    const wordsH = PAD * 2 + 14 + measure(inv.amountInWords, 'Helvetica-BoldOblique', 9.5, wordsTextW);
    const h = Math.max(wordsH, rows.length * rowH + PAD * 2);
    ensureSpace(h);
    box(y, h);
    vline(rightX, y, y + h);
    doc.font('Helvetica').fontSize(9.5).fillColor(INK).text('Total In Words', x0 + PAD, y + PAD + 4);
    doc.font('Helvetica-BoldOblique').fontSize(9.5).fillColor(INK).text(inv.amountInWords, x0 + PAD, doc.y + 2, { width: wordsTextW });
    const valW = 105;
    rows.forEach((r, i) => {
      const ry = y + PAD + i * rowH;
      doc.font(r.bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(9.5).fillColor(INK);
      doc.text(r.label, rightX + PAD, ry, { width: rightW - valW - PAD * 3, align: 'right', lineBreak: false });
      doc.fillColor(r.red ? RED : INK).text(r.value, rightX + rightW - valW - PAD, ry, { width: valW, align: 'right', lineBreak: false });
    });
    y += h;
  }

  // ── Bank details / notes / terms | signature ──────────────────────────────
  {
    const bank: [string, string | null][] = [
      ['Account Name', s.bankAccountName],
      ['Bank', s.bankName],
      ['Account No.', s.bankAccountNumber],
      ['IFSC', s.bankIfsc],
      ['Branch', s.bankBranch],
      ['UPI', s.upiId],
    ];
    const bankRows = bank.filter((r): r is [string, string] => !!r[1]);
    const blocks: [string, string][] = [];
    if (inv.notes) blocks.push(['Notes', inv.notes]);
    if (inv.terms) blocks.push(['Terms & Conditions', inv.terms]);

    const textW = leftW - PAD * 2;
    const labelW = 80;
    let leftH = PAD * 2;
    if (bankRows.length) {
      leftH += 14 + bankRows.reduce((h, [, v]) => h + measure(v, 'Helvetica', 9, textW - labelW) + 2, 0) + 8;
    }
    for (const [, t] of blocks) leftH += 14 + measure(t, 'Helvetica', 9, textW) + 8;
    const sigH = PAD * 2 + 58 + 28;
    const h = Math.max(leftH, sigH);
    ensureSpace(h);
    box(y, h);
    vline(rightX, y, y + h);

    let cy = y + PAD;
    if (bankRows.length) {
      doc.font('Helvetica-Bold').fontSize(9.5).fillColor(INK).text('Bank Details', x0 + PAD, cy);
      cy += 14;
      for (const [k, v] of bankRows) {
        doc.font('Helvetica').fontSize(9).fillColor(MUTED).text(k, x0 + PAD, cy, { width: labelW });
        doc.fillColor(INK).text(v, x0 + PAD + labelW, cy, { width: textW - labelW });
        cy = doc.y + 2;
      }
      cy += 8;
    }
    for (const [heading, t] of blocks) {
      doc.font('Helvetica-Bold').fontSize(9.5).fillColor(INK).text(heading, x0 + PAD, cy);
      doc.font('Helvetica').fontSize(9).fillColor(INK).text(t, x0 + PAD, cy + 14, { width: textW });
      cy = doc.y + 8;
    }

    // Signature, bottom-aligned in the right column
    const sw = rightW - PAD * 2;
    const sx = rightX + PAD;
    let sy = y + h - sigH + PAD;
    if (s.signatureImage) {
      try {
        const base64 = s.signatureImage.split(',')[1] ?? '';
        doc.image(Buffer.from(base64, 'base64'), sx + (sw - 120) / 2, sy + 2, { fit: [120, 50], align: 'center', valign: 'center' });
      } catch {
        // Ignore a malformed image rather than failing the whole PDF.
      }
    }
    sy += 58;
    doc.font('Helvetica-Bold').fontSize(9.5).fillColor(INK).text(s.signatoryName || s.freelancerName, sx, sy, { width: sw, align: 'center' });
    doc
      .font('Helvetica')
      .fontSize(8.5)
      .fillColor(MUTED)
      .text(s.signatoryTitle || 'Authorized Signatory', sx, doc.y + 1, { width: sw, align: 'center' });
    y += h;
  }

  // ── Page numbers (only when the invoice runs past one page) ───────────────
  const range = doc.bufferedPageRange();
  if (range.count > 1) {
    for (let i = range.start; i < range.start + range.count; i++) {
      doc.switchToPage(i);
      // Drawing inside the bottom margin would otherwise make pdfkit add a page.
      doc.page.margins.bottom = 0;
      doc
        .font('Helvetica')
        .fontSize(7.5)
        .fillColor(MUTED)
        .text(`Page ${i - range.start + 1} of ${range.count}`, x0, A4_HEIGHT - 24, { width: W, align: 'right', lineBreak: false });
    }
  }

  doc.end();
  return doc;
}
