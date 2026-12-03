export function blubAndCloakModels({ Model }) {
  const models = [
    ['shoulder_blub', 'Shoulder Blub', 'companion', 'body'],
    ['head_blub', 'Blub hat', 'head', 'head'],
    ['tiny_head_blub', 'Tiny Blub hat', 'head', 'head'],
    ['walking_blub', 'Walking Blub', 'pet', 'pet'],
  ].map(([id, title, slot, attachment]) => {
    const m = new Model(id, title, slot, slot, attachment, 15)
    m.channels = [{ label: 'Tint', default: '#ffffff' }]
    m.tags = ['new']
    m.allowOutline = false
    return m
  })
  const cloak = new Model('fire_cloak_overlay', 'Fire cloak overlay', 'cape', 'cape', 'cape', 1)
  cloak.channels = [{ label: 'Flames', default: '#ff601c' }, { label: 'Hot core', default: '#fff0a0' }]
  cloak.tags = ['new']
  cloak.allowOutline = false
  const lights = new Model('christmas_cape_lights', 'Festive cape lights', 'cape', 'cape', 'cape', 4)
  lights.channels = [{ label: 'Wire', default: '#8a968e' }, { label: 'Red lights', default: '#ff4c58' }, { label: 'Green lights', default: '#85e196' }, { label: 'Warm lights', default: '#ffe3a3' }]
  lights.tags = ['limited', 'seasonal']
  lights.collections = ['christmas']
  lights.allowOutline = false
  return [...models, cloak, lights]
}
