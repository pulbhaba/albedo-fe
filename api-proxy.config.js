// Development proxy for browser API calls. The browser sends every API request
// under `/api/...`; the proxy strips the prefix and forwards the rest of the
// path to the service that owns it. Production web servers follow the same
// contract (see docs/api-proxy.md).

const API_PREFIX = '/api'
const AUTH_PATHS = ['oauth2', 'public', 'user', 'admin']
const NOVELS_PATHS = ['novels', 'genres', 'library', 'manuscripts', 'moderation', 'covers']

function apiContext (paths) {
  return `^${API_PREFIX}/(${paths.join('|')})(/|$)`
}

function stripApiPrefix (path) {
  return path.replace(/^\/api(?=\/|\?|$)/, '') || '/'
}

function createApiProxy ({ authTarget, novelsTarget }) {
  const route = (target) => ({
    target,
    changeOrigin: true,
    pathRewrite: (path) => stripApiPrefix(path)
  })

  return {
    [apiContext(AUTH_PATHS)]: route(authTarget),
    [apiContext(NOVELS_PATHS)]: route(novelsTarget)
  }
}

/**
 * Returns the target and upstream path for a browser request path, or null when
 * the path is not an API path (it is then served by the app).
 */
function resolveApiRequest (path, targets) {
  const proxy = createApiProxy(targets)
  const pathname = path.split('?')[0]
  const context = Object.keys(proxy).find((key) => new RegExp(key).test(pathname))

  if (!context) {
    return null
  }

  return { target: proxy[context].target, path: proxy[context].pathRewrite(path) }
}

module.exports = {
  API_PREFIX,
  AUTH_PATHS,
  NOVELS_PATHS,
  createApiProxy,
  resolveApiRequest,
  stripApiPrefix
}
