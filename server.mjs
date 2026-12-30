import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
export async function messages(inbox, key, get = fetch) {
    if (!inbox || !key) throw Error('Missing configuration')
    const endpoint = 'https://api.agentmail.to/v0/inboxes/' + encodeURIComponent(inbox) + '/messages'
    async function read(suffix) {
        const response = await get(endpoint + suffix, {
            headers: { Authorization: 'Bearer ' + key },
            redirect: 'error',
            signal: AbortSignal.timeout(12000),
        })
        if (!response.ok) throw Error('AgentMail returned ' + response.status)
        return response.json()
    }
    const list = await read('?limit=50')
    const results = []
    for (const item of list.messages) {
        if (item.labels?.some((x) => ['spam', 'blocked', 'unauthenticated', 'sent', 'trash'].includes(x))) continue
        if (!item.message_id || ['.', '..'].includes(item.message_id)) throw Error('Invalid ID')
        const m = await read('/' + encodeURIComponent(item.message_id))
        const { from, message_id, thread_id, timestamp, subject, extracted_text, text } = m
        results.push({
            from,
            message_id,
            thread_id,
            timestamp,
            subject,
            text: extracted_text || text || '[No plain text. Review original message.]',
        })
    }
    return { messages: results }
}
export async function handler(req, res) {
    res.setHeader('Cache-Control', 'no-store')
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader(
        'Content-Security-Policy',
        "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; font-src data:; connect-src 'self'; frame-ancestors 'none'; form-action 'none'"
    )
    if (
        req.method !== 'GET' ||
        req.headers.host !== '127.0.0.1:8787' ||
        (req.headers['sec-fetch-site'] && !['none', 'same-origin'].includes(req.headers['sec-fetch-site']))
    )
        return res.writeHead(403).end()
    try {
        if (req.url === '/') {
            const html = await readFile(new URL('./Objects.html', import.meta.url))
            return res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }).end(html)
        }
        if (req.url === '/messages') {
            const data = await messages(process.env.AGENTMAIL_INBOX, process.env.AGENTMAIL_API_KEY)
            return res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify(data))
        }
        return res.writeHead(404).end()
    } catch {
        return res.writeHead(502).end('Unable to load resource')
    }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
    createServer(handler).listen(8787, '127.0.0.1', () => console.log('http://127.0.0.1:8787'))
