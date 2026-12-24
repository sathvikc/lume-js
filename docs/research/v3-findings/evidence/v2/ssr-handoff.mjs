import { chromium } from 'playwright'
import { h, renderToString, serializeState } from './lume-ssr/src/index.js'

const browser = await chromium.launch()
try {
  const page = await browser.newPage()
  const field = await renderToString(h('input', {
    name: 'q', 'data-bind': 'q', value: 'server'
  }))
  const id = '#__lume_state__'
  for (const [options, selector, adopt] of [
    [{}, undefined, false], [{}, id, false],
    [{ id: '__LUME_DATA__' }, undefined, false], [{}, id, true]
  ]) {
    const json = serializeState({ q: 'server', label: '</script>' }, options)
    await page.setContent('<main>' + field + '</main>' + json)
    await page.locator('input').fill('draft')
    await page.addScriptTag({ path: './global.js' })
    console.log(await page.evaluate(({ selector, adopt }) => {
      const input = document.querySelector('input')
      const data = Lume.hydrateState(selector, d => typeof d?.q === 'string')
      const parsed = { ...data }
      if (!data.q) return { parsed }
      if (adopt) data.q = input.value
      const store = Lume.state(data)
      const stop = Lume.bindDom(document.querySelector('main'), store)
      const after = input.value
      const sameNode = input === document.querySelector('input')
      input.value = 'later'
      input.dispatchEvent(new Event('input', { bubbles: true }))
      stop()
      return { parsed, after, sameNode, final: store.q }
    }, { selector, adopt }))
  }
} finally {
  await browser.close()
}
