export interface DecorationPlayer {
  name: string
  uuid: string
  model: 'classic' | 'slim'
  skin: string
  cape?: string | null
}

export const DEFAULT_DECORATION_PLAYER: DecorationPlayer = {
  name: 'MakotoPD',
  uuid: '779ef44e8940480383787209b0f12825',
  model: 'slim',
  skin: '/skins/makotopd-c99628852983.png',
}

export const isDecorationPlayerName = (value: string) => /^[A-Za-z0-9_]{1,16}$/.test(value)
