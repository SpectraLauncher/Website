import { createCosmeticSession } from '../../utils/cosmetics'

export default defineEventHandler(async event => createCosmeticSession(event, () => readBody(event)))
