import { sampleProject, rosterErrors, previewKey, status, approve, reviseMember, changeColor } from '/src/proof.js'

const project = sampleProject()
const cards = new Map()

function render() {
  const errors = rosterErrors(project.members)
  let confirmed = 0
  for (const [index, member] of project.members.entries()) {
    const card = cards.get(member.id)
    const state = status(project, member)
    const issues = errors.get(member.id)
    if (state === '已确认') confirmed++
    card.querySelector('h2').textContent = '成员 ' + (index + 1)
    card.querySelector('.state').textContent = state
    card.querySelector('.printed-name').textContent = member.nickname || '—'
    card.querySelector('.printed-number').textContent = member.number || '—'
    card.querySelector('.print').dataset.color = project.color
    card.querySelector('.errors').textContent = issues.join(' · ')
    const button = card.querySelector('.approve')
    button.dataset.preview = previewKey(project, member)
    button.disabled = issues.length > 0 || state === '已确认' || isDirty(card.querySelector('form'), member)
  }
  document.querySelector('#summary').textContent =
    '设计 v' + project.designVersion + ' · 已确认 ' + confirmed + ' / ' + project.members.length
}

function isDirty(form, member) {
  return form.elements.nickname.value !== member.nickname || form.elements.number.value !== member.number
}

for (const member of project.members) {
  const card = document.querySelector('#card').content.firstElementChild.cloneNode(true)
  const form = card.querySelector('form')
  form.elements.nickname.value = member.nickname
  form.elements.number.value = member.number
  form.addEventListener('input', render)
  form.addEventListener('submit', event => {
    event.preventDefault()
    reviseMember(member, form.elements.nickname.value, form.elements.number.value)
    form.elements.nickname.value = member.nickname
    form.elements.number.value = member.number
    render()
  })
  card.querySelector('.approve').addEventListener('click', event => {
    approve(project, member.id, event.currentTarget.dataset.preview)
    render()
  })
  cards.set(member.id, card)
  document.querySelector('#roster').append(card)
}
document.querySelector('#color').addEventListener('change', event => {
  changeColor(project, event.target.value)
  render()
})
render()
