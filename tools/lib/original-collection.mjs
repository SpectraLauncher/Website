import sharp from 'sharp'
import { modelKit } from './model-kit.mjs'
import { referenceBasedWing } from './original-wing-art.mjs'
import { referenceBasedLimbEffect } from './original-limb-effects.mjs'
import { referenceBasedHat } from './original-hats.mjs'
import { referenceBasedPet } from './original-head-pets.mjs'
import { referenceBasedEars } from './original-ears.mjs'
import { referenceBasedBack } from './original-back.mjs'
import { faceFlames } from './original-face-flames.mjs'
import { faceAccessory } from './face-accessories.mjs'
import { maskAndGlowingEyes } from './mask-and-glowing-eyes.mjs'
import { headTransformation } from './head-transformations.mjs'
import { particlePixel, beeAura } from './original-particle-art.mjs'

export const collection = {
  face: ['Wheat in mouth', 'Gas mask', 'Fire eyes', 'Big glowing eyes', 'Summer shades', 'Wide glowing eyes', 'Tall glowing eyes', 'Nerdy glasses'],
  wings: ['Mixed angel wings', 'Pixie wings', 'Undead wings', 'Wilderness wings', 'Valkyrie wings', 'Mech wings', 'Warden wings', 'Gothic moth wings'],
  particles: ['Rising souls', 'Snow particles', 'Fireflies', 'Ender glow', 'Falling flowers', 'Mage magic', 'Glitter aura', 'Cherry blossoms', 'Void matter', 'Lightning energy', 'Demonic energy', 'Dripping sludge', 'Astral aura', 'Ender glyphs', 'Fire footsteps', 'Ocean aura', 'Bee friends'],
  head_pet: ['Baby chicken', 'Axolotl', 'Cat', 'Little endy', 'Little spider', 'Baby fox', 'Baby slime', 'Raven', 'Raccoon', 'Baby wolf', 'Duck', 'Baby sulfur cube'],
  head: ['Headless', 'Enderman takeover'],
  back: ['Wolf tail', 'Fox tail', 'Cat tail', 'Cutie fruits', 'Gothic blade', 'Ender tentacles', 'Kitsune tails', 'Mimic backpack', 'Holy sword', 'Warden crawlers', 'Lightning blade', 'Hollow blade', 'Ender excalibur', 'Rabbit tail', 'Mega blade', 'Double katanas', 'Outdoor rucksack'],
  arms: ['Fire fists', 'Dark magic fists', 'Water & fire fists', 'Lightning arms', 'Spirit flame fists', 'Pride bracelet'],
  shoes: ['Fire feet', 'Dark magic feet', 'Spirit flame feet', 'Lightning legs'],
  hat: ['Cutie bow', 'Ushanka hat', 'Gat', 'Jasper hat', 'Sorcerer cone', 'Crown', 'Straw hat', 'Headset', 'Cowboy hat', 'Fedora', 'Fancy top hat'],
  ears: ['Kitsune ears', 'Demon horns', 'Fox ears', 'Gothic horns', 'Cat ears', 'Deer antlers', 'Wolf ears', 'Bunny ears', 'Deer ears', 'Elf ears', 'Dog ears', 'Panda ears'],
}
export const originalId = title => 'original_' + title.toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '_').replace(/_$/, '')
const round = value => Math.round(value * 10000) / 10000

class Model {
  constructor(id, title, category, slot, attachment, length = 4) { Object.assign(this, { id, title, category, slot, attachment, length, bones: [], tracks: {} }) }
  bone(name, parent, pivot = [0, 24, 0], rotation = [0, 0, 0]) { const bone = { name, ...(parent ? { parent } : {}), pivot, ...(rotation.some(Boolean) ? { rotation } : {}), cubes: [] }; this.bones.push(bone); return bone }
  animate(bone, channel, keys) { (this.tracks[bone.name] ??= {})[channel] = Object.fromEntries(keys.map(([time, value]) => [String(round(time)), value.map(round)])) }
  geometry() { return { format_version: '1.12.0', 'minecraft:geometry': [{ description: { identifier: 'geometry.spectra.' + this.id, texture_width: 128, texture_height: 128, visible_bounds_width: 6, visible_bounds_height: 5, visible_bounds_offset: [0, 1, 0], ...(this.hiddenParts ? { spectra_hidden_parts: this.hiddenParts } : {}) }, bones: this.bones }] } }
  animation() { return { format_version: '1.8.0', animations: { ['animation.spectra.' + this.id + '.idle']: { loop: true, animation_length: this.length, bones: this.tracks } } } }
}

