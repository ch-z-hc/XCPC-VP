import { createHash, randomUUID } from 'node:crypto'
import { readFile, rename, rm, writeFile } from 'node:fs/promises'

const dataDir = new URL('../public/data/', import.meta.url)
const catalog = JSON.parse(
  await readFile(new URL('catalog.json', dataDir), 'utf8'),
)

for (const { label, file, url, sha256 } of catalog) {
  const response = await fetch(url, { signal: AbortSignal.timeout(60000) })
  if (!response.ok) throw new Error(`${url} returned HTTP ${response.status}`)

  const bytes = Buffer.from(await response.arrayBuffer())
  const actual = createHash('sha256').update(bytes).digest('hex')
  if (actual !== sha256)
    throw new Error(`${file}: expected ${sha256}, received ${actual}`)

  const destination = new URL(file, dataDir)
  const temporary = new URL(`${file}.${randomUUID()}.tmp`, dataDir)
  try {
    await writeFile(temporary, bytes, { flag: 'wx' })
    await rename(temporary, destination)
  } finally {
    await rm(temporary, { force: true })
  }
  console.log(`${label}  ${file}  SHA-256 ${actual}`)
}
