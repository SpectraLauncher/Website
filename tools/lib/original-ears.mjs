import {hybridAnimalEars} from './hybrid-animal-ears.mjs'
import {hornAntlerArt} from './horn-antler-art.mjs'
import {characterEars} from './character-ears.mjs'

export function referenceBasedEars(k,index){
  if([0,2,4,6,7,8,11].includes(index))return hybridAnimalEars(k,index)
  if([1,3,5].includes(index))return hornAntlerArt(k,index)
  return characterEars(k,index)
}
