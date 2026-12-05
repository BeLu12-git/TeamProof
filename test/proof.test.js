import test from 'node:test'
import assert from 'node:assert/strict'
import { sampleProject, approve, previewKey, reviseMember, changeColor, rosterErrors, status } from '../src/proof.js'

function confirmedTeam() {
  const project = sampleProject()
  for (const m of project.members) approve(project, m.id, previewKey(project, m))
  return project
}

test('改一个昵称只重置本人；旧预览不能重新确认', () => {
  const p = confirmedTeam()
  const [m] = p.members
  const old = previewKey(p, m)
  reviseMember(m, 'LINA', m.number)
  assert.deepEqual(p.members.map(row => status(p, row)), ['修改后待复核', '已确认', '已确认'])
  assert.throws(() => approve(p, m.id, old), /重新核对/)
  approve(p, m.id, previewKey(p, m))
  assert.equal(status(p, m), '已确认')
})

test('相同内容保留确认，改变公共配色要求全队重认', () => {
  const p = confirmedTeam()
  const [m] = p.members
  reviseMember(m, ' LIN ', m.number)
  changeColor(p, p.color)
  assert.ok(p.members.every(row => status(p, row) === '已确认'))
  changeColor(p, 'gray')
  assert.ok(p.members.every(row => status(p, row) === '修改后待复核'))
})

test('标出所有重号行；保留印字前导零', () => {
  const p = sampleProject()
  p.members[1].number = '7'
  const errors = rosterErrors(p.members)
  assert.deepEqual([...errors.values()], [['与队友重号'], ['与队友重号'], []])
  const [m] = p.members
  assert.equal(m.number, '07')
  assert.throws(() => approve(p, m.id, previewKey(p, m)), /名单问题/)
})

test('空昵称和无效号码分别报告；不能代另一件确认', () => {
  const p = sampleProject()
  const [a,b] = p.members
  reviseMember(a, ' ', '-1')
  assert.equal(rosterErrors(p.members).get(a.id).length, 2)
  assert.throws(() => approve(p, b.id, previewKey(p, a)), /重新核对/)
})
