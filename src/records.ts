export const keys = ['Customer', 'Destination', 'Delivery', 'Status'] as const
export type Key = (typeof keys)[number]
export type Values = Partial<Record<Key, string>>
export type Mail = {
    message_id: string
    thread_id: string
    from: string
    timestamp: string
    subject: string
    text: string
}
export type Change = {
    mail: Mail
    order: string
    values: Values
    reason?: string
}
export type State = {
    history: Change[]
    pending: Change[]
    dismissed: string[]
}
export type Order = {
    id: string
    sender: string
    fields: Partial<Record<Key, Change>>
    events: Change[]
}
export const empty = (): State => ({ history: [], pending: [], dismissed: [] })
export function normalize(raw: unknown): Mail {
    if (!raw || typeof raw !== 'object') throw Error('Expected a message object')
    const m = raw as Record<string, unknown>
    const body = m.extracted_text || m.text
    for (const v of [m.from, m.message_id, m.timestamp, body])
        if (typeof v !== 'string' || !v.trim()) throw Error('Each message needs from, message_id, timestamp and text')
    const from = String(m.from).match(/<([^>]+)>/)?.[1] ?? String(m.from)
    if (!Number.isFinite(Date.parse(String(m.timestamp))) || !/^\S+@\S+$/.test(from)) throw Error('Invalid date or sender')
    return {
        from: from.toLowerCase(),
        subject: String(m.subject || ''),
        message_id: String(m.message_id),
        thread_id: String(m.thread_id || m.message_id),
        timestamp: new Date(String(m.timestamp)).toISOString(),
        text: String(body),
    }
}
export function extract(mail: Mail): Change {
    const text = mail.subject + '\n' + mail.text.split(/\n(?:>|On .+ wrote:)/)[0]
    const ids = new Set(Array.from(text.matchAll(/(?:#|\border\s+)(\d{3,12})\b/gi), (m) => m[1]))
    const values: Values = {}
    let reason = ids.size !== 1 ? 'Identify one order' : ''
    const patterns: Record<Key, RegExp> = {
        Customer: /\bcustomer:\s*([^\n.;]+)/gi,
        Destination: /\b(?:ship(?:ping)? to|deliver to|destination|reroute to|send (?:it|this) to)[: ]+([^\n.;!?]+)/gi,
        Delivery:
            /\b(?:delivery(?: date)?|arrives?|deliver (?:it )?(?:on|by)|new date)[: ]+((?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]* \d{1,2}\b(?:, \d{4})?|\d{4}-\d\d-\d\d)/gi,
        Status: /\b(?:status:\s*|has been |is now )(pending|confirmed|shipped|delivered|cancelled)\b/gi,
    }
    for (const k of keys) {
        const hits = Array.from(text.matchAll(patterns[k]), (m) => m[1].trim())
        if (hits.length > 1) reason = 'Multiple values for ' + k
        if (hits[0]) values[k] = k === 'Status' ? hits[0][0].toUpperCase() + hits[0].slice(1).toLowerCase() : hits[0]
    }
    if (/\b(not|never|instead of|don.t|ignore|if|unless|wrong|cancel|hold)\b|\?/i.test(mail.text)) reason = 'Check intent'
    if (!Object.keys(values).length) reason = 'Check details'
    return { mail, order: ids.size === 1 ? [...ids][0] : '', values, reason }
}
export function project(history: Change[]) {
    const orders = new Map<string, Order>()
    for (const event of history) {
        const row: Order = orders.get(event.order) ?? {
            id: event.order,
            sender: event.mail.from,
            fields: {},
            events: [],
        }
        for (const k of keys) if (event.values[k]) row.fields[k] = event
        row.events.unshift(event)
        orders.set(row.id, row)
    }
    return [...orders.values()].sort((a, b) => b.events[0].mail.timestamp.localeCompare(a.events[0].mail.timestamp))
}
export function ingest(state: State, messages: Mail[], reviewAll = false): State {
    const next = structuredClone(state)
    const seen = new Set([...state.history, ...state.pending].map((e) => e.mail.message_id).concat(state.dismissed))
    for (const mail of [...messages].sort((a, b) => a.timestamp.localeCompare(b.timestamp))) {
        if (seen.has(mail.message_id)) continue
        seen.add(mail.message_id)
        const event = extract(mail)
        const row = project(next.history).find((r) => r.id === event.order)
        if (!event.reason) {
            if (!row && !event.values.Customer) event.reason = 'Unknown order'
            else if (row && row.sender !== mail.from) event.reason = 'New sender'
            else if (row && event.values.Customer && event.values.Customer !== row.fields.Customer?.values.Customer) event.reason = 'Customer mismatch'
            else if (row && keys.some((k) => event.values[k] && row.fields[k] && row.fields[k].mail.timestamp >= mail.timestamp))
                event.reason = 'Check chronology'
            else if (reviewAll) event.reason = 'Confirm imported fields'
        }
        if (event.reason) next.pending.unshift(event)
        else next.history.push(event)
    }
    return next
}
export function resolve(state: State, item: Change, approved?: Change): State {
    if (!state.pending.includes(item)) throw Error('Already resolved')
    if (approved && (!/^\d{3,12}$/.test(approved.order) || !keys.some((k) => approved.values[k]?.trim())))
        throw Error('Enter the order number and at least one field')
    const next = {
        history: approved ? [...state.history, approved] : state.history,
        pending: state.pending.filter((e) => e !== item),
        dismissed: approved ? state.dismissed : [...state.dismissed, item.mail.message_id],
    }
    if (!approved) return next
    // Changes synced before their order existed were never compared with it.
    const waiting = next.pending.filter((e) => e.reason === 'Unknown order' && e.order === approved.order)
    const pending = next.pending.filter((e) => !waiting.includes(e))
    return ingest(
        { ...next, pending },
        waiting.map((e) => e.mail),
        true
    )
}
