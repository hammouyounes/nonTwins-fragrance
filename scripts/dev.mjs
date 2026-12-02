import { execFileSync, spawn } from "node:child_process"
import net from "node:net"
import path from "node:path"
import { fileURLToPath } from "node:url"

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const rootDir = path.resolve(__dirname, "..")
const nextBin = path.join(rootDir, "node_modules", "next", "dist", "bin", "next")

/**
 * Normalizes a proxy string into a valid http(s) URL, or returns null if invalid.
 */
function normalizeProxyUrl(rawValue) {
  if (!rawValue || typeof rawValue !== "string") return null
  const trimmed = rawValue.trim()
  if (!trimmed) return null

  const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `http://${trimmed}`

  try {
    const parsed = new URL(candidate)
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return null
    if (!parsed.hostname) return null

    const port = parsed.port ? Number(parsed.port) : parsed.protocol === "https:" ? 443 : 80
    if (!Number.isInteger(port) || port < 1 || port > 65535) return null

    return parsed.toString().replace(/\/$/, "")
  } catch {
    return null
  }
}

/**
 * Reads the active Windows user system proxy from the Windows Registry
 * (HKCU\Software\Microsoft\Windows\CurrentVersion\Internet Settings).
 */
function readWindowsSystemProxy() {
  if (process.platform !== "win32") return null

  try {
    const regPath = "HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Internet Settings"
    const enableOutput = execFileSync("reg", ["query", regPath, "/v", "ProxyEnable"], {
      encoding: "utf8",
      windowsHide: true,
    })

    const enableMatch = enableOutput.match(/ProxyEnable\s+REG_DWORD\s+0x([0-9a-fA-F]+)/i)
    if (!enableMatch || parseInt(enableMatch[1], 16) !== 1) {
      return null
    }

    const serverOutput = execFileSync("reg", ["query", regPath, "/v", "ProxyServer"], {
      encoding: "utf8",
      windowsHide: true,
    })

    const serverMatch = serverOutput.match(/ProxyServer\s+REG_SZ\s+(.+)/i)
    if (!serverMatch) return null

    const rawServer = serverMatch[1].trim()
    if (!rawServer) return null

    // Handle either "host:port" or per-protocol "http=host:port;https=host:port"
    if (rawServer.includes("=")) {
      const entries = Object.fromEntries(
        rawServer
          .split(";")
          .map((part) => part.trim())
          .filter(Boolean)
          .map((part) => {
            const idx = part.indexOf("=")
            return idx > 0
              ? [part.slice(0, idx).trim().toLowerCase(), part.slice(idx + 1).trim()]
              : ["", ""]
          })
          .filter(([k, v]) => k && v)
      )

      const httpsUrl = normalizeProxyUrl(entries.https || entries.http)
      const httpUrl = normalizeProxyUrl(entries.http || entries.https)
      if (!httpsUrl && !httpUrl) return null
      return { httpProxy: httpUrl || httpsUrl, httpsProxy: httpsUrl || httpUrl }
    }

    const singleUrl = normalizeProxyUrl(rawServer)
    if (!singleUrl) return null
    return { httpProxy: singleUrl, httpsProxy: singleUrl }
  } catch {
    return null
  }
}

/**
 * Verifies that a proxy URL is reachable via TCP before enabling it for Next.js.
 */
function testProxyReachability(proxyUrl, timeoutMs = 1500) {
  return new Promise((resolve) => {
    try {
      const parsed = new URL(proxyUrl)
      const port = Number(parsed.port || (parsed.protocol === "https:" ? 443 : 80))
      const socket = net.createConnection({ host: parsed.hostname, port })

      const finish = (ok) => {
        socket.removeAllListeners()
        socket.destroy()
        resolve(ok)
      }

      socket.setTimeout(timeoutMs)
      socket.once("connect", () => finish(true))
      socket.once("timeout", () => finish(false))
      socket.once("error", () => finish(false))
    } catch {
      resolve(false)
    }
  })
}

function mergeNoProxy(existing) {
  const defaults = ["localhost", "127.0.0.1", "::1"]
  const parts = (existing || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean)
  return Array.from(new Set([...parts, ...defaults])).join(",")
}

async function startDevServer() {
  const env = { ...process.env }

  // Apply Windows system proxy only in local Windows development
  if (process.platform === "win32") {
    const envHttps = normalizeProxyUrl(env.HTTPS_PROXY || env.https_proxy)
    const envHttp = normalizeProxyUrl(env.HTTP_PROXY || env.http_proxy)
    const detected =
      envHttps || envHttp
        ? {
            httpProxy: envHttp || envHttps,
            httpsProxy: envHttps || envHttp,
          }
        : readWindowsSystemProxy()

    if (detected?.httpsProxy) {
      const reachable = await testProxyReachability(detected.httpsProxy)
      if (reachable) {
        env.HTTP_PROXY = detected.httpProxy
        env.HTTPS_PROXY = detected.httpsProxy
        env.NO_PROXY = mergeNoProxy(env.NO_PROXY || env.no_proxy)
        env.NODE_USE_ENV_PROXY = "1"
        console.log(`[dev] Local Windows proxy enabled for Node.js fetch (${detected.httpsProxy})`)
      } else {
        console.warn(
          `[dev] Windows system proxy (${detected.httpsProxy}) is not reachable; starting without proxy.`
        )
      }
    }
  }

  const nextArgs = [nextBin, "dev", ...process.argv.slice(2)]
  const child = spawn(process.execPath, nextArgs, {
    cwd: rootDir,
    env,
    stdio: "inherit",
  })

  const forwardSignal = (signal) => {
    if (!child.killed) {
      child.kill(signal)
    }
  }

  process.on("SIGINT", () => forwardSignal("SIGINT"))
  process.on("SIGTERM", () => forwardSignal("SIGTERM"))

  child.on("exit", (code, signal) => {
    if (signal) {
      process.kill(process.pid, signal)
      return
    }
    process.exit(code ?? 0)
  })
}

startDevServer()
