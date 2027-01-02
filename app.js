const $ = (s) => document.querySelector(s);
const app = $("#app");
// tắt mọi hiệu ứng khi máy bật "Giảm chuyển động"
const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const NS = "http://www.w3.org/2000/svg";
const CATS = { phim: "Quay phim", "chup-anh": "Nhiếp ảnh", "nghe-thuat": "Nghệ thuật", "tam-ly": "Tâm lý", "triet-hoc": "Triết học", "hau-truong": "Hậu trường" };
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
/* Nút tròn Phát/Dừng: chỉ hiện biểu tượng, chữ để trong aria-label cho trình đọc màn hình */
function goIcon(btn, state) {  // state: play, pause, load, resume
  if (btn.dataset.s === state) return btn;
  btn.dataset.s = state;
  const icon = svg("svg", { viewBox: "0 0 24 24", width: 26, height: 26, "aria-hidden": "true" },
    state === "pause" ? svg("path", { d: "M7 5h3.6v14H7zM13.4 5H17v14h-3.6z", fill: "currentColor" })
      : svg("path", { d: "M8.5 5.6v12.8a.9.9 0 0 0 1.4.8l10-6.4a.9.9 0 0 0 0-1.6l-10-6.4a.9.9 0 0 0-1.4.8z", fill: "currentColor" }));
  const was = btn.firstChild;
  btn.replaceChildren(icon);
  if (was && !calm()) icon.animate([{ scale: ".45", opacity: 0, rotate: "-30deg" }, { scale: "1", opacity: 1, rotate: "0deg" }],
    { duration: 240, easing: "cubic-bezier(.2,.9,.3,1.25)" });  // phát ↔ dừng: icon mới bật ra thay cho icon cũ
  btn.classList.toggle("loading", state === "load");
  btn.setAttribute("aria-label", { play: "Phát", pause: "Dừng", load: "Đang tải", resume: "Nghe tiếp" }[state]);
  return btn;
}
function svg(tag, props = {}, ...kids) {
  const n = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(props)) n.setAttribute(k, v);
  n.append(...kids.flat().filter((k) => k != null && k !== false));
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
  // ngày đã chọn nằm trên địa chỉ trang, nên đọc bài xong quay lại vẫn đúng ngày đó
  const want = (location.hash.match(/[?&]ngay=(\d{4}-\d\d-\d\d)/) || [])[1];
  const [lib, today] = await Promise.all([api("/api/library"), want ? api("/api/day/" + want).catch(() => api("/api/day")) : api("/api/day")]);
  if (v !== visit) return;
  document.title = "Khung Hình";
  app.replaceChildren(...[
    el("section", { class: "mast" },
      // biệt danh chủ trang nằm ngay dưới chữ "Hình"
      el("h1", {}, "Khung ", el("span", { class: "word" }, "Hình", el("span", { class: "nick" }, "ShoxiesZ")))),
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
  const own = WEB.ownLink();
  const mine = !WEB.isGuest() && el("div", { class: "sync" }, el("h3", {}, "Mở trên máy khác của bạn"),
    own ? [el("p", {}, "Gửi link này sang iPhone hoặc Mac của bạn, ví dụ bằng AirDrop. Mục Đã lưu sẽ đồng bộ giữa các máy mở bằng link này."),
      el("button", { class: "btn", onclick: async () => {
        if (navigator.share) return navigator.share({ title: "Khung Hình", url: own }).catch(() => {});
        try { await navigator.clipboard.writeText(own); toast("Đã sao chép link của bạn."); } catch { toast("Không sao chép được."); }
      } }, "Gửi link của bạn sang máy khác")]
      : el("p", {}, "Máy này đang mở bằng link cũ nên chưa đồng bộ mục Đã lưu. Mở bằng link mới lấy từ app Khung Hình trên Mac."));
  return el("section", { class: "sec phone" }, el("h2", {}, "Chia sẻ cho người thân"),
    el("p", {}, "Người nhận đọc và nghe được mọi thứ. Mỗi người lưu bài và podcast riêng trên máy mình, không thấy bạn lưu gì."),
    el("p", { class: "en" }, "Đừng gửi link trên thanh địa chỉ, đó là link của riêng bạn."),
    el("button", { class: "btn", onclick: send }, "Gửi link cho người thân"), mine || "");
}
/* Thanh lọc thể loại. Chỉ hiện thể loại đang có bài. */
const KINDS = [["hau-truong", "Hậu trường"], ["phim", "Phim ảnh"], ["chup-anh", "Nhiếp ảnh"], ["triet-hoc", "Triết học"], ["tam-ly", "Nghiên cứu"], ["nghe-thuat", "Nghệ thuật"], ["portrait", "Portrait"]];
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
  /* Portrait là một mục lọc như Phim ảnh, Triết học: bài cùng tên nên ghi thêm ngày cho dễ phân biệt */
  const day = (a) => new Date(a.created * 1000).toLocaleDateString("vi-VN", { day: "numeric", month: "numeric" });
  const arts = lib.items.filter((a) => a.kind === "gallery" ? a.status === "done" : !a.saved)
    .map((a) => a.kind === "gallery" ? { ...a, category: "portrait", title_vi: "Portrait ngày " + day(a) } : a);
  app.replaceChildren(...[
    el("section", { class: "sec kept-page" }, el("h1", {}, "Thư viện"),
      arts.length ? sorted(arts) : el("p", {}, WEB ? "Chưa có bài nào." : "Chưa có bài nào. Dán một link bên dưới hoặc chọn bài gợi ý.")),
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
/* Chia bài Portrait thành từng bộ: mỗi bộ bắt đầu bằng một tiêu đề, kèm link gốc và các ảnh theo sau */
function galleryGroups(a) {
  const out = [];
  a.blocks.forEach((b, i) => {
    if (b.type === "h") out.push({ title: b.vi || b.text, link: -1, imgs: [], files: [] });
    else if (out.length && b.type === "link" && out[out.length - 1].link < 0) out[out.length - 1].link = i;
    else if (out.length && b.type === "img" && b.file && !b.video) { out[out.length - 1].imgs.push(i); out[out.length - 1].files.push(b.file); }
  });
  return out.filter((g) => g.files.length);
}
/* Bộ ảnh Portrait lưu riêng từng bộ, trên máy này */
const sets = () => onList("s").map(([, v]) => v[2]).filter(Boolean);
function setSaver(a, i) {
  const head = a.blocks[i - 1] || {}, link = a.blocks[i];
  const pics = [];
  for (const b of a.blocks.slice(i + 1)) { if (b.type === "h") break; if (b.file) pics.push(b.file); }
  const btn = el("button", { class: "save set-save", onclick: () => {
    const on = !sets().some((x) => x.url === link.url);
    markLuu("s", link.url, on, { aid: a.id, url: link.url, title: head.text || "", pics: pics.slice(0, 3) });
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
    const sync = p.link && el("div", { class: "sync" }, el("h3", {}, "Đồng bộ mục Đã lưu với iPhone"),
      p.sync ? el("p", {}, "Đang bật. Bài, podcast và bộ ảnh lưu ở máy nào thì máy kia cũng có. iPhone nào mở bằng link cũ thì quét lại mã QR ở trên một lần.")
        : [el("ol", { class: "steps" },
            el("li", {}, "Bấm nút dưới đây để mở trang tạo mã trên GitHub."),
            el("li", {}, `Ở Repository access chọn Only select repositories, chọn ${p.repo}. Kéo xuống bấm Generate token, rồi sao chép mã.`),
            el("li", {}, "Mở file cau-hinh.txt, dán mã vào sau GITHUB_TOKEN_LUU= rồi lưu."),
            el("li", {}, "Đợi vài phút, quét lại mã QR ở trên bằng iPhone.")),
          el("a", { class: "btn", href: "https://github.com/settings/personal-access-tokens/new?name=Khung+Hinh+dong+bo&expires_in=365&contents=write", target: "_blank", rel: "noopener noreferrer" }, "Tạo mã đồng bộ trên GitHub")]);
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
          } }, "Sao chép link cho người thân"))) : "",
      sync || "",
      p.link ? "" 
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
// ghi ngày đang xem lên địa chỉ trang, giữ nguyên các phần khác (bản web có mã khóa ở đó)
function pick(date) {
  const rest = (location.hash.split("?")[1] || "").split("&").filter((x) => x && !x.startsWith("ngay="));
  if (date) rest.push("ngay=" + date);
  history.replaceState(history.state, "", "#/" + (rest.length ? "?" + rest.join("&") : ""));
}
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
          try { fill(await api("/api/day/" + x)); pick(x === d.dates[0] ? "" : x); } catch (e) { toast(e.message); }
        } }, x.slice(8) + "/" + x.slice(5, 7))))),
      el("h2", {}, (day && day.title) || (day ? "Bản tin đang được làm" : `Mỗi ngày lúc ${d.hour} giờ, app chọn và dịch bài mới cho bạn`)),
      day && day.summary.length ? el("div", { class: "brief" }, day.summary.map((t) => el("p", {}, t)),
        day.practice && el("p", { class: "try" }, el("strong", {}, "Thử hôm nay: "), day.practice)) : "",
      !day || waiting ? el("div", { class: "state" },
        el("span", {}, !day ? (WEB ? "Chưa có bản tin nào." : hasKey ? "Chưa có bản tin nào. Bạn có thể làm ngay, mất khoảng vài phút." : "Dán key Gemini vào file cau-hinh.txt để bắt đầu.")
          : day.status === "working" ? `Đã xong ${day.articles.filter((a) => a.status === "done").length} trên ${day.articles.length || "…"} bài. Bạn cứ đọc trước bài đã xong.` : day.error || "Bản tin đang dở, app sẽ tự làm tiếp."),
        hasKey && (!day || day.status !== "working") && run) : "",
      day && day.articles.length ? el("div", { class: "five" }, day.articles.map((a, i) => {
        const c = card(a);
        c.querySelector("h3").before(el("span", { class: "cat" }, CATS[a.category]));
        return c;
      })) : "",
      day && day.video ? tube(day.video) : "");
    aura();  // bấm sang ngày khác thì màu nền theo bài đầu của ngày đó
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
    tabs.append(...Object.entries({ ...first, ...CATS }).filter(([k]) => k !== "hau-truong").map(([k, n]) => el("button", { "data-cat": k, onclick: () => show(k) }, n)));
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
/* Thuật ngữ, từ hay trong bài: gạch chân lần đầu mỗi thuật ngữ xuất hiện, bấm vào hiện nghĩa và cách dùng */
function marker(glossary) {
  const list = [];
  for (const g of glossary || []) {
    const names = (g.said && g.said.length ? g.said : [g.vi.replace(/\s*\(.*?\)/g, ""), g.term]).filter((x) => x && x.trim().length >= 2);
    for (const x of names) list.push({ g, low: x.trim().toLowerCase() });
  }
  list.sort((x, y) => y.low.length - x.low.length);
  const used = new Set(), word = (c) => !!c && /[\p{L}\p{N}]/u.test(c);
  return (text) => {
    const low = text.toLowerCase(), hits = [];
    for (const it of list) {
      if (used.has(it.g)) continue;
      let at = low.indexOf(it.low);
      while (at >= 0 && (word(low[at - 1]) || word(low[at + it.low.length]))) at = low.indexOf(it.low, at + 1);
      if (at < 0 || hits.some((h) => at < h.end && at + it.low.length > h.at)) continue;
      hits.push({ at, end: at + it.low.length, g: it.g });
      used.add(it.g);
    }
    if (!hits.length) return [text];
    hits.sort((x, y) => x.at - y.at);
    const out = [];
    let i = 0;
    for (const h of hits) {
      out.push(text.slice(i, h.at), el("button", { class: "term", type: "button", "aria-haspopup": "dialog", onclick: (e) => termTip(h.g, e.currentTarget) }, text.slice(h.at, h.end)));
      i = h.end;
    }
    out.push(text.slice(i));
    return out;
  };
}
let tipNow = null;
function termTip(g, anchor) {
  const was = tipNow && tipNow.anchor;
  if (tipNow) tipNow.close();
  if (was === anchor) return;  // bấm lại đúng chữ đó thì đóng
  const same = (x, y) => x.trim().toLowerCase() === y.trim().toLowerCase();
  const box = el("div", { class: "tip", role: "dialog", "aria-label": g.vi },
    el("strong", {}, g.vi), g.term && !same(g.term, g.vi) && el("span", { class: "en" }, g.term),
    el("p", {}, g.explain), g.use && el("p", { class: "use" }, el("b", {}, "Cách dùng: "), g.use));
  document.body.append(box);
  const place = () => {
    const r = anchor.getBoundingClientRect(), w = box.offsetWidth, h = box.offsetHeight;
    const left = Math.max(12, Math.min(r.left + r.width / 2 - w / 2, innerWidth - w - 12));
    const below = r.bottom + 10 + h < innerHeight || r.top < h + 20;
    box.style.left = left + "px";
    box.style.top = (below ? r.bottom + 10 : r.top - h - 10) + "px";
  };
  place();
  if (!calm()) {  // ô bật ra từ đúng chữ vừa chạm
    const r = anchor.getBoundingClientRect(), b = box.getBoundingClientRect(), up = b.top < r.top;
    box.style.transformOrigin = `${r.left + r.width / 2 - b.left}px ${up ? "100%" : "0"}`;
    box.animate([{ opacity: 0, transform: `translateY(${up ? 6 : -6}px) scale(.9)` }, { opacity: 1, transform: "none" }],
      { duration: 200, easing: "cubic-bezier(.2,.8,.2,1)" });
  }
  const watch = new ResizeObserver(place);  // ảnh phía trên tải xong làm trang dịch đi thì ô vẫn bám theo chữ
  watch.observe(document.body);
  anchor.classList.add("on");
  const away = (e) => { if (!box.contains(e.target) && e.target !== anchor) close(); };
  const key = (e) => e.key === "Escape" && close();
  const close = () => {
    if (calm()) box.remove();
    else { box.style.pointerEvents = "none"; box.animate([{ opacity: 1 }, { opacity: 0, transform: "scale(.96)" }], { duration: 120, easing: "ease-in" }).finished.then(() => box.remove(), () => box.remove()); }
    anchor.classList.remove("on");
    removeEventListener("pointerdown", away, true);
    removeEventListener("keydown", key);
    removeEventListener("hashchange", close);
    removeEventListener("resize", place);
    removeEventListener("scroll", place);
    watch.disconnect();
    if (tipNow && tipNow.box === box) tipNow = null;
  };
  addEventListener("pointerdown", away, true);
  addEventListener("keydown", key);
  addEventListener("hashchange", close);
  addEventListener("resize", place);
  addEventListener("scroll", place, { passive: true });
  tipNow = { box, anchor, close };
}
function draw(a) {
  const title = quotes(a.title_vi || a.title);
  document.title = title;
  const shotAt = new Map(a.shots.filter((s) => s.image >= 0).map((s) => [s.image, s]));
  const loose = a.shots.filter((s) => s.image < 0);
  const pics = a.blocks.filter((b) => b.type === "img" && b.file && !b.drawn && !b.video);
  const body = el("article", { class: "body" });
  let n = 0;
  const termify = a.kind === "article" ? marker(a.glossary) : (t) => [t];  // mọi bài viết: gạch chân từ hay, bấm xem nghĩa
  // Bài Portrait: mở ra là lưới ô vuông, mỗi ô một bộ ảnh; bấm ô thì chỉ hiện riêng bộ đó
  const groups = a.kind === "gallery" ? galleryGroups(a) : [];
  const bo = groups.length ? +((location.hash.match(/[?&]bo=(\d+)/) || [])[1] ?? -1) : -1;
  const one = groups[bo];
  if (groups.length && !one) body.append(el("div", { class: "sets" }, groups.map((g, k) =>
    el("a", { class: "set", href: `#/bai/${a.id}?bo=${k}`, style: `--i:${k}` },
      pic(a, g.files[0], "sq"), el("strong", {}, g.title), el("span", {}, `${g.files.length} ảnh`)))));
  if (one) {
    body.classList.add("solo");  // xem riêng một bộ: hiện lên nhẹ nhàng
    body.append(...[el("a", { class: "back", href: `#/bai/${a.id}` }, "Tất cả các bộ"),
      el("h2", {}, one.title),
      one.link >= 0 && el("p", { class: "src" }, el("a", { href: a.blocks[one.link].url, target: "_blank", rel: "noopener noreferrer" }, a.blocks[one.link].vi || a.blocks[one.link].text), setSaver(a, one.link)),
      ...one.imgs.map((i) => figure(a, a.blocks[i], i, n++, false))].filter(Boolean));
  }
  if (!groups.length) a.blocks.forEach((b, i) => {
    const text = b.vi || b.text, en = b.vi ? "" : " en";
    if (b.type === "img") {
      if (!b.file) return;
      body.append(figure(a, b, i, n++, shotAt.has(i)));
      if (shotAt.has(i)) body.append(shotPanel(shotAt.get(i)));
    } else if (b.type === "h") body.append(el("h2", {}, text));
    else if (b.type === "link") body.append(el("p", { class: "src" }, el("a", { href: b.url, target: "_blank", rel: "noopener noreferrer" }, text),
      a.kind === "gallery" && setSaver(a, i)));
    else if (b.type === "quote") body.append(el("blockquote", { class: text.length > 170 ? "lng" : "" }, text));
    else if (b.type === "li") body.append(el("div", { class: "li" + en }, b.vi ? termify(text) : text));
    else body.append(...paragraphs(text).map((t) => el("p", { class: (t.sub ? "sub" : "") + en }, b.vi && !t.sub ? termify(t.text) : t.text)));
  });
  app.replaceChildren(
    el("section", { class: "hero" + (title.length > 45 ? " long" : "") },
      el("h1", {}, title),
      el("div", { class: "meta" },
        a.url ? el("a", { href: a.url, target: "_blank", rel: "noopener noreferrer" }, "Bài gốc ở " + a.site) : a.site && el("span", {}, a.site),
        CATS[a.category] && el("span", {}, CATS[a.category]),
        a.shots.length > 0 && el("a", { href: "#", onclick: (e) => { e.preventDefault(); $(".shot").scrollIntoView(); } }, `${a.shots.length} cảnh được phân tích`),
        a.status === "done" && saver(a), a.audio && listen(a)),
      a.cover && a.kind !== "frame" && !groups.length && el("div", { class: "cover" }, pic(a, a.cover))),  // Portrait: không ảnh bìa, vào là thấy lưới các bộ
    state(a), a.dek && !groups.length ? dek(a, pics) : "", body,
    loose.length ? el("section", { class: "sec" }, el("h2", {}, "Cảnh quay trong bài"), loose.map(shotPanel)) : "",
    a.glossary.length ? el("section", { class: "sec" }, el("h2", {}, "Thuật ngữ"), el("dl", { class: "gloss" },
      a.glossary.map((g) => el("div", {}, el("dt", {}, g.vi), el("dd", {}, g.term), el("dd", {}, g.explain), g.use && el("dd", { class: "use" }, el("b", {}, "Cách dùng: "), g.use))))) : "",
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
    el("button", { class: "pic", "aria-label": "Xem ảnh lớn", onclick: (e) => view(e.currentTarget.querySelector("img")) }, el("img", { src: media(a, b.file), alt: text, loading: "lazy" })),
    text && el("figcaption", {}, text, b.drawn && el("span", { class: "credit" }, "Tranh do app tự vẽ, không có trong bài gốc"), b.found && el("span", { class: "credit" }, "Ảnh minh họa app tìm thêm: ", el("a", { href: b.page, target: "_blank", rel: "noopener noreferrer" }, b.credit))), ask);
}
/* Xem ảnh lớn: ảnh nổi lên trên trang (trang phía sau mờ đi), mở đúng ảnh vừa bấm.
   iPhone: chụm hai ngón hoặc chạm hai lần để phóng to, đang phóng to thì kéo một ngón để xem quanh ảnh;
   ở cỡ thường thì vuốt trái/phải sang ảnh khác, vuốt xuống hoặc chạm ra ngoài ảnh để đóng.
   Mac: bấm đúp để phóng to, kéo chuột để xem quanh, phím mũi tên sang ảnh khác, bấm ra ngoài hoặc Esc để đóng.
   So ảnh bằng chính phần tử được bấm, không so bằng địa chỉ: trên bản web ảnh đã đổi sang địa chỉ giải mã tạm. */
