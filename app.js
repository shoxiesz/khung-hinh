const $ = (s) => document.querySelector(s);
const app = $("#app");
const NS = "http://www.w3.org/2000/svg";
const CATS = { phim: "Quay phim", "chup-anh": "Nhiếp ảnh", "nghe-thuat": "Nghệ thuật", "tam-ly": "Tâm lý", "triet-hoc": "Triết học" };
const SPECS = { co_canh: "Cỡ cảnh", goc_may: "Góc máy", chuyen_dong: "Chuyển động", lens: "Lens", khau_do: "Khẩu độ", toc_do: "Tốc độ màn trập", iso: "ISO", may_quay: "Máy quay", nhiet_mau: "Nhiệt màu" };
const ROLES = { key: "Đèn chủ", fill: "Đèn phụ", back: "Đèn ven", background: "Đèn nền", practical: "Đèn trong cảnh" };
const BASIS = { bai: "Theo bài viết", doan: "Ước đoán từ hình" };
const WEB = window.WEB; // chỉ có ở bản đọc trên điện thoại
let timer, visit = 0;

// Mọi chữ lấy từ web đều đi qua textContent, không bao giờ chèn HTML.
function el(tag, props = {}, ...kids) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k.startsWith("on")) n.addEventListener(k.slice(2), v);
    else if (WEB && k === "src" && v.startsWith("/media/")) WEB.image(n, v);
    else if (k === "class") n.className = v;
    else if (v !== false && v != null) n.setAttribute(k, v);
  }
  n.append(...kids.flat().filter((k) => k != null && k !== false && k !== ""));
  return n;
}
function svg(tag, props = {}, ...kids) {
  const n = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(props)) n.setAttribute(k, v);
  n.append(...kids);
  return n;
}
async function api(path, method = "GET", body) {
  if (WEB) return WEB.api(path);
  let r;
  try {
    r = await fetch(path, { method, headers: body ? { "Content-Type": "application/json" } : {}, body: body && JSON.stringify(body) });
  } catch {
    throw new Error("App đang tắt. Bấm đúp vào file Mở Khung Hình để chạy lại.");
  }
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data.error || "Có lỗi xảy ra. Thử lại.");
  return data;
}
function toast(text) {
  $("#toast").textContent = text;
  clearTimeout(toast.t);
  toast.t = setTimeout(() => ($("#toast").textContent = ""), 7000);
}
async function busy(btn, label, fn) {
  const old = btn.textContent;
  btn.disabled = true;
  btn.textContent = label;
  try { return await fn(); } catch (e) { toast(e.message); } finally { btn.disabled = false; btn.textContent = old; }
}
const quotes = (t) => t.replace(/"([^"]*)"/g, "“$1”");
const media = (a, f) => `/media/${a.id}/${f}`;
const pic = (a, f, cls = "") => el("span", { class: "pic " + cls }, el("img", { src: media(a, f), alt: "", loading: "lazy" }));

