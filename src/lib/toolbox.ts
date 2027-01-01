export const tools = [
  'Format JSON',
  'CSV to JSON',
  'JSON to CSV',
  'Compare code',
  'QR code',
  'Resize image',
  'Merge PDFs',
  'Invoice PDF',
] as const
export type Utility = (typeof tools)[number]
export async function convert(kind: Utility, text: string, second = '') {
  if (!text.trim() && kind !== 'Compare code') throw Error('Enter some text first.')
  if (kind === 'Format JSON') return JSON.stringify(JSON.parse(text), null, 2)
  if (kind === 'Compare code') {
    if (text === second) return 'No differences.'
    if (text.length + second.length > 150000) throw Error('Compare up to 150,000 characters.')
    const patch = (await import('diff')).createPatch('change', text, second, undefined, undefined, {
      timeout: 1300,
    })
    if (!patch) throw Error('Try comparing a smaller part of the change.')
    return patch
  }
  const { default: Papa } = await import('papaparse')
  if (kind === 'CSV to JSON') {
    const rows = Papa.parse(text, { header: true, skipEmptyLines: true })
    if (rows.errors.length) throw Error('Check CSV headers and columns. ' + rows.errors[0].message)
    return JSON.stringify(rows.data, null, 2)
  }
  const rows = JSON.parse(text)
  if (
    !Array.isArray(rows) ||
    !rows.length ||
    rows.some(
      (x) =>
        !x ||
        Array.isArray(x) ||
        typeof x !== 'object' ||
        Object.values(x).some((v) => v !== null && typeof v === 'object')
    )
  )
    throw Error('Use an array of flat JSON objects.')
  const columns = [...new Set(rows.flatMap((r) => Object.keys(r)))]
  if (!columns.length || columns.length * rows.length > 200000)
    throw Error('Use a smaller table with named columns.')
  return Papa.unparse(
    { fields: columns, data: rows.map((r) => columns.map((k) => (Object.hasOwn(r, k) ? r[k] : ''))) },
    { escapeFormulae: true }
  )
}
export async function merge(documents: ArrayBuffer[]) {
  const { PDFDocument } = await import('pdf-lib')
  const result = await PDFDocument.create()
  for (const bytes of documents) {
    const src = await PDFDocument.load(bytes)
    if (result.getPageCount() + src.getPageCount() > 200) throw Error('Choose up to 200 pages.')
    for (const page of await result.copyPages(src, src.getPageIndices())) result.addPage(page)
  }
  return result.save()
}
export async function invoice(data: Record<string, string>) {
  const { PDFDocument, StandardFonts, rgb } = await import('pdf-lib')
  const doc = await PDFDocument.create(),
    page = doc.addPage([595, 842])
  const font = await doc.embedFont(StandardFonts.Helvetica),
    strong = await doc.embedFont(StandardFonts.HelveticaBold)
  const { sender, client, number, date, item, amount, currency } = data
  if (
    ![sender, client, number, date, item, currency].every((x) => x?.trim()) ||
    !/^\d{1,10}(\.\d{1,2})?$/.test(amount) ||
    Number(amount) <= 0 ||
    !/^[A-Z]{3}$/.test(currency)
  )
    throw Error('Fill in all fields and a positive amount with up to two decimals.')
  function draw(text: string, y: number, size = 13, bold = false) {
    const face = bold ? strong : font
    try {
      if (face.widthOfTextAtSize(text, size) > 495) throw Error()
    } catch {
      throw Error('Use shorter text with Latin characters for this PDF.')
    }
    page.drawText(text, { x: 50, y, size, font: face, color: rgb(0.06, 0.24, 0.19) })
  }
  draw('INVOICE', 755, 29, true)
  draw(number + '    /    ' + date, 718)
  draw('FROM', 635, 11, true)
  draw(sender, 610, 16)
  draw('BILL TO', 545, 11, true)
  draw(client, 520, 16)
  draw('DESCRIPTION', 425, 11, true)
  draw(item, 400)
  page.drawLine({ start: { x: 50, y: 360 }, end: { x: 545, y: 360 }, color: rgb(0.5, 0.67, 0.6) })
  draw('Total     ' + currency + ' ' + Number(amount).toFixed(2), 318, 20, true)
  return doc.save()
}
