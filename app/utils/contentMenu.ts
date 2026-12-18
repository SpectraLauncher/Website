import { isActiveType, type ProjectType } from '../../shared/utils/catalog-types'
import { CATALOG_TYPES } from './catalogTypes'

// Registry: the order of the Content menu. A type is a link once it is in
// ACTIVE_TYPES and is shown as coming soon until then. To add one, put its id
// here, e.g. 'shader' — the label, icon and address come from CATALOG_TYPES.
export const CONTENT_MENU: readonly ProjectType[] = [
  'addon', 'mod', 'modpack', 'resourcepack', 'datapack', 'schematic', 'plugin',
]

export function contentMenu(path: (to: string) => string, t: (key: string) => string) {
  return CONTENT_MENU.map((type) => {
    const entry = CATALOG_TYPES.find(item => item.type === type)!
    const description = t(`nav.${entry.key}Desc`)
    return {
      label: t(`nav.${entry.key}`),
      icon: entry.icon,
      ...(isActiveType(type)
        ? { to: path(`/${entry.prefix}`), description }
        : { disabled: true, class: 'opacity-55 pointer-events-none', description: `${t('nav.soon')} · ${description}` }),
    }
  })
}
