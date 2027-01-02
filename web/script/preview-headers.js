// With Rails running, run npm run build && node script/preview-headers.js from web/.
import { preview } from 'vite'
import vercel from '../../vercel.json' with { type: 'json' }

const server = await preview({
  preview: {
    host: '127.0.0.1',
    port: Number(process.env.VITE_PORT ?? 4173),
    strictPort: true,
    cors: false,
  },
  plugins: [
    {
      name: 'vercel-headers',
      configurePreviewServer({ middlewares }) {
        middlewares.use((req, res, next) => {
          const path = req.url.split('?')[0]
          for (const { source, headers } of vercel.headers) {
            if (!new RegExp(`^${source}$`).test(path)) continue
            for (const { key, value } of headers) res.setHeader(key, value)
          }
          next()
        })
      },
    },
  ],
})
server.printUrls()
