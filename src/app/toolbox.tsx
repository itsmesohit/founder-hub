'use client'
import { useState } from 'react'
import { tools, convert, invoice, merge, type Utility } from '@/lib/toolbox'
function download(name: string, blob: Blob) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 15000)
}
async function imageBlob(file: File, width: number) {
  if (
    !file ||
    !['image/png', 'image/jpeg', 'image/webp'].includes(file.type) ||
    !Number.isInteger(width) ||
    width < 1 ||
    width > 4096
  )
    throw Error('Use a PNG, JPG or WebP image and a width from 1 to 4096.')
  const image = await createImageBitmap(file)
  try {
    const height = Math.max(1, Math.round((image.height * width) / image.width))
    if (height * width > 16000000 || height > 8192) throw Error('Choose a smaller width.')
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const ctx = canvas.getContext('2d')
    if (!ctx) throw Error('Canvas unavailable.')
    ctx.drawImage(image, 0, 0, width, height)
    return await new Promise<Blob>((ok, fail) =>
      canvas.toBlob((b) => (b ? ok(b) : fail(Error('Image conversion failed.'))), 'image/png')
    )
  } finally {
    image.close()
  }
}
export function Toolbox() {
  const [type, pick] = useState<Utility>('Format JSON')
  return (
    <>
      <small>Files and text stay in this browser. Results download to this device.</small>
      <label>
        Tool
        <select value={type} onChange={(e) => pick(e.target.value as Utility)}>
          {tools.map((t) => (
            <option key={t}>{t}</option>
          ))}
        </select>
      </label>
      <Tool key={type} kind={type} />
      <small>
        For more utilities,{' '}
        <a href="https://jellykit.dev/" target="_blank" rel="noopener noreferrer" className="text">
          open JellyKit separately
        </a>
        . No inputs are shared.
      </small>
    </>
  )
}
function Tool({ kind }: { kind: Utility }) {
  const [text, edit] = useState(''),
    [second, compare] = useState(''),
    [output, show] = useState(''),
    [error, fail] = useState(''),
    [busy, run] = useState(false)
  const [fields, set] = useState<Record<string, string>>({
    currency: 'INR',
    date: new Date().toLocaleDateString('en-CA'),
  })
  const [files, select] = useState<File[]>([]),
    [width, size] = useState(1024)
  const pdf = kind === 'Merge PDFs',
    img = kind === 'Resize image',
    bill = kind === 'Invoice PDF',
    qr = kind === 'QR code'
  const ext = kind === 'Compare code' ? 'patch' : kind === 'JSON to CSV' ? 'csv' : 'json'
  const savePDF = (name: string, bytes: Uint8Array) =>
    download(name + '.pdf', new Blob([new Uint8Array(bytes)], { type: 'application/pdf' }))
  async function processInput() {
    run(true)
    fail('')
    show('')
    try {
      if (files.reduce((n, f) => n + f.size, 0) > 24000000)
        throw Error('Choose files under 24 MB in total.')
      if (pdf) {
        if (files.length < 2 || files.length > 12) throw Error('Select 2–12 PDFs in the order shown.')
        savePDF('combined', await merge(await Promise.all(files.map((f) => f.arrayBuffer()))))
      } else if (img) download('resized.png', await imageBlob(files[0], width))
      else if (bill) savePDF('invoice', await invoice(fields))
      else if (qr) {
        if (!text.trim()) throw Error('Enter text or a URL.')
        const QR = (await import('qrcode')).default
        const canvas = await QR.toCanvas(text, { width: 600, margin: 4 })
        const blob = await new Promise<Blob | null>((ok) => canvas.toBlob(ok))
        if (!blob) throw Error('Could not create a QR code.')
        download('qr.png', blob)
      } else show(await convert(kind, text, second))
    } catch (e) {
      fail(e instanceof Error ? e.message : 'Check the input and try again.')
    } finally {
      run(false)
    }
  }
  return (
    <div className="agentFields">
      {pdf || img ? (
        <>
          <label>
            {pdf ? 'PDFs in merge order' : 'Image'}
            <input
              type="file"
              multiple={pdf}
              accept={pdf ? 'application/pdf' : 'image/jpeg,image/png,image/webp'}
              onChange={(e) => select(Array.from(e.target.files || []))}
            />
          </label>
          {pdf ? (
            <ol>
              {files.map((f, i) => (
                <li key={i}>{f.name}</li>
              ))}
            </ol>
          ) : (
            <label>
              Width in pixels
              <input
                type="number"
                min={1}
                max={4096}
                value={width}
                onChange={(e) => size(Number(e.target.value))}
              />
            </label>
          )}
        </>
      ) : bill ? (
        <>
          <div className="two">
            {Object.entries({
              sender: 'From',
              client: 'Bill to',
              number: 'Invoice number',
              date: 'Date',
              item: 'Item',
              amount: 'Total',
              currency: 'Currency code',
            }).map(([k, n]) => (
              <label key={k}>
                {n}
                <input
                  maxLength={70}
                  value={fields[k] || ''}
                  onChange={(e) => set({ ...fields, [k]: e.target.value })}
                />
              </label>
            ))}
          </div>
          <small>One item. Enter the final amount. No tax calculation.</small>
        </>
      ) : (
        <>
          <label>
            {kind === 'Compare code' ? 'Before' : qr ? 'Text or URL' : 'Input'}
            <textarea
              rows={6}
              className="code"
              maxLength={qr ? 1800 : 400000}
              value={text}
              onChange={(e) => {
                edit(e.target.value)
                show('')
              }}
            />
          </label>
          {kind === 'Compare code' && (
            <label>
              After
              <textarea
                rows={6}
                className="code"
                maxLength={150000}
                value={second}
                onChange={(e) => {
                  compare(e.target.value)
                  show('')
                }}
              />
            </label>
          )}
        </>
      )}
      <button type="button" className="primary" disabled={busy} onClick={processInput}>
        {busy ? 'Working…' : pdf || img || bill || qr ? 'Create and download' : kind}
      </button>
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      {output && (
        <>
          <label>
            Result
            <textarea readOnly className="code" rows={7} value={output} />
          </label>
          <button
            type="button"
            className="secondary"
            onClick={() => download('result.' + ext, new Blob([output], { type: 'text/plain' }))}
          >
            Download .{ext}
          </button>
        </>
      )}
    </div>
  )
}
