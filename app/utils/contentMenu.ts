import { isActiveType, type ProjectType } from '../../shared/utils/catalog-types'
import { CATALOG_TYPES } from './catalogTypes'

// Registry: the order of the Content menu. A type is a link once it is in
// ACTIVE_TYPES and is shown greyed out until then. To add one, put its id
// here, e.g. 'shader' — the label, icon and address come from CATALOG_TYPES.
export const CONTENT_MENU: readonly ProjectType[] = [
  'mod', 'modpack', 'resourcepack', 'datapack', 'schematic', 'plugin', 'server',
]

export const COMPACT_MENU_UI = {
  content: 'min-w-56',
  childList: 'gap-0.5 p-1.5',
  childLink: 'items-center gap-3 px-3 py-2',
  childLinkIcon: 'size-5',
  childLinkLabel: 'font-semibold',
}

export function launcherMenu(path: (to: string) => string, t: (key: string) => string) {
  return [
    { label: t('nav.download'), icon: 'i-uil-download-alt', to: path('/launcher') },
    { label: t('nav.changelog'), icon: 'i-uil-history', to: path('/launcher/changelog') },
    { label: t('nav.addons'), icon: 'i-uil-plus-square', to: path('/addon') },
  ]
}

export function contentMenu(path: (to: string) => string, t: (key: string) => string) {
  return CONTENT_MENU.map((type) => {
    const entry = CATALOG_TYPES.find(item => item.type === type)!
    return {
      label: t(`nav.${entry.key}`),
      icon: entry.icon,
      ...(isActiveType(type) ? { to: path(`/${entry.prefix}`) } : { disabled: true, class: 'opacity-45 pointer-events-none' }),
    }
  })
}
