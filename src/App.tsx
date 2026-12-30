import { useState, useRef, useEffect, type ReactNode } from 'react'
import {
    ArrowDownLeft,
    ArrowRight,
    Box,
    ChevronRight,
    Download,
    Inbox,
    PenLine,
    Play,
    RefreshCw,
    RotateCcw,
    Search,
    ShieldAlert,
    Upload,
    X,
} from 'lucide-react'
import { demo } from './sample.ts'
import { keys, normalize, ingest, empty, project, resolve, type Change, type State, type Order, type Values } from './records.ts'

const storage = 'objects.v1'
type Store = { sample: State; inbox: State }
function load(): Store {
    try {
        const s = localStorage.getItem(storage)
        if (s) return JSON.parse(s)
    } catch {}
    return { sample: demo(), inbox: empty() }
}
const clock = (iso: string) => new Date(iso).toLocaleTimeString([], { timeStyle: 'short' })
const day = (iso: string) => new Date(iso).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })

function Message({ item, active, children }: { item: Change; active: boolean; children?: ReactNode }) {
    const { mail } = item
    return (
        <article id={mail.message_id} className={active ? 'active' : ''}>
            <span className="avatar">{mail.from[0].toUpperCase()}</span>
            <div>
                <p className="meta">
                    <span>&lt;{mail.from}&gt;</span>
                    <span className="label">thread:{mail.thread_id}</span>
                    <time>{clock(mail.timestamp)}</time>
                </p>
                <p className="muted">{mail.subject || 'No subject'}</p>
                <pre>{mail.text}</pre>
                {children}
            </div>
        </article>
    )
}

function Review({ item, orders, done }: { item: Change; orders: Order[]; done: (v?: Change) => void }) {
    const [id, setId] = useState(item.order)
    const [values, set] = useState(item.values)
    const row = orders.find((r) => r.id === id)
    const clean: Values = Object.fromEntries(Object.entries(values).filter(([, v]) => v.trim()))
    return (
        <>
            <div className="detail">
                <h2>{item.mail.subject || 'No subject'}</h2>
                <Message item={item} active />
                <div className="fields">
                    <label>
                        <span>Order</span>
                        <input value={id} onChange={(e) => setId(e.target.value.replace(/\D/g, '').slice(0, 12))} />
                    </label>
                    {keys.map((k) => (
                        <label key={k}>
                            <span>{k}</span>
                            <input placeholder="Keep current value" value={values[k] || ''} onChange={(e) => set({ ...values, [k]: e.target.value })} />
                        </label>
                    ))}
                </div>
                <div className="actions">
                    <button
                        className="primary"
                        disabled={id.length < 3 || !Object.keys(clean).length || (!row && !clean.Customer)}
                        onClick={() => done({ ...item, order: id, values: clean })}
                    >
                        {row ? 'Apply changes' : 'Create order'}
                    </button>
                    <button onClick={() => done()}>Dismiss</button>
                </div>
            </div>
            <aside>
                <h3>Needs review</h3>
                <p>{item.reason}</p>
                <h3>Current order</h3>
                {row ? (
                    keys.map((k) => (
                        <p className="prop" key={k}>
                            <span>{k}</span>
                            {row.fields[k]?.values[k] || '-'}
                        </p>
                    ))
                ) : (
                    <p>No order with this number</p>
                )}
                <h3>Identifiers</h3>
                <p className="prop">
                    <span>Thread</span>
                    {item.mail.thread_id}
                </p>
            </aside>
        </>
    )
}

