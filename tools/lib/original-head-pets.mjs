import {vanillaBabyChicken} from './vanilla-baby-chicken.mjs'
import {vanillaHeadPet} from './vanilla-head-pet.mjs'
import {lowPolyHeadPet} from './low-poly-head-pets.mjs'
import {headPetIdle} from './head-pet-idle.mjs'
import {tarantulaPet} from './original-tarantula.mjs'

export function referenceBasedPet(k,index){
  const model=index===0?vanillaBabyChicken(k):index===4?tarantulaPet(k):[1,2,5,6,9,11].includes(index)?vanillaHeadPet(k):lowPolyHeadPet(k,index)
  headPetIdle(model)
  return model
}