/* ---------- trang chủ ---------- */
async function home(v) {
  const [lib, today] = await Promise.all([api("/api/library"), api("/api/day")]);
  if (v !== visit) return;
  document.title = "Khung Hình";
  app.replaceChildren(...[
    el("section", { class: "mast" },
      el("h1", {}, "Khung Hình")),
    edition(today, lib.key, v),
    WEB ? share() : phone(v)].filter(Boolean));
}
// Trên điện thoại: gửi link cho người thân bằng nút Chia sẻ của máy
function share() {
  const send = async () => {
    const url = WEB.guestLink();
    if (navigator.share) return navigator.share({ title: "Khung Hình", url }).catch(() => {});
    try { await navigator.clipboard.writeText(url); toast("Đã sao chép link cho người thân."); } catch { toast("Không sao chép được."); }
  };
  return el("section", { class: "sec phone" }, el("h2", {}, "Chia sẻ cho người thân"),
    el("p", {}, "Người nhận đọc và nghe được mọi thứ. Mỗi người lưu bài và podcast riêng trên máy mình, không thấy bạn lưu gì."),
    el("p", { class: "en" }, "Đừng gửi link trên thanh địa chỉ, đó là link của riêng bạn."),
    el("button", { class: "btn", onclick: send }, "Gửi link cho người thân"));
}
/* Thanh lọc thể loại. Chỉ hiện thể loại đang có bài. */
const KINDS = [["phim", "Phim ảnh"], ["chup-anh", "Nhiếp ảnh"], ["triet-hoc", "Triết học"], ["tam-ly", "Nghiên cứu"], ["nghe-thuat", "Nghệ thuật"]];
let kindNow = "";
function sorted(arts) {
  const shelf = el("div", { class: "shelf" });
  const kinds = KINDS.filter(([k]) => arts.some((a) => a.category === k));
  if (!kinds.some(([k]) => k === kindNow)) kindNow = "";
  const buttons = [["", "Tất cả"], ...kinds].map(([k, name]) => el("button", { onclick: () => { kindNow = k; show(); } }, name));
  const show = () => {
    buttons.forEach((b, i) => b.setAttribute("aria-pressed", String(([""].concat(kinds.map(([k]) => k)))[i] === kindNow)));
    shelf.replaceChildren(...arts.filter((a) => !kindNow || a.category === kindNow).map(card));
  };
  show();
  return [kinds.length > 1 && el("nav", { class: "kinds", "aria-label": "Thể loại" }, buttons), shelf];
}
/* ---------- thư viện: trang riêng, bài chưa lưu; trên Mac kèm chỗ dán link và bài gợi ý để thêm bài ---------- */
async function library(v) {
  const lib = await api("/api/library");
  if (v !== visit) return;
  document.title = "Thư viện";
  const rest = lib.items.filter((a) => !a.saved);
  app.replaceChildren(...[
    el("section", { class: "sec kept-page" }, el("h1", {}, "Thư viện"),
      rest.length ? sorted(rest) : el("p", {}, WEB ? "Chưa có bài nào." : "Chưa có bài nào. Dán một link bên dưới hoặc chọn bài gợi ý.")),
    !WEB && maker(lib.key, lib.note),
    !WEB && suggestions(v)].filter(Boolean));
}
/* ---------- đã lưu: trang riêng, chỉ những gì đã lưu, không gợi ý gì thêm ---------- */
async function saved(v) {
  const [lib, pods] = await Promise.all([api("/api/library"), api("/api/podcast")]);
  if (v !== visit) return;
  document.title = "Đã lưu";
  const arts = lib.items.filter((a) => a.saved);
  const eps = kept().map((id) => pods.items.find((p) => p.id === id && p.audio)).filter(Boolean);
  const shots = sets();
  app.replaceChildren(el("section", { class: "sec kept-page" }, el("h1", {}, "Đã lưu"),
    !arts.length && !eps.length && !shots.length && el("p", {}, "Chưa lưu gì."),
    eps.length > 0 && el("h2", {}, "Podcast"),
    eps.length > 0 && el("ul", { class: "kept-pods" }, eps.map((p) => el("li", {}, el("a", { href: "#/podcast/" + p.id },
      p.art && el("img", { class: "thumb", alt: "", src: `/media/${p.id}/anh/${p.art.films[0].pics[0]}` }), el("strong", {}, p.title), el("span", {}, podState(p)))))),
    shots.length > 0 && el("h2", {}, "Bộ ảnh Portrait"),
    shots.length > 0 && el("ul", { class: "kept-sets" }, shots.map((x) => el("li", {},
      el("a", { href: "#/bai/" + x.aid }, el("span", { class: "mosaic" }, x.pics.map((f) => el("img", { alt: "", loading: "lazy", src: `/media/${x.aid}/${f}` }))),
        el("strong", {}, x.title)),
      el("a", { class: "src", href: x.url, target: "_blank", rel: "noopener noreferrer" }, "Xem bộ ảnh gốc trên CNU")))),
    arts.length > 0 && el("h2", {}, "Bài viết"),
    arts.length > 0 && sorted(arts)));
}
/* Bộ ảnh Portrait lưu riêng từng bộ, trên máy này */
const sets = () => onList("s").map(([, v]) => v[2]).filter(Boolean);
function setSaver(a, i) {
  const head = a.blocks[i - 1] || {}, link = a.blocks[i];
  const pics = [];
  for (const b of a.blocks.slice(i + 1)) { if (b.type === "h") break; if (b.file) pics.push(b.file); }
  const btn = el("button", { class: "save set-save", onclick: () => {
    const on = !sets().some((x) => x.url === link.url);
    mark("s", link.url, on, { aid: a.id, url: link.url, title: head.text || "", pics: pics.slice(0, 3) });
    paint();
    toast(on ? "Đã lưu bộ ảnh." : "Đã bỏ lưu bộ ảnh.");
  } });
  const paint = () => {
    const on = sets().some((x) => x.url === link.url);
    btn.textContent = on ? "Đã lưu bộ này" : "Lưu bộ này";
    btn.setAttribute("aria-pressed", String(on));
  };
  paint();
  return btn;
}
/* ---------- đọc trên điện thoại ---------- */
function phone(v) {
  const box = el("section", { class: "sec phone" });
  const out = (href, t) => el("a", { class: "link", href, target: "_blank", rel: "noopener noreferrer" }, t);
  let last = "";
  const load = async () => {
    const p = await api("/api/phone");
    if (v !== visit) return;
    if (!p.link || p.busy) setTimeout(() => v === visit && load().catch(() => {}), 5000);
    if (JSON.stringify(p) === last) return;
    last = JSON.stringify(p);
    const copy = el("button", { class: "btn", onclick: async () => {
      try { await navigator.clipboard.writeText(p.link); toast("Đã sao chép link."); } catch { toast("Không sao chép được. Hãy quét mã."); }
    } }, "Sao chép link");
    const name = encodeURIComponent(p.repo);
    box.replaceChildren(el("h2", {}, "Đọc trên iPhone"),
      p.error ? el("div", { class: "state" }, p.error) : "",
      p.link ? el("div", { class: "pair" },
        p.qr ? el("img", { src: p.qr, alt: "Mã QR mở Khung Hình trên iPhone", width: 220, height: 220 }) : "",
        el("div", {}, el("p", {}, "Mở Camera trên iPhone, quét mã này để mở bằng Safari. Bấm nút Chia sẻ, chọn Thêm vào MH chính. Chỉ cần làm một lần."),
          el("p", {}, "Từ đó bấm biểu tượng là đọc được, Mac tắt cũng được. Có bài mới thì trang tự cập nhật."),
          el("p", { class: "en" }, "Link này là của riêng bạn, đừng gửi cho người khác."), copy,
          p.guest && el("p", {}, "Gửi người thân link dưới đây. Họ đọc và nghe được mọi thứ, mỗi người lưu bài và podcast riêng trên máy mình, không thấy bạn lưu gì."),
          p.guest && el("button", { class: "btn", onclick: async () => {
            try { await navigator.clipboard.writeText(p.guest); toast("Đã sao chép link cho người thân."); } catch { toast("Không sao chép được."); }
          } }, "Sao chép link cho người thân")))
      : p.token ? (p.error ? "" : el("div", { class: "state" }, "Đang đưa bài lên mạng. Lần đầu mất vài phút, mã QR sẽ hiện ở đây."))
      : el("ol", { class: "steps" },
        el("li", {}, out(`https://github.com/new?name=${name}&visibility=public`, "Tạo kho trên GitHub"), ", kéo xuống bấm Create repository. Chưa có tài khoản thì GitHub sẽ mời đăng ký."),
        el("li", {}, out("https://github.com/settings/personal-access-tokens/new?name=Khung+Hinh&expires_in=365&contents=write&pages=write&administration=write", "Tạo mã cho app"), `. Ở Repository access, chọn Only select repositories rồi chọn ${p.repo}. Bấm Generate token và sao chép mã.`),
        el("li", {}, "Mở file cau-hinh.txt, dán mã vào sau GITHUB_TOKEN= rồi lưu. Mã QR sẽ tự hiện ở đây sau vài phút.")));
  };
  load().catch(() => box.remove());
  return box;
}
/* ---------- bản tin mỗi ngày ---------- */
function edition(data, hasKey, v) {
  const box = el("section", { class: "day" });
  const fill = (d) => {
    const day = d.day, waiting = day && day.status !== "done";
    const run = el("button", { class: "btn", onclick: async () => {
      const r = await busy(run, "Đang bắt đầu…", () => api("/api/day", "POST", {}));
      if (r) { fill(r); watch(); }
    } }, day ? "Làm tiếp bản tin" : "Làm bản tin ngay");
    const label = day && new Date(day.date + "T12:00").toLocaleDateString("vi-VN", { weekday: "long", day: "numeric", month: "long" });
    box.replaceChildren(
      el("header", {}, el("p", { class: "date" }, label || "Bản tin mỗi sáng"),
        d.dates.length > 1 && el("div", { class: "tabs" }, d.dates.map((x) => el("button", { "aria-selected": x === day.date, onclick: async () => {
          try { fill(await api("/api/day/" + x)); } catch (e) { toast(e.message); }
        } }, x.slice(8) + "/" + x.slice(5, 7))))),
      el("h2", {}, (day && day.title) || (day ? "Bản tin đang được làm" : `Mỗi ngày lúc ${d.hour} giờ, app chọn và dịch bài mới cho bạn`)),
      day && day.summary.length ? el("div", { class: "brief" }, day.summary.map((t) => el("p", {}, t)),
        day.practice && el("div", { class: "try" }, el("h3", {}, "Thử ngay hôm nay"), el("p", {}, day.practice))) : "",
      !day || waiting ? el("div", { class: "state" },
        el("span", {}, !day ? (WEB ? "Chưa có bản tin nào." : hasKey ? "Chưa có bản tin nào. Bạn có thể làm ngay, mất khoảng vài phút." : "Dán key Gemini vào file cau-hinh.txt để bắt đầu.")
          : day.status === "working" ? `Đã xong ${day.articles.filter((a) => a.status === "done").length} trên ${day.articles.length || "…"} bài. Bạn cứ đọc trước bài đã xong.` : day.error || "Bản tin đang dở, app sẽ tự làm tiếp."),
        hasKey && (!day || day.status !== "working") && run) : "",
      day && day.articles.length ? el("div", { class: "five" }, day.articles.map((a, i) => {
        const c = card(a);
        c.querySelector("h3").before(el("span", { class: "cat" }, CATS[a.category]));
        return c;
      })) : "");
  };
  const watch = () => {
    clearTimeout(timer);
    timer = setTimeout(async () => {
      try {
        const d = await api("/api/day");
        if (v !== visit) return;
        fill(d);
        if (d.day && d.day.status === "working") watch();
      } catch (e) { if (v === visit) toast(e.message); }
    }, 5000);
  };
  fill(data);
  if (data.day && data.day.status === "working") watch();
  return box;
}
function card(a) {
  const title = quotes(a.title_vi || a.title);
  const state = { working: "Đang dịch", paused: "Dịch dở, mở để tiếp tục", error: "Chưa dịch xong, mở để tiếp tục" }[a.status];
  return el("a", { class: "card", href: "#/bai/" + a.id },
    a.cover ? pic(a, a.cover) : el("div", { class: "none", "aria-hidden": "true" }, title),
    el("h3", {}, title), el("p", {}, state || quotes(a.dek) || a.site));
}
function maker(hasKey, note) {
  const box = el("div");
  const open = async (btn, label, body) => {
    const a = await busy(btn, label, () => api("/api/article", "POST", body()));
    if (a) location.hash = "#/bai/" + a.id;
  };
  const forms = {
    "Dán link": () => {
      const url = el("input", { type: "text", inputmode: "url", autocapitalize: "off", autocorrect: "off", placeholder: "https://", required: "" });
      const b = el("button", { class: "btn" }, "Dịch bài");
      return el("form", { onsubmit: (e) => { e.preventDefault(); open(b, "Đang lấy bài…", () => ({ url: url.value })); } },
        el("label", {}, "Link bài viết", url), b);
    },
    "Dán chữ": () => {
      const title = el("input", { type: "text" }), text = el("textarea", { required: "" });
      const b = el("button", { class: "btn" }, "Dịch bài");
      return el("form", { onsubmit: (e) => { e.preventDefault(); open(b, "Đang tạo bài…", () => ({ title: title.value, text: text.value })); } },
        el("label", {}, "Tên bài (không bắt buộc)", title), el("label", {}, "Nội dung", text), b);
    },
    "Phân tích khung hình": () => {
      const file = el("input", { type: "file", accept: "image/*", required: "" }), title = el("input", { type: "text", placeholder: "Ví dụ: cảnh mưa trong Blade Runner" });
      const b = el("button", { class: "btn" }, "Phân tích ảnh");
      return el("form", { onsubmit: async (e) => {
        e.preventDefault();
        let image;
        try { image = await shrink(file.files[0]); } catch { return toast("Không mở được ảnh này. Thử file JPG hoặc PNG."); }
        open(b, "Đang gửi ảnh…", () => ({ title: title.value, image }));
      } }, el("label", {}, "Ảnh chụp cảnh phim", file), el("label", {}, "Tên cảnh hoặc tên phim (không bắt buộc)", title), b);
    },
  };
  const slot = el("div");
  const tabs = el("div", { class: "tabs", role: "tablist" }, Object.keys(forms).map((name) =>
    el("button", { role: "tab", onclick: () => pick(name) }, name)));
  const pick = (name) => {
    [...tabs.children].forEach((t) => t.setAttribute("aria-selected", t.textContent === name));
    slot.replaceChildren(forms[name]());
  };
  pick("Dán link");
  box.append(tabs, slot);
  if (!hasKey) box.append(el("p", { class: "notice" }, "Chưa có key Gemini nên app chưa dịch được. Mở file cau-hinh.txt trong thư mục app, dán key vào sau GEMINI_API_KEY= rồi tải lại trang này."));
  if (note) box.append(el("p", { class: "notice" }, note));
  return el("section", { class: "maker" },
    el("p", {}, "Dán một bài tiếng nước ngoài về quay phim, chụp ảnh hay tâm lý. App dịch cả bài và mổ xẻ từng cảnh quay: góc máy, lens, khẩu độ, ánh sáng."), box);
}
async function shrink(file) {
  const img = new Image();
  img.src = URL.createObjectURL(file);
  await img.decode();
  const k = Math.min(1, 1800 / Math.max(img.naturalWidth, img.naturalHeight));
  const c = el("canvas", { width: Math.round(img.naturalWidth * k), height: Math.round(img.naturalHeight * k) });
  c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
  URL.revokeObjectURL(img.src);
  return c.toDataURL("image/jpeg", 0.9);
}
function suggestions(v) {
  const list = el("ul", { class: "finds" }), tabs = el("div", { class: "tabs" }), names = el("div", { class: "names" });
  const sec = el("section", { class: "sec" }, el("h2", {}, "Bài gợi ý để dịch"), tabs, names, list);
  list.append(el("li", {}, "Đang tìm bài mới…"));
  api("/api/feeds").then((items) => {
    if (v !== visit) return;
    if (!items.length) return list.replaceChildren(el("li", {}, "Chưa lấy được bài gợi ý. Kiểm tra mạng rồi tải lại trang."));
    const films = {};
    items.filter((i) => i.director).forEach((i) => (films[i.director] = films[i.director] || []).push(i));
    const show = (cat, who = Object.keys(films)[0]) => {
      [...tabs.children].forEach((t) => t.setAttribute("aria-selected", t.dataset.cat === cat));
      names.replaceChildren(...(cat === "dao-dien" ? Object.keys(films) : []).map((n) => el("button", { "aria-pressed": n === who, onclick: () => show(cat, n) }, n)));
      list.replaceChildren(...(cat === "dao-dien" ? films[who] : items.filter((i) => i.category === cat && !i.director)).map((i) => {
        const b = el("button", { onclick: async () => {
          const a = await busy(b, "Đang lấy bài…", () => api("/api/article", "POST", { url: i.url }));
          if (a) location.hash = "#/bai/" + a.id;
        } }, i.title);
        return el("li", {}, b, el("span", {}, i.source));
      }));
    };
    const first = Object.keys(films).length ? { "dao-dien": "Đạo diễn" } : {};
    tabs.append(...Object.entries({ ...first, ...CATS }).map(([k, n]) => el("button", { "data-cat": k, onclick: () => show(k) }, n)));
    show(first["dao-dien"] ? "dao-dien" : "phim");
  }).catch((e) => list.replaceChildren(el("li", {}, e.message)));
  return sec;
}

