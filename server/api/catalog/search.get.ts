const SORTS = ['relevance', 'updated', 'created'] as const

export default defineEventHandler(async (event) => {
  const viewer = await requireCatalogRead(event)

  const query = getQuery(event)
  const list = await listProjects({
    type: typeof query.type === 'string' ? query.type : undefined,
    statuses: isAdmin(viewer) && query.status === 'any' ? PROJECT_STATUSES : undefined,
    query: typeof query.q === 'string' ? query.q : undefined,
    gameVersions: listParam(query.gameVersions),
    loaders: listParam(query.loaders),
    notLoaders: listParam(query.notLoaders),
    categories: listParam(query.categories),
    notCategories: listParam(query.notCategories),
    anyCategories: listParam(query.anyCategories),
    environment: listParam(query.environment)?.filter(isEnvironment),
    dependsOn: listParam(query.dependsOn),
    openSource: query.openSource === 'true' ? true : query.openSource === 'false' ? false : undefined,
    notDisclosures: listParam(query.notDisclosures)?.filter(isDisclosureKey),
    sort: SORTS.includes(query.sort as never) ? query.sort as typeof SORTS[number] : 'downloads',
    offset: Number(query.offset) || 0,
    limit: Number(query.limit) || 20,
  })

  return {
    hits: list.hits.map(shortProject),
    total: list.total,
    offset: list.offset,
    limit: list.limit,
  }
})
