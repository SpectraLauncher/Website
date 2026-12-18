import type { GenericOAuthConfig, GenericOAuthUserInfo } from 'better-auth/plugins'

import { MODRINTH_USER_AGENT as USER_AGENT } from './modrinth-api'

const API = 'https://api.modrinth.com/v2'

interface ModrinthUser {
  id: string
  username: string
  name?: string | null
  email?: string | null
  email_verified?: boolean
  avatar_url?: string | null
}

export function modrinthProfile(user: ModrinthUser): GenericOAuthUserInfo | null {
  if (!user.id || !user.email) return null
  return {
    id: user.id,
    name: user.name || user.username,
    email: user.email,
    emailVerified: user.email_verified === true,
    image: user.avatar_url ?? undefined,
  }
}

export function modrinthProvider(): GenericOAuthConfig | null {
  const clientId = process.env.MODRINTH_CLIENT_ID
  const clientSecret = process.env.MODRINTH_CLIENT_SECRET
  if (!clientId || !clientSecret) return null

  return {
    providerId: 'modrinth',
    clientId,
    clientSecret,
    authorizationUrl: 'https://modrinth.com/auth/authorize',
    // The read scopes are asked for at sign-in so that importing never needs a
    // second consent screen; Modrinth treats a missing one as anonymous, silently.
    scopes: ['USER_READ', 'USER_READ_EMAIL', 'PROJECT_READ', 'VERSION_READ', 'COLLECTION_READ', 'ORGANIZATION_READ', 'VERSION_CREATE'],
    // Modrinth documents neither PKCE nor a verifier on the token request.
    pkce: false,
    // Modrinth wants the bare secret in Authorization, which neither "basic" nor "post" sends.
    async getToken({ code, redirectURI }) {
      const response = await fetch('https://api.modrinth.com/_internal/oauth/token', {
        method: 'POST',
        headers: { 'authorization': clientSecret, 'content-type': 'application/x-www-form-urlencoded', 'user-agent': USER_AGENT },
        body: new URLSearchParams({ grant_type: 'authorization_code', code, client_id: clientId, redirect_uri: redirectURI }),
      })
      if (!response.ok) throw new Error(`Modrinth token exchange failed with ${response.status}`)
      const body = await response.json() as { access_token: string, token_type?: string, expires_in?: number }
      return {
        accessToken: body.access_token,
        tokenType: body.token_type ?? 'Bearer',
        accessTokenExpiresAt: body.expires_in ? new Date(Date.now() + body.expires_in * 1000) : undefined,
      }
    },
    async getUserInfo(tokens) {
      const response = await fetch(`${API}/user`, { headers: { 'authorization': tokens.accessToken!, 'user-agent': USER_AGENT } })
      return response.ok ? modrinthProfile(await response.json() as ModrinthUser) : null
    },
  }
}
