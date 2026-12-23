export function useCopyAddress() {
  const { t } = useI18n()
  const toast = useToast()

  async function copy(address: string) {
    try {
      await navigator.clipboard.writeText(address)
      toast.add({ title: t('catalog.server.copied'), icon: 'i-uil-check' })
    }
    catch { toast.add({ title: t('auth.genericError'), color: 'error' }) }
  }

  return { copy }
}
