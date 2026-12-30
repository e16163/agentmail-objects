# Objects for AgentMail

Objects reads the emails in an inbox and keeps one record per order. If a customer changes the shipping address in a new thread, Objects finds the order by its number and updates the same record. Each field links to the email it came from.

I built this as an independent prototype. It is not an AgentMail product.

[Watch the 22-second demo](assets/demo.mp4)

![Order #4821 after a second thread changed the destination from Portland to Seattle](assets/orders.png)

## Try it

[Open the demo](https://e16163.github.io/agentmail-objects/Objects.html). It runs on sample data and needs no install or account. Click **Walkthrough** to follow one order across two threads, or **Try an email** to write your own.

## What needs review

In the sample inbox, Objects applies a change when the email names one known order, comes from the sender who created that order, and is newer than the current value. It holds these for a person:

- an email from a different sender
- an email that names no order, or more than one
- two values for the same field
- wording such as "don't", "if" or "cancel"
- an email older than the current value

Objects holds every message from a real inbox or an imported file, so nothing changes until you approve it. A matching sender address does not prove who sent the email.

## Connect an AgentMail inbox

You need Node 24 or later and an API key for a test inbox. The key only needs the Message Read permission. Put both values in a file named `.env`, which git ignores:

```sh
AGENTMAIL_INBOX=your-inbox@agentmail.to
AGENTMAIL_API_KEY=your-key
```

```sh
node --env-file=.env server.mjs
```

Open http://127.0.0.1:8787, switch to **My inbox** and click **Sync**. The server reads up to 50 recent messages and never sends mail. The page keeps them in browser storage, and exports include the message text.

I tested this on a live AgentMail inbox with two emails sent from Gmail in separate threads. Objects matched both to one order, and approving the second changed the destination from Portland to Seattle. The automated tests use mock responses.

## Limits

- A set of regular expressions in `src/records.ts` does the parsing. There is no model call.
- Orders are the only record type, with four fields: customer, destination, delivery and status.
- There is no API for an agent to query the records yet. You can export them as JSON.
- Sync is manual, and records live in one browser.

## Develop

```sh
npm ci
npm run build
npm test
```
