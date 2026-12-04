import {vanillaBabyChicken} from './vanilla-baby-chicken.mjs'
import {vanillaHeadPet} from './vanilla-head-pet.mjs'
import {lowPolyHeadPet} from './low-poly-head-pets.mjs'

export function referenceBasedPet(k,index){
  if(index===0)return vanillaBabyChicken(k)
  if([1,2,4,5,6,9,11].includes(index))return vanillaHeadPet(k)
  return lowPolyHeadPet(k,index)
}
