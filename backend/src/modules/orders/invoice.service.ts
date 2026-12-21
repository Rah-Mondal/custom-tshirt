import fs from 'fs';
import path from 'path';
import PDFDocument from 'pdfkit';
import { execute, queryOne, transaction } from '../../config/db';
import { env } from '../../config/env';
import { INVOICE_ROOT } from '../../middleware/upload';
import { code39Bars } from '../../services/barcode';
import { OrderRow } from '../../types/models';
import { ApiError } from '../../utils/ApiError';
import { money } from '../../utils/helpers';
import { OrderDto, getOrder } from './order.service';

const INK = '#111827';
const MUTED = '#6B7280';
const LINE = '#D1D5DB';

type Doc = PDFKit.PDFDocument;

/** `INV-2026-000042` — sequential, gap-free, one counter per calendar year. */
async function nextInvoiceNumber(): Promise<string> {
  const year = new Date().getFullYear();
  const counterName = `invoice_${year}`;

  const value = await transaction(async (conn) => {
    await execute(
      'INSERT INTO counters (name, value) VALUES (?, 1) ON DUPLICATE KEY UPDATE value = value + 1',
      [counterName],
      conn,
    );
    const row = await queryOne<{ value: number }>(
      'SELECT value FROM counters WHERE name = ?',
      [counterName],
      conn,
    );
    return Number(row?.value ?? 1);
  });

  return `${env.store.invoicePrefix}-${year}-${String(value).padStart(6, '0')}`;
}

