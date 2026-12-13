import type { Game } from './game.ts'

// Render from the frozen battle frame so the player's actual defense is in the poster.
export async function saveScorecard(field: HTMLCanvasElement, game: Game) {
  const win = game.phase === 'won'
  const canvas = document.createElement('canvas')
  canvas.width = 1080
  canvas.height = 1350
  const c = canvas.getContext('2d')!
  const [title, background, badge, wave, swords, heart] = await Promise.all(
    ['title', 'petaling', win ? 'lion' : 'mask', 'mask', 'swords', 'heart'].map(async (name) => {
      const img = new Image()
      img.src = '/art/' + name + '.webp'
      await img.decode()
      return img
    }),
  )
  await document.fonts.ready
  c.textAlign = 'center'
  c.fillStyle = '#080619'
  c.fillRect(0, 0, 1080, 1350)
  c.save()
  c.globalAlpha = 0.31
  c.filter = 'blur(5px)'
  c.drawImage(background, -243, 0, 2350, 1350)
  c.restore()
  c.drawImage(field, 0, 320, 1080, 608)
  const shade = c.createLinearGradient(0, 0, 0, 1350)
  shade.addColorStop(0, '#16061899')
  shade.addColorStop(0.235, '#10091b99')
  shade.addColorStop(0.36, '#10091b00')
  shade.addColorStop(0.6, '#10091b00')
  shade.addColorStop(0.69, '#10091ba1')
  shade.addColorStop(1, '#10091bcb')
  c.fillStyle = shade
  c.fillRect(0, 0, 1080, 1350)
  const gold = c.createLinearGradient(0, 0, 1080, 0)
  gold.addColorStop(0, '#b57938')
  gold.addColorStop(0.5, '#ffea9a')
  gold.addColorStop(1, '#b57938')
  c.strokeStyle = gold
  c.lineWidth = 3
  c.strokeRect(17, 17, 1046, 1316)
  c.lineWidth = 1
  c.strokeRect(24, 24, 1032, 1302)
  c.fillStyle = gold
  for (const y of [320, 928]) c.fillRect(17, y, 1046, 3)
  c.shadowColor = '#1c0610'
  c.shadowBlur = 16
  c.drawImage(title, 211, 32, 658, 233)
  c.font = '900 26px "Nunito Sans Variable"'
  c.fillText('P E T A L I N G   S T R E E T', 610, 275)
  c.shadowColor = win ? '#ff7d10' : '#9028ed'
  c.shadowBlur = 35
  c.drawImage(badge, 449, 818, 182, 199)
  c.shadowColor = '#0d0312'
  c.shadowBlur = 12
  c.font = '800 68px Cinzel'
  c.fillStyle = '#ffe3a1'
  c.fillText(win ? 'Petaling Stands' : 'The Shrine Fell', 540, 1105)
  for (const [i, label] of ['WAVE', 'SPIRITS SLAIN', 'HEALTH'].entries()) {
    const x = 230 + i * 310
    c.drawImage([wave, swords, heart][i], x - 81, 1155, 54, 57)
    c.font = '900 60px "Nunito Sans Variable"'
    c.fillStyle = '#fff4d0'
    c.fillText(String([game.wave, game.kills, game.lives][i]), x + 32, 1205)
    c.font = '800 26px "Nunito Sans Variable"'
    c.fillStyle = gold
    c.fillText(label, x, 1268)
  }
  const a = document.createElement('a')
  a.href = canvas.toDataURL('image/png')
  a.download = 'petaling-street-wave-' + game.wave + '.png'
  a.click()
}
