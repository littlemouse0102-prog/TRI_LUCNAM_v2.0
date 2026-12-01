/* TRIATHLON LỤC NAM - LOGIN (login.js) — cần nạp sau js/api.js */
document.addEventListener("DOMContentLoaded", () => {
    const form = document.getElementById("loginForm");
    const pinInput = document.getElementById("pinInput");
    const errorEl = document.getElementById("errorMessage");
    const submitBtn = document.getElementById("submitBtn");
    if (!form || !pinInput) return;

    const btnText = submitBtn && submitBtn.querySelector(".btn-text");
    const spinner = submitBtn && submitBtn.querySelector(".spinner");
    let busy = false;

    const setLoading = (on) => {
        busy = on;
        if (submitBtn) submitBtn.disabled = on;
        if (btnText) btnText.classList.toggle("hidden", on);
        if (spinner) spinner.classList.toggle("hidden", !on);
    };
    const showError = (msg) => {
        pinInput.classList.add("invalid");
        if (errorEl) { errorEl.textContent = msg; errorEl.classList.add("show"); }
    };
    const clearError = () => {
        pinInput.classList.remove("invalid");
        if (errorEl) errorEl.classList.remove("show");
    };

    pinInput.focus();
    pinInput.addEventListener("input", () => {
        pinInput.value = pinInput.value.replace(/\D/g, "");
        clearError();
        if (pinInput.value.length === 6) {
            pinInput.blur();
            form.requestSubmit ? form.requestSubmit() : form.dispatchEvent(new Event("submit", { cancelable: true }));
        }
    });

    form.addEventListener("submit", async (e) => {
        e.preventDefault();
        if (busy) return;
        const pin = pinInput.value.trim();
        if (!pin) return showError("Vui lòng nhập mã PIN bảo mật!");

        setLoading(true);
        clearError();
        try {
            const res = await callSystemAPI("login", { pin }, 0);
            if (res && res.success && res.user) {
                const role = String(res.user.role || res.user.role2 || "MEMBER").trim().toUpperCase();
                localStorage.setItem("triathlon_user", JSON.stringify({ ...res.user, role }));
                window.location.href = role === "ADMIN" ? "admin.html" : "member.html";
                return; // giữ trạng thái loading đến khi chuyển trang
            }
            showError((res && res.msg) || "Mã PIN không chính xác. Vui lòng kiểm tra lại!");
        } catch (err) {
            console.error("Lỗi đăng nhập:", err);
            showError("Không thể kết nối máy chủ. Anh kiểm tra lại mạng nhé!");
        }
        setLoading(false);
        pinInput.value = "";
        pinInput.focus();
    });
});