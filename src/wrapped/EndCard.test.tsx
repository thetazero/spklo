// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { EndCard } from './EndCard'
import { standalone } from './picture'

let root: Root
let page: HTMLElement
let drawn: string[]
let made: string[]
const onReplay = vi.fn()

const show = async () => {
  await act(async () => root.render(
    <EndCard name="Thomas Damiani" year={2026} onReplay={onReplay} poster={{
      say: { big: '600 → 650', after: 'The biggest climb of anyone in 2026' },
      art: { kind: 'line', games: 2, points: [600, 650].map((rating, at) => ({ at, rating, day: null })) },
      small: [{ id: 'games', label: 'Games', value: '12' }, { id: 'partner', label: 'Most with', value: 'Ann & Bob' }],
    }} />,
  ))
}
const button = (text: string) => [...page.querySelectorAll('button')].find((b) => b.textContent === text)!
const press = (text: string) => act(async () => button(text).click())
const status = () => page.querySelector('[role=status]')!.textContent

beforeEach(async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  drawn = []
  made = []
  vi.stubGlobal('Image', class { src = ''; decode() { drawn.push(this.src); return Promise.resolve() } })
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(
    { drawImage: () => {}, measureText: (text: string) => ({ width: text.length * 60 }) } as never)
  vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation(function (this: HTMLCanvasElement, done, type) {
    made.push(`${this.width}x${this.height} ${type}`)
    done(new Blob(['png']))
  })
  URL.createObjectURL = () => 'blob:picture'
  page = document.body.appendChild(document.createElement('div'))
  root = createRoot(page)
})
afterEach(() => {
  act(() => root.unmount())
  page.remove()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  onReplay.mockReset()
})

/** What was downloaded. */
const downloads = () => {
  const names: string[] = []
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) { names.push(this.download) })
  return names
}
const sheet = (share: (data: ShareData) => Promise<void>, can = true) =>
  vi.stubGlobal('navigator', { canShare: ({ files }: ShareData) => can && files!.length === 1, share })

it('shares the picture as a file and nothing else, made before the tap', async () => {
  const shared: ShareData[] = []
  sheet(async (data) => { shared.push(data) })
  const names = downloads()
  await show()
  expect(made).toEqual(['1080x1620 image/png'])
  await press('Share')
  expect(made).toHaveLength(1)
  expect(shared.map((data) => Object.keys(data))).toEqual([['files']])
  expect(shared[0].files!.map((file) => [file.name, file.type])).toEqual([['thomas-damiani-spikeball-2026.png', 'image/png']])
  expect([names, status()]).toEqual([[], ''])
})

it('downloads it where files cannot be shared, and says so', async () => {
  const names = downloads()
  await show()
  for (const phone of [() => vi.stubGlobal('navigator', {}), () => sheet(async () => {}, false), () => sheet(() => Promise.reject(new Error()))]) {
    phone()
    await press('Share')
    expect(status()).toBe('Picture downloaded')
  }
  expect(names).toEqual(Array(3).fill('thomas-damiani-spikeball-2026.png'))
})

it('does nothing more when the sheet is closed', async () => {
  const names = downloads()
  sheet(() => Promise.reject(new DOMException('', 'AbortError')))
  await show()
  await press('Share')
  expect([names, status()]).toEqual([[], ''])
})

it('says so when there is no picture', async () => {
  vi.stubGlobal('Image', class { decode() { return Promise.reject(new Error()) } })
  await show()
  await press('Share')
  expect(status()).toBe('Could not make the picture')
})

it('is a picture that needs nothing of the page', async () => {
  document.documentElement.style.cssText = '--color-fg: #111; --color-fill: #eee; --color-accent: #00f'
  await show()
  const svg = standalone(page.querySelector('svg')!)
  document.documentElement.style.cssText = ''
  expect(svg).not.toMatch(/var\(|foreignObject|href/)
  expect(svg).toContain('fill="#00f"')
  expect(new DOMParser().parseFromString(svg, 'image/svg+xml').documentElement.getAttribute('width')).toBe('1080')
  expect(drawn[0]).toMatch(/^data:image\/svg/)
})

it('is read out as sentences', async () => {
  await show()
  expect(page.querySelector('.poster')!.getAttribute('aria-label'))
    .toBe('Thomas Damiani, spikeball 2026: 600 → 650 The biggest climb of anyone in 2026. Games: 12. Most with: Ann & Bob.')
})

it('has only Share and Replay on it', async () => {
  await show()
  expect([...page.querySelectorAll('button')].map((b) => b.textContent)).toEqual(['Share', 'Replay'])
  await press('Replay')
  expect(onReplay).toHaveBeenCalledOnce()
})