export function originalApi(skin) {
  return { Model, paintedTexture: async paint => {
    const data = Buffer.alloc(128 * 128 * 4), glow = Buffer.alloc(data.length)
    const put = (x, y, color, emissive = false) => {
      if (x < 0 || y < 0 || x >= 128 || y >= 128) return
      const rgba = color.match(/\w\w/g).map(value => parseInt(value, 16)); if (rgba.length === 3) rgba.push(255)
      data.set(rgba, (y * 128 + x) * 4); if (emissive) glow.set(rgba, (y * 128 + x) * 4)
    }
    paint(put)
    for (let y = 0; y < 64; y++) skin.copy(data, (y * 128 + 64) * 4, y * 64 * 4, (y + 1) * 64 * 4)
    const png = bytes => sharp(bytes, { raw: { width: 128, height: 128, channels: 4 } }).png().toBuffer()
    return { png: await png(data), emissive: await png(glow) }
  } }
}

function kit(api, title, slot, attachment, colors = ['#7a83a8', '#c4e6ed']) {
  const k = modelKit(api, { id: originalId(title), title, slot, attachment, length: 5, channels: [['Main color', colors[0]], ['Accents', colors[1]]], materials: {
    main: { channel: 0 }, mainGlow: { channel: 0, glow: true }, metal: { channel: 0, surface: 'metal' }, fur: { channel: 0 },
    accent: { channel: 1, surface: 'metal' }, soft: { channel: 1 }, glow: { channel: 1, glow: true },
    dark: { color: '#24242e', surface: 'metal' }, white: { color: '#eee8de' }, eyes: { color: '#181821' },
    gold: { color: '#d6a957', surface: 'metal' }, pink: { color: '#e38a9c', surface: 'cloth' },
    red: { color: '#df5368' }, orange: { color: '#e99851' }, yellow: { color: '#e8d468' }, green: { color: '#6cbf87' }, blue: { color: '#679cdd' }, violet: { color: '#ab7fc8' },
  } })
  const addBox = k.box
  k.box = (parent, name, origin, size, material, options = {}) => addBox(parent, name, origin, size, material, { ...(options.rotation && !options.pivot ? { pivot: origin.map((value, i) => value + size[i] / 2) } : {}), ...options })
  k.m.tags = ['new']; k.m.summary = `An original Spectra ${title.toLowerCase()} design with shaded textures and editable colors.`
  return k
}

function wing(api, title, index) {
  const palettes = [['#f0d5da','#a7dce9'],['#f5dfb3','#e6ad82'],['#bcb8d8','#9d77c7'],['#d39b51','#b46d36'],['#efd68c','#c89f4b'],['#454750','#cc8bf0'],['#2d8e96','#67ccd1'],['#bb6353','#da9271']]
  return referenceBasedWing(kit(api,title,'back','body',palettes[index]),index)
}

function pet(api,title,index){return referenceBasedPet(kit(api,title,'headpet','head'),index)}

function ear(api,title,index){return referenceBasedEars(kit(api,title,'ears','head'),index)}

function face(api,title,index){
  const k=kit(api,title,'face','head')
  if([0,4,7].includes(index))return faceAccessory(k,index)
  if(index===2)return faceFlames(k)
  return maskAndGlowingEyes(k,index)
}

function hat(api,title,index){return referenceBasedHat(kit(api,title,'hat','head'),index)}

function limbs(api,title,index,feet=false){
  const colors=index===0?['#a34b33','#ffbb64']:index===1?['#51385f','#bd78ee']:index===2?['#4daabb','#f5a15e']:index===4?['#547978','#9cdbbc']:['#53698c','#96e6ff']
  const k=kit(api,title,feet?'shoes':'arms','root',colors),{root,group,box,cycle}=k
  if(feet||index!==5)return referenceBasedLimbEffect(k,index,feet)
  for(const sign of[-1,1]){
    const limb=group(sign<0?(feet?'rightLeg':'rightArm'):(feet?'leftLeg':'leftArm'),root,[sign*(feet?1.9:5),feet?12:22,0]),x=sign*(feet?1.9:5),y=feet?1:13
    box(limb,'cuff_'+sign,[x-(feet?1.9:2.2),y,-2.1],[feet?3.8:4.4,feet?2:1.1,4.2],'main')
    if(!feet&&index===5){for(let i=0;i<6;i++)box(limb,'pride_inlay_'+sign+'_'+i,[x-1.8+i*.6,y+.25,-2.17],[.52,.6,.18],['red','orange','yellow','green','blue','violet'][i]);box(limb,'bracelet_clasp_'+sign,[x-2.25,y+.1,-.5],[.3,.9,1],'accent');continue}
    const energy=group('energy_'+sign,limb,[x,y+1,0])
    for(let i=0;i<6;i++){const a=i/6*Math.PI*2,xx=x+Math.cos(a)*2.3,z=Math.sin(a)*2.3,len=1.6+(i%3)*1.1;box(energy,'energy_base_'+sign+'_'+i,[xx-.3,y+.5,z-.3],[.6,len,.6],index===1?'main':!feet&&index===2&&sign<0?'mainGlow':'glow',{pivot:[xx,y+.5,z],rotation:[0,i*35,(i%2?1:-1)*(index===3?35:15)]});box(energy,'energy_tip_'+sign+'_'+i,[xx-.18+(index===3?.6:0),y+.4+len,z-.18],[.36,.9,.36],!feet&&index===2&&sign<0?'mainGlow':'accent');}
    cycle(energy,'scale',t=>[1+.08*Math.sin(t*Math.PI*4),1+.12*Math.sin((t+.15*sign)*Math.PI*4),1+.08*Math.sin(t*Math.PI*4)])
    cycle(energy,'rotation',t=>[0,9*Math.sin(t*Math.PI*2),0])
  }k.m.allowOutline=false;return k.finish()
}

