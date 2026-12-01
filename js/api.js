/**
 * ==========================================
 * TRIATHLON LỤC NAM - CORE API + TIỆN ÍCH DÙNG CHUNG (api.js)
 * Tải trên mọi trang (defer). Tiện ích dùng chung nằm trong đối tượng TLN.
 * ==========================================
 */

const APPS_SCRIPT_URL = "https://script.google.com/macros/s/AKfycbxZE-xrzeiJUWscBaOF5zplTp3kPShJL5FjB7hhf-bxUkhCWd4B3cYj9sX1bCs4zi9dcQ/exec";

(function () {
    "use strict";

    const CACHEABLE_ACTIONS = new Set(["getDashboard", "getRankings", "getMemberList"]);
    const MUTATION_ACTIONS = new Set([
        "addActivity", "editActivity", "deleteActivity",
        "addMember", "resetPin", "updateMember"
    ]);
    const REQUEST_TIMEOUT_MS = 25000;
    const CACHE_PREFIX = "cache_";

    const LS = {
        get(k) { try { return localStorage.getItem(k); } catch (_) { return null; } },
        set(k, v) { try { localStorage.setItem(k, v); } catch (_) { /* bỏ qua */ } }
    };

    /* ==================== CACHE & GỌI API ==================== */

    const cacheKeyOf = (action, payload) => `${CACHE_PREFIX}${action}_${JSON.stringify(payload)}`;

    function readCache(key) {
        try {
            const o = JSON.parse(localStorage.getItem(key));
            return o && o.t && o.d ? o : null;
        } catch (_) {
            return null;
        }
    }

    function writeCache(key, data) {
        const value = JSON.stringify({ t: Date.now(), d: data });
        try {
            localStorage.setItem(key, value);
        } catch (_) {
            clearSystemCache();
            try { localStorage.setItem(key, value); } catch (__) { /* bỏ qua */ }
        }
    }

    function clearSystemCache() {
        try {
            for (let i = localStorage.length - 1; i >= 0; i--) {
                const key = localStorage.key(i);
                if (key && key.startsWith(CACHE_PREFIX)) localStorage.removeItem(key);
            }
        } catch (_) { /* bỏ qua */ }
    }

    async function postToServer(action, body, retries) {
        for (let attempt = 0; ; attempt++) {
            const ctrl = new AbortController();
            const timer = setTimeout(() => ctrl.abort(), REQUEST_TIMEOUT_MS);
            try {
                const res = await fetch(APPS_SCRIPT_URL, {
                    method: "POST",
                    headers: { "Content-Type": "text/plain" },
                    body: JSON.stringify({ action, ...body }),
                    signal: ctrl.signal
                });
                if (!res.ok) throw new Error(`HTTP ${res.status}`);
                return JSON.parse(await res.text());
            } catch (err) {
                if (attempt >= retries) throw err;
                await new Promise((r) => setTimeout(r, 800));
            } finally {
                clearTimeout(timer);
            }
        }
    }

    const inflight = new Map();

    async function callSystemAPI(action, data = {}, cacheDurationMinutes = 3) {
        const { forceRefresh, ...payload } = data || {};
        const cacheable = CACHEABLE_ACTIONS.has(action);
        const key = cacheKeyOf(action, payload);

        if (cacheable && !forceRefresh) {
            const hit = readCache(key);
            if (hit && Date.now() - hit.t < cacheDurationMinutes * 60000) return hit.d;
        }

        const flightKey = cacheable ? key + (forceRefresh ? "|force" : "") : null;
        if (flightKey && inflight.has(flightKey)) return inflight.get(flightKey);

        const job = (async () => {
            try {
                const body = forceRefresh ? { ...payload, forceRefresh: true } : payload;
                const result = await postToServer(action, body, cacheable ? 1 : 0);
                if (result && result.success) {
                    if (cacheable) writeCache(key, result);
                    else if (MUTATION_ACTIONS.has(action)) clearSystemCache();
                }
                return result;
            } catch (error) {
                console.error("❌ Lỗi API:", error);
                if (cacheable) {
                    const stale = readCache(key);
                    if (stale) return stale.d;
                }
                return { success: false, msg: "Lỗi kết nối server" };
            } finally {
                if (flightKey) inflight.delete(flightKey);
            }
        })();

        if (flightKey) inflight.set(flightKey, job);
        return job;
    }

    /** Hiển thị ngay từ cache rồi cập nhật ngầm. render(result, fromCache). */
    async function loadCached(action, data = {}, render, cacheDurationMinutes = 3) {
        const { forceRefresh, ...payload } = data || {};
        const hit = forceRefresh ? null : readCache(cacheKeyOf(action, payload));

        if (hit) {
            render(hit.d, true);
            if (Date.now() - hit.t < cacheDurationMinutes * 60000) return hit.d;
        }

        const fresh = await callSystemAPI(action, data, 0);
        if (fresh && fresh.success && (!hit || JSON.stringify(fresh) !== JSON.stringify(hit.d))) {
            render(fresh, false);
        }
        return fresh;
    }

    const uploadActivityData = (activityData) => callSystemAPI("addActivity", activityData, 0);

    function getCurrentUser() {
        try {
            return JSON.parse(localStorage.getItem("triathlon_user")) || null;
        } catch (err) {
            console.error("Lỗi đọc LocalStorage:", err);
            return null;
        }
    }

    /* ==================== TIỆN ÍCH DÙNG CHUNG (TLN) ==================== */

    const TLN = {};
    const ESC = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };

    TLN.escapeHtml = (t) => String(t ?? "").replace(/[&<>"']/g, (c) => ESC[c]);

    /** Đọc số kiểu Việt Nam/quốc tế: "1.234,5" | "12,5" | 12.5 -> số. */
    TLN.parseNum = (v) => {
        if (v === undefined || v === null || v === "") return 0;
        if (typeof v === "number") return Number.isFinite(v) ? v : 0;
        let s = String(v).trim().replace(/[^0-9.,-]/g, "");
        if (s.includes(".") && s.includes(",")) {
            s = s.indexOf(".") < s.indexOf(",") ? s.replace(/\./g, "").replace(",", ".") : s.replace(/,/g, "");
        } else if (s.includes(",")) {
            s = s.replace(",", ".");
        }
        const n = parseFloat(s);
        return Number.isFinite(n) ? n : 0;
    };

    TLN.fmtDateTime = (raw) => {
        if (!raw) return "Hôm nay";
        const d = new Date(raw);
        if (isNaN(d)) return String(raw);
        const p = (n) => String(n).padStart(2, "0");
        return `${p(d.getHours())}:${p(d.getMinutes())} ${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()}`;
    };

    /** Điểm IM: bơi (mét) x0,008 | đạp (km) x0,6 | chạy (km) x1,4 */
    TLN.calcPoints = (swimM, bikeKm, runKm) => swimM * 0.008 + bikeKm * 0.6 + runKm * 1.4;

    TLN.debounce = (fn, ms = 200) => {
        let t;
        return (...args) => { clearTimeout(t); t = setTimeout(() => fn(...args), ms); };
    };

    /** Vẽ danh sách theo từng đợt (không đổ cả nghìn dòng vào DOM) + nút "Xem thêm". */
    TLN.renderPaged = (container, items, htmlFn, pageSize = 30, emptyHtml = "") => {
        if (!container) return;
        container.innerHTML = "";
        if (!items.length) { container.innerHTML = emptyHtml; return; }

        let shown = 0;
        const btn = document.createElement("button");
        btn.type = "button";
        btn.style.cssText = "width:100%;padding:10px;margin-top:8px;border:none;border-radius:10px;" +
            "background:var(--light);color:var(--primary);font-weight:600;cursor:pointer";

        const next = () => {
            const slice = items.slice(shown, shown + pageSize);
            shown += slice.length;
            btn.remove();
            container.insertAdjacentHTML("beforeend", slice.map(htmlFn).join(""));
            if (shown < items.length) {
                btn.textContent = `Xem thêm (${items.length - shown})`;
                container.appendChild(btn);
            }
        };
        btn.addEventListener("click", next);
        next();
    };

    /* ---------- Avatar ---------- */
    TLN.FALLBACK_AVATAR = "data:image/svg+xml;utf8," + encodeURIComponent(
        `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 80"><rect width="80" height="80" rx="40" fill="#e2e8f0"/>` +
        `<circle cx="40" cy="31" r="14" fill="#94a3b8"/><path d="M16 68c4-13 15-19 24-19s20 6 24 19" fill="#94a3b8"/></svg>`
    );

    TLN.avatarUrl = (rawVal) => {
        if (!rawVal) return TLN.FALLBACK_AVATAR;
        let path = String(rawVal).trim();
        if (/^(https?:|data:)/i.test(path)) return path;
        path = path.replace(/^\/+/, "");

        if (!path.includes("/") && /\.(png|jpe?g|webp|gif|svg)$/i.test(path)) {
            return /^triln\.png$/i.test(path) ? "avatars/triln.png" : `avatars/${path}`;
        }
        if (!path.includes("/")) {
            return `avatars/avatar/${path.replace(/^TL0+(\d+)$/i, "TL$1").toUpperCase()}.jpg`;
        }
        if (/^avatars\/[^/]+$/i.test(path) && !/^(triln|default)\./i.test(path.replace(/^avatars\//i, ""))) {
            return path.replace(/^avatars\//i, "avatars/avatar/");
        }
        return path;
    };

    TLN.attachAvatar = (img, raw) => {
        if (!img) return;
        img.onerror = function () { this.onerror = null; this.src = TLN.FALLBACK_AVATAR; };
        img.src = TLN.avatarUrl(raw);
    };

    /* ---------- Theme ---------- */
    const THEME_COLORS = {
        1: "#71717a", 2: "#475569", 3: "#059669", 4: "#4f46e5", 5: "#7c3aed", 6: "#e11d48", 7: "#d97706",
        8: "#0891b2", 9: "#0284c7", 10: "#0d9488", 11: "#c026d3", 12: "#65a30d", 13: "#ea580c",
        14: "#dc2626", 15: "#ca8a04", 16: "#9333ea", 17: "#0f172a", 18: "#3b82f6", 19: "#581c87", 20: "#78350f"
    };

    function normTheme(t) {
        if (!t || t === "default") return "1";
        const m = String(t).match(/\d+/);
        const n = m ? Number(m[0]) : 0;
        return n >= 1 && n <= 20 ? String(n) : "1";
    }

    TLN.applyTheme = (name) => {
        const id = normTheme(name);
        document.documentElement.setAttribute("data-theme", id);
        if (document.body) document.body.setAttribute("data-theme", id);

        let link = document.getElementById("dynamic-theme-css");
        if (!link) {
            link = document.createElement("link");
            link.id = "dynamic-theme-css";
            link.rel = "stylesheet";
            document.head.appendChild(link);
        }
        const href = `css/theme/${id}.css`;
        if (link.getAttribute("href") !== href) link.setAttribute("href", href);

        const dot = document.querySelector(".theme-current-color");
        if (dot) dot.style.background = THEME_COLORS[id];
        document.querySelectorAll("#themeDropdown [data-theme]").forEach((b) =>
            b.classList.toggle("active", normTheme(b.dataset.theme) === id));
    };

    TLN.setTheme = (name) => {
        const id = normTheme(name);
        LS.set("app_theme", id);
        TLN.applyTheme(id);
        const dd = document.getElementById("themeDropdown");
        if (dd) dd.classList.remove("show");
    };

    /** force = true: luôn áp theme (mặc định theme 1) dù chưa lưu gì. */
    TLN.initTheme = (force) => {
        const saved = LS.get("app_theme");
        if (saved || force) {
            const id = normTheme(saved);
            LS.set("app_theme", id);
            TLN.applyTheme(id);
        }
    };

    /* ---------- Độ trong suốt ---------- */
    function normGlass(l) {
        if (l === null || l === undefined || l === "") return "2";
        const n = Number(l);
        return Number.isNaN(n) ? "2" : String(Math.min(4, Math.max(0, Math.trunc(n))));
    }

    TLN.applyGlass = (level) => {
        const v = normGlass(level);
        document.documentElement.setAttribute("data-glass-level", v);
        if (document.body) document.body.setAttribute("data-glass-level", v);
        const badge = document.getElementById("glassLevelBadge");
        if (badge) badge.textContent = v;
        document.querySelectorAll(".glass-step-btn").forEach((b) => b.classList.toggle("active", b.dataset.level === v));
    };

    TLN.setGlass = (level) => {
        const v = normGlass(level);
        LS.set("tln_glass_level", v);
        TLN.applyGlass(v);
        const dd = document.getElementById("glassLevelDropdown");
        if (dd) dd.classList.remove("show");
    };

    /* ---------- Đăng xuất & menu ---------- */
    TLN.logout = () => {
        try { localStorage.removeItem("triathlon_user"); } catch (_) { /* bỏ qua */ }
        clearSystemCache();
        try { sessionStorage.clear(); } catch (_) { /* bỏ qua */ }
        window.location.href = "index.html";
    };

    /** Ẩn nút ADMIN trên thanh menu với người không phải ADMIN. */
    TLN.initRoleNav = () => {
        const u = getCurrentUser();
        const role = String((u && (u.role || u.role2)) || "").trim().toUpperCase();
        if (role === "ADMIN") return;
        document.querySelectorAll('.bottom-nav a[href="admin.html"]:not(.active)')
            .forEach((a) => { a.style.display = "none"; });
    };

    /* ---------- Tự chạy trên mọi trang ---------- */
    function initAppearance() {
        TLN.applyGlass(LS.get("tln_glass_level") ?? "2");
        TLN.initTheme(false);
        TLN.initRoleNav();
    }
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", initAppearance);
    else initAppearance();

    window.addEventListener("storage", (e) => {
        if (e.key === "tln_glass_level") TLN.applyGlass(e.newValue);
        else if (e.key === "app_theme") TLN.applyTheme(e.newValue);
    });

    /* ==================== XUẤT RA PHẠM VI TOÀN CỤC ==================== */
    window.TLN = TLN;
    window.callSystemAPI = callSystemAPI;
    window.loadCached = loadCached;
    window.uploadActivityData = uploadActivityData;
    window.getCurrentUser = getCurrentUser;
    window.clearSystemCache = clearSystemCache;
    // Tên cũ vẫn dùng được
    window.setTheme = TLN.setTheme;
    window.loadThemeCss = TLN.applyTheme;
    window.setGlassLevel = TLN.setGlass;
    window.applyGlassLevel = TLN.setGlass;
})();