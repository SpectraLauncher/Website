import { updateCosmeticState } from '../../utils/cosmetics'

export default defineEventHandler(async event => updateCosmeticState(event, () => readBody(event)))
