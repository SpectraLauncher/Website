export interface RepositoryInsight {
  url: string
  stars: number | null
  issues: number | null
  pulls: number | null
  forks: number | null
}

export interface DiscordInsight {
  url: string
  name: string | null
  description: string | null
  icon: string | null
  members: number | null
  online: number | null
}

export interface ModgradeInsight {
  url: string
  title: string | null
  security: 'passed' | 'warning' | 'malware' | 'not_checked'
  latest: number | null
  checked: number | null
  checkedAt: number | null
}

export interface ProjectInsights {
  repository: RepositoryInsight | null
  discord: DiscordInsight | null
  modgrade: ModgradeInsight | null
}
