import { clock } from './engine.js'
export const defaults = [
  { label: '饮水', unit: 'ml', icon: 'droplet', every: 15, amount: 150, on: false },
  { label: '碳水', unit: 'g', icon: 'cookie', every: 30, amount: 25, on: false },
]
export const newFuel = (plan) =>
  (plan || defaults).filter((x) => x.on).map((x) => ({ ...x, next: x.every * 60, log: [], due: false }))
export function advance(r) {
  let sound = false
  for (const slot of r.fuel || []) {
    if (!slot.due && r.total >= slot.next && (r.free || r.total < r.c.duration)) {
      slot.due = true
      sound = true
    }
  }
  return sound
}
export function resolve(r, i, action) {
  const item = r.fuel?.[i]
  if (!item || r.paused || !item.due || !['done', 'later', 'skip'].includes(action)) return
  const t = Math.floor(r.total)
  if (action !== 'later') item.log.push({ t, done: action === 'done' })
  item.next = t + (action === 'later' ? 120 : item.every * 60)
  item.due = false
}
export const count = (x, duration) => Math.max(0, Math.floor((duration - 1) / (x.every * 60)))
export function planner(el, plan, duration, save) {
  const p = structuredClone(plan || defaults)
  el.innerHTML =
    p
      .map(
        (x, i) =>
          '<div class="supply"><label>' +
          ICONS[x.icon] +
          '<b>' +
          x.label +
          '提醒</b><input type="checkbox" data-on="' +
          i +
          '" ' +
          (x.on ? 'checked' : '') +
          '></label><div><label>间隔（分钟）<input type="number" required min="1" max="180" data-every="' +
          i +
          '" value="' +
          x.every +
          '"></label><label>单次（' +
          x.unit +
          '）<input type="number" required min="1" max="2000" data-amount="' +
          i +
          '" value="' +
          x.amount +
          '"></label></div><small></small></div>',
      )
      .join('') +
    '<p>数值是可编辑示例。按实际骑行时间计时，暂停时冻结。确认或跳过后重新计时，可延后 2 分钟。提示音跟随个人设置。</p><button class="primary wide" id="applyPlan">保存补给计划</button>'
  function refresh() {
    el.querySelectorAll('.supply').forEach((part, i) => {
      const x = p[i]
      x.on = part.querySelector('[data-on]').checked
      for (const key of ['amount', 'every']) {
        const input = part.querySelector('[data-' + key + ']')
        input.disabled = !x.on
        if (input.checkValidity() && x.on) x[key] = +input.value
      }
      part.querySelector('small').textContent = !x.on
        ? '已关闭'
        : duration
          ? Math.round(duration / 60) +
            ' 分钟预计提醒 ' +
            count(x, duration) +
            ' 次　·　合计 ' +
            count(x, duration) * x.amount +
            ' ' +
            x.unit
          : '首次提醒在骑行 ' + x.every + ' 分钟后'
    })
  }
  el.oninput = refresh
  refresh()
  el.querySelector('#applyPlan').onclick = () => {
    for (const input of el.querySelectorAll('input')) if (!input.reportValidity()) return
    save(p)
  }
}
export function fuelHUD(r) {
  const host = document.getElementById('fuel')
  if (!host || !r.fuel?.length) return
  const parts = r.fuel.map((x, i) => {
    if (!r.free && x.next >= r.c.duration) return ''
    const info =
      ICONS[x.icon] +
      x.label +
      ' ' +
      (x.due ? x.amount + ' ' + x.unit : clock(Math.max(0, Math.ceil(x.next - r.total))))
    const action = (a, label) => '<button data-a="supply-' + i + '-' + a + '">' + label + '</button>'
    return (
      '<div class="' +
      (x.due ? 'due' : '') +
      '"><b>' +
      info +
      '</b>' +
      (x.due ? action('done', '已补给') + action('later', '+2 分钟') + action('skip', '跳过') : '') +
      '</div>'
    )
  })
  parts.forEach((html, i) => {
    let node = host.children[i]
    if (!node) {
      node = document.createElement('div')
      host.appendChild(node)
    }
    if (node.lastFuel === html) return
    if (!html) {
      node.hidden = true
      node.style.display = 'none'
      node.lastFuel = html
      return
    }
    const temp = document.createElement('template')
    temp.innerHTML = html
    const next = temp.content.firstElementChild
    next.lastFuel = html
    node.replaceWith(next)
  })
  host.style.display = parts.some(Boolean) ? '' : 'none'
  host.classList.toggle(
    'ringing',
    r.fuel.some((x) => x.due),
  )
}
export function fuelReport(r) {
  if (!r.fuel?.length) return ''
  return (
    '<div class="fuelReport"><b>补给记录</b>' +
    r.fuel
      .map((x) => {
        const yes = x.log.filter((l) => l.done)
        return (
          '<div>' +
          ICONS[x.icon] +
          x.label +
          '　' +
          yes.length * x.amount +
          ' ' +
          x.unit +
          '　·　完成 ' +
          yes.length +
          ' 次　·　跳过 ' +
          (x.log.length - yes.length) +
          ' 次' +
          (x.due ? '　·　1 次未确认' : '') +
          (yes.length ? '<small>' + yes.map((y) => clock(y.t)).join('　') + '</small>' : '') +
          '</div>'
        )
      })
      .join('') +
    '</div>'
  )
}
