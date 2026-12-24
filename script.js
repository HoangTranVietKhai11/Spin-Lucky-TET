"use strict";
const $ = (id) => document.getElementById(id);
const COLORS = {
  den:   { name: "Đen",       hex: "#15181a", angle: 0 },
  trang: { name: "Trắng",     hex: "#ffffff", angle: 120 },
  mint:  { name: "Xanh mint", hex: "#7fe3c4", angle: 240 },
};
const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
const isDemo = !CONFIG.API_URL;
$("demo").hidden = !isDemo;

/* ---------- Lưu trữ ---------- */
const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* trình duyệt chặn lưu trữ */ } };
const drop = (k) => { try { localStorage.removeItem(k); } catch { /* trình duyệt chặn lưu trữ */ } };
// Phiên của máy này: mã + khóa phiên, để tải lại trang vẫn tiếp tục đúng lượt.
// ok = máy chủ đã nhận mã này, nên máy không được đổi sang mã khác.
let session = load("ddv_session", null);

const newToken = () =>
  [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, "0")).join("");

async function api(action) {
  if (isDemo) return demoApi(action, session);
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), 45000);
  try {
    // Không đặt Content-Type JSON: Apps Script không trả lời được yêu cầu CORS preflight.
    const res = await fetch(CONFIG.API_URL, { method: "POST", body: JSON.stringify({ action, code: session.code, token: session.token }), signal: abort.signal });
    return await res.json();
  } catch {
    return { ok: false, error: "NETWORK", message: "Không kết nối được hệ thống. Bạn kiểm tra mạng rồi thử lại nhé." };
  } finally {
    clearTimeout(timer);
  }
}

/* ---------- Bản chạy thử (không cần máy chủ) ---------- */
async function demoApi(action, { code, token }) {
  await new Promise((r) => setTimeout(r, 400));
  const db = load("ddv_demo", {});
  const row = db[code];
  if (row && row.token !== token)
    return { ok: false, error: "LOCKED", message: "Mã này đã được sử dụng. Mỗi nhân viên chỉ được quay một lần." };
  if (action === "resume" && !row) return { ok: false, error: "NOT_FOUND", message: "Mã đã được mở khóa. Bạn nhập lại mã để vào quay nhé." };
  if (action !== "spin") {
    if (!row) { db[code] = { token, color: null }; save("ddv_demo", db); }
    return { ok: true, code, name: "", color: row?.color ?? null };
  }
  if (!row) return { ok: false, error: "NOT_FOUND", message: "Bạn cần đăng nhập trước khi quay." };
  if (!row.color) {
    const left = { ...CONFIG.DEMO_SLOTS };
    for (const r of Object.values(db)) if (r.color) left[r.color]--;
    const pool = Object.keys(left).flatMap((c) => Array(Math.max(0, left[c])).fill(c));
    if (!pool.length) return { ok: false, error: "EMPTY", message: "Đã hết slot. Bạn liên hệ ban tổ chức nhé." };
    row.color = pool[Math.floor(Math.random() * pool.length)];
    save("ddv_demo", db);
  }
  return { ok: true, color: row.color };
}

/* ---------- Giao diện ---------- */
let who = "";
function show(state) {
  $("login").hidden = state !== "login";
  $("ready").hidden = state !== "ready";
  $("result").hidden = state !== "result";
  $("spin").disabled = state !== "ready";
  $("exit").hidden = CONFIG.MOT_MAY_MOT_LUOT;
  document.body.dataset.state = state;
  $("who").textContent = $("winner").textContent = who;
}
const say = (text = "") => { $("msg").textContent = text; };

function showResult(color) {
  $("prize").textContent = COLORS[color].name;
  $("swatch").style.background = COLORS[color].hex;
  show("result");
}

function forget() {
  if (load("ddv_session", null)?.token === session?.token) drop("ddv_session");
  session = null;
}

async function login(action) {
  const btn = $("login").querySelector("button");
  btn.disabled = true;
  btn.textContent = "Đang kiểm tra";
  let r = await api(action);
  // Bản Apps Script cũ chưa có lệnh "resume".
  if (action === "resume" && r.error === "INVALID") r = await api("login");
  btn.disabled = false;
  btn.textContent = "Đăng nhập";
  if (!r.ok) {
    if (["LOCKED", "NOT_FOUND", "INVALID"].includes(r.error)) forget();
    say(r.message);
    return;
  }
  say();
  session.ok = true;
  save("ddv_session", session);
  who = r.name || r.code;
  if (r.color) { setAngle(-COLORS[r.color].angle); showResult(r.color); return; }
  show("ready");
  $("spin").focus({ preventScroll: true });
  $("spin").scrollIntoView({ block: "center", behavior: reduced ? "auto" : "smooth" });
}

let confirming = "";
$("code").addEventListener("input", () => {
  if (!confirming) return;
  confirming = "";
  say();
  $("login").querySelector("button").textContent = "Đăng nhập";
});

