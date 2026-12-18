export function usePublishMenu() {
  const { t } = useI18n()
  const localePath = useLocalePath()
  const creating = useCreateFlows()

  return computed(() => [
    {
      label: t('create.project.title'),
      icon: 'i-pixelarticons-package',
      to: localePath('/create/project'),
    },
    {
      label: t('create.organization.title'),
      icon: 'i-pixelarticons-users',
      onSelect: () => { creating.organization.value = true },
    },
    {
      label: t('create.collection.title'),
      icon: 'i-pixelarticons-bookmark',
      onSelect: () => { creating.collection.value = true },
    },
  ])
}