function Detail({ order }: { order: Order }) {
    const [source, set] = useState(order.events[0].mail.message_id)
    return (
        <>
            <div className="detail">
                <h2>Order #{order.id}</h2>
                {order.events.map((e, i) => (
                    <Message key={e.mail.message_id} item={e} active={source === e.mail.message_id}>
                        {keys.map((k) => {
                            const old = order.events.slice(i + 1).find((o) => o.values[k])?.values[k]
                            return e.values[k] && old && old !== e.values[k] ? (
                                <div key={k} className="diff">
                                    <span>{k}</span>
                                    <s>{old}</s>
                                    <ArrowRight />
                                    {e.values[k]}
                                </div>
                            ) : null
                        })}
                    </Message>
                ))}
            </div>
            <aside>
                <h3>Order</h3>
                {keys.map((k) => {
                    const event = order.fields[k]
                    return (
                        <button
                            className="prop"
                            key={k}
                            disabled={!event}
                            title="Show the email this came from"
                            onClick={() => {
                                if (!event) return
                                set(event.mail.message_id)
                                document.getElementById(event.mail.message_id)?.scrollIntoView({ block: 'nearest' })
                            }}
                        >
                            <span>{k}</span>
                            {event?.values[k] || '-'}
                        </button>
                    )
                })}
                <h3>Last message</h3>
                <p className="prop">
                    <span>From</span>
                    {order.events[0].mail.from}
                </p>
                <p className="prop">
                    <span>At</span>
                    {day(order.events[0].mail.timestamp)}
                </p>
                <h3>Threads</h3>
                {[...new Set(order.events.map((e) => e.mail.thread_id))].map((t) => (
                    <span className="label" key={t}>
                        {t}
                    </span>
                ))}
            </aside>
        </>
    )
}

