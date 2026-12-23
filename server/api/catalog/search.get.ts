const SORTS = ['relevance', 'updated', 'created', 'players', 'plays', 'follows'] as const

export default defineEventHandler(async (event) => {
  const viewer = await requireCatalogRead(event)

  const query = getQuery(event)
  const modgrade = query.modgradePassed === 'true' ? await modgradePassedProjects() : undefined
  const gameVersions = listParam(query.gameVersions)
  const loaders = listParam(query.loaders)
  const list = await listProjects({
    projectIds: modgrade ? [...modgrade.keys()] : undefined,
    type: typeof query.type === 'string' ? query.type : undefined,
    statuses: isAdmin(viewer) && query.status === 'any' ? PROJECT_STATUSES : undefined,
    query: typeof query.q === 'string' ? query.q : undefined,
    gameVersions,
    loaders,
    notLoaders: listParam(query.notLoaders),
    categories: listParam(query.categories),
    notCategories: listParam(query.notCategories),
    anyCategories: listParam(query.anyCategories),
    environment: listParam(query.environment)?.filter(isEnvironment),
    dependsOn: listParam(query.dependsOn),
    languages: listParam(query.languages),
    regions: listParam(query.regions),
    notRegions: listParam(query.notRegions),
    serverKinds: listParam(query.serverKinds),
    serverStatus: listParam(query.serverStatus),
    openSource: query.openSource === 'true' ? true : query.openSource === 'false' ? false : undefined,
    notDisclosures: listParam(query.notDisclosures)?.filter(isDisclosureKey),
    sort: SORTS.includes(query.sort as never) ? query.sort as typeof SORTS[number] : 'downloads',
    offset: Number(query.offset) || 0,
    limit: Number(query.limit) || 20,
  })

  const hitIds = list.hits.map(row => row.id)
  const actions = query.actions === '1' && hitIds.length
    ? await q<{ project_id: string, following: boolean, file_id: string | null, sha512: string | null, object_key: string | null }>(
        `SELECT p.id AS project_id, follow.user_id IS NOT NULL AS following,
                file.id AS file_id, file.sha512, file.object_key
         FROM project p
         LEFT JOIN project_follow follow ON follow.project_id = p.id AND follow.user_id = $2
         LEFT JOIN LATERAL (
           SELECT f.id, f.sha512, f.object_key
           FROM version v JOIN version_file f ON f.version_id = v.id
           WHERE v.project_id = p.id AND NOT v.held AND NOT v.awaiting_scan AND NOT f.malicious AND NOT f.is_server_pack
             AND (p.type <> 'modpack' OR f.is_primary)
             AND ($3::text[] IS NULL OR v.game_versions && $3)
             AND ($4::text[] IS NULL OR v.loaders && $4)
             AND f.object_key NOT LIKE 'quarantine/%'
           ORDER BY v.created DESC, v.id DESC, f.is_primary DESC, f.filename
           LIMIT 1
         ) file ON TRUE
         WHERE p.id = ANY($1)`, [hitIds, viewer?.id ?? null, gameVersions ?? null, loaders ?? null])
    : []
  const servers = await serversOf(list.hits)
  const actionsById = new Map(actions.map(action => [action.project_id, action]))
  return {
    hits: list.hits.map((project) => {
      const action = actionsById.get(project.id)
      const modgradeUrl = modgrade?.get(project.id)
      let download: string | null = null
      if (action?.file_id && action.object_key) {
        if (action.object_key.startsWith('cosmetics:') && action.sha512) {
          download = `/api/catalog/decorations/files/${action.sha512}/bundle.spectra-cosmetic`
        }
        else if (publicContentUrl(action.object_key)) download = `/api/catalog/download/${action.file_id}`
      }
      return {
        ...shortProject(project),
        ...(servers.has(project.id) ? { server: servers.get(project.id) } : {}),
        ...(action ? { following: action.following, download } : {}),
        ...(modgradeUrl ? { modgradeUrl } : {}),
      }
    }),
    total: list.total,
    offset: list.offset,
    limit: list.limit,
  }
})
