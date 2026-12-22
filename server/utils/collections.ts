
import type { H3Event } from 'h3'
import type { ProjectRow } from './catalog'
import { projectColumns } from './catalog'
import { LINKABLE_STATUSES, LISTED_STATUSES } from '../../shared/utils/catalog-types'
import { exec, one, q } from './db'
import { newId } from './ids'
import { requireUser } from './auth'

// Same three answers as a project, for the same reason: "shows in a list" and
// "opens from a link" are different questions.
export const COLLECTION_VISIBILITIES = ['private', 'unlisted', 'listed'] as const
export type CollectionVisibility = typeof COLLECTION_VISIBILITIES[number]

export const MAX_TITLE = 80
export const MAX_SUMMARY = 300
export const MAX_PROJECTS = 500

export const COLLECTION_KINDS = ['favourites', 'followed', 'custom'] as const
export type CollectionKind = typeof COLLECTION_KINDS[number]

export interface CollectionRow {
  id: string
  user_id: string
  title: string
  summary: string
  icon: string | null
  visibility: CollectionVisibility
  kind: CollectionKind
  created: string | number
  updated: string | number
}

const COLUMNS = 'id, user_id, title, summary, icon, visibility, kind, created, updated'

export function isCollectionVisibility(value: unknown): value is CollectionVisibility {
  return COLLECTION_VISIBILITIES.includes(value as CollectionVisibility)
}

export function collectionVisible(
  collection: CollectionRow,
  viewer: { id?: string } | null,
): boolean {
  if (collection.user_id === viewer?.id) return true
  return collection.visibility !== 'private'
}

export async function collectionById(id: string): Promise<CollectionRow | undefined> {
  // sql-safe: COLUMNS is a constant column list
  return await one<CollectionRow>(`SELECT ${COLUMNS} FROM collection WHERE id = $1`, [id])
}

export async function collectionsOf(userId: string, viewerId: string | null) {
  if (userId === viewerId) await ensureFollowedCollection(userId)
  // sql-safe: COLUMNS is a constant column list, prefixed with the alias
  const rows = await q<CollectionRow & { projects: number }>(
    `SELECT ${COLUMNS.split(', ').map(c => `c.${c}`).join(', ')},
            CASE WHEN c.kind = 'followed' THEN (
              SELECT count(*)::int FROM project_follow f JOIN project p ON p.id = f.project_id
              WHERE f.user_id = c.user_id AND p.status = ANY($3)
            ) ELSE (SELECT count(*)::int FROM collection_project cp WHERE cp.collection_id = c.id)
              + (SELECT count(*)::int FROM collection_external e WHERE e.collection_id = c.id) END AS projects
     FROM collection c
     WHERE c.user_id = $1 AND ($2 OR c.visibility = 'listed')
     ORDER BY c.updated DESC`,
    [userId, userId === viewerId, LINKABLE_STATUSES],
  )
  return rows
}

export async function ensureFollowedCollection(userId: string) {
  const now = Date.now()
  await exec(`INSERT INTO collection (id, user_id, title, kind, created, updated)
     SELECT $1, $2, 'Followed projects', 'followed', $3, $3
     WHERE NOT EXISTS (SELECT 1 FROM collection WHERE user_id = $2 AND kind = 'followed')
     ON CONFLICT (user_id) WHERE kind = 'followed' DO NOTHING`, [newId(), userId, now])
}

export async function createCollection(userId: string, input: {
  title?: unknown
  summary?: unknown
  visibility?: unknown
}): Promise<CollectionRow> {
  const title = String(input.title ?? '').trim().slice(0, MAX_TITLE)
  if (!title) throw createError({ statusCode: 400, statusMessage: 'title is required' })

  const now = Date.now()
  // sql-safe: COLUMNS is a constant column list
  const row = await one<CollectionRow>(
    `INSERT INTO collection (id, user_id, title, summary, visibility, created, updated)
     VALUES ($1, $2, $3, $4, $5, $6, $6) RETURNING ${COLUMNS}`,
    [
      newId(),
      userId,
      title,
      String(input.summary ?? '').trim().slice(0, MAX_SUMMARY),
      isCollectionVisibility(input.visibility) ? input.visibility : 'private',
      now,
    ],
  )
  return row!
}