/* ---------- bài đọc ---------- */
async function article(id, v) {
  const a = await api("/api/article/" + id);
  if (v !== visit) return;
  draw(a);
  if (a.status === "working") poll(a, v);
}
function poll(a, v) {
  clearTimeout(timer);
  timer = setTimeout(async () => {
    try {
      const b = await api("/api/article/" + a.id);
      if (v !== visit) return;
      if (mark(b) !== mark(a)) redraw(b);
      if (b.status === "working") poll(b, v);
    } catch (e) { if (v === visit) toast(e.message); }
  }, 2500);
}
const mark = (a) => [a.status, a.title_vi, a.dek, a.cover, a.shots.length, a.blocks.filter((b) => b.vi).length, a.blocks.filter((b) => b.file).length].join();
function redraw(a) {
  const y = scrollY;
  draw(a);
  scrollTo({ top: y, behavior: "instant" });
}
function draw(a) {
  const title = quotes(a.title_vi || a.title);
  document.title = title;
  const shotAt = new Map(a.shots.filter((s) => s.image >= 0).map((s) => [s.image, s]));
  const loose = a.shots.filter((s) => s.image < 0);
  const pics = a.blocks.filter((b) => b.type === "img" && b.file && !b.drawn && !b.video);
  const body = el("article", { class: "body" });
  let n = 0;
  a.blocks.forEach((b, i) => {
    const text = b.vi || b.text, en = b.vi ? "" : " en";
    if (b.type === "img") {
      if (!b.file) return;
      body.append(figure(a, b, i, n++, shotAt.has(i)));
      if (shotAt.has(i)) body.append(shotPanel(shotAt.get(i)));
    } else if (b.type === "h") body.append(el("h2", {}, text));
    else if (b.type === "link") body.append(el("p", { class: "src" }, el("a", { href: b.url, target: "_blank", rel: "noopener noreferrer" }, text),
      a.kind === "gallery" && setSaver(a, i)));
    else if (b.type === "quote") body.append(el("blockquote", { class: text.length > 170 ? "lng" : "" }, text));
    else if (b.type === "li") body.append(el("div", { class: "li" + en }, text));
    else body.append(...paragraphs(text).map((t) => el("p", { class: (t.sub ? "sub" : "") + en }, t.text)));
  });
  app.replaceChildren(
    el("section", { class: "hero" + (title.length > 45 ? " long" : "") },
      el("h1", {}, title),
      el("div", { class: "meta" },
        a.url ? el("a", { href: a.url, target: "_blank", rel: "noopener noreferrer" }, "Bài gốc ở " + a.site) : a.site && el("span", {}, a.site),
        CATS[a.category] && el("span", {}, CATS[a.category]),
        a.shots.length > 0 && el("a", { href: "#", onclick: (e) => { e.preventDefault(); $(".shot").scrollIntoView(); } }, `${a.shots.length} cảnh được phân tích`),
        a.status === "done" && saver(a), a.audio && listen(a)),
      a.cover && a.kind !== "frame" && el("div", { class: "cover" }, pic(a, a.cover))),
    state(a), a.dek ? dek(a, a.kind === "gallery" ? [] : pics) : "", body,
    loose.length ? el("section", { class: "sec" }, el("h2", {}, "Cảnh quay trong bài"), loose.map(shotPanel)) : "",
    a.glossary.length ? el("section", { class: "sec" }, el("h2", {}, "Thuật ngữ"), el("dl", { class: "gloss" },
      a.glossary.map((g) => el("div", {}, el("dt", {}, g.vi), el("dd", {}, g.term), el("dd", {}, g.explain))))) : "",
    ending(a));
}
/* Đoạn quá dài được ngắt ở cuối câu, mỗi đoạn khoảng 3 đến 4 câu, không ngắt giữa ngoặc kép hay ngoặc đơn. */
function paragraphs(text) {
  const out = [];
  text.split(/\n+/).map((t) => t.trim()).filter(Boolean).forEach((line, i, lines) => {
    if (i < lines.length - 1 && line.length < 80 && !/[.!?…:;,。！？]["”»)]*$/.test(line)) return out.push({ text: line, sub: true });
    const parts = [];
    let from = 0;
    for (const m of line.matchAll(/(?:[.!?…]["”’»)\]]*(?:\s?\[\d+\])*\s+(?=["“‘«(\[]?[\p{Lu}\d])|[。！？][」』”）]*)/gu)) {
      const end = m.index + m[0].length, now = line.slice(from, end), size = (s) => (line.slice(0, end).split(s).length - 1);
      if (now.length < (/[\u3400-\u9fff]{5}/.test(now) ? 130 : 330)) continue;
      if (/(^|[\s.(])\p{Lu}[\p{Ll}]?\.\s*$/u.test(now)) continue;
      if (size('"') % 2 || size("“") > size("”") || size("(") > size(")")) continue;
      parts.push(now.trim());
      from = end;
    }
    const rest = line.slice(from).trim();
    if (rest.length < 120 && parts.length) parts[parts.length - 1] += " " + rest;
    else if (rest) parts.push(rest);
    parts.forEach((t) => out.push({ text: t.trim() }));
  });
  return out;
}
function state(a) {
  if (a.status === "done") return "";
  if (a.status === "working") {
    const all = a.blocks.filter((b) => b.text), done = all.filter((b) => b.vi).length;
    return el("div", { class: "state", role: "status" }, all.length === done ? "Đang phân tích bài và cảnh quay…" : !done ? "Đang đọc bài và chuẩn bị ảnh…" : `Đang dịch, xong ${done} trên ${all.length} đoạn. Bạn cứ đọc trước phần đã có.`);
  }
  const b = el("button", { class: "btn", onclick: async () => {
    const r = await busy(b, "Đang tiếp tục…", () => api(`/api/article/${a.id}/continue`, "POST", {}));
    if (r) { redraw(r); poll(r, visit); }
  } }, "Dịch tiếp");
  return el("div", { class: "state" }, el("span", {}, a.error || "Bài này đang dịch dở."), b);
}
function dek(a, pics) {
  const words = quotes(a.dek).split(/\s+/), at = [0.3, 0.68].map((k) => Math.floor(words.length * k));
  const out = [];
  words.forEach((w, i) => {
    out.push(w + " ");
    const k = at.indexOf(i), p = pics[(k + 1) % pics.length];
    if (k >= 0 && p) out.push(pic(a, p.file, "chip"), " ");
  });
  return el("p", { class: "dek" }, out);
}
function figure(a, b, i, n, done) {
  if (b.video) return film(a, b);
  const text = b.vi || b.text;
  const shape = a.kind === "frame" ? "a" : "bca"[n % 3];
  const ask = !WEB && !done && !b.found && !b.drawn && el("button", { class: "ask", onclick: async () => {
    const r = await busy(ask, "Đang phân tích cảnh…", () => api(`/api/article/${a.id}/frame`, "POST", { index: i }));
    if (r) redraw(r);
  } }, "Phân tích cảnh này");
  return el("figure", { class: "fig " + shape },
    el("button", { class: "pic", "aria-label": "Xem ảnh lớn", onclick: () => view(media(a, b.file), text) }, el("img", { src: media(a, b.file), alt: text, loading: "lazy" })),
    text && el("figcaption", {}, text, b.drawn && el("span", { class: "credit" }, "Tranh do app tự vẽ, không có trong bài gốc"), b.found && el("span", { class: "credit" }, "Ảnh minh họa app tìm thêm: ", el("a", { href: b.page, target: "_blank", rel: "noopener noreferrer" }, b.credit))), ask);
}
function view(src, text) {
  const d = $("#viewer");
  d.replaceChildren(el("img", { src, alt: text }), el("div", {}, el("span", {}, text), el("button", { onclick: () => d.close() }, "Đóng")));
  d.onclick = (e) => e.target === d && d.close();
  d.showModal();
}
function shotPanel(s) {
  const known = Object.entries(SPECS).filter(([k]) => s.specs[k] && s.specs[k].basis !== "khong-ro" && s.specs[k].value);
  const unknown = Object.entries(SPECS).filter(([k]) => !known.some(([x]) => x === k)).map(([, n]) => n);
  return el("section", { class: "shot" },
    el("header", {}, el("h3", {}, s.name), el("p", {}, s.summary)),
    s.lights.length ? lightPlan(s) : "",
    el("dl", { class: "specs" },
      known.map(([k, n]) => el("div", {}, el("dt", {}, n), el("dd", {}, s.specs[k].value, el("span", { class: "basis " + s.specs[k].basis }, BASIS[s.specs[k].basis])))),
      unknown.length ? el("div", {}, el("dt", {}, "Không xác định được"), el("dd", { class: "no" }, unknown.join(", "))) : ""),
    el("div", { class: "notes" },
      s.composition && el("div", {}, el("h4", {}, "Bố cục"), el("p", {}, s.composition)),
      s.effect && el("div", {}, el("h4", {}, "Vì sao hiệu quả"), el("p", {}, s.effect)),
      s.recreate.length > 0 && el("div", {}, el("h4", {}, "Quay lại cảnh này"), el("ol", {}, s.recreate.map((r) => el("li", {}, r))))));
}
/* Dàn các đèn quanh chủ thể: giữ gần đúng góc thật, nhưng cách máy quay (0 độ) và cách nhau đủ xa để không đè lên nhau. */
function spread(lights) {
  const CAM = 36, GAP = 38, norm = (a) => ((((a + 180) % 360) + 360) % 360) - 180;
  const at = lights.map((l) => norm(l.angle));
  let lean = at.reduce((n, a) => n + Math.sin((a * Math.PI) / 180), 0);
  at.forEach((a, i) => {
    if (Math.abs(a) >= CAM) return;
    const side = Math.abs(a) > 3 ? Math.sign(a) : lean > 0 ? -1 : 1; // đèn đặt ngay máy quay thì dạt sang phía đang trống
    if (Math.abs(a) <= 3) lean += side;
    at[i] = side * (CAM + i * 0.01);
  });
  for (let n = 0; n < 300; n++) {
    at.forEach((a, i) => at.forEach((b, j) => {
      if (j <= i) return;
      const d = norm(at[j] - at[i]), push = (GAP - Math.abs(d)) / 2;
      if (push <= 0) return;
      at[i] = norm(at[i] - (d < 0 ? -1 : 1) * push);
      at[j] = norm(at[j] + (d < 0 ? -1 : 1) * push);
    }));
    at.forEach((a, i) => { if (Math.abs(a) < CAM) at[i] = (a < 0 ? -1 : 1) * CAM; });
  }
  return at;
}
/* Sơ đồ nhìn từ trên xuống: máy quay ở dưới, chủ thể ở giữa. */
function lightPlan(s) {
  const cx = 200, cy = 170, R = 122;
  const g = svg("svg", { viewBox: "0 0 400 360", role: "img", "aria-label": "Sơ đồ ánh sáng nhìn từ trên xuống" });
  g.append(svg("path", { d: `M${cx} 322L${cx - 92} 40M${cx} 322L${cx + 92} 40`, stroke: "#fbf5e6", "stroke-opacity": .45, "stroke-dasharray": "5 6", fill: "none" }));
  const at = spread(s.lights).map((a) => [cx + R * 1.2 * Math.sin((a * Math.PI) / 180), cy + R * Math.cos((a * Math.PI) / 180)]);
  // Ô đã có hình hoặc chữ: [trái, trên, phải, dưới]
  const taken = [[cx - 20, cy - 20, cx + 88, cy + 20], [cx - 20, 302, cx + 96, 350], ...at.map(([x, y]) => [x - 14, y - 14, x + 14, y + 14])];
  const hit = (b) => taken.reduce((n, t) => n + Math.max(0, Math.min(b[2], t[2]) - Math.max(b[0], t[0])) * Math.max(0, Math.min(b[3], t[3]) - Math.max(b[1], t[1])), 0);
  s.lights.forEach((l, i) => {
    const [x, y] = at[i], dx = cx - x, dy = cy - y, d = Math.hypot(dx, dy), px = (-dy / d) * 30, py = (dx / d) * 30;
    const strong = l.role === "key", name = ROLES[l.role], w = name.length * 7.6;
    g.append(svg("path", { d: `M${x} ${y}L${cx + px} ${cy + py}L${cx - px} ${cy - py}Z`, fill: "#fbf5e6", "fill-opacity": strong ? .5 : .2 }),
      svg("circle", { cx: x, cy: y, r: strong ? 13 : 9, fill: "#fbf5e6" }));
    const side = x < cx ? -1 : 1, keep = (v) => Math.max(w / 2 + 4, Math.min(396 - w / 2, v));
    const spots = [[x, y + (y > cy ? 31 : -20)], [x, y + (y > cy ? -20 : 31)], [x + side * (w / 2 + 19), y + 5], [x - side * (w / 2 + 19), y + 5], [x + side * 30, y + 31], [x + side * 30, y - 20]]
      .map(([a, b]) => [keep(a), b]).map(([a, b]) => ({ a, b, box: [a - w / 2, b - 12, a + w / 2, b + 4] }));
    const best = spots.reduce((m, p) => (hit(p.box) < hit(m.box) - 0.5 ? p : m));
    taken.push(best.box);
    g.append(svg("text", { x: best.a, y: best.b, fill: "#fbf5e6", "text-anchor": "middle", "font-weight": 700 }, name));
  });
  g.append(svg("circle", { cx, cy, r: 19, fill: "#101f58" }),
    svg("text", { x: cx + 26, y: cy + 5, fill: "#fbf5e6", "font-weight": 700 }, "Chủ thể"),
    svg("path", { d: `M${cx - 17} 318h34v22h-34zM${cx - 8} 318l-5 -13h26l-5 13z`, fill: "#101f58" }),
    svg("text", { x: cx + 26, y: 335, fill: "#fbf5e6", "font-weight": 700 }, "Máy quay"));
  return el("div", { class: "plan" }, g,
    el("ul", {}, s.lights.map((l) => el("li", {}, el("b", {}, ROLES[l.role] + ": "), [l.height && "đặt " + l.height.toLowerCase(), Math.cos((l.angle * Math.PI) / 180) > 0.96 && "sát máy quay", l.quality && "sáng " + l.quality.toLowerCase()].filter(Boolean).join(", ") + ". " + l.note)),
      el("li", {}, s.lights_basis === "bai" ? "Sơ đồ theo mô tả trong bài." : "Sơ đồ ước đoán từ hướng bóng trong hình.")));
}
/* Video chỉ tải khi bấm, nên trước đó YouTube không biết bạn đang đọc gì và trang vẫn nhẹ. */
function film(a, b) {
  const text = quotes(b.vi || b.text);
  const play = el("button", { class: "pic film", "aria-label": "Xem video: " + text, onclick: () => {
    if (!navigator.onLine) return toast("Cần có mạng để xem video.");
    play.replaceWith(el("iframe", { class: "film", title: text, src: `https://www.youtube-nocookie.com/embed/${b.video}?autoplay=1&playsinline=1&rel=0`,
      allow: "autoplay; encrypted-media; fullscreen; picture-in-picture", allowfullscreen: "", referrerpolicy: "strict-origin-when-cross-origin" }));
  } }, el("img", { src: media(a, b.file), alt: "", loading: "lazy" }), el("span", {}, "Xem video"));
  return el("figure", { class: "fig" }, play,
    el("figcaption", {}, text, el("span", { class: "credit" }, "Video thêm vào, không có trong bài gốc. Từ kênh ",
      el("a", { href: "https://www.youtube.com/watch?v=" + b.video, target: "_blank", rel: "noopener noreferrer" }, b.channel + " trên YouTube"))));
}
/* ---------- nghe bài ----------
   Một máy phát duy nhất nằm ở cuối màn hình, chuyển trang vẫn nghe tiếp. */
const minutes = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
const SILENT = "data:audio/wav;base64,UklGRiYAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YQIAAAAAAA==";
const SPEEDS = [1, 1.25, 1.5, 0.85];
const player = (() => {
  const sound = new Audio();
  let now = null, url = "", bar, speed = 1, ticket = 0, off = 0, kept = 0, watch = null;
  let saved = "tocDo";  // bài báo và podcast nhớ tốc độ riêng
  const tempo = (pod) => {
    saved = pod ? "tocDoPod" : "tocDo";
    try { speed = SPEEDS.includes(+localStorage[saved]) ? +localStorage[saved] : 1; } catch {}
  };
  tempo(false);
  const paint = () => {
    document.querySelectorAll("[data-listen]").forEach((b) => {
      const mine = now && b.dataset.listen === now.id;
      b.textContent = mine && url && !sound.paused ? "Tạm dừng" : mine && url ? "Nghe tiếp" : b.dataset.label;
    });
    if (watch) watch();
    if (!bar) return;
    bar.play.textContent = sound.paused ? "Phát" : "Dừng";
    const all = now.audio.secs, at = url ? sound.currentTime : 0;
    if (!bar.held) bar.range.value = at;
    bar.range.max = all;
    bar.range.setAttribute("aria-valuetext", minutes(at));
    bar.time.textContent = `${minutes(bar.held ? +bar.range.value : at)} / ${minutes(all)}`;
  };
  const toggle = () => (sound.paused ? sound.play().catch(() => toast("Chưa phát được. Bấm Phát lần nữa.")) : sound.pause());
  const seek = (t) => { if (url) sound.currentTime = Math.max(0, Math.min(t, (sound.duration || now.audio.secs) - 0.3)); paint(); };
  // Podcast nhớ chỗ đang nghe trên từng máy. Tập đang làm dở thì phần mới được nối vào sau, mốc cũ vẫn đúng.
  const keep = () => {
    if (!now || !now.pod || !url || sound.src !== url || !sound.currentTime) return;
    kept = Date.now();
    try { localStorage["nghe." + now.id] = Math.floor(sound.currentTime); } catch {}
  };
  // Hẹn giờ so với đồng hồ thật. Khóa màn hình thì trình duyệt có thể bỏ nhịp setInterval, nên kiểm tra cả mỗi lần tiếng nhích lên.
  const nap = () => {
    if (!off || Date.now() < off) return;
    off = 0;
    sound.pause();
    keep();
    paint();
  };
  setInterval(() => { if (off) { nap(); paint(); } }, 1000);
  sound.addEventListener("timeupdate", () => { nap(); if (Date.now() - kept > 5000) keep(); });
  sound.addEventListener("pause", keep);
  addEventListener("pagehide", keep);
  const close = () => {
    keep();
    off = 0;
    ticket++;
    sound.pause();
    sound.removeAttribute("src");
    if (url) URL.revokeObjectURL(url);
    url = "";
    if (bar) bar.box.remove();
    bar = null;
    now = null;
    paint();
  };
  const pace = () => String(speed).replace(".", ",") + "x";
  const faster = () => {
    speed = SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length];
    sound.defaultPlaybackRate = sound.playbackRate = speed;
    try { localStorage[saved] = speed; } catch {}
  };
  const build = () => {
    const play = el("button", { class: "go", onclick: toggle }, "Phát"), time = el("span", { class: "time" });
    const range = el("input", { type: "range", min: 0, max: now.audio.secs, step: 1, value: 0, "aria-label": "Vị trí đang nghe" });
    const rate = el("button", { "aria-label": "Tốc độ đọc", onclick: () => { faster(); rate.textContent = pace(); } }, pace());
    const box = el("section", { class: "player", "aria-label": "Nghe bài" },
      el("a", { class: "name", href: (now.pod ? "#/podcast/" : "#/bai/") + now.id }, quotes(now.title_vi || now.title)), range, time, play,
      el("button", { "aria-label": "Lùi 15 giây", onclick: () => seek(sound.currentTime - 15) }, "−15"), rate,
      el("button", { "aria-label": "Tắt máy nghe", onclick: close }, "Tắt"));
    bar = { box, play, range, time, held: false };
    range.addEventListener("input", () => { bar.held = true; paint(); });
    range.addEventListener("change", () => { bar.held = false; seek(+range.value); });
    document.body.append(box);
  };
  for (const e of ["play", "pause", "timeupdate", "ended"]) sound.addEventListener(e, () => now && paint());
  const session = (a) => {
    if (!("mediaSession" in navigator)) return;
    navigator.mediaSession.metadata = new MediaMetadata({ title: quotes(a.title_vi || a.title), artist: "Khung Hình" });
    for (const [k, f] of [["play", () => sound.paused && toggle()], ["pause", () => sound.pause()], ["seekbackward", () => seek(sound.currentTime - 15)], ["seekforward", () => seek(sound.currentTime + 15)], ["seekto", (d) => seek(d.seekTime)]])
      try { navigator.mediaSession.setActionHandler(k, f); } catch {}
  };
  return {
    paint, toggle, seek, pace, faster,
    // Ảnh phim đang nhắc tới hiện cả trên màn hình khóa
    cover(id, src, title) {
      if (!now || now.id !== id || !("mediaSession" in navigator) || !navigator.mediaSession.metadata) return;
      try { navigator.mediaSession.metadata = new MediaMetadata({ title: quotes(now.title_vi || now.title), artist: title, album: "Khung Hình", artwork: [{ src, sizes: "1280x720", type: "image/jpeg" }] }); } catch {}
    },
    follow(fn) { watch = fn; if (fn && !now) tempo(true); },
    sleep(min) { off = min ? Date.now() + min * 60000 : 0; paint(); },
    state: (id) => (now && now.id === id ? { loading: !url, playing: !!url && !sound.paused, at: url ? sound.currentTime : resume(now), left: off ? Math.max(0, (off - Date.now()) / 1000) : 0 } : null),
    async open(a) {
      if (now && now.id === a.id && url) return toggle();
      close();
      now = a;
      tempo(a.pod);
      const mine = ++ticket;
      build();
      bar.time.textContent = "Đang tải…";
      // iPhone chỉ cho phát tiếng ngay trong cú bấm, mà file thì phải tải đã. Phát một tiếng lặng trước để giữ quyền phát.
      sound.src = SILENT;
      sound.play().catch(() => {});
      try {
        const data = WEB ? await WEB.sound(a) : await fetch(media(a, a.audio.file)).then((r) => { if (!r.ok) throw new Error("Chưa tải được tiếng của bài này."); return r.arrayBuffer(); });
        if (mine !== ticket) return;
        url = URL.createObjectURL(new Blob([data], { type: "audio/mp4" }));
        sound.src = url;
        sound.defaultPlaybackRate = sound.playbackRate = speed;
        if (a.pod) {
          const t = resume(a);
          if (t) sound.addEventListener("loadedmetadata", () => { sound.currentTime = t; }, { once: true });
        }
        session(a);
        await sound.play().catch(() => {});  // máy chặn tự phát thì người nghe bấm Phát
      } catch (e) {
        if (mine === ticket) { close(); toast(e.message); }
        return;
      }
      paint();
    },
  };
})();
/* ---------- podcast trước khi ngủ ---------- */
// Chỗ nghe dở. Nghe hết tập đã xong thì lần sau bắt đầu lại, hết phần mới làm tới đâu thì lùi nửa phút để nối mạch.
function resume(p) {
  let t = 0;
  try { t = +localStorage["nghe." + p.id] || 0; } catch {}
  return t < p.audio.secs - 5 ? t : p.done ? 0 : Math.max(0, p.audio.secs - 30);
}
const podState = (p) => {
  if (!p.audio) return "Chưa làm";
  const t = resume(p), len = `${Math.round(p.audio.secs / 60)} phút`;
  return [p.done ? len : `Mới có ${len} đầu`, t > 5 && `nghe dở ở ${minutes(t)}`].filter(Boolean).join(", ");
};
// Ảnh cảnh phim sau màn hình nghe. Đang nhắc phim nào thì hiện phim đó, không thì lần lượt qua các phim của khách.
function reel(p) {
  const art = p.art, box = el("div", { class: "reel", "aria-hidden": "true" }), caption = el("p", { class: "reel-name" });
  if (!art || !art.films.length) return { box, caption, show() {} };
  let shown = "", front = null;
  const pick = (t) => {
    const said = art.marks.filter((m) => m[0] <= t).pop();
    const f = said && t - said[0] < 360 ? said[1] : Math.floor(t / 90) % art.films.length;
    const film = art.films[f];
    return { film, pic: film.pics[Math.floor(t / 25) % film.pics.length] };
  };
  return { box, caption, show(t) {
    const { film, pic } = pick(t), key = film.title + pic;
    if (key === shown) return;
    shown = key;
    const img = el("img", { alt: "", src: `/media/${p.id}/anh/${pic}` });
    // Giải mã ảnh xong mới cho hiện, ảnh mới phủ kín lên ảnh cũ rồi mới bỏ ảnh cũ, nên không bị giật
    img.addEventListener("load", async () => {
      await img.decode().catch(() => {});
      if (shown !== key) return img.remove();
      void getComputedStyle(img).opacity;  // chốt độ mờ 0 trước, không thì trình duyệt bỏ qua hiệu ứng và ảnh hiện cái rụp
      img.classList.add("on");
      const old = front;
      front = img;
      setTimeout(() => old && old.remove(), 3000);
      caption.textContent = `${film.title}, ${film.year}`;
      player.cover(p.id, img.currentSrc || img.src, `${film.title}, ${film.year}`);
    }, { once: true });
    box.append(img);
  } };
}
// Nền trang danh sách: ảnh phim của mọi tập, làm mờ, cứ 20 giây đổi một ảnh. Rời trang thì tự dừng.
function backdrop(items) {
  const pics = items.filter((p) => p.audio && p.art).flatMap((p) => p.art.films.flatMap((f) => f.pics.map((x) => `/media/${p.id}/anh/${x}`)));
  const box = el("div", { class: "reel soft", "aria-hidden": "true" });
  if (!pics.length) return box;
  for (let i = pics.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [pics[i], pics[j]] = [pics[j], pics[i]]; }
  let n = 0, front = null;
  const next = () => {
    if (n && !box.isConnected) return clearInterval(clock);
    const img = el("img", { alt: "", src: pics[n++ % pics.length] });
    img.addEventListener("load", async () => {
      await img.decode().catch(() => {});
      void getComputedStyle(img).opacity;
      img.classList.add("on");
      const old = front;
      front = img;
      setTimeout(() => old && old.remove(), 3000);
    }, { once: true });
    box.append(img);
  };
  const clock = setInterval(next, 20000);
  next();
  return box;
}
// Tập muốn nghe lại, nhớ riêng trên từng máy
const kept = () => onList("p").map(([id]) => id);
const keepPod = (id, on) => mark("p", id, on);
async function podcasts(v) {
  const { items } = await api("/api/podcast");
  if (v !== visit) return;
  document.title = "Podcast";
  const row = (p) => el("li", {}, el(p.audio ? "a" : "div", p.audio ? { href: "#/podcast/" + p.id } : { class: "off" },
    p.audio && p.art && el("img", { class: "thumb", alt: "", src: `/media/${p.id}/anh/${p.art.films[0].pics[0]}` }),
    el("strong", {}, p.title), el("span", {}, p.role), el("span", {}, podState(p))));
  const mine = kept().map((id) => items.find((p) => p.id === id && p.audio)).filter(Boolean);
  app.replaceChildren(backdrop(items), el("section", { class: "pods" }, el("h1", {}, "Podcast"),
    el("p", {}, "Team Deakins, bản tiếng Việt để nghe trước khi ngủ."),
    mine.length > 0 && el("h2", {}, "Đã lưu để nghe lại"), mine.length > 0 && el("ul", {}, mine.map(row)),
    mine.length > 0 && el("h2", {}, "Tất cả các tập"), el("ul", {}, items.map(row)),
    el("p", { class: "tmdb" }, "Ảnh phim lấy từ TMDB. Khung Hình dùng TMDB API nhưng không được TMDB xác nhận hay chứng nhận.")));
}
async function podcast(id, v) {
  const p = (await api("/api/podcast")).items.find((x) => x.id === id);
  if (v !== visit) return;
  if (!p || !p.audio) throw new Error("Tập này chưa có tiếng.");
  p.pod = true;
  document.title = p.title;
  const st = () => player.state(id), start = () => player.open(p);
  const play = el("button", { class: "go", onclick: () => (st() && !st().loading ? player.toggle() : start()) }, "Phát");
  const time = el("span", {}), left = el("span", {}), note = el("p", { class: "left", role: "status" });
  const range = el("input", { type: "range", min: 0, max: p.audio.secs, step: 1, "aria-label": "Vị trí đang nghe" });
  const jump = (t) => { try { if (!st()) localStorage["nghe." + id] = Math.max(0, Math.min(t, p.audio.secs - 6)); } catch {} st() ? player.seek(t) : paint(); };
  let held = false;
  const at = () => (st() ? st().at : resume(p));
  const rate = el("button", { "aria-label": "Tốc độ đọc", onclick: () => { player.faster(); paint(); } });
  const PRESET = [30, 45, 60];
  const nap = (m) => {  // bấm lại đúng mức đang hẹn thì hủy
    chosen = chosen === m && st() && st().left ? 0 : m;
    if (!st() && chosen) { const n = chosen; start(); chosen = n; }  // đặt giờ khi chưa phát thì phát luôn
    player.sleep(chosen);
  };
  const naps = PRESET.map((m) => el("button", { "aria-pressed": "false", onclick: () => nap(m) }, `${m} phút`));
  // Tự nhập số phút
  const mins = el("input", { type: "number", inputmode: "numeric", min: 1, max: 600, placeholder: "Số phút", "aria-label": "Số phút muốn hẹn tắt" });
  const form = el("form", { class: "own", hidden: "", onsubmit: (e) => {
    e.preventDefault();
    const m = Math.round(+mins.value);
    if (!(m >= 1 && m <= 600)) return toast("Nhập từ 1 đến 600 phút.");
    form.hidden = true;
    chosen = 0;
    nap(m);
  } }, mins, el("button", { type: "submit" }, "Hẹn"));
  const own = el("button", { "aria-pressed": "false", onclick: () => {
    if (st() && st().left && !PRESET.includes(chosen)) return nap(chosen);  // đang hẹn kiểu tự nhập thì bấm để hủy
    form.hidden = !form.hidden;
    if (!form.hidden) mins.focus();
  } }, "Tùy chỉnh");
  let chosen = 0;
  const film = reel(p);
  const keepBtn = el("button", { class: "save keep", onclick: () => { keepPod(id, !kept().includes(id)); mark(); } });
  const mark = () => { const on = kept().includes(id); keepBtn.textContent = on ? "Đã lưu để nghe lại" : "Lưu để nghe lại"; keepBtn.setAttribute("aria-pressed", String(on)); };
  mark();
  const paint = () => {
    const s = st(), t = held ? +range.value : at();
    film.show(t);
    play.textContent = s && s.loading ? "Đang tải…" : s && s.playing ? "Dừng" : t > 5 ? "Nghe tiếp" : "Phát";
    if (!held) range.value = t;
    range.setAttribute("aria-valuetext", minutes(t));
    time.textContent = minutes(t);
    left.textContent = minutes(p.audio.secs);
    rate.textContent = player.pace();
    const on = s && s.left;
    if (on && !chosen) chosen = PRESET.find((m) => s.left <= m * 60) || Math.ceil(s.left / 60);
    naps.forEach((b, i) => b.setAttribute("aria-pressed", String(!!on && chosen === PRESET[i])));
    const mine = !!on && !PRESET.includes(chosen);
    own.setAttribute("aria-pressed", String(mine));
    own.textContent = mine ? `${chosen} phút` : "Tùy chỉnh";
    const said = on ? `Tự tắt sau ${Math.ceil(s.left / 60)} phút` : "Chưa hẹn giờ tắt";
    if (note.textContent !== said) note.textContent = said;
  };
  range.addEventListener("input", () => { held = true; paint(); });
  range.addEventListener("change", () => { held = false; jump(+range.value); });
  app.replaceChildren(film.box, el("section", { class: "night-play" }, el("a", { href: "#/podcast" }, "Tất cả các tập"),
    el("div", {}, el("h1", {}, p.title), el("p", {}, `${p.role}. ${p.show}` + (p.done ? "" : `. Mới có ${Math.round(p.audio.secs / 60)} phút đầu`)), keepBtn),
    el("div", {}, range, el("div", { class: "ends" }, time, left)),
    el("div", { class: "keys" }, el("button", { "aria-label": "Lùi 15 giây", onclick: () => jump(at() - 15) }, "−15"), play,
      el("button", { "aria-label": "Tới 15 giây", onclick: () => jump(at() + 15) }, "+15")),
    el("div", { class: "nap" }, el("h2", {}, "Hẹn giờ tắt"), el("div", {}, naps, own), form, note),
    el("p", { class: "pace" }, "Tốc độ đọc ", rate), film.caption));
  player.follow(paint);
  paint();
}
function listen(a) {
  const label = `Nghe bài, ${Math.max(1, Math.round(a.audio.secs / 60))} phút`;
  const b = el("button", { class: "save", "data-listen": a.id, "data-label": label, onclick: () => player.open(a) }, label);
  setTimeout(player.paint, 0);
  return b;
}
function saver(a) {
  const paint = () => document.querySelectorAll(".save:not([data-listen])").forEach((b) => { b.textContent = a.saved ? "Đã lưu" : "Lưu bài"; b.setAttribute("aria-pressed", !!a.saved); });
  const b = el("button", { class: "save", "aria-pressed": String(!!a.saved), onclick: async () => {
    const on = !a.saved;
    const ok = await busy(b, on ? "Đang lưu…" : "Đang bỏ…", async () => { await (WEB ? WEB.save(a, on) : api(`/api/article/${a.id}/save`, "POST", { on })); if (WEB) mark("a", a.id, on); return true; });
    if (ok) a.saved = on;
    paint();
  } }, a.saved ? "Đã lưu" : "Lưu bài");
  return b;
}
function ending(a) {
  const del = el("button", { onclick: async () => {
    if (!confirm("Xóa bài này khỏi thư viện? Không khôi phục lại được.")) return;
    if (await busy(del, "Đang xóa…", () => api("/api/article/" + a.id, "DELETE"))) location.hash = "#/";
  } }, "Xóa bài");
  return el("footer", { class: "end" }, a.takeaway && el("p", {}, a.takeaway),
    a.apply && el("p", { class: "note" }, el("strong", {}, "Thử làm: "), a.apply),
    a.caution && el("p", { class: "note" }, el("strong", {}, "Tin được đến đâu: "), a.caution),
    el("div", {}, a.status === "done" && saver(a), a.url && el("a", { href: a.url, target: "_blank", rel: "noopener noreferrer" }, "Đọc bài gốc"), el("a", { href: "#/thu-vien" }, "Về thư viện"), !WEB && del));
}

/* ---------- điều hướng ---------- */
async function route() {
  const v = ++visit;
  clearTimeout(timer);
  const m = location.hash.match(/^#\/bai\/([0-9a-f]{12})(?:\?.*)?$/), keep = /^#\/luu(?:\?.*)?$/.test(location.hash), shelf = /^#\/thu-vien(?:\?.*)?$/.test(location.hash), p = location.hash.match(/^#\/podcast(?:\/(p-[0-9a-f]{12}))?(?:\?.*)?$/);
  player.follow(null);
  document.body.classList.toggle("night", !!p);
  document.body.classList.toggle("playing", !!(p && p[1]));
  $("meta[name=theme-color]").content = p ? "#0b1023" : "#fbf5e6";
  try {
    await (p ? (p[1] ? podcast(p[1], v) : podcasts(v)) : m ? article(m[1], v) : keep ? saved(v) : shelf ? library(v) : home(v));
    if (v !== visit) return;
    scrollTo({ top: 0, behavior: "instant" });
  } catch (e) {
    app.replaceChildren(el("section", { class: "sec" }, el("h2", {}, "Không mở được trang"), el("p", {}, e.message), el("a", { class: "link", href: "#/" }, "Về trang chủ")));
  }
}
addEventListener("hashchange", route);
route();
/* Thanh tab: kéo bài xuống thì ẩn cho rộng chỗ đọc, kéo lên một chút là hiện lại để chuyển trang nhanh */
(() => {
  let last = scrollY;
  addEventListener("scroll", () => {
    const bar = document.querySelector(".bar"), y = scrollY;
    if (!bar) return;
    bar.classList.toggle("float", y > 60);
    if (y < 60) { bar.classList.remove("hide"); last = y; return; }
    if (Math.abs(y - last) < 8) return;
    bar.classList.toggle("hide", y > last);
    last = y;
  }, { passive: true });
})();
/* Trên Mac, tab mở lâu vẫn chạy bản cũ. Quay lại tab hoặc chuyển trang thì xem app có bản mới chưa, có thì tải lại. */
if (!WEB) (() => {
  let ver = 0, seen = 0;
  const check = async () => {
    if (Date.now() - seen < 20000) return;
    seen = Date.now();
    try {
      const v = (await (await fetch("/api/ver", { cache: "no-store" })).json()).ver;
      if (ver && v !== ver && !document.querySelector(".player")) location.reload();  // đang nghe thì để yên
      ver = v;
    } catch {}
  };
  check();
  addEventListener("hashchange", check);
  addEventListener("focus", check);
  document.addEventListener("visibilitychange", () => document.visibilityState === "visible" && check());
})();
/* Mục Đã lưu dùng chung giữa Mac và iPhone: a bài viết, p podcast, s bộ ảnh. Mỗi mục [lúc đổi, 1 lưu / 0 bỏ, thông tin thêm].
   Trên Mac gửi qua app, trên iPhone ghi thẳng lên GitHub. Hai bên khác nhau thì lấy lần đổi sau cùng. */
const LUU = (() => {
  let st = null;
  try { st = JSON.parse(localStorage.dongBo || "null"); } catch {}
  if (!st) {  // chuyển từ cách lưu cũ, chỉ riêng máy này
    st = { a: {}, p: {}, s: {} };
    const now = Date.now();
    try { JSON.parse(localStorage.podLuu || "[]").forEach((id) => { st.p[id] = [now, 1]; }); } catch {}
    try { JSON.parse(localStorage.boLuu || "[]").forEach((x, i) => { st.s[x.url] = [now - i, 1, x]; }); } catch {}
  }
  return st;
})();
function onList(kind) { return Object.entries(LUU[kind] || {}).filter(([, v]) => v[1]).sort((x, y) => y[1][0] - x[1][0]); }
function keepLuu() { try { localStorage.dongBo = JSON.stringify(LUU); } catch {} }
let luuTimer, luuBusy;
function mark(kind, key, on, extra) {
  LUU[kind][key] = [Date.now(), on ? 1 : 0, ...(extra ? [extra] : [])];
  keepLuu();
  clearTimeout(luuTimer);
  luuTimer = setTimeout(syncLuu, 800);
}
function syncLuu() {
  return (luuBusy ||= (async () => {
    const got = WEB ? await WEB.sync(LUU) : await api("/api/luu", "POST", LUU);
    if (!got) return;
    const before = JSON.stringify(LUU);
    for (const k of ["a", "p", "s"]) LUU[k] = got[k] || {};
    keepLuu();
    if (WEB) await WEB.follow(LUU.a);  // bài vừa lưu bên Mac thì tải về để đọc khi mất mạng
    if (JSON.stringify(LUU) !== before && location.hash.startsWith("#/luu")) route();
  })().catch(() => {}).finally(() => { luuBusy = null; }));
}
setTimeout(syncLuu, 1500);
document.addEventListener("visibilitychange", () => document.visibilityState === "visible" && syncLuu());
