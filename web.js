"use strict";
/* Bản chỉ đọc trên điện thoại: tải file đã khóa, mở bằng mã nằm sau dấu # của link. Mã không bao giờ được gửi lên mạng. */
window.WEB = (() => {
  const text = new TextEncoder(), STORE = "khung-hinh-bai";
  let code = (location.hash.match(/[?&]k=([\w-]{43})(?![\w-])/) || [])[1];
  // Link người thân có thêm ban=1: chỉ khác là không nhận danh sách bài đã lưu từ Mac của chủ trang
  let guest = /[?&]ban=1(?!\w)/.test(location.hash);
  try {
    if (code) { localStorage.khungHinh = code; guest ? (localStorage.khach = "1") : localStorage.removeItem("khach"); }
    else { code = localStorage.khungHinh; guest = localStorage.khach === "1"; }
  } catch {}
  // Giữ mã trong địa chỉ, để Thêm vào MH chính ở trang nào cũng mở lại được. Màn hình chính của iPhone không chung bộ nhớ với Safari.
  const tail = () => "?k=" + code + (guest ? "&ban=1" : "");
  const pin = () => code && !location.hash.endsWith(tail()) && history.replaceState(null, "", (location.hash.split("?")[0] || "#/") + tail());
  addEventListener("hashchange", pin);
  pin();

  // Bài lưu trên máy này: { mã bài: { card, files } }. false nghĩa là bài lưu từ Mac nhưng ở đây đã bỏ.
  let mine = {}, dropped = {};
  try { mine = JSON.parse(localStorage.baiLuu || "{}"); } catch {}
  const write = (next) => { localStorage.baiLuu = JSON.stringify(next); mine = next; };
  const isSaved = (a) => (a.id in mine ? !!mine[a.id] : !guest && !!a.saved);
  const filesOf = (id) => Object.fromEntries(Object.entries(index.files).filter(([l]) => l.split("/")[0] === id));
  let keys, index, raw, loading;
  const hmac = (bytes, use) => crypto.subtle.importKey("raw", bytes, { name: "HMAC", hash: "SHA-256" }, false, [use]);
  const ready = () => (keys ||= (async () => {
    const root = await hmac(text.encode(code), "sign");
    const part = (n) => crypto.subtle.sign("HMAC", root, text.encode(n));
    return { enc: await crypto.subtle.importKey("raw", await part("enc"), "AES-CBC", false, ["decrypt"]), mac: await hmac(await part("mac"), "verify") };
  })());
  async function open(name, buf) {
    const k = await ready(), all = new Uint8Array(buf), body = all.slice(0, -32), head = text.encode(name + "\n");
    const signed = new Uint8Array(head.length + body.length);
    signed.set(head);
    signed.set(body, head.length);
    if (all.length < 64 || !(await crypto.subtle.verify("HMAC", k.mac, all.slice(-32), signed))) throw new Error("Link này không đúng hoặc đã hết hiệu lực. Lấy link mới trên Mac.");
    return crypto.subtle.decrypt({ name: "AES-CBC", iv: body.slice(0, 16) }, k.enc, body.slice(16));
  }
  const store = () => (window.caches ? caches.open(STORE).catch(() => null) : null);
  const json = (buf) => JSON.parse(new TextDecoder().decode(buf));

  async function blob(label) {
    const id = label.split("/")[0], own = mine[id] || dropped[id], name = index.files[label] || (own && own.files[label]), url = "d/" + name, c = await store();
    if (!name) throw new Error("Không tìm thấy bài này.");
    const hit = c && (await c.match(url));
    if (hit) return open(name, await hit.arrayBuffer());
    const r = await fetch(url).catch(() => null);
    if (!r || !r.ok) throw new Error("Chưa tải được. Kiểm tra mạng rồi thử lại.");
    const copy = r.clone(), out = await open(name, await r.arrayBuffer());
    if (c) await c.put(url, copy).catch(() => {});
    return out;
  }
  const same = (a, b) => a && b && a.length === b.length && a.every((x, i) => x === b[i]);

  // Lấy mục lục mới trên mạng. Trả về true nếu có bài mới.
  async function pull() {
    const r = await fetch("d/index.bin", { cache: "no-cache" }).catch(() => null);
    if (!r || !r.ok) throw new Error("Chưa tải được bản tin. Kiểm tra mạng rồi mở lại.");
    const buf = await r.arrayBuffer(), now = new Uint8Array(buf).slice(-32);
    if (same(now, raw)) return false;
    index = json(await open("index.bin", buf));
    raw = now;
    const c = await store();
    if (c) await c.put("d/index.bin", new Response(buf)).catch(() => {});
    return true;
  }
  // Tải sẵn bản tin mới nhất để đọc khi mất mạng, và bỏ file cũ.
  async function tidy() {
    const c = await store();
    if (!c) return;
    // Bài đã lưu thì tải đủ chữ và ảnh. Trên Mac có bản mới thì đổi theo, chưa tải được thì giữ bản cũ.
    for (const id of new Set([...Object.keys(mine), ...index.items.map((a) => a.id)])) {
      const card = index.items.find((a) => a.id === id);
      if (!card || !isSaved(card)) continue;
      try {
        const files = filesOf(id);
        for (const label of Object.keys(files)) await blob(label);
        if (mine[id]) write({ ...mine, [id]: { card, files } });
      } catch {}
    }
    const names = new Set(Object.values(index.files).concat("index.bin", ...Object.values(mine).filter(Boolean).map((m) => Object.values(m.files))));
    for (const q of await c.keys()) if (!names.has(q.url.split("/").pop())) await c.delete(q);
    const day = index.days[index.dates[0]];
    for (const a of day ? day.articles : [])
      for (const label of Object.keys(index.files).filter((l) => l.startsWith(a.id) && !l.endsWith(".m4a"))) await blob(label); // tiếng chỉ tải khi bấm nghe
  }
  const atHome = () => !/^#\/(bai|podcast)\//.test(location.hash);
  const refresh = () => pull().then((news) => { if (news && atHome()) route(); return tidy(); }).catch(() => {});
  // Mở ra là có bài ngay từ bản đã lưu, rồi mới hỏi mạng xem có bài mới không.
  const start = () => (loading ||= (async () => {
    const c = await store(), hit = c && (await c.match("d/index.bin"));
    if (hit) {
      try {
        const buf = await hit.arrayBuffer();
        index = json(await open("index.bin", buf));
        raw = new Uint8Array(buf).slice(-32);
        setTimeout(refresh, 0);
        return;
      } catch { await c.delete("d/index.bin"); }
    }
    await pull();
    setTimeout(() => tidy().catch(() => {}), 1500);
  })().catch((e) => { loading = null; throw e; }));
  let seen = Date.now();
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState !== "visible" || !index || Date.now() - seen < 60000) return;
    seen = Date.now();
    refresh();
  });

  const urls = new Map();
  const picture = (label) => {
    if (!urls.has(label)) urls.set(label, blob(label).then((b) => URL.createObjectURL(new Blob([b], label.endsWith(".svg") ? { type: "image/svg+xml" } : {}))).catch((e) => { urls.delete(label); throw e; }));
    return urls.get(label);
  };
  const near = new IntersectionObserver((list) => list.forEach((x) => {
    if (!x.isIntersecting) return;
    near.unobserve(x.target);
    picture(x.target.dataset.from).then((u) => { x.target.src = u; x.target.classList.remove("wait"); }).catch(() => {});
  }), { rootMargin: "900px" });

  if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
  return {
    image(n, src) {
      n.dataset.from = src.replace("/media/", "");
      n.classList.add("wait");
      near.observe(n);
    },
    sound: (a) => blob(`${a.id}/${a.audio.file}`),
    // Link cho người thân, lấy ngay trên máy này: cùng nội dung, mục Đã lưu của họ để riêng
    guestLink: () => location.origin + location.pathname + "#/?k=" + code + "&ban=1",
    async save(a, on) {
      const card = index.items.find((x) => x.id === a.id), next = { ...mine };
      if (on) {
        const files = card ? filesOf(a.id) : dropped[a.id].files;
        for (const label of Object.keys(files)) await blob(label);
        next[a.id] = { card: card || dropped[a.id].card, files };
        if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
      } else if (card) next[a.id] = false;
      else { dropped[a.id] = mine[a.id]; delete next[a.id]; }
      try { write(next); } catch { throw new Error("Máy không cho lưu. Tắt chế độ duyệt riêng tư hoặc dọn bớt bộ nhớ rồi thử lại."); }
    },
    async api(path) {
      if (!code) throw new Error("Trang này chỉ mở được bằng link riêng. Mở Khung Hình trên Mac để lấy link.");
      await start();
      if (path === "/api/library") {
        const gone = Object.values(mine).filter((m) => m && !index.items.some((a) => a.id === m.card.id)).map((m) => m.card);
        return { items: [...index.items, ...gone].map((a) => ({ ...a, saved: isSaved(a) })), key: false };
      }
      if (path === "/api/podcast") return { items: index.podcasts || [] };
      const d = path.match(/^\/api\/day(?:\/(.+))?$/);
      if (d) return { day: index.days[d[1] || index.dates[0]] || null, dates: index.dates.slice(0, 7), hour: index.hour };
      const a = json(await blob(path.split("/").pop()));
      return { ...a, saved: isSaved(a) };
    },
  };
})();
