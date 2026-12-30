import { empty, ingest, normalize } from './records.ts'
const rows = [
    ['4821', 'Atlas Supply', 'Portland, OR', 'Jan 8', 'Confirmed', 'maya'],
    ['4822', 'Meridian', 'Oakland, CA', 'Jan 9', 'Shipped', 'ira'],
    ['4823', 'Northstar', 'Denver, CO', 'Jan 10', 'Pending', 'lou'],
    ['4824', 'Halden Studio', 'Brooklyn, NY', 'Jan 12', 'Confirmed', 'mia'],
    ['4825', 'Fieldwork', 'Austin, TX', 'Jan 5', 'Delivered', 'jo'],
    ['4826', 'Arc Goods', 'Miami, FL', 'Jan 7', 'Shipped', 'ari'],
    ['4827', 'Paper Kite', 'Reno, NV', 'Jan 12', 'Pending', 'ezra'],
    ['4828', 'Forma', 'Chicago, IL', 'Jan 6', 'Delivered', 'anne'],
]
export function demo() {
    const data = rows.map(([id, customer, city, date, status, name], i) =>
        normalize({
            message_id: 'receipt-' + id,
            from: name + '@example.test',
            timestamp: new Date(Date.now() - (i + 1) * 3600000).toISOString(),
            subject: 'Order #' + id + ' confirmation',
            text: ['Customer: ' + customer, 'Ship to: ' + city, 'Delivery: ' + date, 'Status: ' + status].join('\n'),
        })
    )
    return ingest(empty(), [
        ...data,
        normalize({
            message_id: 'route-4821',
            from: 'dispatch@example.test',
            timestamp: new Date().toISOString(),
            subject: 'Change to #4821',
            text: 'Please reroute to: Newark, NJ.',
        }),
    ])
}