$("login").addEventListener("submit", (e) => {
  e.preventDefault();
  const code = $("code").value.trim().toUpperCase();
  if (!/^\d{5}$/.test(code)) {
    say(code ? "Mã nhân viên gồm đúng 5 chữ số, ví dụ 01234." : "Bạn nhập mã số nhân viên nhé.");
    $("code").focus();
    return;
  }
  // Hỏi lại một lần vì mã bị khóa ngay khi đăng nhập.
  if (confirming !== code) {
    confirming = code;
    say(`Mã của bạn là ${code}? Nếu đúng, bấm xác nhận để vào quay.`);
    $("login").querySelector("button").textContent = "Xác nhận";
    return;
  }
  confirming = "";
  // Đọc lại vì tab khác có thể vừa đăng nhập. Máy đã có lượt thì tiếp tục lượt đó, không nhận mã mới.
  session = load("ddv_session", session);
  if (session?.ok) { $("code").value = session.code; login("resume"); return; }
  // Lưu khóa phiên trước khi gửi: nếu rớt mạng giữa chừng, thử lại vẫn nhận đúng lượt.
  if (session?.code !== code) session = { code, token: newToken() };
  save("ddv_session", session);
  login("login");
});

$("exit").addEventListener("click", () => {
  forget();
  $("code").value = "";
  say();
  show("login");
  $("code").focus();
});

/* ---------- Quay ---------- */
let angle = 0;
function setAngle(a) { angle = a; $("wheel").style.transform = `rotate(${a}deg)`; }

const SPEED = 0.72; // độ mỗi mili giây
let frame = 0;
function cruise() { // quay đều trong lúc chờ kết quả
  let last = performance.now();
  const step = (t) => { setAngle(angle + SPEED * Math.max(0, t - last)); last = t; frame = requestAnimationFrame(step); };
  frame = requestAnimationFrame(step);
}
function landOn(color) { // giảm tốc và dừng đúng ô
  cancelAnimationFrame(frame);
  const from = angle;
  const jitter = (Math.random() - 0.5) * 90; // ô rộng 120 độ, chừa mép để không dừng sát vạch
  const target = -COLORS[color].angle + jitter;
  const dist = 360 * 4 + ((((target - from) % 360) + 360) % 360);
  const time = (3 * dist) / SPEED; // tốc độ đầu khớp với lúc quay đều
  const start = performance.now();
  return new Promise((done) => {
    const step = (t) => {
      const p = Math.min(1, Math.max(0, (t - start) / time));
      setAngle(from + dist * (1 - (1 - p) ** 3));
      p < 1 ? requestAnimationFrame(step) : done();
    };
    requestAnimationFrame(step);
  });
}

$("spin").addEventListener("click", async () => {
  $("spin").disabled = true;
  document.body.classList.add("spinning");
  say();
  if (!reduced) cruise();
  const r = await api("spin");
  if (r.ok) {
    if (reduced) setAngle(-COLORS[r.color].angle);
    else {
      await landOn(r.color);
      await new Promise((done) => setTimeout(done, 1200)); // để người chơi nhìn ô trúng trước khi thẻ kết quả hiện
    }
    document.body.classList.remove("spinning");
    showResult(r.color);
    burst();
    $("result").focus({ preventScroll: true });
    $("result").scrollIntoView({ block: "center", behavior: reduced ? "auto" : "smooth" });
  } else {
    cancelAnimationFrame(frame);
    document.body.classList.remove("spinning");
    setAngle(0);
    say(r.message);
    const lost = r.error === "LOCKED" || r.error === "NOT_FOUND";
    if (lost) forget();
    show(lost ? "login" : "ready");
    $("msg").scrollIntoView({ block: "center" });
  }
});

/* ---------- Đèn trên vành ---------- */
for (let i = 0; i < 24; i++) {
  const b = document.createElement("i");
  const a = (i / 24) * 2 * Math.PI;
  b.style.left = 50 + 46 * Math.sin(a) + "%";
  b.style.top = 50 - 46 * Math.cos(a) + "%";
  $("bulbs").append(b);
}

/* ---------- Cánh mai, cánh đào rơi ---------- */
const ctx = $("petals").getContext("2d");
let W, H, petals = [];
const resize = () => { W = $("petals").width = innerWidth; H = $("petals").height = innerHeight; };
addEventListener("resize", resize);
resize();
const petal = (extra) => ({
  x: Math.random() * W, y: extra ? -Math.random() * H * 0.6 : Math.random() * H,
  r: 4 + Math.random() * 5, v: (extra ? 3 : 0.5) + Math.random() * (extra ? 4 : 0.9),
  s: Math.random() * 6, c: ["#ffd92e", "#ffe98a", "#ff9dbd"][Math.floor(Math.random() * 3)], extra,
});
function burst() { if (!reduced) for (let i = 0; i < 200; i++) petals.push(petal(true)); }
if (!reduced) {
  petals = Array.from({ length: 32 }, () => petal(false));
  const draw = () => {
    ctx.clearRect(0, 0, W, H);
    petals = petals.filter((p) => {
      p.y += p.v; p.x += Math.sin(p.s += 0.02) * 0.8;
      if (p.y > H + 10) { if (p.extra) return false; p.y = -10; p.x = Math.random() * W; }
      ctx.fillStyle = p.c;
      ctx.beginPath(); ctx.ellipse(p.x, p.y, p.r, p.r * 0.55, p.s, 0, 7); ctx.fill();
      return true;
    });
    requestAnimationFrame(draw);
  };
  draw();
}

show("login");
if (session) { $("code").value = session.code; login(session.ok ? "resume" : "login"); } // tiếp tục lượt đang dở
