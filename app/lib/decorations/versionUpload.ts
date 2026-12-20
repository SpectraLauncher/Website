import type { DecorationVersionBundle } from '../../../shared/utils/decoration-version'

export async function readVersionUpload(files: File[]): Promise<{ bundle?: DecorationVersionBundle, files?: Record<string, unknown> }> {
  if (!files.length) throw new Error('Choose a decoration bundle or exported files.')
  const bundles = files.filter(file => file.name.endsWith('.spectra-cosmetic'))
  if (bundles.length) {
    if (files.length !== 1) throw new Error('Choose one bundle, or individual exported files.')
    if (bundles[0]!.size > 8_000_000) throw new Error('The decoration bundle exceeds 8 MB.')
    const bundle = JSON.parse(await bundles[0]!.text())
    if (bundle?.format !== 1 || !bundle.files || Array.isArray(bundle.files) || typeof bundle.files !== 'object') throw new Error('Choose a valid .spectra-cosmetic bundle.')
    return { bundle }
  }
  const assets: Record<string, unknown> = {}
  for (const file of files) {
    if (Object.hasOwn(assets, file.name)) throw new Error('Each exported file must have a unique name.')
    if (file.size > 4_194_304) throw new Error('Each exported file must be smaller than 4 MB.')
    if (file.name.endsWith('.json')) assets[file.name] = JSON.parse(await file.text())
    else if (file.name.endsWith('.png')) {
      const bytes = new Uint8Array(await file.arrayBuffer()); let binary = ''
      for (const byte of bytes) binary += String.fromCharCode(byte)
      assets[file.name] = btoa(binary)
    } else throw new Error('Choose exported JSON and PNG files, or a .spectra-cosmetic bundle.')
  }
  return { files: assets }
}