function back(api,title,index){return referenceBasedBack(kit(api,title,[0,1,2,6,13].includes(index)?'tail':'back','body'),index)}

function headEffect(api,title,index){return headTransformation(kit(api,title,'head','root'),index)}

export function originalModels(api,ids=[]) {
  const build=(name,factory)=>collection[name].flatMap((title,i)=>ids.length&&!ids.includes(originalId(title))?[]:[factory(api,title,i)])
  return [
    ...build('face',face),...build('wings',wing),...build('head_pet',pet),...build('head',headEffect),
    ...build('back',back),...build('arms',limbs),...build('shoes',(api,title,i)=>limbs(api,title,i,true)),
    ...build('hat',hat),...build('ears',ear),
  ]
}

const particleStyles = [
  ['soul','#73d6dc',.75,.65,13,1.8,.2,[0,.45,0]], ['snow','#daedff',2.2,1.1,22,2,.08,[.02,-.3,0]],
  ['firefly','#cde87c',1,.9,12,2.4,.09,[0,.02,0]], ['spark','#b27ad8',1.1,.75,18,1.5,.15,[0,.05,0]],
  ['flower','#e9a1ca',2.1,.9,14,2,.06,[.02,-.28,0]], ['rune','#9c86e9',1.2,1.1,17,1.4,.7,[0,.03,0]],
  ['star','#ecdca5',1.1,.8,20,1.3,.12,[0,.12,0]], ['petal','#eaa0bd',2.1,1.1,18,2.1,.07,[.05,-.3,0]],
  ['void','#8773b8',1,.7,14,1.6,.18,[0,.14,0]], ['bolt','#a4d9f0',1,.75,18,.7,.12,[0,.1,0]],
  ['flame','#df7f88',.8,.65,18,1.4,.13,[0,.5,0]], ['drop','#90b16c',1.8,.65,15,1.5,.03,[0,-.55,0]],
  ['star','#b9a2e8',1.1,1,18,1.8,.2,[0,.12,0]], ['rune','#ad82d5',1.2,1.1,16,1.6,.65,[0,0,0]],
  ['flame','#efac61',.06,.22,22,.95,.03,[0,.5,0]], ['bubble','#80c8e8',.8,.9,19,1.8,.12,[0,.4,0]],
  ['bee','#e7c779',1.1,.95,8,2.2,.15,[0,.03,0]],
]

function glyph(shape,x,y) {
  const dx=x-7.5,dy=y-7.5,r=Math.hypot(dx,dy)
  if(shape==='snow')return (Math.abs(dx)<.8||Math.abs(dy)<.8||Math.abs(dx-dy)<.9||Math.abs(dx+dy)<.9)&&r<6
  if(shape==='star'||shape==='spark')return Math.abs(dx)+Math.abs(dy)<(shape==='star'?5:4)&&Math.min(Math.abs(dx),Math.abs(dy))<1.6
  if(shape==='flower')return r<2||Math.hypot(Math.abs(dx)-2.5,Math.abs(dy)-2.5)<2
  if(shape==='petal')return (dx*.8+dy*.5)**2/14+(dy*.8-dx*.5)**2/4<1
  if(shape==='soul')return r<5&&y<10&&!(y>=6&&y<=7&&(x===5||x===10))||y>=9&&y<13&&x>=4&&x<=11&&(x+y)%3!==0
  if(shape==='rune')return x>=4&&x<=11&&y>=3&&y<=12&&(x===4||x===10||y===3||y===8||x-y===2)
  if(shape==='bolt')return y>=2&&y<=13&&Math.abs(x-(y<7?9-y*.35:13-y*.55))<1.4
  if(shape==='flame')return y>3&&y<14&&Math.abs(dx-Math.sin(y)*.6)<(y-2)*.32
  if(shape==='drop')return y>2&&y<13&&Math.abs(dx)<Math.min(3.2,(y-2)*.6)
  if(shape==='bubble')return r>3&&r<4.4||x===5&&y===4
  if(shape==='bee')return x>=3&&x<=12&&y>=6&&y<=10||y>=3&&y<=5&&(x===5||x===10)
  if(shape==='firefly')return r<2.2||y<7&&y>3&&Math.abs(dx)>2&&Math.abs(dx)<5
  return r<4&&((x+y)%3!==0||r<2)
}

