document.addEventListener('DOMContentLoaded', async () => {
    console.log("Đã khởi chạy wall.js");

    applySharedTheme();

    const cabinet = document.querySelector('.achievement-cabinet');
    if (!cabinet) return;

    function checkImageExists(url) {
        return new Promise((resolve) => {
            const img = new Image();
            img.onload = () => resolve(true);
            img.onerror = () => resolve(false);
            img.src = url;
        });
    }

    async function detectAvailableBackgrounds() {
        const bgList = ['wall.jpg'];
        let index = 1;

        while (true) {
            const fileName = `wall${index}.jpg`;
            const exists = await checkImageExists(`avatars/wall/${fileName}`);
            if (exists) {
                bgList.push(fileName);
                index++;
            } else {
                break;
            }
        }

        const pngExists = await checkImageExists('avatars/wall/wall.png');
        if (pngExists && !bgList.includes('wall.png')) {
            bgList.push('wall.png');
        }

        console.log("Danh sách hình nền tìm thấy:", bgList);
        return bgList;
    }

    const backgroundList = await detectAvailableBackgrounds();

    let currentBgIndex = parseInt(localStorage.getItem('triathlon_wall_bg_index') || '0', 10);
    if (isNaN(currentBgIndex) || currentBgIndex >= backgroundList.length || currentBgIndex < 0) {
        currentBgIndex = 0;
    }

    function updateCabinetBackground() {
        if (backgroundList.length > 0) {
            cabinet.style.backgroundImage = `url('avatars/wall/${encodeURIComponent(backgroundList[currentBgIndex])}')`;
        }
    }

    function bindChangeBgEvent() {
        const changeBgBtn = document.getElementById('change-bg-btn');
        if (changeBgBtn) {
            changeBgBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                if (backgroundList.length > 0) {
                    currentBgIndex = (currentBgIndex + 1) % backgroundList.length;
                    localStorage.setItem('triathlon_wall_bg_index', currentBgIndex);
                    updateCabinetBackground();
                }
            });
        }
    }

    updateCabinetBackground();

    cabinet.innerHTML = '<div class="loading-spinner">Đang tải huy chương...</div>';

    let userId = null;
    try {
        const userDataRaw = localStorage.getItem("triathlon_user");
        if (userDataRaw) {
            const user = JSON.parse(userDataRaw);
            userId = user.id || user.ID || user.ms || user.ma;
        }
    } catch (e) {
        console.error("Lỗi đọc thông tin người dùng:", e);
    }

    if (!userId) {
        cabinet.innerHTML = `
            <a href="member.html" class="back-btn">←</a>
            <button id="change-bg-btn" class="change-bg-btn" title="Đổi hình nền tủ">
                <i class="fa-solid fa-image"></i>
            </button>
            <p style="color: white; text-align: center; margin-top: 100px;">Vui lòng đăng nhập!</p>
        `;
        updateCabinetBackground();
        bindChangeBgEvent();
        return;
    }

    try {
        const res = await callSystemAPI("getDashboard");

        if (!res || !res.success) throw new Error("Lỗi kết nối API");

        const rankings = res.users || res.data || [];
        const currentUser = Array.isArray(rankings) ? rankings.find(m => {
            const memberId = String(m.id || m.ID || m.ms || m.ma || "").toLowerCase().trim();
            return memberId === String(userId).toLowerCase().trim();
        }) : null;

        if (!currentUser) {
            cabinet.innerHTML = `
                <a href="member.html" class="back-btn">←</a>
                <button id="change-bg-btn" class="change-bg-btn" title="Đổi hình nền tủ">
                    <i class="fa-solid fa-image"></i>
                </button>
                <p style="color: white; text-align: center; margin-top: 100px;">Không tìm thấy dữ liệu cá nhân.</p>
            `;
            updateCabinetBackground();
            bindChangeBgEvent();
            return;
        }

        const medalData = currentUser.medal || "";

        cabinet.innerHTML = `
            <a href="member.html" class="back-btn">←</a>
            <button id="change-bg-btn" class="change-bg-btn" title="Đổi hình nền tủ">
                <i class="fa-solid fa-image"></i>
            </button>
        `;

        updateCabinetBackground();
        bindChangeBgEvent();

        if (medalData && String(medalData).trim() !== "") {
            const medals = String(medalData).split(',').map(m => m.trim()).filter(m => m !== "");

            const positionClasses = [
                'top-left', 'top-center', 'top-right',
                'mid-left', 'mid-center', 'mid-right',
                'bot-left', 'bot-center', 'bot-right'
            ];

            medals.forEach((medalImg, index) => {
                const safeImg = medalImg.replace(/[^a-zA-Z0-9._-]/g, '');
                if (!safeImg) return;
                const fileName = safeImg.includes('.') ? safeImg : `${safeImg}.png`;
                const slot = document.createElement('div');
                const posClass = positionClasses[index] || 'bot-right';
                slot.className = `cup-slot ${posClass}`;

                slot.innerHTML = `
                    <img src="avatars/cup/${encodeURIComponent(fileName)}" class="avatar-img" onerror="this.onerror=null; this.src='avatars/default.jpg';">
                `;

                slot.addEventListener('click', function (e) {
                    e.stopPropagation();
                    this.classList.toggle('is-full-screen');
                });

                cabinet.appendChild(slot);
            });
        }
    } catch (err) {
        console.error("Lỗi tải dữ liệu tủ cúp:", err);
        cabinet.innerHTML = `
            <a href="member.html" class="back-btn">←</a>
            <button id="change-bg-btn" class="change-bg-btn" title="Đổi hình nền tủ">
                <i class="fa-solid fa-image"></i>
            </button>
            <p style="text-align: center; color: #EF4444; margin-top: 100px;">Lỗi tải dữ liệu vinh danh!</p>
        `;
        updateCabinetBackground();
        bindChangeBgEvent();
    }
});

