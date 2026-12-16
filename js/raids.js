const SHINY_ICON = new URL('../img/shiny.svg', import.meta.url);  // 獨立工具頁在子目錄，路徑要相對於這個模組
export function initializeRaidsApp() {
    // 透過檢查第一個容器來防止重複初始化
    const checkContainer = document.getElementById('raid-tier-1');
    if (!checkContainer || checkContainer.innerHTML !== '') return;

    const tierContainerIds = {
        '1-Star Raids': 'raid-tier-1',
        '3-Star Raids': 'raid-tier-3',
        '5-Star Raids': 'raid-tier-5',
        'Mega Raids': 'raid-mega'
    };

    fetch(new URL('../data/raids.json', import.meta.url))
        .then(response => {
            if (!response.ok) {
                throw new Error(`HTTP error! status: ${response.status}`);
            }
            return response.json();
        })
        .then(data => { // ✨ 1. 將變數名稱改為 data
            // ✨ 2. 讀取更新日期並更新 HTML
            const lastUpdatedDate = data.lastUpdated;
            const dateElement = document.querySelector('#raids-app .page-date');
            if (dateElement) {
                dateElement.textContent = `最後更新：${lastUpdatedDate}`;
                // 爬蟲失敗時資料檔不會被覆蓋（scripts/scrape_boss.py），超過 2 天沒更新就提醒頭目可能已輪替
                const m = /(\d{4})年(\d{1,2})月(\d{1,2})日(\d{1,2})時/.exec(lastUpdatedDate || '');
                if (m) {
                    const updatedAt = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4] - 8);  // lastUpdated 是台灣時間
                    if (Date.now() - updatedAt > 48 * 3600 * 1000) {
                        const warn = document.createElement('span');
                        warn.textContent = '（資料可能已過期，頭目以遊戲內為準）';
                        warn.style.cssText = 'color:#b45309;font-weight:600';
                        dateElement.appendChild(warn);
                    }
                }
            }

            // ✨ 3. 從 data.bosses 取得頭目列表
            const raidBosses = data.bosses;

            // 處理每個頭目
            raidBosses.forEach(boss => {
                // 將資料中的 tier 對應到頁面上的容器 ID
                const containerId = tierContainerIds[boss.tier];
                const container = document.getElementById(containerId);

                if (container) {
                    const card = document.createElement('div'); 
                    card.className = 'raid-card';

                    // 如果可以成為異色，則顯示異色圖示
                    const shinyIconHtml = boss.canBeShiny ? `<img class="shiny-icon" src="${SHINY_ICON}" alt="可為異色"/>` : '';

                    // 產生屬性圖示的 HTML
                    const typesHtml = boss.types.map(type =>
                        `<img src="${type.image}" alt="${type.name}" class="type-icon">`
                    ).join('');

                    // 產生天氣加成圖示的 HTML
                    const weatherHtml = boss.boostedWeather.map(weather =>
                        `<img src="${weather.image}" alt="${weather.name}" class="weather-icon">`
                    ).join('');

                    // cpUrl 由 scripts/raid_cp_pages.py 寫入（相對網站根目錄）：有靜態頁連 /cp/<slug>/，沒有就連 CP 查詢
                    const cpHref = boss.cpUrl ? new URL('../' + boss.cpUrl, import.meta.url).href : '';
                    const cpLinkHtml = cpHref ? `<a class="raid-cp-link" href="${cpHref}">IV100 CP 表 →</a>` : '';

                    // 組合完整的卡片 HTML
                    card.innerHTML = `
                        <div class="raid-card-header">
                            <div class="raid-pokemon-image-wrapper tier-${boss.tier.replace('Tier ', '')}">
                                <img src="${boss.image}" alt="${boss.name}" class="raid-pokemon-image" loading="lazy">
                            </div>
                            ${shinyIconHtml}
                        </div>
                        <div class="raid-card-body">
                            <h3 class="pokemon-name">${boss.name}</h3>
                            <div class="pokemon-types">${typesHtml}</div>
                            <div class="combat-power-section">
                                <div class="cp-info">
                                    <span>CP</span>
                                    <p>${boss.combatPower.normal.min} - ${boss.combatPower.normal.max}</p>
                                </div>
                                <div class="cp-info boosted">
                                    <span>
                                        <span class="weather-boost-arrow"></span>
                                        CP
                                    </span>
                                    <p>${boss.combatPower.boosted.min} - ${boss.combatPower.boosted.max}</p>
                                </div>
                            </div>
                            <div class="boosted-weather-section">
                                <strong>天氣加成:</strong>
                                <div class="weather-icons-wrapper">${weatherHtml}</div>
                            </div>
                            ${cpLinkHtml}
                        </div>
                    `;
                    const cpLink = card.querySelector('.raid-cp-link');
                    if (cpLink) cpLink.addEventListener('click', () => {
                        if (window.track) window.track('raid_cp_click', { boss: boss.englishName || '', tier: boss.tier || '' });
                    });
                    container.appendChild(card);
                }
            });
        })
        .catch(error => {
            console.error('讀取 raids.json 時發生錯誤:', error);
            // 發生錯誤時，也可以更新 UI 提示使用者
            const dateElement = document.querySelector('#raids-app .page-date');
            if (dateElement) {
                dateElement.textContent = `資料載入失敗`;
            }
        });
}