export default defineEventHandler(async (event) => {
  const viewer = await requireCatalogRead(event)
  const project = await projectByIdOrSlug(String(getRouterParam(event, 'slug') ?? ''))
  if (!project || !await visibleProject(project, viewer)) throw createError({ statusCode: 404 })

  const links = project.links ?? {}
  const repository = projectRepository(links.source ?? '') ?? projectRepository(links.github ?? '')
  const discord = projectDiscordInvite(links.discord ?? '')
  const linked = await one<{ modrinth_id: string }>('SELECT modrinth_id FROM modrinth_link WHERE project_id = $1 LIMIT 1', [project.id])
  const external = externalCatalogProject(links.website ?? '') ?? externalCatalogProject(links.source ?? '')
  const [repo, community, modgrade] = await Promise.all([
    repository ? repositoryInsight(repository.hostname, repository.slug) : null,
    discord ? discordInsight(discord) : null,
    !hasVersions(project.type) ? null
      : linked && /^[a-z0-9]{8}$/i.test(linked.modrinth_id) ? modgradeInsight('modrinth', linked.modrinth_id)
      : external ? modgradeInsight(...external) : null,
  ])
  return { repository: repo, discord: community, modgrade }
})
