/**
 * ==========================================
 * TRIATHLON LỤC NAM - LOGIN LOGIC (login.js)
 * ==========================================
 * Xử lý kiểm tra dữ liệu đầu vào (Mã PIN độc nhất) và kết nối trực tiếp Google Sheets
 */

function normalizeLoginTheme(themeName) {
    if (!themeName || themeName === "default") return "1";
    const num = Number(themeName);
    if (!Number.isNaN(num) && num >= 1 && num <= 20) {
        return String(Math.trunc(num));
    }
    return "1";
}

function loadThemeCss(themeName) {
    const safeTheme = normalizeLoginTheme(themeName);
    document.documentElement.setAttribute("data-theme", safeTheme);

    let themeLink = document.getElementById("dynamic-theme-css");
    if (!themeLink) {
        themeLink = document.createElement("link");
        themeLink.id = "dynamic-theme-css";
        themeLink.rel = "stylesheet";
        document.head.appendChild(themeLink);
    }

    themeLink.href = `css/theme/${safeTheme}.css`;
}

document.addEventListener("DOMContentLoaded", () => {
    const savedTheme = localStorage.getItem("app_theme");
    if (savedTheme) {
        loadThemeCss(savedTheme);
    }

    const loginForm = document.getElementById("loginForm");
    const pinInput = document.getElementById("pinInput");
    const errorMessage = document.getElementById("errorMessage");
    const submitBtn = document.getElementById("submitBtn");

    const btnText = submitBtn ? submitBtn.querySelector(".btn-text") : null;
    const spinner = submitBtn ? submitBtn.querySelector(".spinner") : null;

    if (pinInput) {
        pinInput.focus();
        pinInput.addEventListener("input", (e) => {
            e.target.value = e.target.value.replace(/[^0-9]/g, "");
            if (e.target.value.length === 6 && loginForm) {
                loginForm.dispatchEvent(new Event("submit"));
                pinInput.blur();
            }
        });
    }

    if (loginForm) {
        loginForm.addEventListener("submit", async (e) => {
            e.preventDefault();

            const pinValue = pinInput ? pinInput.value.trim() : "";
            if (!pinValue) {
                showError("Vui lòng nhập mã PIN bảo mật!");
                return;
            }

            setLoading(true);
            clearError();

            try {
                const response = await callSystemAPI("login", { pin: pinValue }, 0);
                setLoading(false);

                if (response && response.success && response.user) {
                    const normalizedRole = String(response.user.role || response.user.role2 || "MEMBER")
                        .trim()
                        .toUpperCase();
                    const userToSave = { ...response.user, role: normalizedRole };

                    localStorage.setItem("triathlon_user", JSON.stringify(userToSave));

                    if (normalizedRole === "ADMIN") {
                        window.location.href = "admin.html";
                    } else {
                        window.location.href = "member.html";
                    }
                } else {
                    showError(response?.msg || "Mã PIN không chính xác. Vui lòng kiểm tra lại!");
                }
            } catch (error) {
                setLoading(false);
                showError("Không thể kết nối tới máy chủ Google Sheets. Anh kiểm tra lại mạng nhé!");
                console.error("Lỗi đăng nhập hệ thống:", error);
            }
        });
    }

    function showError(msg) {
        if (pinInput) pinInput.classList.add("invalid");
        if (errorMessage) {
            errorMessage.innerText = msg;
            errorMessage.classList.add("show");
        }
    }

    function clearError() {
        if (pinInput) pinInput.classList.remove("invalid");
        if (errorMessage) errorMessage.classList.remove("show");
    }

    function setLoading(isLoading) {
        if (!submitBtn) return;
        if (isLoading) {
            submitBtn.disabled = true;
            if (btnText) btnText.classList.add("hidden");
            if (spinner) spinner.classList.remove("hidden");
        } else {
            submitBtn.disabled = false;
            if (btnText) btnText.classList.remove("hidden");
            if (spinner) spinner.classList.add("hidden");
        }
    }
});