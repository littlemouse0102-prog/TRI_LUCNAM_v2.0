/* TRIATHLON LỤC NAM - BẢNG TIN (js/feed.js) — nạp bằng <script type="module"> */
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-app.js";
import { getDatabase, ref, push, set, update, remove, onValue, query, limitToLast } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-database.js";

const UPLOAD_IMAGE_API = "https://script.google.com/macros/s/AKfycbyfuMUv4GfcAI2i83zHNjzCLQoaSNPDYo1DarTheRJO4K8B0lEQTIKXxZUorJKZFoFO/exec";
const PAGE_SIZE = 20;
const MAX_FILES = 6;
const MEMBERS_KEY = "tln_feed_members";
const MEMBERS_TTL = 10 * 60 * 1000;

const db = getDatabase(initializeApp({ databaseURL: "https://triathlonlucnam-default-rtdb.firebaseio.com" }));
const $ = (id) => document.getElementById(id);
const ESC = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
const esc = (t) => String(t ?? "").replace(/[&<>"']/g, (c) => ESC[c]);
const ls = {
    get: (k) => { try { return localStorage.getItem(k); } catch (_) { return null; } },
    set: (k, v) => { try { localStorage.setItem(k, v); } catch (_) { /* bỏ qua */ } }
};

// ---------- Bảng định danh tên → mã ----------
const membersMap = {
    "QUÂN": "TL1", "TL1": "TL1", "TL01": "TL1", "QUANG": "TL2", "TL2": "TL2", "TL02": "TL2",
    "HƯNG": "TL3", "VŨ VĂN HƯNG": "TL3", "TL3": "TL3", "TL03": "TL3",
    "HÙNG": "TL4", "VĂN HÙNG": "TL4", "TL4": "TL4", "TL04": "TL4",
    "MẠNH": "TL5", "VĂN MẠNH": "TL5", "TL5": "TL5", "TL05": "TL5",
    "HỒNG": "TL6", "HỒNG MAI": "TL6", "TL6": "TL6", "TL06": "TL6",
    "CHIẾN": "TL7", "TL7": "TL7", "TL07": "TL7"
};
const idCache = new Map();

function mergeMembers(users) {
    users.forEach((u) => {
        const id = String(u.id || "").trim().toUpperCase();
        const full = String(u.name || "").trim().toUpperCase();
        if (!id || !full) return;
        membersMap[full] = id;
        const short = full.split(/\s+/).pop();
        if (short && !membersMap[short]) membersMap[short] = id;
    });
    idCache.clear();
}

function memberIdFromName(name) {
    const s = String(name || "").trim().toUpperCase();
    if (!s) return "";
    if (idCache.has(s)) return idCache.get(s);
    let id = /^TL\d+$/.test(s) ? s : membersMap[s] || "";
    if (!id) {
        for (const [k, v] of Object.entries(membersMap)) if (s.includes(k) || k.includes(s)) { id = v; break; }
    }
    idCache.set(s, id);
    return id;
}

// Dùng cache 10 phút, không chặn việc hiện bảng tin
async function loadMembers() {
    try {
        const c = JSON.parse(ls.get(MEMBERS_KEY) || "null");
        if (c && Array.isArray(c.u)) {
            mergeMembers(c.u);
            if (Date.now() - c.t < MEMBERS_TTL) return false;
        }
    } catch (_) { /* bỏ qua */ }
    try {
        const data = await (await fetch(`${UPLOAD_IMAGE_API}?action=getDashboard`)).json();
        if (data && data.success && Array.isArray(data.users)) {
            const u = data.users.map((x) => ({ id: x.id, name: x.name }));
            ls.set(MEMBERS_KEY, JSON.stringify({ t: Date.now(), u }));
            mergeMembers(u);
            return true;
        }
    } catch (err) {
        console.warn("Không tải được danh sách thành viên:", err.message);
    }
    return false;
}

// ---------- Người dùng hiện tại ----------
function initialUserName() {
    const saved = (ls.get("tri_user_name") || "").trim();
    if (saved) return saved;
    try {
        const u = JSON.parse(ls.get("triathlon_user") || "null");
        if (u && u.name) return String(u.name).trim();
    } catch (_) { /* bỏ qua */ }
    return "";
}
let currentUser = initialUserName();
const safeKey = () => currentUser.replace(/[.#$\[\]\/]/g, "_");
const sameUser = (a) => String(a || "").trim().toLowerCase() === currentUser.trim().toLowerCase();

function avatarHtml(name) {
    const s = String(name || "").trim().toUpperCase();
    const id = memberIdFromName(s);
    const src = id ? `avatars/avatar/${encodeURIComponent(id)}.jpg` : "avatars/default.jpg";
    return `<img src="${src}" alt="${esc(s)}" loading="lazy" data-ch="${esc(s.charAt(0) || "?")}">`;
}

// Ảnh lỗi: thử default.png rồi tới chữ cái đầu (một listener cho toàn trang)
document.addEventListener("error", (e) => {
    const img = e.target;
    if (img.tagName !== "IMG" || img.dataset.ch === undefined) return;
    if (!img.dataset.step) { img.dataset.step = "1"; img.src = "avatars/default.png"; }
    else if (img.parentNode) img.parentNode.textContent = img.dataset.ch;
}, true);

function initUser() {
    if (!currentUser) {
        currentUser = (prompt("Nhập tên hiển thị của anh (VD: Hưng, Văn Hùng, Mạnh...):") || "Thành viên").trim();
        ls.set("tri_user_name", currentUser);
    }
    const badge = $("currentUserBadge"), av = $("myAvatar");
    if (badge) badge.textContent = `👤 ${currentUser}`;
    if (av) av.innerHTML = avatarHtml(currentUser);
}

window.changeUser = function () {
    const n = prompt("Đổi tên hiển thị:", currentUser);
    if (n && n.trim()) {
        currentUser = n.trim();
        ls.set("tri_user_name", currentUser);
        location.reload();
    }
};

window.addEventListener("storage", (e) => {
    if (e.key === "app_theme" && e.newValue) {
        const l = $("dynamic-theme-css"), n = Number(e.newValue);
        if (l) l.href = `css/theme/${n >= 1 && n <= 20 ? n : 1}.css`;
    }
    if (e.key === "tri_user_name" && e.newValue) { currentUser = e.newValue; initUser(); renderFeed(); }
});

// ---------- Chọn & nén ảnh ----------
let selectedFiles = [];

window.handleFilesSelect = function (event) {
    const files = Array.from(event.target.files);
    if (!files.length) return;
    if (selectedFiles.length + files.length > MAX_FILES) {
        alert(`Anh chỉ có thể chọn tối đa ${MAX_FILES} ảnh trong 1 bài viết nhé!`);
        event.target.value = "";
        return;
    }
    selectedFiles.push(...files);
    event.target.value = "";
    renderPreviews();
};

function renderPreviews() {
    const box = $("previewBox"), grid = $("previewGrid");
    if (!box || !grid) return;
    grid.querySelectorAll("img").forEach((i) => URL.revokeObjectURL(i.src));
    box.style.display = selectedFiles.length ? "block" : "none";
    grid.innerHTML = selectedFiles.map((f, i) =>
        `<div class="preview-item"><img src="${URL.createObjectURL(f)}"><button type="button" class="remove-img-btn" data-remove="${i}">✕</button></div>`
    ).join("");
}
window.removeSelectedFile = (i) => { selectedFiles.splice(i, 1); renderPreviews(); };

async function compressImage(file, maxWidth = 900, quality = 0.75) {
    const bmp = await createImageBitmap(file);
    const scale = Math.min(1, maxWidth / bmp.width);
    const c = document.createElement("canvas");
    c.width = Math.round(bmp.width * scale);
    c.height = Math.round(bmp.height * scale);
    c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
    if (bmp.close) bmp.close();
    return c.toDataURL("image/jpeg", quality);
}

async function uploadImage(file) {
    const imageBase64 = await compressImage(file);
    const res = await fetch(UPLOAD_IMAGE_API, { method: "POST", body: JSON.stringify({ action: "uploadImageOnly", imageBase64 }) });
    const data = await res.json();
    return data.imageUrl || null;
}

const postsRef = ref(db, "posts");

window.createPost = async function () {
    const cap = $("captionInput");
    const caption = cap.value.trim();
    if (!caption && !selectedFiles.length) return alert("Hãy viết gì đó hoặc chọn ít nhất một ảnh nhé anh!");

    const btn = $("btnPost");
    btn.disabled = true;
    btn.textContent = "Đang đăng...";
    try {
        // Tải các ảnh song song thay vì lần lượt
        const urls = (await Promise.all(selectedFiles.map(uploadImage))).filter(Boolean);
        if (selectedFiles.length && !urls.length && !caption) throw new Error("upload");
        await set(push(postsRef), {
            author: currentUser, caption,
            imageUrl: urls.length === 1 ? urls[0] : "",
            imageUrls: urls, timestamp: Date.now(), likes: {}, comments: {}
        });
        cap.value = "";
        selectedFiles = [];
        renderPreviews();
    } catch (err) {
        console.error(err);
        alert("Lỗi khi đăng bài, anh kiểm tra lại nhé!");
    } finally {
        btn.disabled = false;
        btn.textContent = "Đăng";
    }
};

// ---------- Xem ảnh & thời gian ----------
window.openImageViewer = (src) => {
    const m = $("imageViewerModal"), i = $("fullImage");
    if (m && i) { i.src = src; m.style.display = "flex"; }
};
window.closeImageViewer = () => { const m = $("imageViewerModal"); if (m) m.style.display = "none"; };

function formatTime(ts) {
    const d = Math.floor((Date.now() - ts) / 1000);
    if (d < 60) return "Vừa xong";
    if (d < 3600) return `${Math.floor(d / 60)} phút trước`;
    if (d < 86400) return `${Math.floor(d / 3600)} giờ trước`;
    const t = new Date(ts);
    return `${t.getDate()}/${t.getMonth() + 1} lúc ${t.getHours()}:${String(t.getMinutes()).padStart(2, "0")}`;
}

// ---------- Render ----------
let postsData = null;
let limit = PAGE_SIZE;
let unsub = null;

function postHtml(post) {
    const pid = esc(post.id);
    const likes = post.likes || {};
    const likeCount = Object.keys(likes).length;
    const liked = !!likes[safeKey()];

    let imgs = post.imageUrls || [];
    if (!imgs.length && post.imageUrl) imgs = [post.imageUrl];
    let images = "";
    if (imgs.length) {
        const grid = imgs.length === 1 ? "grid-1" : imgs.length === 2 ? "grid-2" : imgs.length === 3 ? "grid-3" : "grid-more";
        images = `<div class="post-images-grid ${grid}">${imgs.slice(0, 4).map((u, i) =>
            `<div class="grid-img-item" data-view="${esc(u)}"><img src="${esc(u)}" loading="lazy">${
                imgs.length > 4 && i === 3 ? `<div class="more-overlay">+${imgs.length - 4}</div>` : ""}</div>`).join("")}</div>`;
    }

    const comments = Object.entries(post.comments || {}).map(([cid, c]) => ({ cid, ...c }));
    const owner = sameUser(post.author);

    const cmtHtml = comments.map((c) => `
        <div class="comment-item" data-cid="${esc(c.cid)}">
            <div class="comment-avatar">${avatarHtml(c.author)}</div>
            <div class="comment-content-wrap">
                <div class="comment-bubble">
                    <div class="comment-author">${esc(c.author)}</div>
                    <div class="comment-text">${esc(c.text)}</div>
                </div>
                <div class="comment-footer-row">
                    <span>${esc(formatTime(c.timestamp))}</span>
                    ${sameUser(c.author) ? `<button type="button" class="comment-action-link" data-act="edit-cmt">Sửa</button>
                    <button type="button" class="comment-action-link" style="color:#dc2626" data-act="del-cmt">Xóa</button>` : ""}
                </div>
            </div>
        </div>`).join("");

    return `<div class="post-card" data-pid="${pid}">
        <div class="post-header">
            <div class="post-user-meta">
                <div class="avatar">${avatarHtml(post.author)}</div>
                <div class="post-info"><h3>${esc(post.author)}</h3><span>${esc(formatTime(post.timestamp))} • 🌍</span></div>
            </div>
            ${owner ? `<div class="post-options-menu">
                <button type="button" class="options-btn" data-act="menu"><i class="fa-solid fa-ellipsis"></i></button>
                <div class="options-dropdown" id="menu-${pid}">
                    <button type="button" class="dropdown-item" data-act="edit"><i class="fa-solid fa-pen"></i> Sửa bài</button>
                    <button type="button" class="dropdown-item delete" data-act="del"><i class="fa-solid fa-trash"></i> Xóa bài</button>
                </div></div>` : ""}
        </div>
        ${post.caption ? `<div class="post-caption">${esc(post.caption)}</div>` : ""}
        ${images}
        <div class="post-stats"><span>${likeCount ? `👍 ${likeCount}` : ""}</span><span>${comments.length ? `${comments.length} bình luận` : ""}</span></div>
        <div class="post-actions">
            <button type="button" class="action-btn ${liked ? "liked" : ""}" data-act="like" data-liked="${liked}">${liked ? "👍 Đã thích" : "👍 Thích"}</button>
            <button type="button" class="action-btn" data-act="focus">💬 Bình luận</button>
        </div>
        <div class="comments-section">
            ${cmtHtml}
            <div class="comment-input-box">
                <div class="avatar comment-avatar">${avatarHtml(currentUser)}</div>
                <input type="text" class="comment-input" placeholder="Viết bình luận...">
                <button type="button" class="btn-send-cmt" data-act="send">Gửi</button>
            </div>
        </div>
    </div>`;
}

function renderFeed() {
    const feed = $("newsfeed");
    if (!feed || postsData === null) return;
    if (!postsData) {
        feed.innerHTML = "<p style='text-align:center;padding:30px;color:#65676b'>Chưa có bài đăng nào. Anh em mở hàng đi nào!</p>";
        return;
    }

    // Giữ nội dung bình luận đang gõ dở & vị trí cuộn khi có cập nhật realtime
    const drafts = {};
    feed.querySelectorAll(".post-card").forEach((card) => {
        const v = card.querySelector(".comment-input");
        if (v && v.value) drafts[card.dataset.pid] = v.value;
    });
    const focusedPid = document.activeElement && document.activeElement.closest && document.activeElement.closest(".post-card")?.dataset.pid;

    const posts = Object.entries(postsData).map(([id, v]) => ({ id, ...v })).reverse();
    feed.innerHTML = posts.map(postHtml).join("") +
        (posts.length >= limit ? `<button type="button" class="action-btn" data-act="more" style="width:100%;margin:12px 0">Xem bài cũ hơn</button>` : "");

    feed.querySelectorAll(".post-card").forEach((card) => {
        const input = card.querySelector(".comment-input");
        if (input && drafts[card.dataset.pid]) input.value = drafts[card.dataset.pid];
        if (input && card.dataset.pid === focusedPid && drafts[card.dataset.pid]) input.focus();
    });
}

function subscribe() {
    if (unsub) unsub();
    unsub = onValue(query(postsRef, limitToLast(limit)), (snap) => {
        postsData = snap.val() || false; // false = chưa có bài nào
        renderFeed();
    });
}

// ---------- Sự kiện (một listener cho toàn bộ bảng tin) ----------
async function guarded(fn, msg) {
    try { await fn(); } catch (err) { console.error(err); alert(msg); }
}

function sendComment(card) {
    const input = card.querySelector(".comment-input");
    const text = input.value.trim();
    if (!text) return;
    input.value = "";
    set(push(ref(db, `posts/${card.dataset.pid}/comments`)), { author: currentUser, text, timestamp: Date.now() });
}

document.addEventListener("click", (e) => {
    // Đóng menu 3 chấm khi bấm ra ngoài
    if (!e.target.closest(".post-options-menu")) {
        document.querySelectorAll(".options-dropdown.show").forEach((d) => d.classList.remove("show"));
    }

    const rm = e.target.closest("[data-remove]");
    if (rm) return window.removeSelectedFile(Number(rm.dataset.remove));

    const view = e.target.closest("[data-view]");
    if (view) return window.openImageViewer(view.dataset.view);

    const btn = e.target.closest("[data-act]");
    const card = btn && btn.closest(".post-card");
    if (!btn) return;
    const act = btn.dataset.act;

    if (act === "more") { limit += PAGE_SIZE; return subscribe(); }
    if (!card) return;
    const pid = card.dataset.pid;
    const post = postsData && postsData[pid];

    switch (act) {
        case "menu": card.querySelector(".options-dropdown").classList.toggle("show"); break;
        case "edit": {
            const n = prompt("Chỉnh sửa nội dung bài viết:", (post && post.caption) || "");
            if (n !== null) guarded(() => update(ref(db, `posts/${pid}`), { caption: n.trim() }), "Không thể sửa bài viết.");
            break;
        }
        case "del":
            if (confirm("Anh có chắc chắn muốn xóa bài viết này không?")) guarded(() => remove(ref(db, `posts/${pid}`)), "Không thể xóa bài viết.");
            break;
        case "like":
            set(ref(db, `posts/${pid}/likes/${safeKey()}`), btn.dataset.liked === "true" ? null : true);
            break;
        case "focus": card.querySelector(".comment-input").focus(); break;
        case "send": sendComment(card); break;
        case "edit-cmt": {
            const cid = btn.closest(".comment-item").dataset.cid;
            const cur = post && post.comments && post.comments[cid] ? post.comments[cid].text : "";
            const n = prompt("Chỉnh sửa bình luận:", cur);
            if (n && n.trim()) guarded(() => update(ref(db, `posts/${pid}/comments/${cid}`), { text: n.trim() }), "Không thể sửa bình luận.");
            break;
        }
        case "del-cmt": {
            const cid = btn.closest(".comment-item").dataset.cid;
            if (confirm("Xóa bình luận này?")) guarded(() => remove(ref(db, `posts/${pid}/comments/${cid}`)), "Không thể xóa bình luận.");
            break;
        }
    }
});

document.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && e.target.classList && e.target.classList.contains("comment-input")) {
        sendComment(e.target.closest(".post-card"));
    }
});

// ---------- Khởi chạy ----------
function start() {
    loadMembers().then((changed) => { if (changed) { initUser(); renderFeed(); } });
    initUser();
    subscribe();
}
if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
else start();