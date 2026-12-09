/* The shared Saved houses list: one small file (saved.json) in a private GitHub repo.
   Everyone who unlocks the page reads and changes the same file, so a heart tapped on one
   phone shows up for everybody. The key that allows it comes from the locked data and only
   opens that one repo. Two people saving at once: GitHub refuses the second write, and we
   read the new list and put the change in again, so nobody's save is lost. */
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.HouseSaved = api;
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";
  const TRIES = 5;

  function encode(obj) {          // base64 of UTF-8, which is what GitHub wants
    let s = "";
    for (const b of new TextEncoder().encode(JSON.stringify(obj, null, 1))) s += String.fromCharCode(b);
    return btoa(s);
  }
  function decode(b64) {
    return JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(b64.replace(/\s/g, "")), (c) => c.charCodeAt(0))));
  }

  /* Enough to still name the house after it leaves the listings. */
  const entry = (h, at) => ({ street: h.street || "", city: h.city || "", zip: h.zip || "", price: h.price ?? null, at });

  function client({ repo, token, api = "https://api.github.com" }, opts = {}) {
    const ask = opts.fetch || ((...a) => fetch(...a));
    const now = opts.now || (() => new Date().toISOString());
    const pause = opts.pause || ((ms) => new Promise((r) => setTimeout(r, ms)));
    const url = `${api}/repos/${repo}/contents/saved.json`;
    const headers = { Accept: "application/vnd.github+json", Authorization: `Bearer ${token}` };
    let queue = Promise.resolve(), waiting = 0;

    function inTurn(job) {        // one request at a time, in the order the hearts were tapped
      waiting++;
      const run = queue.then(job).finally(() => { waiting--; });
      queue = run.catch(() => {});
      return run;
    }
    function fail(r) { const e = new Error(`GitHub answered ${r.status}`); e.status = r.status; return e; }

    async function read() {
      const r = await ask(url, { headers, cache: "no-store" });
      if (r.status === 404) return { saved: {}, sha: null };      // nothing saved yet
      if (!r.ok) throw fail(r);
      const file = await r.json();
      return { saved: decode(file.content).saved || {}, sha: file.sha };
    }

    async function change(edit, message) {
      for (let i = 1; ; i++) {
        const { saved, sha } = await read();
        const next = { ...saved };
        edit(next);
        if (JSON.stringify(next) === JSON.stringify(saved)) return saved;
        const body = { message, content: encode({ v: 1, saved: next }) };
        if (sha) body.sha = sha;
        const r = await ask(url, { method: "PUT", headers: { ...headers, "Content-Type": "application/json" }, body: JSON.stringify(body) });
        if (r.ok) return next;
        if ((r.status !== 409 && r.status !== 422) || i >= TRIES) throw fail(r);
        await pause(200 * i + Math.random() * 200);               // someone else saved first
      }
    }

    return {
      busy: () => waiting > 0,
      list: () => inTurn(async () => (await read()).saved),
      set: (h, on) => inTurn(() => change((s) => {
        if (!on) delete s[h.key];
        else if (!s[h.key]) s[h.key] = entry(h, now());
      }, `${on ? "Save" : "Remove"} ${h.street || h.key}`)),
      addAll: (hs) => inTurn(() => change((s) => {
        for (const h of hs) if (!s[h.key]) s[h.key] = entry(h, now());
      }, `Save ${hs.length} ${hs.length === 1 ? "house" : "houses"} from one device`)),
    };
  }

  /* Saved houses, newest save first. One that left the listings is rebuilt from what was saved. */
  function rows(saved, houses) {
    const byKey = new Map(houses.map((h) => [h.key, h]));
    return Object.entries(saved)
      .sort((a, b) => String(b[1].at).localeCompare(String(a[1].at)))
      .map(([key, s]) => byKey.get(key) || { key, street: s.street, city: s.city, area: s.city, zip: s.zip, price: s.price,
                                             price_basis: "list", sources: [], links: {}, gone: true, favorite: true, missing: true });
  }

  return { client, rows };
});
