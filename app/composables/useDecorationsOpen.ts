/** Whether this visitor may see the closed decorations shop, asked of the same gate its pages use. */
export async function useDecorationsOpen() {
  const { data } = await useFetch<{ ok: boolean }>('/api/catalog/decorations/gate', { key: 'decorations-gate' })
  return computed(() => Boolean(data.value?.ok))
}