function normalizeThemePath(themeVal) {
    if (!themeVal) return "";
    const clean = String(themeVal).trim();
    if (!clean || clean === "default" || clean === "none") return "";
    if (/^\d+$/.test(clean)) {
        const num = Number(clean);
        if (num >= 1 && num <= 20) return `css/theme/${num}.css`;
        return "css/theme/1.css";
    }
    if (!clean.includes("/") && clean.endsWith(".css")) return `css/theme/${clean}`;
    return clean;
}

function getCurrentMemberId() {
    try {
        const userDataRaw = localStorage.getItem("triathlon_user");
        if (userDataRaw) {
            const user = JSON.parse(userDataRaw);
            return String(user.id || user.ID || user.ms || user.ma || "").trim().toUpperCase();
        }
    } catch (e) {
        console.warn("Không đọc được thông tin member để lấy theme riêng:", e);
    }
    return "";
}

function applySharedTheme() {
    const themeLink = document.getElementById("dynamic-theme-css");
    if (!themeLink) return;

    const memberId = getCurrentMemberId();
    const candidateKeys = [
        "app_theme",
        "tri_active_theme",
        "selectedTheme",
        "theme",
        memberId ? `tri_member_theme_${memberId}` : "",
        memberId ? `theme_${memberId}` : ""
    ].filter(Boolean);

    let rawTheme = "";
    for (const key of candidateKeys) {
        const val = localStorage.getItem(key);
        if (val && String(val).trim()) {
            rawTheme = val;
            break;
        }
    }

    const themePath = normalizeThemePath(rawTheme);
    if (!themePath) {
        themeLink.href = "css/theme/1.css";
        return;
    }

    if ((themeLink.getAttribute("href") || "") !== themePath) {
        themeLink.onerror = () => {
            themeLink.href = "css/theme/1.css";
        };
        themeLink.href = themePath;
    }
}

window.addEventListener("storage", (e) => {
    if (!e.key || e.key.toLowerCase().includes("theme") || e.key === "triathlon_user") {
        applySharedTheme();
    }
});