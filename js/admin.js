/* TRIATHLON LỤC NAM - ADMIN (admin.js) — cần nạp sau js/api.js */
(function () {
    "use strict";
    const esc = TLN.escapeHtml;
    const $ = (id) => document.getElementById(id);
    let users = [];

    // ---------- Phân quyền ----------
    function getAdmin() {
        try {
            const u = JSON.parse(localStorage.getItem("triathlon_user") || "null");
            if (!u) return null;
            const role = String(u.role || u.role2 || "MEMBER").trim().toUpperCase();
            return role === "ADMIN" ? { ...u, role } : null;
        } catch (_) { return null; }
    }

    // ---------- Modal ----------
    function toggleModal(id) {
        const m = $(id);
        if (!m) return;
        m.classList.toggle("show");
        if (id === "modalMembers" && m.classList.contains("show")) renderMembersList();
    }

    function openEditModal(rowIndex, act) {
        $("editRowIndex").value = rowIndex;
        $("editSwim").value = act.swim || 0;
        $("editBike").value = act.bike || 0;
        $("editRun").value = act.run || 0;
        toggleModal("modalEditActivity");
    }

    // ---------- Render ----------
    function setStat(id, html) {
        const el = $(id);
        if (!el) return;
        el.innerHTML = html;
        el.classList.remove("skeleton");
    }
    const km = (v) => `${(Number(v) || 0).toFixed(1)} <span>km</span>`;

    function renderAdminProfile(a) {
        const name = $("adminName"), code = $("adminCode"), av = $("adminCardAvatar");
        if (name) name.textContent = a.name || "Quản Trị Viên";
        if (code) code.textContent = `Mã số: ${a.id || "AD--"}`;
        if (av && a.id) {
            av.onerror = () => { av.onerror = null; av.src = "avatars/default.jpg"; };
            av.src = `avatars/avatar/${encodeURIComponent(a.id)}.jpg`;
        }
    }

    function renderStats(res) {
        const s = res.summary || {};
        setStat("statMembers", String((res.users || []).length));
        setStat("statCups", String(s.cups || 0));
        setStat("statSwim", km(s.swim));
        setStat("statBike", km(s.bike));
        setStat("statRun", km(s.run));

        if (!users.length) return;
        const top = (key, factor, nameId, valId) => {
            let best = users[0];
            for (const u of users) if ((parseFloat(u[key]) || 0) > (parseFloat(best[key]) || 0)) best = u;
            const n = $(nameId), v = $(valId);
            if (n) { n.textContent = best.name || "--"; n.parentElement.classList.remove("skeleton-text"); }
            if (v) v.textContent = `${((parseFloat(best[key]) || 0) / factor).toFixed(1)} km`;
        };
        top("swim", 1000, "topSwimName", "topSwimVal");
        top("bike", 1, "topBikeName", "topBikeVal");
        top("run", 1, "topRunName", "topRunVal");
    }

    function renderUserSelect() {
        const sel = $("resetUserSelect");
        if (!sel) return;
        sel.innerHTML = '<option value="">-- Chọn thành viên --</option>' +
            users.map((u) => `<option value="${esc(u.id)}">${esc(u.name)}</option>`).join("");
    }

    function renderMembersList() {
        const box = $("membersContainerList");
        if (!box) return;
        box.innerHTML = users.map((u) => {
            const role = String(u.role || "MEMBER");
            const cls = role.toUpperCase() === "ADMIN" ? "role-admin" : "role-member";
            const id = encodeURIComponent(u.id || "default");
            return `<div class="member-item">
                <div style="display:flex;align-items:center">
                    <img src="avatars/avatar/${id}.jpg" loading="lazy" data-fb="avatars/default.jpg"
                         style="width:30px;height:30px;border-radius:50%;margin-right:10px">
                    <div><strong>${esc(u.name || "Không tên")}</strong></div>
                </div>
                <span class="role-badge ${cls}">${esc(role)}</span>
            </div>`;
        }).join("");
    }

    // Ảnh lỗi → ảnh mặc định (một listener thay cho onerror từng ảnh)
    document.addEventListener("error", (e) => {
        const t = e.target;
        if (t.tagName === "IMG" && t.dataset.fb && !t.dataset.failed) {
            t.dataset.failed = "1";
            t.src = t.dataset.fb;
        }
    }, true);

    // ---------- Tải dữ liệu ----------
    async function loadDashboardData(force) {
        const res = await loadCached("getDashboard", force ? { forceRefresh: true } : {}, (data) => {
            users = data.users || [];
            renderStats(data);
            renderUserSelect();
        });
        if (!res || !res.success) {
            alert("Không thể tải dữ liệu: " + ((res && res.msg) || "Lỗi không xác định"));
        }
    }

    // ---------- Form helper ----------
    function bindForm(id, busyText, handler) {
        const form = $(id);
        if (!form) return;
        form.addEventListener("submit", async (e) => {
            e.preventDefault();
            const btn = form.querySelector('button[type="submit"]') || form.querySelector("button");
            const old = btn.textContent;
            const data = handler();
            if (!data) return;
            btn.disabled = true;
            btn.textContent = busyText;
            try {
                const res = await callSystemAPI(data.action, data.payload, 0);
                alert((res && res.msg) || (res && res.success ? "Thành công" : "Có lỗi xảy ra"));
                if (res && res.success) {
                    form.reset();
                    toggleModal(data.modal);
                    await loadDashboardData(true);
                }
            } catch (err) {
                console.error(err);
                alert("Đã xảy ra lỗi kết nối đến máy chủ. Vui lòng thử lại sau!");
            } finally {
                btn.disabled = false;
                btn.textContent = old;
            }
        });
    }

    document.addEventListener("DOMContentLoaded", () => {
        const admin = getAdmin();
        if (!admin) {
            alert("Cảnh báo bảo mật: Vui lòng đăng nhập tài khoản ADMIN để truy cập!");
            localStorage.removeItem("triathlon_user");
            location.href = "index.html";
            return;
        }
        renderAdminProfile(admin);

        const lo = $("logoutBtn");
        if (lo) lo.addEventListener("click", TLN.logout);

        const d = new Date(), p = (n) => String(n).padStart(2, "0");
        const cd = $("currentDate");
        if (cd) cd.textContent = `${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()}`;

        loadDashboardData(false);

        bindForm("addMemberForm", "Đang xử lý...", () => {
            const name = $("addName").value.trim(), pin = $("addPin").value.trim(), role = $("addRole").value;
            if (!name || !pin || !role) return alert("Vui lòng điền đầy đủ tất cả các trường thông tin!");
            if (!/^\d{4,6}$/.test(pin)) return alert("Mã PIN phải là số, từ 4 đến 6 ký số!");
            return { action: "addMember", payload: { name, pin, role }, modal: "modalAddMember" };
        });

        bindForm("resetPinForm", "Đang cập nhật...", () => {
            const userId = $("resetUserSelect").value, newPin = $("resetNewPin").value.trim();
            if (!userId || !newPin) return alert("Vui lòng chọn thành viên và nhập mã PIN mới!");
            if (!/^\d{4,6}$/.test(newPin)) return alert("Mã PIN mới phải là số và có độ dài từ 4 đến 6 ký số!");
            return { action: "resetPin", payload: { userId, newPin }, modal: "modalResetPin" };
        });

        bindForm("editActivityForm", "Đang cập nhật...", () => ({
            action: "editActivity",
            payload: {
                rowIndex: $("editRowIndex").value,
                swim: $("editSwim").value, bike: $("editBike").value, run: $("editRun").value
            },
            modal: "modalEditActivity"
        }));
    });

    window.toggleModal = toggleModal;
    window.openEditModal = openEditModal;
})();