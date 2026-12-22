import { createHash } from 'node:crypto'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'

// Writes one build id into <meta name="build">: a hash of every output file.
// The app shows it as its build label, and publish.sh waits for it on the live page.
function buildId(): Plugin {
  return {
    name: 'ghp-build-id',
    transformIndexHtml: {
      order: 'post',
      handler(html, ctx) {
        if (!ctx.bundle) return html
        const hash = createHash('sha256').update(html)
        for (const name of Object.keys(ctx.bundle).sort()) {
          const out = ctx.bundle[name]
          hash.update(name).update(out.type === 'chunk' ? out.code : out.source)
        }
        return html.replace('<meta name="build" content="dev">', `<meta name="build" content="${hash.digest('hex').slice(0, 8)}">`)
      },
    },
  }
}

// Shaders are strings, so the minifier keeps their comments and indents. This
// drops both from every template marked /* glsl */. Line breaks stay, because
// #define and #include need them.
export function leanShaders(): Plugin {
  const lean = (text: string) =>
    text
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/\/\/[^\n]*/g, '')
      .replace(/[ \t]*\n\s*/g, '\n')
  return {
    name: 'lean-shaders',
    enforce: 'pre',
    apply: 'build',
    transform(code, id) {
      if (!/\/src\/.*\.ts$/.test(id) || !code.includes('/* glsl */ `')) return
      let out = '',
        at = 0
      for (;;) {
        const mark = code.indexOf('/* glsl */ `', at)
        if (mark < 0) return { code: out + code.slice(at), map: null }
        let i = mark + 12
        out += code.slice(at, i)
        while (code[i] !== '`') {
          // Text up to the next expression or to the end of the template.
          let end = i
          while (code[end] !== '`' && !code.startsWith('${', end)) end++
          out += lean(code.slice(i, end))
          i = end
          if (code[i] === '`') break
          // Copy the expression as it is, with any strings inside it.
          let depth = 0
          const from = i
          do {
            if (code[i] === '{') depth++
            if (code[i] === '}') depth--
            i++
          } while (depth > 0 || i === from + 1)
          out += code.slice(from, i)
        }
        at = i
      }
    },
  }
}

export default defineConfig({
  base: './',                 // relative URLs: works under /<repo>/ and survives a rename
  build: { outDir: 'docs' },  // Pages serves main /docs; commit docs/
  plugins: [react(), leanShaders(), buildId()],
})
