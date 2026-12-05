// Download rows as an Excel (.xlsx) file. Loaded only when someone exports.
export type Cell = string | number | null
export async function downloadExcel(fileName: string, header: string[], rows: Cell[][]) {
  const { default: writeExcelFile } = await import('write-excel-file/browser')
  const data = [header.map((h) => ({ value: h, fontWeight: 'bold' as const })), ...rows.map((r) => r.map((v) => (v === null ? null : { value: v })))]
  await writeExcelFile(data, {
    columns: header.map((h) => ({ width: Math.max(12, h.length + 4) })),
  }).toFile(fileName.endsWith('.xlsx') ? fileName : `${fileName}.xlsx`)
}
