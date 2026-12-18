export interface PackTreeEntry {
  path: string
  size: number
  source: 'download' | 'override'
  side: 'client' | 'server' | null
}

export interface PackTreeNode {
  name: string
  path: string
  size: number
  files: number
  entry?: PackTreeEntry
  children: PackTreeNode[]
}

/** A flat file list as folders, folders before files, each sorted by name. */
export function buildPackTree(entries: PackTreeEntry[]): PackTreeNode[] {
  const root: PackTreeNode = { name: '', path: '', size: 0, files: 0, children: [] }

  for (const entry of entries) {
    const parts = entry.path.split('/').filter(Boolean)
    let node = root
    parts.forEach((name, i) => {
      node.size += entry.size
      node.files++
      const path = parts.slice(0, i + 1).join('/')
      let child = node.children.find(c => c.name === name && !c.entry === (i < parts.length - 1))
      if (!child) {
        child = { name, path, size: 0, files: 0, children: [] }
        node.children.push(child)
      }
      node = child
    })
    node.size += entry.size
    node.files++
    node.entry = entry
  }

  const sort = (node: PackTreeNode) => {
    node.children.sort((a, b) => Number(!!a.entry) - Number(!!b.entry) || a.name.localeCompare(b.name))
    node.children.forEach(sort)
  }
  sort(root)
  return root.children
}
