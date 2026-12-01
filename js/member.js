/**
 * ==========================================
 * TRIATHLON LỤC NAM - MEMBER LOGIC (member.js)
 * Phụ thuộc: js/api.js (TLN, loadCached, uploadActivityData, getCurrentUser)
 * ==========================================
 */
(function () {
    "use strict";

    const { escapeHtml: esc, parseNum, fmtDateTime, calcPoints, renderPaged } = TLN;
    const $ = (id) => document.getElementById(id);
    const setText = (id, v) => { const el = $(id); if (el) el.textContent = v; };
    const n2 = (n) => String(Math.round(n * 100) / 100);
    const lower = (v) => String(v ?? "").trim().toLowerCase();

    let currentUser = null;
    const sortedCache = new WeakMap(); // sắp xếp hoạt động 1 lần cho mỗi bộ dữ liệu

    /* ---------- Tab Cá nhân / Team ---------- */
    window.switchActivityTab = function (tab) {
        const isPersonal = tab !== "team";
        [["btnTabPersonal", isPersonal], ["btnTabTeam", !isPersonal]].forEach(([id, on]) => {
            const b = $(id);
            if (!b) return;
            b.classList.toggle("active", on);
            b.style.background = on ? "var(--primary)" : "transparent";
            b.style.color = on ? "#fff" : "var(--text-muted)";
        });
        const personal = $("tabContentPersonal"), team = $("tabContentTeam");
        if (personal) personal.style.display = isPersonal ? "block" : "none";
        if (team) team.style.display = isPersonal ? "none" : "block";
    };

    /* ---------- Menu theme / độ trong suốt ---------- */
    function initDropdowns() {
        const defs = [
            ["themeSwitcherBtn", "themeDropdown", (t) => { const b = t.closest("[data-theme]"); if (b) TLN.setTheme(b.dataset.theme); }],
            ["glassLevelBtn", "glassLevelDropdown", (t) => { const b = t.closest(".glass-step-btn"); if (b) TLN.setGlass(b.dataset.level); }]
        ].map(([btnId, ddId, pick]) => ({ btn: $(btnId), dd: $(ddId), pick })).filter((d) => d.btn && d.dd);

        defs.forEach((d) => {
            d.btn.addEventListener("click", (e) => {
                e.stopPropagation();
                defs.forEach((o) => { if (o !== d) o.dd.classList.remove("show"); });
                d.dd.classList.toggle("show");
            });
            d.dd.addEventListener("click", (e) => { e.stopPropagation(); d.pick(e.target); });
        });
        document.addEventListener("click", () => defs.forEach((d) => d.dd.classList.remove("show")));
    }

    /* ---------- Form nhập thành tích ---------- */
    function initFormToggle() {
        const btn = $("toggleFormBtn"), box = $("activityFormContainer");
        if (!btn || !box) return;
        btn.addEventListener("click", () => {
            const hidden = getComputedStyle(box).display === "none";
            box.style.display = hidden ? "block" : "none";
            btn.classList.toggle("active", hidden);
            if (hidden) box.scrollIntoView({ behavior: "smooth", block: "nearest" });
        });
    }

    function initDecimalInputs() {
        document.querySelectorAll(".decimal-input").forEach((input) => {
            input.addEventListener("input", function () {
                let s = this.value.replace(/[^0-9.,]/g, "");
                const i = s.search(/[,.]/);
                if (i !== -1) s = s.slice(0, i + 1) + s.slice(i + 1).replace(/[,.]/g, "");
                this.value = s;
            });
        });
    }

    /** Khóa nút khi đang gửi; trả về hàm khôi phục. */
    function setBusy(btn, busyHtml) {
        if (!btn) return () => {};
        const idle = btn.innerHTML;
        btn.disabled = true;
        btn.classList.add("is-busy");
        btn.innerHTML = busyHtml;
        return () => { btn.disabled = false; btn.classList.remove("is-busy"); btn.innerHTML = idle; };
    }

    async function submitActivity(data, level, goal, injury, note) {
        const restoreDetail = setBusy($("btnSubmitDetail"), '<i class="fa-solid fa-spinner fa-spin"></i> Đang ghi nhận...');
        const restoreMain = setBusy(document.querySelector("#activityForm .submit-btn"), '<i class="fa-solid fa-spinner fa-spin"></i> Đang xử lý...');

        // Server lưu một cột ghi chú (cột G) -> gộp các chi tiết vào đó
        const noteText = [
            level && `Mức độ: ${level}`,
            goal && `Mục tiêu: ${goal}`,
            injury && injury !== "Không" && `Chấn thương: ${injury}`,
            note && `Ghi chú: ${note}`
        ].filter(Boolean).join(" | ");

        try {
            const res = await uploadActivityData({
                id: currentUser.id, name: currentUser.name,
                swim: data.swim, bike: data.bike, run: data.run,
                level, goal, injury, note: noteText
            });
            if (res && res.success) {
                alert("🎉 Ghi nhận thành công!");
                await loadDashboard();
            } else {
                alert("❌ Lỗi: " + (res?.msg || "Không thể kết nối hệ thống"));
            }
        } catch (err) {
            console.error("Lỗi khi gửi thành tích:", err);
            alert("❌ " + (err?.message || "Đã xảy ra lỗi hệ thống, vui lòng thử lại."));
        } finally {
            restoreDetail();
            restoreMain();
        }
    }

    function initActivityForm() {
        const form = $("activityForm");
        if (!form) return;
        const modal = $("detailModal");
        let pending = { swim: 0, bike: 0, run: 0 };

        form.addEventListener("submit", async (e) => {
            e.preventDefault();
            const swim = parseNum($("swimInput")?.value);
            const bike = parseNum($("bikeInput")?.value);
            const run = parseNum($("runInput")?.value);

            if (!swim && !bike && !run) { alert("⚠️ Vui lòng nhập thành tích!"); return; }
            if ((swim > 0 && swim < 100) || (bike > 0 && bike < 10) || (run > 0 && run < 5)) {
                alert("⚠️ Giá trị nhập không hợp lệ:\nBơi >= 100m, Đạp >= 10km, Chạy >= 5km");
                return;
            }

            pending = { swim, bike, run };
            if (modal) {
                modal.style.display = "flex";
            } else {
                await submitActivity(pending, "Bình thường", "", "Không", "");
                form.reset();
            }
        });

        $("btnSubmitDetail")?.addEventListener("click", async () => {
            const level = $("inputLevel")?.value || "Bình thường";
            const goal = $("inputGoal")?.value.trim() || "";
            const injury = $("inputInjury")?.value.trim() || "Không";
            const note = $("inputNote")?.value.trim() || "";
            if (modal) modal.style.display = "none";
            await submitActivity(pending, level, goal, injury, note);
            form.reset();
        });

        $("btnCancelDetail")?.addEventListener("click", () => { if (modal) modal.style.display = "none"; });
    }

    /* ---------- Hiển thị dữ liệu ---------- */
    function renderBasicProfile(user) {
        setText("userName", user.name || "Thành viên");
        setText("userCode", `Mã số: ${user.id || "TL--"}`);
        if (user.id) TLN.attachAvatar($("userAvatar"), user.id);
    }

    function sortedActivities(res) {
        let v = sortedCache.get(res);
        if (!v) {
            v = (res.activities || [])
                .map((a) => ({ a, t: Date.parse(a.date) || 0, uid: lower(a.userId ?? a.id), nm: lower(a.name) }))
                .sort((x, y) => y.t - x.t);
            sortedCache.set(res, v);
        }
        return v;
    }

    const activityRow = (x, team) => {
        const a = x.a;
        const s = parseNum(a.swim), b = parseNum(a.bike), r = parseNum(a.run);
        const parts = [];
        if (s > 0) parts.push(`🏊 ${n2(s)}m`);
        if (b > 0) parts.push(`🚴 ${n2(b)}km`);
        if (r > 0) parts.push(`🏃 ${n2(r)}km`);
        const when = esc(fmtDateTime(a.date));
        const head = team ? `${esc(a.name || "Thành viên")} - ${when}` : `Ngày gửi: ${when}`;
        return `<div class="${team ? "activity-item animate-fade-in" : "history-item"}">` +
            `<div><span class="log-date">${head}</span><span class="log-metrics">${esc(parts.join(" "))}</span></div>` +
            `<div class="pts-badge">+${calcPoints(s, b, r).toFixed(1)}đ</div></div>`;
    };

    function renderDashboard(res) {
        const uid = lower(currentUser.id), nm = lower(currentUser.name);
        const users = Array.isArray(res.users) ? res.users : [];
        const me = users.find((u) => lower(u.id) === uid || lower(u.name) === nm);

        const all = sortedActivities(res);
        const mine = all.filter((x) => x.uid === uid || (x.nm && x.nm === nm));
        const sum = (k) => mine.reduce((t, x) => t + parseNum(x.a[k]), 0);

        const swim = me?.swim ?? sum("swim");
        const bike = me?.bike ?? sum("bike");
        const run = me?.run ?? sum("run");

        if (me) {
            setText("userGlobalRank", me.rank ? `#${me.rank}` : "N/A");
            setText("userTotalScore", `${parseNum(me.points).toFixed(0)}đ`);
            const cups = parseNum(me.cups ?? me.cup);
            setText("userCups", cups > 0 ? "🏆".repeat(Math.trunc(cups)) : "0 🏆");
            setText("userDeviation", me.deviation || "--");
            setText("deviationStatus", me.deviation ? `Độ lệch: ${me.deviation}` : "Đang cập nhật chỉ số độ lệch...");
            setText("trainingSuggestion", me.missing || "Chưa có đề xuất tập luyện mới.");
        } else {
            setText("userGlobalRank", "#--");
            setText("userTotalScore", "0đ");
            setText("userCups", "0 🏆");
            setText("userDeviation", "--");
            setText("deviationStatus", "Chưa có dữ liệu phân tích.");
            setText("trainingSuggestion", "Hãy cập nhật thành tích để nhận đề xuất tối ưu!");
        }
        setText("userTotalSwim", (parseNum(swim) / 1000).toFixed(1));
        setText("userTotalBike", parseNum(bike).toFixed(1));
        setText("userTotalRun", parseNum(run).toFixed(1));

        renderPaged($("historyLogList"), mine, (x) => activityRow(x, false), 30,
            '<div class="empty-log">Bạn chưa có hoạt động nào được ghi nhận gần đây. Hãy tập luyện và cập nhật kết quả ngay nhé!</div>');

        renderPaged($("activityList"), all, (x) => activityRow(x, true), 30,
            '<div class="empty-log">Chưa có hoạt động nào từ team.</div>');

        const tbody = $("rankingTableBody");
        if (tbody) {
            const rows = users
                .filter((u) => parseNum(u.points) > 0)
                .sort((a, b) => parseNum(b.points) - parseNum(a.points))
                .map((u, i) => {
                    const isMe = lower(u.id) === uid || lower(u.name) === nm;
                    const cups = parseNum(u.cups ?? u.cup);
                    return `<tr class="rank-row${isMe ? " me" : ""}">` +
                        `<td class="rk-num">#${esc(u.rank || i + 1)}</td>` +
                        `<td class="rk-name">${esc(u.name || "Thành viên")}</td>` +
                        `<td class="rk-pts">${Math.round(parseNum(u.points))}đ</td>` +
                        `<td class="rk-cup">${cups > 0 ? "🏆 " + Math.trunc(cups) : "-"}</td></tr>`;
                });
            tbody.innerHTML = rows.length ? rows.join("") : '<tr><td colspan="4" class="ranking-loading">Chưa có dữ liệu xếp hạng.</td></tr>';
        }
    }

    async function loadDashboard() {
        const list = $("historyLogList");
        let rendered = false;
        try {
            // Dùng chung cache với các trang khác: hiện ngay dữ liệu cũ, cập nhật ngầm
            const res = await loadCached("getDashboard", {}, (r) => { renderDashboard(r); rendered = true; });
            if (!rendered && list) {
                list.innerHTML = `<div class="empty-log error">⚠️ Không thể tải dữ liệu: ${esc(res?.msg || "Lỗi kết nối")}</div>`;
            }
        } catch (err) {
            console.error("Lỗi tải dashboard:", err);
            if (!rendered && list) list.innerHTML = `<div class="empty-log error">⚠️ Không thể tải dữ liệu: ${esc(err?.message || "Lỗi kết nối")}</div>`;
        }
    }

    /* ---------- Khởi tạo ---------- */
    document.addEventListener("DOMContentLoaded", () => {
        currentUser = getCurrentUser();
        if (!currentUser || !currentUser.id) {
            alert("🔒 Vui lòng đăng nhập!");
            window.location.href = "index.html";
            return;
        }

        TLN.initTheme(true);
        TLN.applyGlass(localStorage.getItem("tln_glass_level") ?? "2");

        initDropdowns();
        initFormToggle();
        initDecimalInputs();
        initActivityForm();
        $("adminLogoutBtn")?.addEventListener("click", TLN.logout);

        renderBasicProfile(currentUser);
        loadDashboard(); // không await: các nút vẫn dùng được trong lúc tải
    });
})();