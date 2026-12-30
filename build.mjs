import { build } from 'esbuild'
import { readFileSync, writeFileSync } from 'node:fs'
const bundle = await build({
    entryPoints: ['src/main.tsx'],
    bundle: true,
    minify: true,
    write: false,
    legalComments: 'inline',
    define: { 'process.env.NODE_ENV': '"production"' },
})
const font = readFileSync('node_modules/@fontsource-variable/geist/files/geist-latin-wght-normal.woff2', 'base64')
const css = `@font-face{font-family:Geist;font-weight:100 900;src:url(data:font/woff2;base64,${font})}` + readFileSync('src/style.css', 'utf8')
writeFileSync(
    'Objects.html',
    '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Objects for AgentMail</title><style>' +
        css +
        '</style><body style="margin:0"><div id="root"></div><script>' +
        bundle.outputFiles[0].text +
        '</script></body></html>'
)