export async function updateCollection(id: string, input: {
  title?: unknown
  summary?: unknown
  visibility?: unknown
  icon?: unknown
}): Promise<CollectionRow> {
  const current = await collectionById(id)
  if (!current) throw createError({ statusCode: 404, statusMessage: 'no such collection' })
  if (current.kind === 'followed') throw createError({ statusCode: 409, statusMessage: 'this collection is managed by following projects' })

  // The built-in shelf is labelled from a translation, so renaming it would
  // change a string nobody ever sees.
  const title = current.kind === 'favourites' || input.title === undefined
    ? current.title
    : String(input.title).trim().slice(0, MAX_TITLE) || current.title

  // sql-safe: COLUMNS is a constant column list
  const row = await one<CollectionRow>(
    `UPDATE collection SET title = $2, summary = $3, visibility = $4, icon = $5, updated = $6
     WHERE id = $1 RETURNING ${COLUMNS}`,
    [
      id,
      title,
      input.summary === undefined ? current.summary : String(input.summary).trim().slice(0, MAX_SUMMARY),
      isCollectionVisibility(input.visibility) ? input.visibility : current.visibility,
      input.icon === undefined ? current.icon : safeAssetUrl(input.icon),
      Date.now(),
    ],
  )
  return row!
}

export function deleteCollection(id: string) {
  return exec(`DELETE FROM collection WHERE id = $1 AND kind = 'custom'`, [id])
}

// Created on the first star rather than at sign-up, so an account that never
// uses it never carries an empty row. ON CONFLICT is what makes a double click
// idempotent instead of a duplicate.
export async function favouritesFor(userId: string): Promise<CollectionRow> {
  // sql-safe: COLUMNS is a constant column list
  const existing = await one<CollectionRow>(
    `SELECT ${COLUMNS} FROM collection WHERE user_id = $1 AND kind = 'favourites'`,
    [userId],
  )
  if (existing) return existing

  const now = Date.now()
  // sql-safe: COLUMNS is a constant column list
  const created = await one<CollectionRow>(
    `INSERT INTO collection (id, user_id, title, visibility, kind, created, updated)
     VALUES ($1, $2, $3, 'private', 'favourites', $4, $4)
     ON CONFLICT (user_id) WHERE kind = 'favourites' DO NOTHING
     RETURNING ${COLUMNS}`,
    [newId(), userId, 'Favourites', now],
  )
  if (created) return created

  // Lost the race with another request; the row it wrote is the answer.
  // sql-safe: COLUMNS is a constant column list
  return (await one<CollectionRow>(
    `SELECT ${COLUMNS} FROM collection WHERE user_id = $1 AND kind = 'favourites'`,
    [userId],
  ))!
}

export async function isFavourite(userId: string, projectId: string): Promise<boolean> {
  const row = await one<{ project_id: string }>(
    `SELECT cp.project_id FROM collection_project cp
     JOIN collection c ON c.id = cp.collection_id
     WHERE c.user_id = $1 AND c.kind = 'favourites' AND cp.project_id = $2`,
    [userId, projectId],
  )
  return Boolean(row)
}

// A collection may hold a project the viewer cannot see — it went private, or
// moderation took it down after somebody saved it. Those rows stay, so the owner
// does not silently lose the entry, but they are not handed to a stranger.
export async function collectionProjects(
  collectionId: string,
  isOwner: boolean,
): Promise<ProjectRow[]> {
  const statuses = isOwner ? LINKABLE_STATUSES : LISTED_STATUSES
  // sql-safe: projectColumns builds a constant column list, prefixed with the alias
  return await q<ProjectRow>(
    `SELECT ${projectColumns('p')}
     FROM (
       SELECT project_id, added FROM collection_project WHERE collection_id = $1
       UNION
       SELECT f.project_id, f.created AS added FROM project_follow f
       JOIN collection c ON c.user_id = f.user_id AND c.kind = 'followed' WHERE c.id = $1
       UNION
       SELECT l.project_id, e.added FROM collection_external e
       JOIN modrinth_link l ON l.modrinth_id = e.modrinth_id AND l.project_id IS NOT NULL
       WHERE e.collection_id = $1
     ) cp JOIN project p ON p.id = cp.project_id
     WHERE p.status = ANY($2)
     ORDER BY cp.added DESC`,
    [collectionId, statuses],
  )
}

