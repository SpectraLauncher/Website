export interface ServerDraft {
  address: string
  bedrock: string
  region?: string
  languages: string[]
  recommended?: string
  packVersion?: string
  gameVersions: string[]
  modded: boolean
}

export function serverDraft(server?: Partial<ServerInfo> | null, gameVersions: string[] = []): ServerDraft {
  return {
    address: server?.address ?? '',
    bedrock: server?.bedrock ?? '',
    region: server?.region ?? undefined,
    languages: [...(server?.languages ?? [])],
    recommended: server?.recommended ?? undefined,
    packVersion: server?.packVersion ?? undefined,
    gameVersions: [...gameVersions],
    modded: Boolean(server?.packVersion),
  }
}

// The unused half stays in the form, so switching back and forth loses nothing.
export function serverBody({ modded, ...draft }: ServerDraft) {
  return {
    ...draft,
    packVersion: modded ? draft.packVersion ?? null : null,
    recommended: modded ? null : draft.recommended ?? null,
  }
}
