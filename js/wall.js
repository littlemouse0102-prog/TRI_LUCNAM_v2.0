/* TRIATHLON LỤC NAM - TỦ CÚP (wall.js) — cần nạp sau js/api.js */
document.addEventListener("DOMContentLoaded", () => {
    const cabinet = document.querySelector(".achievement-cabinet");
    if (!cabinet) return;

    const RING_ORDER = [".top-center", ".top-right", ".mid-right", ".bot-right", ".bot-center", ".bot-left", ".mid-left", ".top-left", ".mid-center"];
    const POSITIONS = ["top-left", "top-center", "top-right", "mid-left", "mid-center", "mid-right", "bot-left", "bot-center", "bot-right"];
    const ORBIT_INTERVAL_MS = 5200;
    const ORBIT_DURATION_MS = 2600; // khớp CSS .is-orbiting
    const BG_LIST_KEY = "tln_wall_bgs_v2";
    const BG_IDX_KEY = "triathlon_wall_bg_index";

    const ls = {
        get: (k) => { try { return localStorage.getItem(k); } catch (_) { return null; } },
        set: (k, v) => { try { localStorage.setItem(k, v); } catch (_) { /* bỏ qua */ } }
    };

    let bgList = [];
    let bgIndex = parseInt(ls.get(BG_IDX_KEY) || "0", 10) || 0;
    let orbitTimer = null;
    let isOrbiting = false;

    // ---------- Hình nền ----------
    function applyBackground() {
        cabinet.style.backgroundImage = bgList.length
            ? `url("${encodeURI(bgList[bgIndex % bgList.length])}")`
            : "linear-gradient(180deg, #1e293b 0%, #0f172a 100%)";
    }

    const probe = (url) => new Promise((resolve) => {
        const img = new Image();
        img.onload = () => resolve(url);
        img.onerror = () => resolve(null);
        img.src = url;
    });

    // Danh sách ảnh nền được nhớ lại; chỉ dò (nền, không chặn giao diện) khi chưa có danh sách
    async function discoverBackgrounds() {
        const exts = ["jpg", "jpeg", "png", "webp"];
        const urls = ["jpg", "png", "webp"].map((e) => `avatars/wall/wall.${e}`);
        for (let i = 1; i <= 25; i++) {
            for (const p of ["wall", "bg", ""]) for (const e of exts) urls.push(`avatars/wall/${p}${i}.${e}`);
        }
        const found = [];
        for (let i = 0; i < urls.length; i += 12) {
            (await Promise.all(urls.slice(i, i + 12).map(probe))).forEach((u) => u && found.push(u));
        }
        return found;
    }

    // Danh sách ảnh nền được nhớ 7 ngày (kể cả khi rỗng) để không dò lại ~300 đường dẫn mỗi lần mở trang
    let bgCache = null;
    try { bgCache = JSON.parse(ls.get(BG_LIST_KEY) || "null"); } catch (_) { /* bỏ qua */ }
    if (bgCache && Array.isArray(bgCache.list)) bgList = bgCache.list;
    applyBackground();
    if (!bgCache || Date.now() - bgCache.t > 7 * 864e5) {
        const idle = window.requestIdleCallback || ((f) => setTimeout(f, 800));
        idle(async () => {
            bgList = await discoverBackgrounds();
            ls.set(BG_LIST_KEY, JSON.stringify({ t: Date.now(), list: bgList }));
            applyBackground();
        });
    }

    // ---------- Khung nút chung ----------
    const CHROME = `<a href="member.html" class="back-btn">←</a>
        <button type="button" id="change-bg-btn" class="change-bg-btn" title="Đổi hình nền tủ"><i class="fa-solid fa-image"></i></button>`;
    const showMessage = (text, color) => {
        cabinet.innerHTML = `${CHROME}<p style="color:${color};text-align:center;margin-top:100px">${text}</p>`;
        applyBackground();
    };

    cabinet.addEventListener("click", (e) => {
        if (e.target.closest("#change-bg-btn")) {
            e.stopPropagation();
            if (!bgList.length) return;
            bgIndex = (bgIndex + 1) % bgList.length;
            ls.set(BG_IDX_KEY, String(bgIndex));
            applyBackground();
        }
    });

    // Chạm vùng trống → thu nhỏ cúp đang phóng to
    document.addEventListener("click", () => {
        cabinet.querySelectorAll(".cup-slot.is-full-screen").forEach((el) => el.classList.remove("is-full-screen"));
    });

    // ---------- Hiệu ứng cúp ----------
    function syncSlotMask(slot) {
        const img = slot.querySelector(".avatar-img");
        if (!img) return;
        const apply = () => {
            const src = img.currentSrc || img.getAttribute("src");
            if (src && !src.includes("default.jpg")) slot.style.setProperty("--png-mask", `url("${src}")`);
            else slot.style.removeProperty("--png-mask");
        };
        if (img.complete && img.naturalWidth > 0) apply();
        else img.addEventListener("load", apply, { once: true });
    }

    function getActiveSlots() {
        const all = Array.from(cabinet.querySelectorAll(".cup-slot"));
        const ordered = [];
        for (const sel of RING_ORDER) {
            const f = all.find((el) => el.matches(sel));
            if (f) ordered.push(f);
        }
        for (const el of all) if (!ordered.includes(el)) ordered.push(el);
        return ordered.filter((s) => {
            if (s.classList.contains("is-full-screen")) return false;
            const img = s.querySelector(".avatar-img");
            return img && img.getAttribute("src") && img.style.display !== "none";
        });
    }

    function stepCircularOrbit() {
        if (isOrbiting) return;
        const slots = getActiveSlots();
        if (slots.length < 2) return;
        isOrbiting = true;

        const imgs = slots.map((s) => s.querySelector(".avatar-img"));
        const centers = slots.map((s) => {
            const r = s.getBoundingClientRect();
            return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
        });
        const snaps = imgs.map((img) => ({
            src: img.getAttribute("src"),
            alt: img.getAttribute("alt") || "",
            data: { ...img.dataset },
            revealed: img.closest(".cup-slot").classList.contains("is-revealed")
        }));

        imgs.forEach((img) => {
            img.style.transition = "none";
            img.style.transform = "translate3d(0,0,0)";
            img.classList.add("is-orbiting");
        });

        requestAnimationFrame(() => requestAnimationFrame(() => {
            imgs.forEach((img, i) => {
                const n = (i + 1) % slots.length;
                img.style.transition = "";
                img.style.transform = `translate3d(${centers[n].x - centers[i].x}px, ${centers[n].y - centers[i].y}px, 0)`;
            });
        }));

        setTimeout(() => {
            slots.forEach((slot, i) => {
                const n = (i + 1) % slots.length;
                const target = imgs[n], inc = snaps[i];
                target.style.transition = "none";
                target.classList.remove("is-orbiting");
                target.style.transform = "translate3d(0,0,0)";
                target.style.filter = "";
                target.setAttribute("src", inc.src);
                target.setAttribute("alt", inc.alt);
                Object.keys(target.dataset).forEach((k) => delete target.dataset[k]);
                Object.assign(target.dataset, inc.data);
                slots[n].classList.toggle("is-revealed", inc.revealed);
                syncSlotMask(slots[n]);
                void target.offsetWidth;
                target.style.transform = target.style.filter = target.style.transition = "";
            });
            isOrbiting = false;
        }, ORBIT_DURATION_MS);
    }

    const stopOrbit = () => { clearInterval(orbitTimer); orbitTimer = null; };
    const startOrbit = () => {
        stopOrbit();
        orbitTimer = setInterval(() => {
            if (!document.hidden && !cabinet.querySelector(".cup-slot.is-full-screen")) stepCircularOrbit();
        }, ORBIT_INTERVAL_MS);
    };
    document.addEventListener("visibilitychange", () => {
        if (!cabinet.querySelector(".cup-slot")) return;
        document.hidden ? stopOrbit() : startOrbit();
    });

    // ---------- Tạo ô cúp ----------
    function addSlot(medal, index) {
        const safe = medal.replace(/[^a-zA-Z0-9._-]/g, "");
        if (!safe) return;
        const file = safe.includes(".") ? safe : `${safe}.png`;
        const slot = document.createElement("div");
        slot.className = `cup-slot ${POSITIONS[index] || "bot-right"}`;
        const img = new Image();
        img.className = "avatar-img";
        img.alt = "Huy chương";
        img.addEventListener("error", () => { if (!img.dataset.failed) { img.dataset.failed = "1"; img.src = "avatars/default.jpg"; } });
        img.src = `avatars/cup/${encodeURIComponent(file)}`;
        slot.appendChild(img);

        const shine = document.createElement("span");
        shine.className = "avatar-shine";
        shine.setAttribute("aria-hidden", "true");
        slot.appendChild(shine);
        syncSlotMask(slot);

        let tapTimer = null;
        slot.addEventListener("click", (e) => {
            e.stopPropagation();
            if (slot.classList.contains("is-full-screen")) {
                clearTimeout(tapTimer); tapTimer = null;
                slot.classList.remove("is-full-screen");
            } else if (tapTimer) {
                clearTimeout(tapTimer); tapTimer = null;
                cabinet.querySelectorAll(".cup-slot.is-full-screen").forEach((el) => el.classList.remove("is-full-screen"));
                slot.classList.add("is-revealed", "is-full-screen");
            } else {
                tapTimer = setTimeout(() => { tapTimer = null; slot.classList.toggle("is-revealed"); }, 240);
            }
        });
        cabinet.appendChild(slot);
    }

    // ---------- Dữ liệu ----------
    let user = null;
    try { user = JSON.parse(ls.get("triathlon_user") || "null"); } catch (_) { /* bỏ qua */ }
    const userId = user && String(user.id || user.ID || user.ms || user.ma || "").trim().toLowerCase();
    if (!userId) return showMessage("Vui lòng đăng nhập!", "white");

    cabinet.innerHTML = '<div class="loading-spinner">Đang tải huy chương...</div>';
    let rendered = "";

    function render(res) {
        const list = res.users || res.data || [];
        const me = Array.isArray(list) && list.find((m) => String(m.id || m.ID || m.ms || m.ma || "").trim().toLowerCase() === userId);
        if (!me) return showMessage("Không tìm thấy dữ liệu cá nhân.", "white");

        const medals = String(me.medal || "").split(",").map((m) => m.trim()).filter(Boolean);
        const sig = medals.join(",");
        if (sig === rendered) return; // không đổi → không vẽ lại, không giật animation
        rendered = sig;

        stopOrbit();
        cabinet.innerHTML = CHROME;
        applyBackground();
        medals.forEach(addSlot);
        if (medals.length > 1) startOrbit();
    }

    loadCached("getDashboard", {}, render).then((res) => {
        if (!res || !res.success) showMessage("Lỗi tải dữ liệu vinh danh!", "#EF4444");
    }).catch(() => showMessage("Lỗi tải dữ liệu vinh danh!", "#EF4444"));
});