function save(data: State) {
    const orders = project(data.history).map((o) => ({
        id: o.id,
        ...Object.fromEntries(keys.map((k) => [k, o.fields[k]?.values[k]])),
    }))
    const url = URL.createObjectURL(
        new Blob([JSON.stringify({ orders, ...data }, null, 2)], {
            type: 'application/json',
        })
    )
    const link = document.createElement('a')
    link.href = url
    link.download = 'objects.json'
    link.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
}
export function App() {
    const [store, setStore] = useState(load)
    const [mode, switchMode] = useState<keyof Store>('sample')
    const [review, setReview] = useState(false)
    const [selected, select] = useState('')
    const [query, search] = useState('')
    const [notice, tell] = useState('')
    const [busy, setBusy] = useState(false)
    const [saved, persist] = useState(true)
    const file = useRef<HTMLInputElement>(null)
    const popup = useRef<HTMLDialogElement>(null)
    const isDemo = mode === 'sample'
    const [step, play] = useState(-1)
    const touring = step >= 0
    const [tour, setTour] = useState(demo)
    const state = touring ? tour : store[mode]
    function start() {
        navigate('sample')
        setTour(demo())
        select('4821')
        play(0)
    }
    useEffect(() => {
        if (step < 0) return
        const timer = setTimeout(() => {
            if (step === 1) {
                const change = normalize({
                    from: 'maya@example.test',
                    message_id: 'move',
                    thread_id: 'shipping-correction',
                    subject: 'Different warehouse for #4821',
                    text: 'Please send it to Seattle, WA. New date: Jan 12.',
                    timestamp: new Date().toISOString(),
                })
                setTour((t) => ingest(t, [change]))
            }
            if (step === 2) setReview(true)
            if (step === 3) {
                setTour((t) => resolve(t, t.pending[0]))
                setReview(false)
            }
            play(step === 4 ? -1 : step + 1)
        }, [3200, 4200, 4900, 4900, 3600][step])
        return () => clearTimeout(timer)
    }, [step])
    const captions = [
        'Order #4821 is going to Portland on Jan 8.',
        'Maya starts a new thread asking for Seattle on Jan 12 instead.',
        'Objects updates order #4821. Click a field to see the email it came from.',
        'Someone else asks for Newark. Objects holds the change until you review it.',
        'You dismiss it. The order still goes to Seattle on Jan 12.',
    ]
    const orders = project(state.history)
    const shown = orders.filter((o) => [o.id, ...keys.map((k) => o.fields[k]?.values[k])].join(' ').toLowerCase().includes(query.toLowerCase()))
    const order = shown.find((o) => o.id === selected) ?? shown[0]
    const queue = [...state.pending].sort((a, b) => a.mail.timestamp.localeCompare(b.mail.timestamp))
    const pending = queue.find((p) => p.mail.message_id === selected) ?? queue[0]
    useEffect(() => {
        try {
            localStorage.setItem(storage, JSON.stringify(store))
            persist(true)
        } catch {
            persist(false)
        }
    }, [store])
    function navigate(to: keyof Store, queue = false) {
        switchMode(to)
        setReview(queue)
        select('')
        search('')
        tell('')
    }
    function update(next: State) {
        setStore({ ...store, [mode]: next })
    }
    async function read(source: File | 'sync') {
        setBusy(true)
        try {
            const data =
                source === 'sync'
                    ? await fetch('/messages').then((r) => {
                          if (!r.ok) throw Error('Check your AgentMail inbox and server configuration.')
                          return r.json()
                      })
                    : JSON.parse(await source.text())
            if (!Array.isArray(data.messages)) throw Error('Choose a messages JSON file.')
            const next = ingest(store.inbox, data.messages.map(normalize), true)
            setStore({ ...store, inbox: next })
            navigate('inbox', !!next.pending.length)
            tell(next.pending.length - store.inbox.pending.length + ' new emails queued for review')
        } catch (e) {
            tell(e instanceof Error ? e.message : 'Could not load messages')
        } finally {
            setBusy(false)
        }
    }
    function receive(form: HTMLFormElement) {
        const fields = Object.fromEntries(new FormData(form))
        try {
            const m = normalize({
                ...fields,
                timestamp: new Date().toISOString(),
                message_id: crypto.randomUUID(),
            })
            const next = ingest(state, [m], !isDemo)
            update(next)
            const held = next.pending.length > state.pending.length
            navigate(mode, held)
            select(held ? m.message_id : next.history.at(-1)!.order)
            tell(held ? 'Check the proposed changes before applying.' : 'Updated order #' + next.history.at(-1)!.order)
            popup.current?.close()
        } catch {
            tell('Check the sender and email body.')
        }
    }
    const row = (id: string, active: boolean, title: string, time: string, line: string, note: string) => (
        <button className="row" key={id} aria-pressed={active} onClick={() => select(id)}>
            <ArrowDownLeft />
            <span>
                <b>{title}</b>
                <time>{clock(time)}</time>
            </span>
            <span>{line}</span>
            <small>{note}</small>
        </button>
    )
    return (
        <>
            <div className="sidebar">
                <strong className="brand">
                    <Box />
                    <span>Objects</span>
                </strong>
                <div className="scope">
                    <select disabled={busy || touring} aria-label="Inbox" value={mode} onChange={(e) => navigate(e.target.value as keyof Store)}>
                        <option value="sample">Sample inbox</option>
                        <option value="inbox">My inbox</option>
                    </select>
                </div>
                <nav>
                    <button disabled={touring} aria-label="Orders" aria-pressed={!review} onClick={() => navigate(mode)}>
                        <Inbox />
                        <span>Orders</span>
                        <small>{orders.length}</small>
                    </button>
                    <button disabled={touring} aria-label="Needs review" aria-pressed={review} onClick={() => navigate(mode, true)}>
                        <ShieldAlert />
                        <span>Needs review</span>
                        <small>{state.pending.length}</small>
                    </button>
                </nav>
                <nav className="tools">
                    <button disabled={busy || touring} aria-label="Import" onClick={() => file.current?.click()}>
                        <Upload />
                        <span>Import</span>
                    </button>
                    <button disabled={touring} aria-label="Export" onClick={() => save(state)}>
                        <Download />
                        <span>Export</span>
                    </button>
                    <button
                        disabled={busy || touring}
                        aria-label={isDemo ? 'Reset' : 'Clear'}
                        onClick={() => {
                            if (confirm('Clear local records for this inbox?')) {
                                update(isDemo ? demo() : empty())
                                navigate(mode)
                            }
                        }}
                    >
                        <RotateCcw />
                        <span>{isDemo ? 'Reset' : 'Clear'}</span>
                    </button>
                </nav>
                <input
                    hidden
                    type="file"
                    ref={file}
                    accept=".json"
                    onChange={(e) => {
                        const f = e.target.files?.[0]
                        if (f) read(f)
                        e.target.value = ''
                    }}
                />
            </div>
            <header>
                <span>Objects</span>
                <ChevronRight />
                <h1>{review ? 'Needs review' : 'Orders'}</h1>
                <div className="find">
                    <Search />
                    <input
                        type="search"
                        placeholder={review ? 'Search unavailable for review' : 'Search orders'}
                        aria-label="Search orders"
                        disabled={touring || review}
                        value={query}
                        onChange={(e) => search(e.target.value)}
                    />
                </div>
            </header>
            <main>
                <section>
                    <div className="toolbar">
                        <span>{review ? 'Needs review' : 'Orders'}</span>
                        {!isDemo && location.protocol === 'http:' && (
                            <button className="icon" aria-label="Sync" title="Sync" disabled={busy} onClick={() => read('sync')}>
                                <RefreshCw />
                            </button>
                        )}
                        <button disabled={busy || touring} className="primary" onClick={() => popup.current?.showModal()}>
                            <PenLine />
                            {isDemo ? 'Try an email' : 'Paste email'}
                        </button>
                    </div>
                    <div
                        className="list"
                        ref={(el) => {
                            if (el) el.inert = touring
                        }}
                    >
                        {review
                            ? queue.map((e) =>
                                  row(e.mail.message_id, pending === e, e.mail.from, e.mail.timestamp, e.mail.subject || 'No subject', e.reason || '')
                              )
                            : shown.map((o) => {
                                  const [customer, destination, delivery, status] = keys.map((k) => o.fields[k]?.values[k])
                                  return row(
                                      o.id,
                                      order === o,
                                      customer || o.sender,
                                      o.events[0].mail.timestamp,
                                      `#${o.id} to ${destination || 'unknown address'}`,
                                      [status, delivery].filter(Boolean).join(', ')
                                  )
                              })}
                        {!(review ? pending : order) && (
                            <p className="empty">
                                {review ? 'Nothing to review.' : query ? 'No matching orders.' : 'Import AgentMail JSON or paste an email to get started.'}
                            </p>
                        )}
                    </div>
                </section>
                <div className="reader">
                    <div className="toolbar">
                        {touring && (
                            <p role="status" className="tour">
                                {captions[step]}
                            </p>
                        )}
                        {!touring && notice && (
                            <button className="notice" role="status" onClick={() => tell('')}>
                                {notice}
                                <X />
                            </button>
                        )}
                        {!saved && <p>Storage is blocked. Export before closing the tab.</p>}
                        <button
                            className="end"
                            disabled={busy}
                            onClick={() => {
                                if (!touring) return start()
                                play(-1)
                                navigate(mode)
                            }}
                        >
                            {touring ? <X /> : <Play />}
                            {touring ? 'Stop' : 'Walkthrough'}
                        </button>
                    </div>
                    <div
                        className="split"
                        ref={(el) => {
                            if (el) el.inert = touring
                        }}
                    >
                        {review
                            ? pending && (
                                  <Review
                                      key={pending.mail.message_id}
                                      item={pending}
                                      orders={orders}
                                      done={(approved) => {
                                          update(resolve(state, pending, approved))
                                          navigate(mode, state.pending.length > 1)
                                          if (approved && state.pending.length === 1) select(approved.order)
                                      }}
                                  />
                              )
                            : order && <Detail order={order} key={order.id + ':' + order.events.length} />}
                    </div>
                </div>
            </main>
            <dialog ref={popup} aria-label={isDemo ? 'Try an email' : 'Paste email'}>
                <form
                    key={mode}
                    onSubmit={(e) => {
                        e.preventDefault()
                        receive(e.currentTarget)
                    }}
                >
                    <div className="line">
                        {isDemo ? 'Try an email' : 'Paste email'}
                        <button type="button" className="icon end" aria-label="Close" onClick={() => popup.current?.close()}>
                            <X />
                        </button>
                    </div>
                    <label>
                        <span>From</span>
                        <input type="email" required name="from" defaultValue={isDemo ? 'maya@example.test' : ''} />
                    </label>
                    <label>
                        <span>Subject</span>
                        <input name="subject" defaultValue={isDemo ? 'New address for #4821' : ''} />
                    </label>
                    <textarea
                        required
                        name="text"
                        aria-label="Body"
                        defaultValue={isDemo ? 'Hi! Please send it to Seattle, WA.\nNew date: Jan 12.\nThank you!' : ''}
                    />
                    <div className="line">
                        <button className="primary">Process email</button>
                        <small>Nothing is sent.</small>
                    </div>
                </form>
            </dialog>
        </>
    )
}