export async function addToCollection(collectionId: string, projectId: string) {
  const count = await one<{ n: number }>(
    'SELECT count(*)::int AS n FROM collection_project WHERE collection_id = $1',
    [collectionId],
  )
  if ((count?.n ?? 0) >= MAX_PROJECTS) {
    throw createError({ statusCode: 409, statusMessage: 'collection is full' })
  }

  await exec(
    `INSERT INTO collection_project (collection_id, project_id, added)
     VALUES ($1, $2, $3) ON CONFLICT DO NOTHING`,
    [collectionId, projectId, Date.now()],
  )
  await touch(collectionId)
}

/** The Modrinth projects a collection points at that nobody has imported yet. */
export async function collectionExternals(collectionId: string) {
  const rows = await q<{ modrinth_id: string, slug: string, title: string, summary: string, icon: string | null }>(
    `SELECT e.modrinth_id, e.slug, e.title, e.summary, e.icon FROM collection_external e
     WHERE e.collection_id = $1
       AND NOT EXISTS (SELECT 1 FROM modrinth_link l WHERE l.modrinth_id = e.modrinth_id AND l.project_id IS NOT NULL)
     ORDER BY e.added DESC`, [collectionId])
  return rows.map(row => ({ id: row.modrinth_id, title: row.title, summary: row.summary, icon: row.icon, url: `https://modrinth.com/project/${row.slug}` }))
}

export async function removeFromCollection(collectionId: string, projectId: string) {
  await exec('DELETE FROM collection_project WHERE collection_id = $1 AND project_id = $2',
    [collectionId, projectId])
  await exec(`DELETE FROM collection_external WHERE collection_id = $1
    AND (modrinth_id = $2 OR modrinth_id IN (SELECT modrinth_id FROM modrinth_link WHERE project_id = $2))`,
  [collectionId, projectId])
  await touch(collectionId)
}

function touch(collectionId: string) {
  return exec('UPDATE collection SET updated = $2 WHERE id = $1', [collectionId, Date.now()])
}

export async function collectionsHolding(userId: string, projectId: string): Promise<string[]> {
  const rows = await q<{ collection_id: string }>(
    `SELECT cp.collection_id FROM collection_project cp
     JOIN collection c ON c.id = cp.collection_id
     WHERE c.user_id = $1 AND cp.project_id = $2`,
    [userId, projectId],
  )
  return rows.map(row => row.collection_id)
}

export function publicCollection(row: CollectionRow & { projects?: number }) {
  return {
    id: row.id,
    kind: row.kind ?? 'custom',
    title: row.title,
    summary: row.summary,
    icon: row.icon,
    visibility: row.visibility,
    projects: row.projects ?? 0,
    created: Number(row.created),
    updated: Number(row.updated),
  }
}

export async function collectionOwner(userId: string) {
  return await one<{ username: string | null, name: string | null, image: string | null }>(
    'SELECT username, name, image FROM "user" WHERE id = $1', [userId])
}

// Somebody else's collection answers 404 rather than 403: a forbidden reply
// would confirm that the id exists and belongs to someone.
export async function requireOwnCollection(event: H3Event): Promise<CollectionRow> {
  const user = await requireUser(event)
  const collection = await collectionById(String(getRouterParam(event, 'id') ?? ''))

  if (!collection || collection.user_id !== user.id) {
    throw createError({ statusCode: 404, statusMessage: 'no such collection' })
  }
  return collection
}