/** PDFKit's built-in fonts have no ₹ glyph, so printed amounts use "Rs." */
function rupees(value: number): string {
  return `Rs. ${money(value).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function formatDate(date: Date | string | null): string {
  if (!date) return '-';
  return new Date(date).toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function hr(doc: Doc, y: number, x1 = 36, x2 = 559, color = LINE) {
  doc.save().strokeColor(color).lineWidth(0.8).moveTo(x1, y).lineTo(x2, y).stroke().restore();
}

function drawBarcode(doc: Doc, value: string, x: number, y: number, width: number, height: number) {
  const bars = code39Bars(value, width);
  doc.save().fillColor('#000000');
  bars.forEach((bar) => doc.rect(x + bar.x, y, Math.max(bar.width, 0.4), height).fill());
  doc.restore();
  doc
    .fontSize(8)
    .fillColor(INK)
    .font('Helvetica')
    .text(`*${value.toUpperCase()}*`, x, y + height + 3, { width, align: 'center' });
}

/* ------------------------- page 1: shipping label ---------------------- */

function drawShippingLabel(doc: Doc, order: OrderDto) {
  const left = 36;
  const right = 559;
  const width = right - left;

  doc.rect(left, 36, width, 744).strokeColor(LINE).lineWidth(1).stroke();

  // --- header band -------------------------------------------------------
  doc.rect(left, 36, width, 54).fillColor('#F3F4F6').fill();
  doc.fillColor(INK).font('Helvetica-Bold').fontSize(18).text(env.store.name.toUpperCase(), left + 14, 52);
  doc
    .font('Helvetica')
    .fontSize(8.5)
    .fillColor(MUTED)
    .text(`${env.store.city}, ${env.store.state} • ${env.store.phone}`, left + 14, 72);
  doc
    .font('Helvetica-Bold')
    .fontSize(11)
    .fillColor(INK)
    .text('SHIPPING LABEL', right - 174, 52, { width: 160, align: 'right' });
  doc
    .font('Helvetica')
    .fontSize(9)
    .fillColor(MUTED)
    .text(`Order ${order.orderNumber}`, right - 174, 68, { width: 160, align: 'right' });

  // --- payment flag: the single most important line for the agent --------
  const box = { x: left + 14, y: 104, w: width - 28, h: 40 };
  const isCod = order.paymentMethod === 'cod' && order.paymentStatus !== 'paid';
  doc.rect(box.x, box.y, box.w, box.h).fillColor(isCod ? '#FEF3C7' : '#DCFCE7').fill();
  doc
    .rect(box.x, box.y, box.w, box.h)
    .strokeColor(isCod ? '#B45309' : '#15803D')
    .lineWidth(1.2)
    .stroke();
  doc
    .font('Helvetica-Bold')
    .fontSize(15)
    .fillColor(isCod ? '#92400E' : '#166534')
    .text(
      isCod ? `COLLECT ON DELIVERY: ${rupees(order.grandTotal)}` : 'PREPAID — DO NOT COLLECT CASH',
      box.x,
      box.y + 13,
      { width: box.w, align: 'center' },
    );

  // --- deliver to --------------------------------------------------------
  let y = 160;
  const addr = order.shippingAddress;
  doc.font('Helvetica-Bold').fontSize(9).fillColor(MUTED).text('DELIVER TO', left + 14, y);
  y += 15;
  doc.font('Helvetica-Bold').fontSize(14).fillColor(INK).text(addr.fullName, left + 14, y, { width: 300 });
  y += 19;
  doc.font('Helvetica').fontSize(11).fillColor(INK);
  const lines = [
    addr.line1,
    addr.line2,
    addr.landmark ? `Landmark: ${addr.landmark}` : null,
    `${addr.city}, ${addr.state}`,
  ].filter(Boolean) as string[];
  lines.forEach((line) => {
    doc.text(line, left + 14, y, { width: 300 });
    y += 15;
  });
  doc.font('Helvetica-Bold').fontSize(14).text(`PIN: ${addr.pincode}`, left + 14, y);
  y += 19;
  doc.font('Helvetica-Bold').fontSize(12).text(`Phone: ${addr.phone}`, left + 14, y);

  // --- barcode block (to the right of the address) -----------------------
  drawBarcode(doc, order.orderNumber, right - 200, 168, 186, 52);
  doc
    .font('Helvetica')
    .fontSize(8.5)
    .fillColor(MUTED)
    .text(`Placed ${formatDate(order.placedAt)}`, right - 200, 236, { width: 186, align: 'center' });
  if (order.tracking.trackingNumber) {
    doc
      .font('Helvetica-Bold')
      .fontSize(9)
      .fillColor(INK)
      .text(
        `${order.tracking.courierName ?? 'Courier'} • AWB ${order.tracking.trackingNumber}`,
        right - 200,
        250,
        { width: 186, align: 'center' },
      );
  }

  // --- return address ----------------------------------------------------
  y = 300;
  hr(doc, y - 10, left + 14, right - 14);
  doc.font('Helvetica-Bold').fontSize(9).fillColor(MUTED).text('IF UNDELIVERED, RETURN TO', left + 14, y);
  doc
    .font('Helvetica')
    .fontSize(9.5)
    .fillColor(INK)
    .text(
      `${env.store.legalName}, ${env.store.line1}${env.store.line2 ? ', ' + env.store.line2 : ''}, ` +
        `${env.store.city}, ${env.store.state} - ${env.store.pincode}`,
      left + 14,
      y + 13,
      { width: width - 28 },
    );

  // --- what is in the box ------------------------------------------------
  y = 352;
  hr(doc, y - 8, left + 14, right - 14);
  doc.font('Helvetica-Bold').fontSize(9).fillColor(MUTED).text('PACKING LIST', left + 14, y);
  y += 16;

  const cols = { item: left + 14, size: 322, color: 372, qty: 462, print: 500 };
  doc.font('Helvetica-Bold').fontSize(8.5).fillColor(MUTED);
  doc.text('ITEM', cols.item, y);
  doc.text('SIZE', cols.size, y);
  doc.text('COLOUR', cols.color, y);
  doc.text('QTY', cols.qty, y);
  doc.text('PRINT', cols.print, y);
  y += 12;
  hr(doc, y, left + 14, right - 14);
  y += 7;

  doc.font('Helvetica').fontSize(9.5).fillColor(INK);
  order.items.forEach((item) => {
    const nameHeight = doc.heightOfString(item.productName, { width: 290 });
    doc.fillColor(INK).text(item.productName, cols.item, y, { width: 290 });
    doc.text(item.size, cols.size, y, { width: 44 });
    doc.text(item.colorName ?? '-', cols.color, y, { width: 84 });
    doc.text(String(item.quantity), cols.qty, y, { width: 30 });
    doc
      .fillColor(item.isCustomized ? '#B45309' : MUTED)
      .text(item.isCustomized ? 'CUSTOM' : 'Stock', cols.print, y, { width: 55 });
    y += Math.max(nameHeight, 12) + 5;
  });

  hr(doc, y, left + 14, right - 14);
  y += 8;
  doc.font('Helvetica-Bold').fontSize(10).fillColor(INK);
  doc.text(`Total units: ${order.itemCount}`, cols.item, y);
  doc.text(`Order value: ${rupees(order.grandTotal)}`, 360, y, { width: 185, align: 'right' });

  // --- print instructions for customised items ---------------------------
  const customised = order.items.filter((item) => item.isCustomized);
  if (customised.length) {
    y += 26;
    hr(doc, y - 8, left + 14, right - 14);
    doc.font('Helvetica-Bold').fontSize(9).fillColor(MUTED).text('PRINT INSTRUCTIONS', left + 14, y);
    y += 15;
    doc.font('Helvetica').fontSize(8.5).fillColor(INK);
    customised.forEach((item) => {
      const front = item.frontLayers.length;
      const back = item.backLayers.length;
      const text =
        `${item.productName} (${item.size}, ${item.colorName ?? 'default'}) x${item.quantity} — ` +
        `front: ${front} layer${front === 1 ? '' : 's'}, back: ${back} layer${back === 1 ? '' : 's'}` +
        `${item.printNotes ? ` — ${item.printNotes}` : ''}`;
      doc.text(text, left + 14, y, { width: width - 28 });
      y += doc.heightOfString(text, { width: width - 28 }) + 2;
    });
    doc
      .fillColor(MUTED)
      .fontSize(8)
      .text('Open the order in the admin panel for exact artwork placement.', left + 14, y + 2);
  }

  // --- footer ------------------------------------------------------------
  doc
    .font('Helvetica')
    .fontSize(8)
    .fillColor(MUTED)
    .text(
      `Questions? ${env.store.email} • ${env.store.phone}    |    Cut along the border and paste on the package.`,
      left + 14,
      762,
      { width: width - 28, align: 'center' },
    );
}

/* --------------------------- page 2: tax invoice ----------------------- */

function drawTaxInvoice(doc: Doc, order: OrderDto, invoiceNumber: string) {
  const left = 36;
  const right = 559;
  const width = right - left;

  doc.font('Helvetica-Bold').fontSize(20).fillColor(INK).text(env.store.name, left, 48);
  doc
    .font('Helvetica')
    .fontSize(9)
    .fillColor(MUTED)
    .text(env.store.legalName, left, 72)
    .text(`${env.store.line1}${env.store.line2 ? ', ' + env.store.line2 : ''}`, left, 84, { width: 260 })
    .text(`${env.store.city}, ${env.store.state} - ${env.store.pincode}`, left, 96)
    .text(`${env.store.email} • ${env.store.phone}`, left, 108);
  if (env.store.gstin) doc.text(`GSTIN: ${env.store.gstin}`, left, 120);

  doc
    .font('Helvetica-Bold')
    .fontSize(16)
    .fillColor(INK)
    .text('TAX INVOICE', right - 220, 48, { width: 220, align: 'right' });
  doc.font('Helvetica').fontSize(9).fillColor(MUTED);
  doc.text(`Invoice no: ${invoiceNumber}`, right - 220, 72, { width: 220, align: 'right' });
  doc.text(`Invoice date: ${formatDate(new Date())}`, right - 220, 84, { width: 220, align: 'right' });
  doc.text(`Order no: ${order.orderNumber}`, right - 220, 96, { width: 220, align: 'right' });
  doc.text(`Order date: ${formatDate(order.placedAt)}`, right - 220, 108, { width: 220, align: 'right' });
  doc.text(
    `Payment: ${order.paymentMethod === 'cod' ? 'Cash on delivery' : 'Online (Razorpay)'} — ${order.paymentStatus}`,
    right - 220,
    120,
    { width: 220, align: 'right' },
  );

  hr(doc, 142);

  // --- parties -----------------------------------------------------------
  const addr = order.shippingAddress;
  doc.font('Helvetica-Bold').fontSize(9).fillColor(MUTED).text('BILL TO', left, 154);
  doc.font('Helvetica-Bold').fontSize(11).fillColor(INK).text(order.customer.name, left, 168);
  doc
    .font('Helvetica')
    .fontSize(9.5)
    .fillColor(INK)
    .text(order.customer.email, left, 184, { width: 250 })
    .text(order.customer.phone, left, 196);

  doc.font('Helvetica-Bold').fontSize(9).fillColor(MUTED).text('SHIP TO', 310, 154);
  doc.font('Helvetica-Bold').fontSize(11).fillColor(INK).text(addr.fullName, 310, 168);
  doc
    .font('Helvetica')
    .fontSize(9.5)
    .text(
      [addr.line1, addr.line2, `${addr.city}, ${addr.state} - ${addr.pincode}`, addr.country, addr.phone]
        .filter(Boolean)
        .join('\n'),
      310,
      184,
      { width: 240 },
    );

  // --- line items --------------------------------------------------------
  let y = 268;
  doc.rect(left, y - 6, width, 20).fillColor('#F3F4F6').fill();
  doc.font('Helvetica-Bold').fontSize(8.5).fillColor(MUTED);
  doc.text('#', left + 6, y);
  doc.text('DESCRIPTION', left + 24, y);
  doc.text('QTY', 386, y, { width: 30, align: 'right' });
  doc.text('RATE', 426, y, { width: 55, align: 'right' });
  doc.text('AMOUNT', 491, y, { width: 62, align: 'right' });
  y += 24;

  order.items.forEach((item, index) => {
    const description =
      `${item.productName}${item.colorName ? ` — ${item.colorName}` : ''}, Size ${item.size}` +
      `${item.isCustomized ? ' (custom print)' : ''}`;
    const height = doc.font('Helvetica').fontSize(9.5).heightOfString(description, { width: 350 });

    doc.fillColor(INK).font('Helvetica').fontSize(9.5);
    doc.text(String(index + 1), left + 6, y);
    doc.text(description, left + 24, y, { width: 350 });
    doc.text(String(item.quantity), 386, y, { width: 30, align: 'right' });
    doc.text(rupees(item.unitPrice), 426, y, { width: 55, align: 'right' });
    doc.text(rupees(item.lineTotal), 491, y, { width: 62, align: 'right' });

    y += Math.max(height, 12) + 8;
    hr(doc, y - 4, left, right, '#EEF0F3');
  });

  // --- totals ------------------------------------------------------------
  y += 10;
  const labelX = 360;
  const valueX = 466;
  const rows: Array<[string, string]> = [['Subtotal', rupees(order.subtotal)]];
  if (order.discountTotal > 0) {
    rows.push([
      `Discount${order.couponCode ? ` (${order.couponCode})` : ''}`,
      `- ${rupees(order.discountTotal)}`,
    ]);
  }
  rows.push(['Shipping', order.shippingFee > 0 ? rupees(order.shippingFee) : 'FREE']);
  rows.push([`GST (${env.pricing.taxPercent}%)`, rupees(order.taxTotal)]);

  doc.font('Helvetica').fontSize(9.5).fillColor(INK);
  rows.forEach(([label, value]) => {
    doc.text(label, labelX, y, { width: 100, align: 'right' });
    doc.text(value, valueX, y, { width: 87, align: 'right' });
    y += 15;
  });

  hr(doc, y + 2, labelX, right);
  y += 9;
  doc.font('Helvetica-Bold').fontSize(12).fillColor(INK);
  doc.text('Grand total', labelX, y, { width: 100, align: 'right' });
  doc.text(rupees(order.grandTotal), valueX, y, { width: 87, align: 'right' });
  y += 20;
  doc
    .font('Helvetica')
    .fontSize(8)
    .fillColor(MUTED)
    .text('All prices are inclusive of GST where applicable.', 240, y, { width: 313, align: 'right' });

  // --- footer ------------------------------------------------------------
  y = Math.max(y + 40, 640);
  hr(doc, y);
  doc
    .font('Helvetica')
    .fontSize(8.5)
    .fillColor(MUTED)
    .text(
      'This is a computer generated invoice and does not require a signature. ' +
        'Custom printed items are made to order and are not eligible for return unless damaged or defective. ' +
        `Reach us at ${env.store.email} within 7 days of delivery for any issue.`,
      left,
      y + 10,
      { width },
    );
  doc
    .font('Helvetica-Bold')
    .fontSize(9)
    .fillColor(INK)
    .text(`For ${env.store.legalName}`, right - 200, y + 62, { width: 200, align: 'right' })
    .font('Helvetica')
    .fillColor(MUTED)
    .text('Authorised signatory', right - 200, y + 94, { width: 200, align: 'right' });
}

/* ------------------------------- public API ---------------------------- */

export interface InvoiceResult {
  invoiceNumber: string;
  filePath: string;
  relativePath: string;
  regenerated: boolean;
}

/** Renders the two-page PDF. Exported so it can be exercised without a database. */
export function renderInvoicePdf(order: OrderDto, invoiceNumber: string, filePath: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 36 });
    const stream = fs.createWriteStream(filePath);
    stream.on('finish', () => resolve());
    stream.on('error', reject);
    doc.on('error', reject);
    doc.pipe(stream);

    drawShippingLabel(doc, order);
    doc.addPage();
    drawTaxInvoice(doc, order, invoiceNumber);

    doc.end();
  });
}

/**
 * Generates (or returns the existing) invoice PDF for an order.
 * Page 1 is the shipping label the delivery agent needs, page 2 the tax invoice.
 */
export async function generateInvoice(orderId: number, force = false): Promise<InvoiceResult> {
  const row = await queryOne<OrderRow>('SELECT * FROM orders WHERE id = ?', [orderId]);
  if (!row) throw ApiError.notFound('Order not found');
  if (row.status === 'pending') {
    throw ApiError.badRequest('This order has not been paid for yet, so no invoice can be raised.');
  }

  const existingPath = row.invoice_path ? path.resolve(process.cwd(), row.invoice_path) : null;
  if (!force && row.invoice_number && existingPath && fs.existsSync(existingPath)) {
    return {
      invoiceNumber: row.invoice_number,
      filePath: existingPath,
      relativePath: row.invoice_path!,
      regenerated: false,
    };
  }

  const order = await getOrder(orderId, { adminView: true });
  // Re-generating keeps the original number — an invoice number is never reused.
  const invoiceNumber = row.invoice_number || (await nextInvoiceNumber());

  fs.mkdirSync(INVOICE_ROOT, { recursive: true });
  const fileName = `${invoiceNumber}-${row.order_number}.pdf`;
  const filePath = path.join(INVOICE_ROOT, fileName);
  const relativePath = `${env.invoiceDir}/${fileName}`;

  await renderInvoicePdf(order, invoiceNumber, filePath);

  await execute(
    'UPDATE orders SET invoice_number = ?, invoice_path = ?, invoice_generated_at = NOW() WHERE id = ?',
    [invoiceNumber, relativePath, orderId],
  );

  return { invoiceNumber, filePath, relativePath, regenerated: true };
}

export async function getInvoiceFile(orderId: number): Promise<{ filePath: string; fileName: string }> {
  const result = await generateInvoice(orderId, false);
  return { filePath: result.filePath, fileName: path.basename(result.filePath) };
}
