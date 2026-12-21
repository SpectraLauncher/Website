export const CREATOR_MESSAGE_LIMIT = 2000

export interface CreatorConversation {
  name: string | null
  writable: boolean
  messages: { id: number, fromStaff: boolean, body: string, created: number }[]
  before: number | null
}
