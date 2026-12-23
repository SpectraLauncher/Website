export function usePublishMenu() {
  const { t } = useI18n()
  const localePath = useLocalePath()
  const creating = useCreateFlows()

  return computed(() => [
    {
      label: t('create.project.title'),
      icon: 'i-uil-package',
      to: localePath('/create/project'),
    },
    {
      label: t('create.server.title'),
      icon: 'i-uil-server',
      to: localePath('/create/server'),
    },
    {
      label: t('create.organization.title'),
      icon: 'i-uil-users-alt',
      onSelect: () => { creating.organization.value = true },
    },
    {
      label: t('create.collection.title'),
      icon: 'i-uil-bookmark',
      onSelect: () => { creating.collection.value = true },
    },
  ])
}
