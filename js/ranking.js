/**
 * ==========================================
 * TRIATHLON LỤC NAM - RANKING LOGIC (ranking.js)
 * Phụ thuộc: js/api.js (TLN, loadCached)
 * ==========================================
 */
document.addEventListener("DOMContentLoaded", () => {
    "use strict";

    const { escapeHtml: esc, parseNum, renderPaged, debounce } = TLN;
    const $ = (id) => document.getElementById(id);

    const leaderboardRows = $("leaderboardRows");
    const podiumContainer = $("podiumContainer");
    const searchBar = $("searchBar");

    let members = [];
    let currentTab = "all"; // all | swim | bike | run | deviation

    TLN.initTheme(true);
    $("adminLogoutBtn")?.addEventListener("click", TLN.logout);

    /* ---------- Chuẩn hóa dữ liệu ---------- */
    function normalize(list) {
        if (!Array.isArray(list)) return [];
        return list
            .filter(Boolean)
            .map((item) => ({
                id: String(item.id || "").trim(),
                name: String(item.name || "").trim(),
                swim: parseNum(item.swim),
                bike: parseNum(item.bike),
                run: parseNum(item.run),
                points: parseNum(item.points),
                cup: parseNum(item.cup ?? item.cups),
                deviation: String(item.deviation || "0.00%"),
                devNum: parseFloat(item.deviation) || 0,
                dev: String(item.dev || "")
            }))
            .filter((m) =>
                m.id.toUpperCase().startsWith("TL") &&
                m.name !== "" && m.name !== "Ẩn danh" && m.name.toLowerCase() !== "null");
    }

    function sortByTab(arr) {
        return [...arr].sort((a, b) => {
            if (currentTab === "all") return b.points - a.points || b.cup - a.cup;
            if (currentTab === "deviation") return b.devNum - a.devNum;
            return (b[currentTab] || 0) - (a[currentTab] || 0);
        });
    }

    /** strictDev: ở podium chỉ lấy người có dữ liệu lệch. */
    function isActive(m, strictDev) {
        switch (currentTab) {
            case "all": return m.points > 0 || m.cup > 0;
            case "deviation": return strictDev ? m.dev !== "" || m.deviation !== "0.00%" : true;
            default: return (m[currentTab] || 0) > 0;
        }
    }

    const valueText = (m) => {
        switch (currentTab) {
            case "all": return `${Math.round(m.points)} đ`;
            case "swim": return `${(m.swim / 1000).toFixed(1)} km`;
            case "bike": return `${m.bike.toFixed(1)} km`;
            case "run": return `${m.run.toFixed(1)} km`;
            default: return m.deviation;
        }
    };

    /* ---------- Podium ---------- */
    function renderPodium() {
        if (!podiumContainer) return;
        const sorted = sortByTab(members.filter((m) => isActive(m, true))).slice(0, 3);
        const order = [sorted[1], sorted[0], sorted[2]]; // 2nd - 1st - 3rd

        podiumContainer.innerHTML = order.map((m, i) => {
            if (!m) return '<div class="podium-card empty"></div>';
            const rank = i === 1 ? 1 : i === 0 ? 2 : 3;
            const label = ["", "1st", "2nd", "3rd"][rank];
            return `<div class="podium-card rank-${rank}">` +
                `<div class="rank-label">${label}</div>` +
                `<div class="avatar-frame"><img src="avatars/avatar/${encodeURIComponent(m.id)}.jpg" loading="lazy" decoding="async" ` +
                `onerror="this.onerror=null;this.src=TLN.FALLBACK_AVATAR" alt="${esc(m.name)}"></div>` +
                `<div class="member-name" style="font-size:13px;font-weight:bold;margin-top:5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:90px;text-align:center">${esc(m.name)}</div>` +
                `<div class="member-score" style="font-size:12px;font-weight:bold;margin-top:2px">${esc(valueText(m))}</div></div>`;
        }).join("");
    }

    /* ---------- Bảng xếp hạng ---------- */
    function rightSide(m) {
        switch (currentTab) {
            case "all":
                return `<div class="row-score">${m.points.toFixed(0)} điểm</div><div class="row-cups">🏆 ${esc(m.cup)}</div>`;
            case "swim": return `<div class="row-score">${(m.swim / 1000).toFixed(1)} km 🏊</div>`;
            case "bike": return `<div class="row-score">${m.bike.toFixed(1)} km 🚴</div>`;
            case "run": return `<div class="row-score">${m.run.toFixed(1)} km 🏃</div>`;
            default:
                return `<div class="row-score" style="color:#e67e22;font-weight:bold">T/L: ${esc(m.deviation)}</div>`;
        }
    }

    function renderLeaderboard() {
        if (!leaderboardRows) return;
        const kw = (searchBar?.value || "").trim().toLowerCase();

        const list = sortByTab(members.filter((m) =>
            (m.name.toLowerCase().includes(kw) || m.id.toLowerCase().includes(kw)) && isActive(m, false)));

        if (!list.length) {
            leaderboardRows.innerHTML = '<div class="text-center text-muted" style="padding:20px">Không tìm thấy thành viên phù hợp</div>';
            return;
        }

        const isDev = currentTab === "deviation";
        leaderboardRows.innerHTML = list.map((m, i) => {
            const devInfo = isDev
                ? (m.dev
                    ? `<div class="row-dev" style="font-size:11px;color:#888;margin-top:4px">⚠️ ${esc(m.dev)}</div>`
                    : '<div class="row-dev" style="font-size:11px;color:#aaa;margin-top:4px">✅ Đạt chuẩn</div>')
                : "";
            return `<div class="row-item" style="flex-direction:column;align-items:stretch">` +
                `<div style="display:flex;justify-content:space-between;align-items:center;width:100%">` +
                `<div class="row-left" style="display:flex;align-items:center;gap:8px"><div class="row-index">${i + 1}</div>` +
                `<span class="row-name" style="font-weight:bold">${esc(m.name)}</span></div>` +
                `<div class="row-right" style="display:flex;align-items:center;gap:10px">${rightSide(m)}</div></div>${devInfo}</div>`;
        }).join("");
    }

    /* ---------- Nhật ký thành tích ---------- */
    const logRow = (item) => {
        const name = item.name || item["Tên"] || "Thành viên";
        const date = item.date || item["Ngày"] || "Gần đây";
        const category = item.category || item["Loại"] || "Sprint";
        const history = item.history || item["Thành_tích"] || "";
        const time = item.time || item["Thời_gian"] || "";
        return `<div class="row-item"><div class="row-header"><div class="row-user-info">` +
            `<span class="row-name">${esc(name)}</span><span class="row-category">${esc(category)}</span></div>` +
            `<span class="row-date">📅 ${esc(date)}</span></div>` +
            `<div class="row-details">${esc(history)}</div>` +
            `<div class="row-time">⏱️ Tổng thời gian: <strong>${esc(time)}</strong></div></div>`;
    };

    /* ---------- Nạp dữ liệu ---------- */
    function applyData(res) {
        let users = res.users;
        if (users && !Array.isArray(users)) users = users.data;
        members = normalize(users);

        const sum = (k) => members.reduce((t, m) => t + m[k], 0);
        const setText = (id, v) => { const el = $(id); if (el) el.textContent = v; };
        setText("clubSwim", `${(sum("swim") / 1000).toFixed(1)} km`);
        setText("clubBike", `${sum("bike").toFixed(1)} km`);
        setText("clubRun", `${sum("run").toFixed(1)} km`);
        setText("clubCups", Math.trunc(sum("cup")));

        renderPodium();
        renderLeaderboard();

        renderPaged($("activityLogsRows"), res.history || res.logs || [], logRow, 20,
            '<div class="text-center text-muted" style="padding:10px;font-size:13px">Chưa có dữ liệu nhật ký</div>');
    }

    async function init() {
        let rendered = false;
        try {
            // Hiện ngay từ cache (dùng chung với các trang), cập nhật ngầm từ server
            await loadCached("getDashboard", {}, (res) => { applyData(res); rendered = true; });
        } catch (err) {
            console.error("Lỗi khởi tạo trang:", err);
        }
        if (!rendered && leaderboardRows) {
            leaderboardRows.innerHTML = '<div class="text-center text-muted" style="padding:20px">⚠️ Không tải được dữ liệu, vui lòng thử lại.</div>';
        }
    }

    /* ---------- Sự kiện ---------- */
    document.querySelector(".tabs-scroll")?.addEventListener("click", (e) => {
        const btn = e.target.closest(".tab-btn");
        if (!btn) return;
        document.querySelectorAll(".tab-btn").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        currentTab = (btn.dataset.type || "all").toLowerCase();
        renderPodium();
        renderLeaderboard();
    });

    searchBar?.addEventListener("input", debounce(renderLeaderboard, 150));

    init();
});