export function originalParticles(api,ids=[]) {
  return collection.particles.flatMap((title,index)=>{
    if(ids.length&&!ids.includes(originalId(title)))return[]
    if(index===16)return beeAura(kit(api,title,'aura','root'))
    const [shape,color,height,radius,rate,lifetime,speed,acceleration]=particleStyles[index]
    const k=kit(api,title,'particles','root',[color,'#f1e7d4']),{root,group,sheet,cycle,paintings}=k
    k.m.allowOutline=false
    paintings.push(put=>{for(let y=0;y<16;y++)for(let x=0;x<16;x++)if(glyph(shape,x,y)){const shade=255-Math.min(95,Math.round(Math.hypot(x-5,y-4)*9)),hex='#'+shade.toString(16).padStart(2,'0').repeat(3);put(x,64+y,hex,true);put(24+x,64+y,hex,true)}})
    for(let i=0;i<10;i++){const a=i/10*Math.PI*2,p=group('mote_'+i,root,[0,16,0]);sheet(p,'mote_plane_'+i,[Math.cos(a)*9-.6,4+i*2.1,Math.sin(a)*9],[1.2,1.2],i%2?'accent':'main',[i%2?24:0,64,16,16]);cycle(p,'position',t=>[Math.cos(a+t*Math.PI*2)*2,Math.sin(a+t*Math.PI*2)*.7,Math.sin(a+t*Math.PI*2)*2])}
    const m=k.finish();m.particle={shape,color,index,definition:{format_version:'1.10.0',particle_effect:{description:{identifier:'spectra:'+m.id,basic_render_parameters:{material:'particles_blend',texture:'particle'}},components:{
      'minecraft:emitter_local_space':{position:index!==14,rotation:false},'minecraft:emitter_lifetime_looping':{active_time:4,sleep_time:0},
      'minecraft:emitter_rate_steady':{spawn_rate:rate,max_particles:Math.min(80,Math.ceil(rate*lifetime))},
      'minecraft:emitter_shape_sphere':{offset:[0,height,0],radius,surface_only:[5,13,14].includes(index),direction:[5].includes(index)?'inwards':[0,9,10,13,14,15].includes(index)?[0,1,0]:'outwards'},
      'minecraft:particle_lifetime_expression':{max_lifetime:lifetime},'minecraft:particle_initial_speed':speed,
      'minecraft:particle_motion_dynamic':{linear_acceleration:acceleration,linear_drag_coefficient:.1},
      'minecraft:particle_initial_spin':{rotation:'variable.particle_random_4 * 90 - 45',rotation_rate:[1,4,7].includes(index)?18:0},
      'minecraft:particle_appearance_billboard':{size:[`${[.23,.055,.12,.075,.13,.19,.075,.11,.17,.21,.21,.15,.13,.17,.17,.14][index]} * math.sin(180 * variable.particle_age / variable.particle_lifetime)`,`${[.23,.055,.12,.075,.13,.19,.075,.11,.17,.28,.25,.19,.13,.17,.22,.14][index]} * math.sin(180 * variable.particle_age / variable.particle_lifetime)`],facing_camera_mode:'rotate_xyz',uv:{texture_width:32,texture_height:32,uv:[0,0],uv_size:[32,32]}},
      'minecraft:particle_appearance_tinting':{color:[1,1,1,'math.sin(180 * variable.particle_age / variable.particle_lifetime)']},
    }}}};return m
  })
}

export async function particlePng(particle) {
  const data=Buffer.alloc(32*32*4)
  for(let y=0;y<32;y++)for(let x=0;x<32;x++)data.set(particlePixel(particle.shape,x,y,particle.color),(y*32+x)*4)
  return sharp(data,{raw:{width:32,height:32,channels:4}}).png().toBuffer()
}