function view(picked) {
  const d = $("#viewer");
  const list = [...document.querySelectorAll("#app .fig .pic img")];
  const path = (n) => (n.dataset.from ? "/media/" + n.dataset.from : n.getAttribute("src"));
  let at = Math.max(0, list.indexOf(picked));
  const many = list.length > 1;
  const frame = el("div", { class: "frame" }), count = el("span", { class: "count" });
  let z = { s: 1, x: 0, y: 0 };
  const pic = () => frame.firstChild;
  const paint = (ease) => {
    const p = pic();
    p.style.transition = ease ? "transform .22s ease" : "none";
    p.style.transform = z.s === 1 && !z.x && !z.y ? "" : `translate(${z.x}px,${z.y}px) scale(${z.s})`;
    frame.classList.toggle("zoomed", z.s > 1);
  };
  const fit = () => {  // không cho kéo ảnh trôi ra khỏi màn hình
    const r = pic().getBoundingClientRect(), w = r.width / z.s, h = r.height / z.s;
    const mx = Math.max(0, (w * z.s - innerWidth) / 2 + 20), my = Math.max(0, (h * z.s - innerHeight) / 2 + 20);
    z.x = Math.min(mx, Math.max(-mx, z.x)); z.y = Math.min(my, Math.max(-my, z.y));
    if (z.s <= 1.02) z = { s: 1, x: 0, y: 0 };
  };
  const zoomAt = (cx, cy, s) => {  // phóng tới mức s, giữ nguyên điểm đang chạm dưới ngón tay
    const r = pic().getBoundingClientRect(), ox = cx - (r.left + r.width / 2), oy = cy - (r.top + r.height / 2);
    const k = s / z.s;
    z.x = z.x - ox * (k - 1); z.y = z.y - oy * (k - 1); z.s = s;
    fit(); paint(true);
  };
  const toggle = (cx, cy) => (z.s > 1 ? ((z = { s: 1, x: 0, y: 0 }), paint(true)) : zoomAt(cx, cy, 2.5));
  const show = (k, dir = 0) => {
    at = (k + list.length) % list.length;
    const n = list[at], ready = n.src && !n.classList.contains("wait");
    const img = ready ? el("img", { alt: n.alt }) : el("img", { src: path(n), alt: n.alt });  // chưa tải xong thì tải như ảnh trong bài
    if (ready) img.src = n.currentSrc || n.src;
    img.className = dir ? (dir > 0 ? "from-right" : "from-left") : "pop";
    img.draggable = false;
    frame.replaceChildren(img);
    z = { s: 1, x: 0, y: 0 };
    frame.classList.remove("zoomed");
    count.textContent = many ? `${at + 1} / ${list.length}` : "";
    for (const j of [at - 1, at + 1]) { const m = list[(j + list.length) % list.length]; if (m && !m.src) el("img", { src: path(m) }); }
  };
  d.replaceChildren(
    el("div", { class: "stage" }, frame,
      many && el("button", { class: "prev", "aria-label": "Ảnh trước", onclick: () => show(at - 1, -1) }, "‹"),
      many && el("button", { class: "next", "aria-label": "Ảnh sau", onclick: () => show(at + 1, 1) }, "›")),
    count);
  show(at);

  // Chạm trên iPhone
  let t = null, lastTap = 0;
  const gap = (a, b) => Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
  frame.ontouchstart = (e) => {
    e.preventDefault();
    const [a, b] = e.touches;
    if (b) t = { pinch: gap(a, b), s0: z.s, mx: (a.clientX + b.clientX) / 2, my: (a.clientY + b.clientY) / 2 };
    else t = { x0: a.clientX, y0: a.clientY, zx: z.x, zy: z.y, moved: false };
  };
  frame.ontouchmove = (e) => {
    e.preventDefault();
    if (!t) return;
    const [a, b] = e.touches;
    if (t.pinch && b) {
      const s = Math.min(5, Math.max(1, t.s0 * (gap(a, b) / t.pinch)));
      zoomAt(t.mx, t.my, s); paint(false);
      return;
    }
    if (t.pinch) return;
    const dx = a.clientX - t.x0, dy = a.clientY - t.y0;
    if (Math.abs(dx) + Math.abs(dy) > 8) t.moved = true;
    if (z.s > 1) { z.x = t.zx + dx; z.y = t.zy + dy; paint(false); return; }  // đang phóng to: kéo để xem quanh ảnh
    pic().style.transition = "none";
    pic().style.transform = Math.abs(dx) > Math.abs(dy) ? (many ? `translateX(${dx}px)` : "") : dy > 0 ? `translateY(${dy}px)` : "";
  };
  frame.ontouchend = (e) => {
    e.preventDefault();
    if (!t) return;
    if (t.pinch) { if (!e.touches.length) { t = null; fit(); paint(true); } return; }
    const c = e.changedTouches[0], dx = c.clientX - t.x0, dy = c.clientY - t.y0, moved = t.moved;
    t = null;
    if (z.s > 1) { if (!moved) tap(c); else { fit(); paint(true); } return; }
    if (many && Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) return show(at + (dx < 0 ? 1 : -1), dx < 0 ? 1 : -1);
    if (dy > 90 && dy > Math.abs(dx)) return d.close();  // vuốt xuống để đóng
    paint(true);
    if (!moved) tap(c);
  };
  const tap = (c) => {  // chạm hai lần để phóng to / thu lại; chạm một lần ra ngoài ảnh thì đóng
    const now = Date.now();
    if (now - lastTap < 300) { lastTap = 0; clearTimeout(tap.t); return toggle(c.clientX, c.clientY); }
    lastTap = now;
    const r = pic().getBoundingClientRect(), out = c.clientX < r.left || c.clientX > r.right || c.clientY < r.top || c.clientY > r.bottom;
    clearTimeout(tap.t);
    if (out && z.s === 1) tap.t = setTimeout(() => d.close(), 300);
  };

  // Chuột trên Mac
  frame.ondblclick = (e) => toggle(e.clientX, e.clientY);
  let drag = null;
  frame.onmousedown = (e) => { if (z.s > 1) { drag = { x: e.clientX - z.x, y: e.clientY - z.y }; e.preventDefault(); } };
  d.onmousemove = (e) => { if (drag) { z.x = e.clientX - drag.x; z.y = e.clientY - drag.y; paint(false); } };
  d.onmouseup = () => { if (drag) { drag = null; fit(); paint(true); } };
  d.onkeydown = (e) => { if (e.key === "ArrowRight") show(at + 1, 1); else if (e.key === "ArrowLeft") show(at - 1, -1); };
  // bấm ra ngoài ảnh (không phải nút chuyển ảnh) thì đóng
  d.onclick = (e) => { if (!e.target.closest("button") && e.target.tagName !== "IMG") d.close(); };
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
  g.append(svg("path", { d: `M${cx} 322L${cx - 92} 40M${cx} 322L${cx + 92} 40`, stroke: "#f5f4f1", "stroke-opacity": .45, "stroke-dasharray": "5 6", fill: "none" }));
  const at = spread(s.lights).map((a) => [cx + R * 1.2 * Math.sin((a * Math.PI) / 180), cy + R * Math.cos((a * Math.PI) / 180)]);
  // Ô đã có hình hoặc chữ: [trái, trên, phải, dưới]
  const taken = [[cx - 20, cy - 20, cx + 88, cy + 20], [cx - 20, 302, cx + 96, 350], ...at.map(([x, y]) => [x - 14, y - 14, x + 14, y + 14])];
  const hit = (b) => taken.reduce((n, t) => n + Math.max(0, Math.min(b[2], t[2]) - Math.max(b[0], t[0])) * Math.max(0, Math.min(b[3], t[3]) - Math.max(b[1], t[1])), 0);
  s.lights.forEach((l, i) => {
    const [x, y] = at[i], dx = cx - x, dy = cy - y, d = Math.hypot(dx, dy), px = (-dy / d) * 30, py = (dx / d) * 30;
    const strong = l.role === "key", name = ROLES[l.role], w = name.length * 7.6;
    g.append(svg("path", { d: `M${x} ${y}L${cx + px} ${cy + py}L${cx - px} ${cy - py}Z`, fill: "#f5f4f1", "fill-opacity": strong ? .5 : .2 }),
      svg("circle", { cx: x, cy: y, r: strong ? 13 : 9, fill: "#f5f4f1" }));
    const side = x < cx ? -1 : 1, keep = (v) => Math.max(w / 2 + 4, Math.min(396 - w / 2, v));
    const spots = [[x, y + (y > cy ? 31 : -20)], [x, y + (y > cy ? -20 : 31)], [x + side * (w / 2 + 19), y + 5], [x - side * (w / 2 + 19), y + 5], [x + side * 30, y + 31], [x + side * 30, y - 20]]
      .map(([a, b]) => [keep(a), b]).map(([a, b]) => ({ a, b, box: [a - w / 2, b - 12, a + w / 2, b + 4] }));
    const best = spots.reduce((m, p) => (hit(p.box) < hit(m.box) - 0.5 ? p : m));
    taken.push(best.box);
    g.append(svg("text", { x: best.a, y: best.b, fill: "#f5f4f1", "text-anchor": "middle", "font-weight": 700 }, name));
  });
  g.append(svg("circle", { cx, cy, r: 19, fill: "#101f58" }),
    svg("text", { x: cx + 26, y: cy + 5, fill: "#f5f4f1", "font-weight": 700 }, "Chủ thể"),
    svg("path", { d: `M${cx - 17} 318h34v22h-34zM${cx - 8} 318l-5 -13h26l-5 13z`, fill: "#101f58" }),
    svg("text", { x: cx + 26, y: 335, fill: "#f5f4f1", "font-weight": 700 }, "Máy quay"));
  return el("div", { class: "plan" }, g,
    el("ul", {}, s.lights.map((l) => el("li", {}, el("b", {}, ROLES[l.role] + ": "), [l.height && "đặt " + l.height.toLowerCase(), Math.cos((l.angle * Math.PI) / 180) > 0.96 && "sát máy quay", l.quality && "sáng " + l.quality.toLowerCase()].filter(Boolean).join(", ") + ". " + l.note)),
      el("li", {}, s.lights_basis === "bai" ? "Sơ đồ theo mô tả trong bài." : "Sơ đồ ước đoán từ hướng bóng trong hình.")));
}
/* Video chỉ tải khi bấm, nên trước đó YouTube không biết bạn đang đọc gì và trang vẫn nhẹ. */
function screen(video, text, src) {  // ảnh bìa có nút xem, bấm mới tải YouTube
  const play = el("button", { class: "pic film", "aria-label": "Xem video: " + text, onclick: () => {
    if (!navigator.onLine) return toast("Cần có mạng để xem video.");
    play.replaceWith(el("iframe", { class: "film", title: text, src: `https://www.youtube-nocookie.com/embed/${video}?autoplay=1&playsinline=1&rel=0`,
      allow: "autoplay; encrypted-media; fullscreen; picture-in-picture", allowfullscreen: "", referrerpolicy: "strict-origin-when-cross-origin" }));
  } }, src && el("img", { src, alt: "", loading: "lazy" }), el("span", {}, "Xem video"));
  return play;
}
/* Video gợi ý mỗi ngày từ kênh người dùng chọn */
function tube(v) {
  return el("section", { class: "tube" }, el("h2", {}, "Video hôm nay"),
    el("figure", { class: "fig" }, screen(v.id, v.title, v.file && media({ id: "yt" }, v.file)),
      el("figcaption", {}, el("strong", {}, v.title),
        el("span", { class: "credit" }, `${v.channel}, ${Math.round(v.secs / 60)} phút. `,
          el("a", { href: "https://www.youtube.com/watch?v=" + v.id, target: "_blank", rel: "noopener noreferrer" }, "Mở trên YouTube")))));
}
function film(a, b) {
  const text = quotes(b.vi || b.text);
  const play = screen(b.video, text, media(a, b.file));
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
  /* Âm lượng riêng trong app, nhớ giữa các lần mở. Safari trên iPhone khóa sound.volume ở 100%,
     nên ở đó tiếng phải đi qua một nút khuếch đại của Web Audio. Chỉ nối nút đó khi âm lượng dưới 100%:
     để nguyên 100% thì phát y như trước, kể cả lúc khóa màn hình. */
  const FIXED = (() => { try { const a = new Audio(); a.volume = 0.5; return a.volume !== 0.5; } catch { return false; } })();
  let vol = 1, ctx = null, gain = null;
  try { const v = parseFloat(localStorage.amLuong); if (v >= 0 && v <= 1) vol = v; } catch {}
  const wake = () => { if (ctx && ctx.state !== "running") ctx.resume().catch(() => {}); };
  const loud = () => {
    if (!FIXED) { sound.volume = vol; return; }
    if (vol < 1 && !ctx) {
      const C = window.AudioContext || window.webkitAudioContext;
      if (!C) return;
      ctx = new C();
      gain = ctx.createGain();
      ctx.createMediaElementSource(sound).connect(gain).connect(ctx.destination);
    }
    if (gain) gain.gain.value = vol;
    wake();
  };
  sound.addEventListener("play", wake);
  document.addEventListener("visibilitychange", () => { if (!document.hidden && !sound.paused) wake(); });
  loud();
  const speaker = (waves) => svg("svg", { viewBox: "0 0 24 24", width: 18, height: 18, "aria-hidden": "true", fill: "none", stroke: "currentColor", "stroke-width": 1.6, "stroke-linejoin": "round", "stroke-linecap": "round" },
    svg("path", { d: "M4 9.5h3.5L12 6v12l-4.5-3.5H4z" }), waves && svg("path", { d: "M15.5 9.5a3.5 3.5 0 0 1 0 5M18 7a7 7 0 0 1 0 10" }));
  const knob = () => {  // một thanh âm lượng; mọi thanh trên trang luôn khớp nhau
    const r = el("input", { type: "range", min: 0, max: 100, step: 1, value: Math.round(vol * 100), "aria-label": "Âm lượng" });
    r.addEventListener("input", () => {
      vol = r.value / 100;
      try { localStorage.amLuong = vol; } catch {}
      loud();
      document.querySelectorAll(".vol input").forEach((x) => { if (x !== r) x.value = r.value; });
    });
    return el("div", { class: "vol" }, speaker(false), r, speaker(true));
  };
  const paint = () => {
    document.querySelectorAll("[data-listen]").forEach((b) => {
      const mine = now && b.dataset.listen === now.id;
      b.textContent = mine && url && !sound.paused ? "Tạm dừng" : mine && url ? "Nghe tiếp" : b.dataset.label;
    });
    if (watch) watch();
    if (!bar) return;
    goIcon(bar.play, sound.paused ? "play" : "pause");
    const all = now.audio.secs, at = url ? sound.currentTime : 0;
    if (!bar.held) bar.range.value = at;
    bar.range.max = all;
    bar.range.setAttribute("aria-valuetext", minutes(at));
    bar.time.textContent = `${minutes(bar.held ? +bar.range.value : at)} / ${minutes(all)}`;
  };
  const toggle = () => (sound.paused ? sound.play().catch(() => toast("Chưa phát được. Bấm Phát lần nữa.")) : sound.pause());
  const seek = (t) => { if (url) sound.currentTime = Math.max(0, Math.min(t, (sound.duration || now.audio.secs) - 0.3)); paint(); };
  // Podcast và bài tin tức nhớ chỗ đang nghe trên từng máy. Tập đang làm dở thì phần mới được nối vào sau, mốc cũ vẫn đúng.
  const keep = (urgent) => {
    if (!now || !url || sound.src !== url || !sound.currentTime) return;
    kept = Date.now();
    heard(now.id, sound.currentTime, urgent === true || sound.paused);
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
  addEventListener("pagehide", () => keep(true));
  const close = () => {
    keep(true);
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
    const play = goIcon(el("button", { class: "go", onclick: toggle }), "play"), time = el("span", { class: "time" });
    const range = el("input", { type: "range", min: 0, max: now.audio.secs, step: 1, value: 0, "aria-label": "Vị trí đang nghe" });
    const rate = el("button", { "aria-label": "Tốc độ đọc", onclick: () => { faster(); rate.textContent = pace(); } }, pace());
    const box = el("section", { class: "player", "aria-label": "Nghe bài" },
      el("a", { class: "name", href: (now.pod ? "#/podcast/" + now.id.replace(/\.en$/, "") : "#/bai/" + now.id) }, quotes(now.title_vi || now.title) + (now.id.endsWith(".en") ? " (English)" : "")), range, time, play,
      el("button", { "aria-label": "Lùi 15 giây", onclick: () => seek(sound.currentTime - 15) }, "−15"), rate,
      el("button", { "aria-label": "Tắt máy nghe", onclick: close }, "Tắt"), knob());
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
    paint, toggle, seek, pace, faster, knob, stop: () => close(), busy: () => !!now,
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
        const t = resume(a.pod ? a : { ...a, done: true });
        if (t) sound.addEventListener("loadedmetadata", () => { sound.currentTime = t; }, { once: true });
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
const keepPod = (id, on) => markLuu("p", id, on);
async function podcasts(v) {
  const { items } = await api("/api/podcast");
  if (v !== visit) return;
  document.title = "Podcast";
  const row = (p) => el("li", {}, el(p.audio ? "a" : "div", p.audio ? { href: "#/podcast/" + p.id } : { class: "off" },
    p.audio && p.art && el("img", { class: "thumb", alt: "", src: `/media/${p.id}/anh/${p.art.films[0].pics[0]}` }),
    el("strong", {}, p.title), el("span", {}, `${p.role}, ${p.show}`), el("span", {}, podState(p))));
  app.replaceChildren(backdrop(items), el("section", { class: "pods" }, el("h1", {}, "Podcast"),
    el("p", {}, "Podcast điện ảnh bản tiếng Việt để nghe trước khi ngủ, xoay vòng giữa Team Deakins, The Director's Cut và The Cinematography Podcast."),
    el("ul", {}, items.map(row)),  // tập đã lưu xem ở trang Đã lưu
    el("p", { class: "tmdb" }, "Ảnh phim lấy từ TMDB. Khung Hình dùng TMDB API nhưng không được TMDB xác nhận hay chứng nhận.")));
}
async function podcast(id, v) {
  const p = (await api("/api/podcast")).items.find((x) => x.id === id);
  if (v !== visit) return;
  if (!p || !p.audio) throw new Error("Tập này chưa có tiếng.");
  p.pod = true;
  document.title = p.title;
  // Bản tiếng Anh gốc nghe song song, mỗi bản nhớ chỗ nghe riêng. Phụ đề tiếng Anh chạy theo cả hai bản.
  let en = false;
  try { en = !!p.en && localStorage["ngon." + id] === "en"; } catch {}
  const cur = en ? { ...p, id: id + ".en", audio: p.en, done: true } : p;
  let words = null;
  if (p.en) (WEB ? WEB.sub(id) : api("/api/sub/" + id)).then((x) => { words = x && x.vi && x.vi.length ? x : null; if (words) { lyrics(); paint(); } }).catch(() => {});
  const st = () => player.state(cur.id), start = () => player.open(cur);
  const play = goIcon(el("button", { class: "go", onclick: () => (st() && !st().loading ? player.toggle() : start()) }), "play");
  const time = el("span", {}), left = el("span", {}), note = el("p", { class: "left", role: "status" });
  const range = el("input", { type: "range", min: 0, max: cur.audio.secs, step: 1, "aria-label": "Vị trí đang nghe" });
  const jump = (t) => { if (!st()) heard(cur.id, Math.max(0, Math.min(t, cur.audio.secs - 6)), true); st() ? player.seek(t) : paint(); };
  let held = false;
  const at = () => (st() ? st().at : resume(cur));
  // Phụ đề có hai dạng. Dạng khớp: mỗi dòng [giây bản Việt, giây bản gốc, câu Anh], dựng từ tiếng đã đọc và từng cặp câu.
  // Dạng ước (tập chưa khớp xong): [giây bản Việt, giây bản gốc] cho mỗi câu Việt, giữa hai câu thì chia đều.
  const exact = () => words.vi.length && words.vi[0].length === 3;
  const along = (t, from, to, endFrom, endTo) => {
    const v = words.vi;
    let i = 0;
    while (i + 1 < v.length && v[i + 1][from] <= t) i++;
    const a0 = v[i][from], b0 = v[i][to], a1 = i + 1 < v.length ? v[i + 1][from] : endFrom, b1 = i + 1 < v.length ? v[i + 1][to] : endTo;
    if (exact()) return b0 + Math.max(0, Math.min(t - a0, b1 - b0));
    return a1 > a0 && b1 > b0 ? b0 + ((t - a0) / (a1 - a0)) * (b1 - b0) : b0;
  };
  const endEn = () => words.en[words.en.length - 1][1];
  const toEn = (t) => along(t, 0, 1, p.audio.secs, endEn());
  const toVi = (t) => along(t, 1, 0, endEn(), p.audio.secs);
  // Lời chạy kiểu ứng dụng nghe nhạc: câu đang nói sáng rõ ở giữa, xa dần thì mờ và nhòe dần. Bấm một câu để nghe từ câu đó.
  const cap = el("div", { class: "lyrics", lang: "en", "aria-label": "Phụ đề tiếng Anh" }), roll = el("div", { class: "roll" });
  cap.append(roll);
  // Chỉ vẽ chừng 17 câu quanh câu đang nói: cả tập vài trăm câu, vẽ hết thì điện thoại không kham nổi.
  let list = [], marks = [], shownAt = -2, view = new Map();
  // Câu Anh dài thì chia thành dòng ngắn chừng một hơi đọc, thời gian chia theo độ dài, như lời bài hát.
  const short = (text) => {
    const out = [];
    for (const part of text.split(/(?<=[.?!,;:])\s+/)) {
      const last = out[out.length - 1];
      if (last && (last + " " + part).length <= 84) out[out.length - 1] = last + " " + part;
      else out.push(part);
    }
    return out.flatMap((x) => {  // một vế vẫn quá dài thì cắt ở chỗ có khoảng trắng gần giữa
      if (x.length <= 110) return [x];
      const cut = x.lastIndexOf(" ", Math.ceil(x.length / 2) + 10);
      return cut > 20 ? [x.slice(0, cut), x.slice(cut + 1)] : [x];
    });
  };
  const spread = (cues, end) => cues.flatMap(([t, text], i) => {
    const next = i + 1 < cues.length ? cues[i + 1][0] : end, bits = short(text), size = bits.reduce((n, b) => n + b.length, 0) || 1;
    let done = 0;
    return bits.map((b) => { const at = t + ((next - t) * done) / size; done += b.length; return [at, b]; });
  });
  const lyrics = () => {
    list = en ? words.en.map((x) => [x[0], x[2]])
      : exact() ? spread(words.vi.map((x) => [x[0], x[2]]), p.audio.secs)
      : words.en.map((x) => [toVi(x[0]), x[2]]);
    marks = list.map((x) => x[0]);
    shownAt = -2;
  };
  const yOf = (row) => Math.round(cap.clientHeight * 0.32 - row.offsetTop);
  const caption = (now) => {
    let k = 0;
    for (let i = 0; i < marks.length && marks[i] <= now + 0.2; i++) k = i;
    if (k === shownAt) return;
    const old = view.get(shownAt) ? yOf(view.get(shownAt)) : null, was = shownAt;
    shownAt = k;
    view = new Map();
    const out = [];
    for (let i = Math.max(0, k - 8); i <= Math.min(list.length - 1, k + 8); i++) {
      const d = Math.abs(i - k), row = el("p", { class: i === k ? "now" : d <= 6 ? "d" + d : "", onclick: () => jump(list[i][0]) }, list[i][1]);
      view.set(i, row);
      out.push(row);
    }
    roll.replaceChildren(...out);
    // Trượt mượt: đặt lại đúng chỗ câu cũ đang đứng, rồi mới cho trượt tới câu mới
    if (old !== null && view.get(was) && Math.abs(k - was) < 5) {
      roll.style.transition = "none";
      roll.style.transform = `translateY(${yOf(view.get(was))}px)`;
      void roll.offsetHeight;
      roll.style.transition = "";
    }
    place();
  };
  const place = () => {
    const row = view.get(shownAt);
    if (row) roll.style.transform = `translateY(${yOf(row)}px)`;
  };
  const refit = () => (cap.isConnected ? place() : removeEventListener("resize", refit));
  addEventListener("resize", refit);
  if (document.fonts) document.fonts.ready.then(place);
  const swap = (want) => {
    if (want === en || !words) return;
    const t = at(), playing = st() && st().playing, other = want ? { ...p, id: id + ".en", audio: p.en, done: true } : p;
    try { localStorage["ngon." + id] = want ? "en" : "vi"; } catch {}
    heard(other.id, want ? toEn(t) : toVi(t), true);
    if (st()) player.stop();
    if (playing) player.open(other);
    route();
  };
  const langs = p.en && el("div", { class: "langs", role: "group", "aria-label": "Ngôn ngữ" },
    el("button", { "aria-pressed": String(!en), onclick: () => swap(false) }, "Tiếng Việt"),
    el("button", { "aria-pressed": String(en), onclick: () => swap(true) }, "English"));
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
    film.show(en && words ? toVi(t) : t);
    if (words && list.length) caption(t);
    goIcon(play, s && s.loading ? "load" : s && s.playing ? "pause" : t > 5 ? "resume" : "play");
    if (!held) range.value = t;
    range.setAttribute("aria-valuetext", minutes(t));
    time.textContent = minutes(t);
    left.textContent = minutes(cur.audio.secs);
    rate.textContent = player.pace();
    const on = s && s.left;
    if (on && !chosen) chosen = PRESET.find((m) => s.left <= m * 60) || Math.ceil(s.left / 60);
    naps.forEach((b, i) => b.setAttribute("aria-pressed", String(!!on && chosen === PRESET[i])));
    const mine = !!on && !PRESET.includes(chosen);
    own.setAttribute("aria-pressed", String(mine));
    own.textContent = mine ? `${chosen} phút` : "Tùy chỉnh";
    const hint = on ? `Tự tắt sau ${Math.ceil(s.left / 60)} phút` : "Chưa hẹn giờ tắt";
    if (note.textContent !== hint) note.textContent = hint;
  };
  range.addEventListener("input", () => { held = true; paint(); });
  range.addEventListener("change", () => { held = false; jump(+range.value); });
  app.replaceChildren(film.box, el("section", { class: "night-play" + (p.en ? " has-lyrics" : "") },
    el("div", { class: "top" }, el("a", { href: "#/podcast" }, "Tất cả các tập"), keepBtn),
    el("div", {}, el("h1", {}, p.title), el("p", {}, `${p.role}. ${p.show}` + (p.done ? "" : `. Mới có ${Math.round(p.audio.secs / 60)} phút đầu`))),
    langs, p.en && cap,
    el("div", { class: "deck" },  // khối nghe: một ô kính như thanh nghe bên tin tức
      el("div", {}, range, el("div", { class: "ends" }, time, left)),
      el("div", { class: "keys" }, el("button", { "aria-label": "Lùi 15 giây", onclick: () => jump(at() - 15) }, "−15"), play,
        el("button", { "aria-label": "Tới 15 giây", onclick: () => jump(at() + 15) }, "+15")), player.knob()),
    el("div", { class: "nap" }, el("h2", {}, "Hẹn giờ tắt"), el("div", {}, naps, own), form, note),
    el("p", { class: "pace" }, "Tốc độ đọc ", rate), film.caption));
  player.follow(paint);
  paint();
}
function listen(a) {
  const t = resume({ ...a, done: true });  // nghe dở thì nút ghi rõ sẽ nghe tiếp từ đâu
  const label = t > 5 ? `Nghe tiếp từ ${minutes(t)}` : `Nghe bài, ${Math.max(1, Math.round(a.audio.secs / 60))} phút`;
  const b = el("button", { class: "save", "data-listen": a.id, "data-label": label, onclick: () => player.open(a) }, label);
  setTimeout(player.paint, 0);
  return b;
}
function saver(a) {
  const paint = () => document.querySelectorAll(".save:not([data-listen])").forEach((b) => { b.textContent = a.saved ? "Đã lưu" : "Lưu bài"; b.setAttribute("aria-pressed", !!a.saved); });
  const b = el("button", { class: "save", "aria-pressed": String(!!a.saved), onclick: async () => {
    const on = !a.saved;
    const ok = await busy(b, on ? "Đang lưu…" : "Đang bỏ…", async () => { await (WEB ? WEB.save(a, on) : api(`/api/article/${a.id}/save`, "POST", { on })); if (WEB) markLuu("a", a.id, on); return true; });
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

/* ---------- chuyển động khi đổi trang ---------- */
let shown = null, fly = null;
// bấm vào bài: nhớ ảnh bìa đang ở đâu để lát nữa phóng nó ra đúng chỗ ảnh bìa trong bài
document.addEventListener("click", (e) => {
  const c = e.target.closest && e.target.closest("a.card");
  const img = c && c.querySelector(".pic img");
  const id = c && (c.getAttribute("href").match(/^#\/bai\/([0-9a-f]{12})/) || [])[1];
  fly = img && id && img.complete && img.naturalWidth ? { id, src: img.currentSrc || img.src, rect: img.getBoundingClientRect(), at: Date.now() } : null;
});
function arrive(id) {
  const here = location.hash.split("?")[0], fresh = here !== shown;
  shown = here;
  const f = fly; fly = null;
  if (!fresh || calm()) return;  // trang tự làm mới (podcast, bài đang dịch) thì không nháy lại
  app.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 240, easing: "cubic-bezier(.2,.7,.2,1)" });
  const to = f && f.id === id && Date.now() - f.at < 8000 && $(".hero .cover img");
  if (!to) return;
  const end = to.getBoundingClientRect();
  if (end.bottom < 0 || end.top > innerHeight || !end.width) return;
  const ghost = el("img", { class: "fly", src: f.src, alt: "", "aria-hidden": "true" });
  const r = f.rect, pos = getComputedStyle(to).objectPosition;
  Object.assign(ghost.style, { left: r.left + "px", top: r.top + "px", width: r.width + "px", height: r.height + "px", objectPosition: pos });
  document.body.append(ghost);
  to.style.visibility = "hidden";
  ghost.animate([{ left: r.left + "px", top: r.top + "px", width: r.width + "px", height: r.height + "px" },
    { left: end.left + "px", top: end.top + "px", width: end.width + "px", height: end.height + "px" }],
    { duration: 420, easing: "cubic-bezier(.3,.7,.1,1)", fill: "forwards" })
    .finished.catch(() => {}).then(() => { to.style.visibility = ""; ghost.remove(); });
}

/* ---------- điều hướng ---------- */
async function route() {
  const v = ++visit;
  clearTimeout(timer);
  const m = location.hash.match(/^#\/bai\/([0-9a-f]{12})(?:\?.*)?$/), keep = /^#\/luu(?:\?.*)?$/.test(location.hash), shelf = /^#\/thu-vien(?:\?.*)?$/.test(location.hash), p = location.hash.match(/^#\/podcast(?:\/(p-[0-9a-f]{12}))?(?:\?.*)?$/);
  player.follow(null);
  document.body.classList.toggle("night", !!p);
  document.body.classList.toggle("playing", !!(p && p[1]));
  if (typeof markTab === "function") markTab();
  $("meta[name=theme-color]").content = p ? "#0b1023" : document.body.classList.contains("dark") ? "#07080b" : "#f5f4f1";
  try {
    await (p ? (p[1] ? podcast(p[1], v) : podcasts(v)) : m ? article(m[1], v) : keep ? saved(v) : shelf ? library(v) : home(v));
    if (v !== visit) return;
    // quay lại trang đã xem thì về đúng chỗ đang đọc dở, trang mới thì lên đầu
    const y = (history.state && history.state.y) || 0;
    scrollTo({ top: y, behavior: "instant" });
    arrive(m && m[1]);
    if (y && scrollY < y - 2) setTimeout(() => v === visit && scrollTo({ top: y, behavior: "instant" }), 350);  // ảnh tải chậm làm trang chưa đủ dài
    if (!p) aura();
  } catch (e) {
    app.replaceChildren(el("section", { class: "sec" }, el("h2", {}, "Không mở được trang"), el("p", {}, e.message), el("a", { class: "link", href: "#/" }, "Về trang chủ")));
  }
}
// mỗi trang tự nhớ vị trí cuộn của mình trong lịch sử trình duyệt
history.scrollRestoration = "manual";
let keepY;
addEventListener("scroll", () => {
  clearTimeout(keepY);
  const at = location.hash, y = scrollY;  // chỉ ghi cho đúng trang đang cuộn, không ghi nhầm sang trang vừa bấm sang
  keepY = setTimeout(() => location.hash === at && history.replaceState({ ...(history.state || {}), y }, ""), 150);
}, { passive: true });
addEventListener("hashchange", route);
route();
/* Thanh tab và thanh nghe: kéo bài xuống thì ẩn cho rộng chỗ đọc, kéo lên một chút là hiện lại */
(() => {
  let last = scrollY;
  addEventListener("scroll", () => {
    const bar = document.querySelector(".bar"), dock = document.querySelector(".player"), tabs = document.querySelector(".tabbar"), y = scrollY;  // dock: thanh nghe ở đáy
    if (!bar) return;
    bar.classList.toggle("float", y > 60);
    const max = document.documentElement.scrollHeight - innerHeight;
    if (y < 0 || y > max) return;  // iPhone kéo nảy ở đầu/cuối trang: bỏ qua để thanh không giật lên xuống
    const end = y > max - 40;  // tới cuối trang thì hiện lại thanh tab
    if (y < 60 || end) { bar.classList.remove("hide"); if (dock) dock.classList.remove("hide"); if (tabs) tabs.classList.remove("hide"); last = y; return; }
    if (Math.abs(y - last) < 32) return;  // trackpad Mac hay nảy ngược vài px khi dừng tay: phải kéo hẳn 32px mới đổi trạng thái
    bar.classList.toggle("hide", y > last);
    if (dock) dock.classList.toggle("hide", y > last);
    if (tabs) tabs.classList.toggle("hide", y > last);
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
   n là chỗ nghe dở của podcast và bài tin tức: [lúc nghe, giây].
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
  st.n ||= {};
  try {  // chỗ nghe dở có từ trước khi đồng bộ: ghi mốc thời gian rất cũ để bên nào nghe gần đây hơn thì thắng
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k.startsWith("nghe.") && !st.n[k.slice(5)]) st.n[k.slice(5)] = [1, +localStorage[k] || 0];
    }
  } catch {}
  return st;
})();
function onList(kind) { return Object.entries(LUU[kind] || {}).filter(([, v]) => v[1]).sort((x, y) => y[1][0] - x[1][0]); }
function keepLuu() { try { localStorage.dongBo = JSON.stringify(LUU); } catch {} }
let luuTimer, luuBusy, ngheTimer;
// Ghi chỗ nghe dở trên máy này. Đang phát thì gửi đi chừng một phút một lần, dừng hay tắt thì gửi ngay.
function heard(id, sec, now) {
  sec = Math.floor(sec);
  try { localStorage["nghe." + id] = sec; } catch {}
  LUU.n[id] = [Date.now(), sec];
  keepLuu();
  if (now) { clearTimeout(luuTimer); luuTimer = setTimeout(syncLuu, 800); }
  else ngheTimer ||= setTimeout(() => { ngheTimer = null; syncLuu(); }, 60000);
}
function markLuu(kind, key, on, extra) {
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
    for (const k of ["a", "p", "s", "n"]) LUU[k] = got[k] || {};
    keepLuu();
    // chỗ nghe dở từ máy kia: chép vào máy này, trừ bài đang phát ở đây
    let moved = false;
    for (const [id, [, sec]] of Object.entries(LUU.n)) {
      try { if (+localStorage["nghe." + id] !== sec && !player.state(id)) { localStorage["nghe." + id] = sec; moved = true; } } catch {}
    }
    if (moved && !player.busy() && location.hash.startsWith("#/podcast")) route();
    if (WEB) await WEB.follow(LUU.a);  // bài vừa lưu bên Mac thì tải về để đọc khi mất mạng
    if (JSON.stringify(LUU) !== before && location.hash.startsWith("#/luu")) route();
  })().catch(() => {}).finally(() => { luuBusy = null; }));
}
setTimeout(syncLuu, 1500);
document.addEventListener("visibilitychange", () => document.visibilityState === "visible" && syncLuu());
/* Góc trái thanh trên: mỗi ngày một câu của các triết gia khắc kỷ, thay cho chữ Khung Hình. Bấm vẫn về trang đầu. */
(() => {
  const SAYS = [
    ["Điều làm ta khổ không phải sự việc, mà là cách ta nhìn nó.", "Epictetus"],
    ["Hãy làm việc trước mắt như thể đó là việc cuối cùng của đời mình.", "Marcus Aurelius"],
    ["Ta khổ trong tưởng tượng nhiều hơn ngoài đời thật.", "Seneca"],
    ["Chướng ngại trên đường đi chính là con đường.", "Marcus Aurelius"],
    ["Không ai tự do khi chưa làm chủ được mình.", "Epictetus"],
    ["Đời không ngắn, chỉ là ta phí nó quá nhiều.", "Seneca"],
    ["Hạnh phúc của đời bạn tuỳ vào chất lượng ý nghĩ của bạn.", "Marcus Aurelius"],
    ["Trước hết hãy nói với mình bạn muốn là ai, rồi làm điều phải làm.", "Epictetus"],
    ["Đừng chờ sống, hãy sống ngay hôm nay.", "Seneca"],
    ["Đừng phí thời gian bàn người tốt phải thế nào. Hãy là người như thế.", "Marcus Aurelius"],
    ["Có những thứ trong tay ta, có những thứ không.", "Epictetus"],
    ["Người nghèo không phải người có ít, mà là người muốn thêm.", "Seneca"],
    ["Mất ít thời gian để chăm chút cho những điều nhỏ.", "Marcus Aurelius"],
    ["Ta có hai tai và một miệng để nghe gấp đôi điều ta nói.", "Zeno"],
    ["Khó khăn cho thấy con người thật của ta.", "Epictetus"],
    ["Chừng nào còn sống, hãy học cách sống.", "Seneca"],
    ["Hãy chấp nhận điều đến với mình, và yêu nó.", "Marcus Aurelius"],
    ["Đừng giải thích triết lý của bạn. Hãy sống theo nó.", "Epictetus"],
    ["May mắn là khi sự chuẩn bị gặp cơ hội.", "Seneca"],
    ["Bạn có quyền với tâm trí mình, không phải với sự việc bên ngoài.", "Marcus Aurelius"],
    ["Ai ở khắp nơi thì chẳng ở đâu cả.", "Seneca"],
    ["Muốn tiến bộ, hãy chịu bị coi là ngốc nghếch.", "Epictetus"],
    ["Điều gì không tốt cho tổ ong thì cũng không tốt cho con ong.", "Marcus Aurelius"],
    ["Tức giận làm hại ta hơn chính điều làm ta tức giận.", "Seneca"],
    ["Hãy chỉ mong điều đang xảy ra, mọi sự sẽ êm ả.", "Epictetus"],
    ["Bình minh nào cũng nhắc ta: hôm nay là ngày để làm việc tốt.", "Marcus Aurelius"],
    ["Bắt đầu sống ngay, và coi mỗi ngày là một đời riêng.", "Seneca"],
    ["Sự giàu có là biết đủ với những gì đang có.", "Epictetus"],
    ["Cách trả thù tốt nhất là đừng giống kẻ làm hại mình.", "Marcus Aurelius"],
    ["Không gió nào thuận cho người không biết mình đi đâu.", "Seneca"],
    ["Ta sinh ra để cùng làm việc, như hai bàn tay, hai mí mắt.", "Marcus Aurelius"],
  ];
  const b = document.querySelector(".brand");
  if (!b) return;
  const d = new Date(), day = Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5);
  const [say, who] = SAYS[day % SAYS.length];
  b.replaceChildren(say, el("span", { class: "who" }, " — " + who));
  b.setAttribute("aria-label", `Khung Hình, trang đầu. Câu hôm nay: ${say}, ${who}`);
})();
/* Thanh tab ở đáy màn hình cho điện thoại: chỗ ngón cái với tới khi cầm một tay. Trên Mac bị ẩn bằng CSS */
const TAB_ICONS = {
  "#/": "M5 4.5h11.5v15H6.5A1.5 1.5 0 0 1 5 18zM16.5 8.5H19v9.5a1.5 1.5 0 0 1-2.5 1.1M8 8h5.5M8 11.5h5.5M8 15h3.5",
  "#/podcast": "M4.5 14v-1.5a7.5 7.5 0 0 1 15 0V14M4.5 14h2.5v5.5H5.5a1 1 0 0 1-1-1zM19.5 14H17v5.5h1.5a1 1 0 0 0 1-1z",
  "#/thu-vien": "M5 4.5h3.5v15H5zM10.5 4.5H14v15h-3.5zM15.6 5.6l3.3-.9 3 14.4-3.3.9z",
  "#/luu": "M6.5 4.5h11v15.5L12 16l-5.5 4z",
};
const tabbar = (() => {
  const links = [...document.querySelectorAll(".bar nav a")];
  if (!links.length) return null;
  const nav = el("nav", { class: "tabbar", "aria-label": "Mục chính" }, links.map((a) => {
    const href = a.getAttribute("href");
    return el("a", { href }, svg("svg", { viewBox: "0 0 24 24", width: 24, height: 24, "aria-hidden": "true", fill: "none", stroke: "currentColor", "stroke-width": 1.6, "stroke-linejoin": "round", "stroke-linecap": "round" }, svg("path", { d: TAB_ICONS[href] || "" })), el("span", {}, a.textContent));
  }));
  document.body.append(nav);
  markTab();  // trang đầu tiên đã vẽ trước khi có thanh tab
  return nav;
})();
/* Đánh dấu mục đang mở ở cả menu trên và thanh tab đáy */
function markTab() {
  const h = location.hash.split("?")[0] || "#/";
  const now = h.startsWith("#/podcast") ? "#/podcast" : h === "#/thu-vien" || h === "#/luu" ? h : h === "#/" || h === "#" ? "#/" : "";
  document.querySelectorAll(".bar nav a, .tabbar a").forEach((a) => a.toggleAttribute("aria-current", a.getAttribute("href") === now));
  document.querySelectorAll(".bar nav a[aria-current], .tabbar a[aria-current]").forEach((a) => a.setAttribute("aria-current", "page"));
}
/* Nền tối là mặc định. Máy nào đã bấm chọn nền sáng thì giữ lựa chọn đó. */
(() => {
  const nav = document.querySelector(".bar nav");
  if (!nav) return;
  let mine = null;
  try { mine = localStorage.nen || null; } catch {}
  const btn = el("button", { class: "mode", type: "button" });
  const apply = () => {
    const dark = mine !== "sang";
    document.body.classList.toggle("dark", dark);
    const icon = svg("svg", { viewBox: "0 0 24 24", width: 22, height: 22, "aria-hidden": "true", fill: "none", stroke: "currentColor", "stroke-width": 1.6, "stroke-linecap": "round" },
      dark ? [svg("circle", { cx: 12, cy: 12, r: 4.2 }), svg("path", { d: "M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M5.3 18.7l1.6-1.6M17.1 6.9l1.6-1.6" })]
        : svg("path", { d: "M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z" }));
    btn.replaceChildren(icon, el("span", {}, dark ? "Nền sáng" : "Nền tối"));
    btn.setAttribute("aria-label", dark ? "Chuyển sang nền sáng" : "Chuyển sang nền tối");
    if (!document.body.classList.contains("night")) $("meta[name=theme-color]").content = dark ? "#07080b" : "#f5f4f1";
  };
  btn.addEventListener("click", () => {
    mine = document.body.classList.contains("dark") ? "sang" : "toi";
    try { localStorage.nen = mine; } catch {}
    apply();
  });
  nav.append(btn);
  apply();
})();
/* Nền tối: vài vệt màu loang mờ phía sau phần đầu trang, màu lấy từ ảnh bìa đang hiện (bài đầu trên trang chủ, ảnh bìa trong bài). */
const aura = (() => {
  const box = el("div", { class: "aura", "aria-hidden": "true" }, el("span"), el("span"), el("span"));
  document.body.prepend(box);
  const seen = new Map();
  // Chia màu theo 12 dải sắc độ, dải nào nhiều điểm ảnh tươi nhất thì lấy. Màu được làm tươi và sáng vừa phải để loang đẹp trên nền đen.
  const tones = (img) => {
    const c = document.createElement("canvas"), n = 40;
    c.width = c.height = n;
    const g = c.getContext("2d", { willReadFrequently: true });
    g.drawImage(img, 0, 0, n, n);
    const px = g.getImageData(0, 0, n, n).data, bins = Array.from({ length: 12 }, () => ({ w: 0, r: 0, g: 0, b: 0 })), avg = [0, 0, 0];
    for (let i = 0; i < px.length; i += 4) {
      avg[0] += px[i]; avg[1] += px[i + 1]; avg[2] += px[i + 2];
      const r = px[i] / 255, gg = px[i + 1] / 255, b = px[i + 2] / 255, mx = Math.max(r, gg, b), mn = Math.min(r, gg, b), l = (mx + mn) / 2, d = mx - mn;
      if (d < 0.08 || l < 0.1 || l > 0.92) continue;
      const sat = d / (1 - Math.abs(2 * l - 1));
      let h = mx === r ? ((gg - b) / d) % 6 : mx === gg ? (b - r) / d + 2 : (r - gg) / d + 4;
      const bin = bins[Math.floor(((h * 60 + 360) % 360) / 30)], w = sat * sat;
      bin.w += w; bin.r += px[i] * w; bin.g += px[i + 1] * w; bin.b += px[i + 2] * w;
    }
    const top = bins.map((x, i) => ({ ...x, i })).filter((x) => x.w > 0.5).sort((x, y) => y.w - x.w);
    const pick = top.filter((x, k) => top.findIndex((y) => Math.min(Math.abs(y.i - x.i), 12 - Math.abs(y.i - x.i)) <= 1) === k).slice(0, 3);
    const lift = ([r, gg, b], top) => { const k = top / (Math.max(r, gg, b) || 1); return `rgb(${Math.round(r * k)},${Math.round(gg * k)},${Math.round(b * k)})`; };
    const out = pick.map((x) => lift([x.r / x.w, x.g / x.w, x.b / x.w], 225));  // đẩy độ sáng lên cho rực vừa phải
    // Ảnh đen trắng hay ảnh cũ ngả nâu: dùng chính tông xám, nâu của ảnh, sáng tối khác nhau một chút
    const base = avg.map((x) => x / (px.length / 4));
    while (out.length < 3) out.push(lift(out.length ? out[0].match(/\d+/g).map(Number) : base, [200, 150, 120][out.length]));
    return out;
  };
  const set = (list) => {
    const fall = ["rgb(120,124,136)", "rgb(96,100,110)", "rgb(80,84,92)"];  // không đọc được ảnh thì để xám dịu
    const cols = [...list, ...fall].slice(0, 3);
    cols.forEach((col, i) => box.style.setProperty("--a" + (i + 1), col));
    box.classList.add("on");
  };
  return () => {
    const img = document.querySelector("#app .cover img, #app .card .pic img, #app .pic img");
    if (!img) return set([]);
    const go = () => {
      const key = img.currentSrc || img.src;
      if (!seen.has(key)) { try { seen.set(key, tones(img)); } catch { seen.set(key, []); } }
      set(seen.get(key));
    };
    img.complete && img.naturalWidth ? go() : img.addEventListener("load", go, { once: true });
  };
})();
