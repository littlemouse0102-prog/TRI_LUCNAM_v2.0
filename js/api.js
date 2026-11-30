/**
 * ==========================================
 * TRIATHLON LỤC NAM - CORE API (api.js)
 * ==========================================
 */

const APPS_SCRIPT_URL = "https://script.google.com/macros/s/AKfycbxZE-xrzeiJUWscBaOF5zplTp3kPShJL5FjB7hhf-bxUkhCWd4B3cYj9sX1bCs4zi9dcQ/exec";

const MUTATION_ACTIONS = new Set([
    "addActivity",
    "editActivity",
    "deleteActivity",
    "addMember",
    "resetPin",
    "updateMember"
]);

/**
 * Xóa toàn bộ cache API trong localStorage sau khi có thay đổi dữ liệu phía server
 */
function clearSystemCache() {
    const keysToRemove = [];
    for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key && key.startsWith("cache_")) {
            keysToRemove.push(key);
        }
    }
    keysToRemove.forEach((key) => localStorage.removeItem(key));
}

/**
 * Hàm gọi API hệ thống chung có hỗ trợ Cache thời gian thực
 * @param {string} action - Tên hành động cần gọi (ví dụ: 'getDashboard', 'getRankings',...)
 * @param {Object} data - Dữ liệu truyền đi (hỗ trợ data.forceRefresh = true để bỏ qua cache)
 * @param {number} cacheDurationMinutes - Thời gian lưu cache (tính bằng phút, mặc định 3 phút)
 */
async function callSystemAPI(action, data = {}, cacheDurationMinutes = 3) {
    const payloadData = { ...(data || {}) };
    const forceRefresh = Boolean(payloadData.forceRefresh);
    delete payloadData.forceRefresh;

    const isCacheable = ["getDashboard", "getRankings", "getMemberList"].includes(action);
    const cacheKey = `cache_${action}_${JSON.stringify(payloadData)}`;
    const now = Date.now();

    // 1. Kiểm tra cache nếu hành động cho phép và không ép làm mới
    if (isCacheable && !forceRefresh) {
        const cachedData = localStorage.getItem(cacheKey);
        const cachedTime = localStorage.getItem(`${cacheKey}_time`);

        if (cachedData && cachedTime) {
            const ageInMinutes = (now - parseInt(cachedTime, 10)) / (1000 * 60);
            if (ageInMinutes < cacheDurationMinutes) {
                console.log(`⚡ Lấy dữ liệu từ Cache cho action: ${action}`);
                return JSON.parse(cachedData);
            }
        }
    }

    try {
        const url = `${APPS_SCRIPT_URL}?_t=${now}`;
        const response = await fetch(url, {
            method: "POST",
            headers: { "Content-Type": "text/plain" },
            body: JSON.stringify({ action, ...payloadData })
        });

        if (!response.ok) throw new Error(`HTTP error! status: ${response.status}`);

        const textData = await response.text();
        const result = JSON.parse(textData);

        if (result && result.success) {
            if (isCacheable) {
                localStorage.setItem(cacheKey, JSON.stringify(result));
                localStorage.setItem(`${cacheKey}_time`, now.toString());
            } else if (MUTATION_ACTIONS.has(action)) {
                console.log(`🚀 Thao tác '${action}' thành công, đang dọn dẹp cache cũ...`);
                clearSystemCache();
            }
        }

        return result;
    } catch (error) {
        console.error("❌ Lỗi API:", error);

        const fallbackData = localStorage.getItem(cacheKey);
        if (fallbackData) {
            console.warn("⚠️ Sử dụng dữ liệu dự phòng từ Cache do lỗi kết nối!");
            return JSON.parse(fallbackData);
        }

        return { success: false, msg: "Lỗi kết nối server" };
    }
}

/**
 * Hàm upload hoạt động mới và tự động xóa sạch toàn bộ cache liên quan ngay lập tức
 * @param {Object} activityData - Dữ liệu hoạt động cần thêm
 */
async function uploadActivityData(activityData) {
    const result = await callSystemAPI("addActivity", activityData, 0);
    if (result && result.success) {
        clearSystemCache();
    }
    return result;
}

/**
 * Lấy thông tin user hiện tại đang đăng nhập từ LocalStorage
 */
function getCurrentUser() {
    try {
        const userJson = localStorage.getItem("triathlon_user");
        return userJson ? JSON.parse(userJson) : null;
    } catch (err) {
        console.error("Lỗi đọc LocalStorage:", err);
        return null;
    }
}
(function syncGlassOnPageLoad() {
    const apply = (val) => {
        const num = Number(val);
        const level = (val === null || val === undefined || val === '' || Number.isNaN(num))
            ? '2'
            : String(Math.min(4, Math.max(0, Math.trunc(num))));
        document.documentElement.setAttribute('data-glass-level', level);
        if (document.body) {
            document.body.setAttribute('data-glass-level', level);
        }
    };

    const run = () => {
        try {
            apply(localStorage.getItem('tln_glass_level') ?? '2');
        } catch (_) {
            apply('2');
        }
    };

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', run);
    } else {
        run();
    }

    window.addEventListener('storage', (e) => {
        if (e.key === 'tln_glass_level') apply(e.newValue);
    });
})();
