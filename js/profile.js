/**
 * profile.js - Hồ sơ vận động viên: tab, biểu đồ, hoạt động, thành tích
 * Phụ thuộc: js/api.js (TLN, loadCached, getCurrentUser)
 */
(function () {
    "use strict";

    const { escapeHtml: esc, parseNum, fmtDateTime, calcPoints, renderPaged } = TLN;
    const $ = (id) => document.getElementById(id);
    const lower = (v) => String(v ?? "").trim().toLowerCase();

    let clubMembers = [];
    let loggedInUser = null;
    let viewedMember = null;
    let activities = [];
    let achievements = [];
    let activeSport = "all";

    const FALLBACK_USER = { id: "TL3", name: "Hưng Vũ", location: "Lục Nam" };
    const EMPTY_BOX = (msg) =>
        `<div style="text-align:center;color:var(--text-secondary);padding:25px;background:var(--white);border-radius:12px;box-shadow:0 1px 3px rgba(0,0,0,.05)">${msg}</div>`;

    /* ---------- Chuẩn hóa dữ liệu ---------- */
    function mapMember(item) {
        const swim = parseNum(item.swim), bike = parseNum(item.bike), run = parseNum(item.run);
        let points = parseNum(item.points);
        if (!points) points = calcPoints(swim, bike, run);
        return {
            id: String(item.id ?? "").trim(),
            name: String(item.name ?? "").trim(),
            location: item.location || "Lục Nam",
            swim, bike, run,
            points: Math.round(points),
            rank: item.rank ?? "--",
            cup: parseNum(item.cup ?? item.cups)
        };
    }

    function applyData(res) {
        const keepId = viewedMember?.id ?? loggedInUser.id;

        if (res) {
            activities = (res.activities || [])
                .map((a) => {
                    const note = String(a.note || a.chiTiet || a.ghiChu || "");
                    return {
                        a, note,
                        noteLower: note.toLowerCase(),
                        t: Date.parse(a.date) || 0,
                        uid: lower(a.userId || a.id),
                        nm: lower(a.name)
                    };
                })
                .sort((x, y) => y.t - x.t);
            achievements = res.achievement || [];

            let users = res.users;
            if (users && users.data) users = users.data;
            clubMembers = Array.isArray(users) ? users.map(mapMember).filter((m) => m.id && m.name) : [];
        } else {
            activities = [];
            achievements = [];
            clubMembers = [];
        }

        if (!clubMembers.length) {
            clubMembers = [{ ...loggedInUser, swim: 0, bike: 0, run: 0, points: 0 }];
        }

        viewedMember = clubMembers.find((m) => lower(m.id) === lower(keepId)) || clubMembers[0];
        renderCarousel();
        renderAll();
    }

    function renderAll() {
        renderBasicProfile();
        showMetrics();
        renderActivities();
        renderAchievements();
        updatePieChart();
    }

    async function loadClub() {
        let rendered = false;
        try {
            await loadCached("getDashboard", {}, (res) => { applyData(res); rendered = true; });
        } catch (err) {
            console.error("Lỗi tải danh sách thành viên:", err);
        }
        if (!rendered) applyData(null);
    }

    /* ---------- Danh sách thành viên ---------- */
    function renderCarousel() {
        const c = $("members-avatar-list");
        if (!c) return;
        const html = clubMembers.map((m) =>
            `<div class="member-avatar-item" data-id="${esc(m.id)}">` +
            `<img src="avatars/avatar/${encodeURIComponent(m.id)}.jpg" loading="lazy" decoding="async" ` +
            `onerror="this.onerror=null;this.src=TLN.FALLBACK_AVATAR" alt="${esc(m.name)}">` +
            `<span class="member-name">${esc(m.name)}</span></div>`
        ).join("");
        c.innerHTML = html + html; // nhân đôi để hiệu ứng cuộn liên tục
    }

    window.selectMember = function (memberId) {
        const m = clubMembers.find((x) => lower(x.id) === lower(memberId));
        if (!m) return;
        viewedMember = m;
        renderAll();
        window.scrollTo({ top: 0, behavior: "smooth" });
    };

    function renderBasicProfile() {
        const u = viewedMember || loggedInUser;
        const nameEl = $("user-name"), locEl = $("user-location");
        if (nameEl) nameEl.textContent = u.name || "Thành viên";
        if (locEl) locEl.textContent = u.location || "Lục Nam";

        if (!u.id) return;
        ["header-avatar", "user-avatar"].forEach((id) => {
            const img = $(id);
            if (!img) return;
            img.onerror = function () { this.onerror = null; this.src = TLN.FALLBACK_AVATAR; };
            img.src = `avatars/avatar/${encodeURIComponent(u.id)}.jpg`;
        });
    }

    /* ---------- Số liệu theo môn ---------- */
    function showMetrics() {
        const distEl = $("val-distance"), scoreEl = $("val-time");
        const u = viewedMember || loggedInUser;
        if (!u) {
            if (distEl) distEl.textContent = "0 km";
            if (scoreEl) scoreEl.textContent = "0";
            return;
        }

        const swimKm = (u.swim || 0) / 1000; // dữ liệu bơi luôn tính bằng mét
        const bikeKm = u.bike || 0;
        const runKm = u.run || 0;
        let dist, score, icon = "";

        switch (activeSport) {
            case "swim": dist = swimKm; score = swimKm * 8; icon = " 🏊"; break;
            case "bike": dist = bikeKm; score = bikeKm * 0.6; icon = " 🚴"; break;
            case "run": dist = runKm; score = runKm * 1.4; icon = " 🏃"; break;
            default:
                dist = swimKm + bikeKm + runKm;
                score = u.points > 0 ? u.points : swimKm * 8 + bikeKm * 0.6 + runKm * 1.4;
        }
        if (distEl) distEl.textContent = `${(Number.isFinite(dist) ? dist : 0).toFixed(2)} km${icon}`;
        if (scoreEl) scoreEl.textContent = String(Math.round(Number.isFinite(score) ? score : 0));
    }

    window.filterSport = function (sport, event) {
        document.querySelectorAll(".sport-filter-chips .chip").forEach((c) => c.classList.remove("active"));
        event?.currentTarget?.classList.add("active");
        activeSport = sport;
        showMetrics();
    };

    /* ---------- Hoạt động ---------- */
    const activityCard = (x) => {
        const a = x.a;
        const s = parseNum(a.swim), b = parseNum(a.bike), r = parseNum(a.run);
        const pts = calcPoints(s, b, r).toFixed(1);
        return `<div class="activity-card" style="background:var(--white);border-radius:12px;padding:15px;margin-bottom:15px;box-shadow:0 2px 6px rgba(0,0,0,.05);border-left:4px solid var(--primary)">` +
            `<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px">` +
            `<span style="font-size:12px;color:var(--text-secondary);font-weight:500">🕒 ${esc(fmtDateTime(a.date))}</span>` +
            `<span style="font-weight:700;color:var(--primary);background-color:var(--light);padding:3px 10px;border-radius:20px;font-size:12px;margin-left:6px">+${pts}đ</span></div>` +
            `<div style="display:flex;gap:15px;font-weight:700;margin-bottom:10px;font-size:15px;color:var(--text-main)">` +
            (s > 0 ? `<span>🏊‍♂️ Bơi: ${esc(s)}m</span>` : "") +
            (b > 0 ? `<span>🚴‍♂️ Đạp: ${esc(b)}km</span>` : "") +
            (r > 0 ? `<span>🏃‍♂️ Chạy: ${esc(r)}km</span>` : "") + `</div>` +
            (x.note
                ? `<div style="font-size:13px;border-top:1px solid var(--border);padding-top:8px;line-height:1.5"><div style="color:var(--text-secondary);white-space:pre-line">📝 ${esc(x.note)}</div></div>`
                : "") +
            `</div>`;
    };

    function renderActivities() {
        const c = $("activities-list-container");
        const u = viewedMember || loggedInUser;
        if (!c || !u) return;

        const uid = lower(u.id), nm = lower(u.name);
        const q = ($("activity-search-input")?.value || "").trim().toLowerCase();
        const list = activities.filter((x) =>
            (x.uid === uid || (x.nm && x.nm === nm)) && (!q || x.noteLower.includes(q)));

        renderPaged(c, list, activityCard, 20, EMPTY_BOX("Chưa có hoạt động nào được ghi nhận."));
    }

    /* ---------- Thành tích các tháng ---------- */
    const MONTHS = [["m6", "Tháng 6"], ["m7", "Tháng 7"], ["m8", "Tháng 8"], ["m9", "Tháng 9"],
                    ["m10", "Tháng 10"], ["m11", "Tháng 11"], ["m12", "Tháng 12"]];

    function renderAchievements() {
        const c = $("user-achievement-container");
        const u = viewedMember || loggedInUser;
        if (!c) return;
        const note = (msg) => `<div style="text-align:center;color:var(--text-secondary);padding:15px;grid-column:1/-1">${msg}</div>`;

        if (!u || !achievements.length) { c.innerHTML = note("Chưa có dữ liệu thành tích."); return; }

        const ach = achievements.find((i) => lower(i.id) === lower(u.id) || lower(i.name) === lower(u.name));
        if (!ach) { c.innerHTML = note("Thành viên này chưa có dữ liệu thành tích các tháng."); return; }

        const html = MONTHS
            .filter(([k]) => {
                const v = ach[k];
                return v !== undefined && v !== null && v !== "" && String(v).trim() !== "--" && String(v).trim() !== "0";
            })
            .map(([k, label]) =>
                `<div class="achievement-card-item"><div class="achievement-month">${esc(label)}</div>` +
                `<div class="achievement-value">${esc(ach[k])}</div></div>`)
            .join("");

        c.innerHTML = html || note("Chưa có dữ liệu thành tích các tháng.");
    }

    /* ---------- Tab chính ---------- */
    window.switchMainTab = function (tab, event) {
        document.querySelectorAll(".tab-pane, .main-tab-btn").forEach((el) => el.classList.remove("active"));
        const isActivities = tab === "activities";
        const bio = $("profile-bio-section");
        const ach = document.querySelector(".profile-section");

        $(isActivities ? "tab-activities" : "tab-progress")?.classList.add("active");
        if (bio) bio.style.display = isActivities ? "none" : "block";
        if (ach) ach.style.display = isActivities ? "none" : "block";
        if (isActivities) renderActivities();
        event?.currentTarget?.classList.add("active");
    };

    /* ---------- Biểu đồ tỷ lệ ba môn ---------- */
    window.switchChartTime = function (type, event) {
        document.querySelectorAll(".time-filter-btn").forEach((b) => b.classList.remove("active"));
        event?.currentTarget?.classList.add("active");
        const titles = { week: "Tuần này", month: "Tháng này", year: "Năm nay" };
        const t = $("chart-title");
        if (t && titles[type]) t.textContent = titles[type];
        updatePieChart();
    };

    function updatePieChart() {
        const u = viewedMember || loggedInUser;
        if (!u) return;

        const swimS = (u.swim || 0) * 0.008;
        const bikeS = (u.bike || 0) * 0.6;
        const runS = (u.run || 0) * 1.4;
        const total = swimS + bikeS + runS;

        const sp = total ? (swimS / total) * 100 : 0;
        const bp = total ? (bikeS / total) * 100 : 0;
        const rp = total ? (runS / total) * 100 : 0;
        const bikeEnd = sp + bp;

        const pie = document.querySelector(".pie-chart");
        if (pie) {
            pie.style.background = total === 0
                ? "conic-gradient(#e5e7eb 0% 100%)"
                : `conic-gradient(#06b6d4 0% ${sp.toFixed(1)}%, #3b82f6 ${sp.toFixed(1)}% ${bikeEnd.toFixed(1)}%, #f97316 ${bikeEnd.toFixed(1)}% 100%)`;
        }

        const legend = document.querySelectorAll(".pie-legend .legend-item strong");
        if (legend.length >= 3) {
            legend[0].textContent = `${Math.round(sp)}%`;
            legend[1].textContent = `${Math.round(bp)}%`;
            legend[2].textContent = `${Math.round(rp)}%`;
        }
    }

    /* ---------- Khởi tạo ---------- */
    document.addEventListener("DOMContentLoaded", () => {
        TLN.initTheme(true);
        loggedInUser = getCurrentUser() || FALLBACK_USER;

        $("members-avatar-list")?.addEventListener("click", (e) => {
            const item = e.target.closest(".member-avatar-item");
            if (item) window.selectMember(item.dataset.id);
        });

        $("activity-search-input")?.addEventListener("input", TLN.debounce(renderActivities, 200));

        loadClub();
    });
})();