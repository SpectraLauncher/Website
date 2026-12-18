interface Box { left: number, width: number, height: number }
interface View { width: number, height: number, plotLeft: number, plotWidth: number }

// The SVG keeps its aspect ratio and is centred in a wider box, so the mouse
// position has to be mapped through the same scale and side margin first.
export function hoveredIndex(clientX: number, box: Box, view: View, count: number): number {
  if (count < 2) return 0
  const scale = Math.min(box.width / view.width, box.height / view.height)
  const x = (clientX - box.left - (box.width - view.width * scale) / 2) / scale
  const i = Math.round(((x - view.plotLeft) / view.plotWidth) * (count - 1))
  return Math.min(count - 1, Math.max(0, i))
}
