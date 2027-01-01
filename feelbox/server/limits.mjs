/** Attempt limits for sign-in and registration, and who a request really came from. */
import { BlockList, isIP } from "node:net";

/**
 * Counts attempts per key in a window that starts with the first one. Refused attempts
 * are not counted, so hammering does not make a block last longer. When the table is full
 * the oldest entry goes: junk keys can never turn a new visitor away.
 */
export function createLimiter({ max, windowMs, maxKeys = 10_000, now = Date.now }) {
  const hits = new Map();
  const live = (key) => {
    const row = hits.get(key);
    if (row && row.until <= now()) {
      hits.delete(key);
      return undefined;
    }
    return row;
  };
  return {
    /** Milliseconds until this key may try again; 0 if it may now. */
    wait(key) {
      const row = live(key);
      return row && row.count >= max ? row.until - now() : 0;
    },
    add(key) {
      const row = live(key);
      if (row) {
        row.count += 1;
        return;
      }
      if (hits.size >= maxKeys) hits.delete(hits.keys().next().value);
      hits.set(key, { count: 1, until: now() + windowMs });
    },
    /** Take one attempt back: it turned out to be fine. */
    refund(key) {
      const row = live(key);
      if (row && (row.count -= 1) <= 0) hits.delete(key);
    },
    clear(key) {
      hits.delete(key);
    },
    get size() {
      return hits.size;
    },
  };
}

function plainIp(ip) {
  return String(ip ?? "").trim().replace(/^::ffff:(?=\d+\.)/i, "");
}

/** TRUSTED_PROXIES: addresses or ranges, such as "172.18.0.5, 10.0.0.0/8". */
export function createProxyList(value, warn = console.warn) {
  const list = new BlockList();
  for (const raw of String(value ?? "").split(",")) {
    const item = raw.trim();
    if (!item) continue;
    const [addr, bits, extra] = item.split("/");
    const v = isIP(addr);
    const size = bits === undefined ? (v === 6 ? 128 : 32) : /^\d+$/.test(bits) ? Number(bits) : -1;
    if (!v || extra !== undefined || size < 0 || size > (v === 6 ? 128 : 32)) {
      warn(`TRUSTED_PROXIES: "${item}" is not an address or range, so it is ignored`);
      continue;
    }
    list.addSubnet(addr, size, v === 6 ? "ipv6" : "ipv4");
  }
  return (ip) => {
    const v = isIP(ip);
    return v !== 0 && list.check(ip, v === 6 ? "ipv6" : "ipv4");
  };
}

/**
 * The visitor's address. X-Forwarded-For is only what the sender claims, so it counts
 * only when a trusted proxy passed it on, read from the right up to the first hop that
 * is not one of ours.
 */
export function clientAddress(peer, forwarded, trusted) {
  let ip = plainIp(peer);
  if (trusted(ip)) {
    const hops = String(Array.isArray(forwarded) ? forwarded.join(",") : (forwarded ?? "")).split(",").map(plainIp);
    while (hops.length && trusted(ip)) {
      const hop = hops.pop();
      if (!isIP(hop)) break;
      ip = hop;
    }
  }
  // One home gets a whole /64 of IPv6 addresses, so count it as one visitor.
  return isIP(ip) === 6 ? ipv6Network(ip) : ip;
}

function ipv6Network(ip) {
  const [head, tail] = ip.split("%")[0].split("::");
  const left = head ? head.split(":") : [];
  const right = tail ? tail.split(":") : [];
  const full = tail === undefined ? left : [...left, ...Array(Math.max(0, 8 - left.length - right.length)).fill("0"), ...right];
  return `${full.slice(0, 4).map((g) => parseInt(g || "0", 16).toString(16)).join(":")}::/64`;
}

/** Runs at most `running` jobs at once and lets `waiting` more queue; the rest get null at once. */
export function createGate({ running, waiting }) {
  let busy = 0;
  const queue = [];
  return async (job) => {
    if (busy >= running) {
      if (queue.length >= waiting) return null;
      await new Promise((go) => queue.push(go)); // Whoever finishes hands over its place.
    } else busy += 1;
    try {
      return await job();
    } finally {
      const go = queue.shift();
      if (go) go();
      else busy -= 1;
    }
  };
}
