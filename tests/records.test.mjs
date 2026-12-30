import { test } from 'node:test'
import assert from 'node:assert/strict'
import { normalize, resolve, ingest, project, empty } from '../src/records.ts'
import { demo } from '../src/sample.ts'
import { messages, handler } from '../server.mjs'
import { build } from 'esbuild'
import { renderToStaticMarkup } from 'react-dom/server'
import { createElement } from 'react'
const correction = normalize({
    message_id: 'move',
    from: 'maya@example.test',
    timestamp: '2030-01-01',
    subject: 'New address for #4821',
    text: 'Please send it to Seattle, WA. New date: Jan 12.',
})
test('independent thread updates two fields, other sources survive', () => {
    const original = demo(),
        next = ingest(original, [correction, correction])
    assert.equal(next.history.length, 9)
    const row = project(next.history)[0]
    assert.equal(row.fields.Destination.values.Destination, 'Seattle, WA')
    assert.equal(row.fields.Delivery.values.Delivery, 'Jan 12')
    assert.equal(row.fields.Customer.mail.message_id, 'receipt-4821')
    assert.equal(original.history.length, 8)
})
for (const [reason, delta] of [
    ['New sender', { from: 'new@example.test' }],
    ['Identify one order', { subject: '#4821 or #4822' }],
    ['Check chronology', { timestamp: '2000-01-01' }],
    ['Check intent', { text: 'Do not send it to Seattle, WA.' }],
    ['Multiple values for Delivery', { text: 'Delivery: Jan 3. Delivery: Feb 2.' }],
]) {
    test(reason, () => {
        const state = ingest(demo(), [{ ...correction, ...delta }])
        assert.equal(state.pending[0].reason, reason)
        assert.equal(state.history.length, 8)
    })
}
test('dismiss survives sync', () => {
    const s = demo()
    const change = s.pending[0]
    assert.equal(ingest(resolve(s, change), [change.mail]).pending.length, 0)
})
test('real imports require review', () => {
    const s = ingest(empty(), [correction], true)
    assert.equal(s.history.length, 0)
    assert.equal(s.pending.length, 1)
    assert.throws(() => normalize({}))
})
test('approving an order rechecks changes from the same sync', () => {
    const order = { ...correction, message_id: 'order', timestamp: '2029-12-31', subject: 'Order #9001', text: 'Customer: Maya\nShip to: Portland, OR' }
    const move = { ...correction, subject: 'New address for #9001' }
    const stranger = { ...move, message_id: 'stranger', from: 'new@example.test' }
    const synced = ingest(empty(), [order, move, stranger], true)
    const first = synced.pending.find((e) => e.mail.message_id === 'order')
    const next = resolve(synced, first, first)
    const reasons = Object.fromEntries(next.pending.map((e) => [e.mail.message_id, e.reason]))
    assert.deepEqual(reasons, { move: 'Confirm imported fields', stranger: 'New sender' })
    assert.equal(next.history.length, 1)
})
test('explicit approval', () => {
    const s = demo()
    const m = s.pending[0]
    assert.equal(project(resolve(s, m, m).history)[0].fields.Destination.values.Destination, 'Newark, NJ')
})
test('API uses GET, scoped URL and filters sent mail', async () => {
    const calls = []
    const data = await messages('a@b.test', 'test', async (url, opts) => {
        assert.equal(opts.method, undefined)
        calls.push(url)
        return {
            ok: true,
            json: async () =>
                calls.length === 1
                    ? {
                          messages: [{ message_id: 'a/b' }, { message_id: 'sent', labels: ['sent'] }],
                      }
                    : correction,
        }
    })
    assert.equal(calls.length, 2)
    assert.match(calls[1], /a%40b.test\/messages\/a%2Fb$/)
    assert.equal(data.messages[0].text, correction.text)
})
test('reject cross-origin requests', async () => {
    let status
    await handler(
        {
            method: 'GET',
            headers: { host: '127.0.0.1:8787', 'sec-fetch-site': 'cross-site' },
        },
        {
            setHeader() {},
            writeHead(s) {
                status = s
                return { end() {} }
            },
        }
    )
    assert.equal(status, 403)
})
test('render initial app', async () => {
    const result = await build({
        entryPoints: ['src/App.tsx'],
        bundle: true,
        platform: 'node',
        format: 'esm',
        packages: 'external',
        write: false,
    })
    const file = new URL('../.render-test.mjs', import.meta.url)
    const fs = await import('node:fs/promises')
    await fs.writeFile(file, result.outputFiles[0].text)
    try {
        const { App } = await import(file.href)
        const html = renderToStaticMarkup(createElement(App))
        assert.match(html, /Atlas Supply/)
        assert.match(html, /Walkthrough/)
    } finally {
        await fs.unlink(file)
    }
})
