import {paintedAngelWings} from './original-angel-wings.mjs'
import {paintedWing} from './painted-wing.mjs'

export function referenceBasedWing(k,index){return index===0?paintedAngelWings(k):paintedWing(k)}
