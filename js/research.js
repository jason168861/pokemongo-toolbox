const SHINY_ICON = new URL('../img/shiny.svg', import.meta.url);  // 獨立工具頁在子目錄，路徑要相對於這個模組
export function initializeResearchApp() {
    const researchAppContainer = document.getElementById('research-app');
    // 防止重複初始化
    if (!researchAppContainer || researchAppContainer.dataset.initialized === 'true') {
        return;
    }

    const container = document.getElementById('research-container');
    const toggles = researchAppContainer.querySelectorAll('input[name="reward-toggle"]');

    function simpleHash(str) { let hash = 0; for (let i = 0; i < str.length; i++) { const char = str.charCodeAt(i); hash = (hash << 5) - hash + char; hash |= 0; } return Math.abs(hash); }
    function generateCategoryColors(categoryName) { const hash = simpleHash(categoryName); const hue = hash % 360; return { mainColor: `hsl(${hue}, 65%, 50%)`, lightColor: `hsl(${hue}, 80%, 94%)` }; }

    // showAll:整類任務都只給道具時(例如 Choose Your Path),「精簡」模式也要照樣顯示,不然整類只剩一個標題
    function createRewardBubble(reward, showAll) {
        const bubble = document.createElement('div');
        bubble.className = `reward-bubble ${reward.isFeatured || showAll ? 'featured' : ''}`;
        bubble.innerHTML = `
            <img src="${reward.imageUrl}" alt="${reward.name}">
            ${reward.isShiny ? `<img class="shiny-icon" src="${SHINY_ICON}">` : ''}
            ${reward.quantity ? `<div class="quantity">${reward.quantity}</div>` : ''}
        `;
        return bubble;
    }

    function createRewardDetailRow(reward, showAll) {
        const row = document.createElement('div');
        row.className = `reward-detail-row ${reward.isFeatured || showAll ? 'featured' : ''}`;
        const hasPokemonIcon = reward.pokemonIconUrl;
        let rewardHTML = '';
        if (reward.type === 'encounter') {
            rewardHTML = `
                <div class="reward-bubble" >
                    <img src="${reward.imageUrl}" alt="${reward.name}">
                    ${reward.isShiny ? `<img class="shiny-icon" src="${SHINY_ICON}">` : ''}
                </div>
                <div class="reward-details">
                    <span class="reward-name">${reward.name}</span>
                    <div class="cp-values">
                        <span class="max-cp"><div>Max CP</div>${reward.maxCp}</span>
                        <span class="min-cp"><div>Min CP</div>${reward.minCp}</span>
                    </div>
                </div>`;
        } else {
            rewardHTML = `
                <div class="reward-bubble" style="background-color: #e0f3ff;">
                    <img src="${reward.imageUrl}" alt="${reward.name}">
                    ${hasPokemonIcon ? `<div class="pokemon-on-energy"><img src="${reward.pokemonIconUrl}" alt=""></div>` : ''}
                </div>
                <div class="reward-details">
                    <span class="reward-name">${reward.name}</span>
                </div>`;
        }
        row.innerHTML = rewardHTML;
        return row;
    }

    function addAccordionListeners() {
        const allTaskHeaders = container.querySelectorAll('.task-header');
        allTaskHeaders.forEach(header => {
            header.addEventListener('click', () => {
                header.parentElement.classList.toggle('active');
            });
        });
    }

    function renderData(data) {
        const leftColumn = document.getElementById('left-column');
        const rightColumn = document.getElementById('right-column');
        if (!data || !data.length || !leftColumn || !rightColumn) return;
        leftColumn.innerHTML = '';
        rightColumn.innerHTML = '';
        data.forEach((category, index) => {
            const categoryDiv = document.createElement('div');
            categoryDiv.className = 'task-category';
            const { mainColor, lightColor } = generateCategoryColors(category.category);
            categoryDiv.style.setProperty('--category-main-color', mainColor);
            categoryDiv.style.setProperty('--category-bg-color', lightColor);
            const categoryTitle = document.createElement('h2');
            categoryTitle.textContent = category.category;
            categoryDiv.appendChild(categoryTitle);
            // 整類都沒有「主要獎勵」(全是道具) → 精簡模式也不藏;不然這一類在預設畫面是空的
            const showAll = !category.tasks.some(t => t.rewards.some(r => r.isFeatured));

            category.tasks.forEach(task => {
                if (task.rewards.length === 0) return;
                const taskItemDiv = document.createElement('div');
                taskItemDiv.className = 'task-item';
                if (!showAll && !task.rewards.some(r => r.isFeatured)) {
                    taskItemDiv.classList.add('has-no-featured-rewards');
                }
                const taskHeader = document.createElement('div');
                taskHeader.className = 'task-header';
                taskHeader.innerHTML = `<span class="task-text">${task.description}</span>`;
                const rewardPreview = document.createElement('div');
                rewardPreview.className = 'reward-preview';
                task.rewards.forEach(reward => {
                    rewardPreview.appendChild(createRewardBubble(reward, showAll));
                });
                rewardPreview.innerHTML += '<span class="expand-arrow">▼</span>';
                taskHeader.appendChild(rewardPreview);
                
                const detailsContainer = document.createElement('div');
                detailsContainer.className = 'reward-details-container';
                const detailsContent = document.createElement('div');
                detailsContent.className = 'possible-rewards-content';
                task.rewards.forEach(reward => {
                    detailsContent.appendChild(createRewardDetailRow(reward, showAll));
                });
                detailsContainer.appendChild(detailsContent);

                taskItemDiv.appendChild(taskHeader);
                taskItemDiv.appendChild(detailsContainer);
                categoryDiv.appendChild(taskItemDiv);
            });

            if (index % 2 === 0) { leftColumn.appendChild(categoryDiv); } 
            else { rightColumn.appendChild(categoryDiv); }
        });
        addAccordionListeners();
    }
    
    function setupFilters() {
            toggles.forEach(toggle => {
                toggle.addEventListener('change', (event) => {
                    container.classList.toggle('hide-items', event.target.id === 'less-option');
                });
            });
            const initiallyChecked = researchAppContainer.querySelector('input[name="reward-toggle"]:checked');
            if (initiallyChecked) {
                container.classList.toggle('hide-items', initiallyChecked.id === 'less-option');
            }
    }

    fetch(new URL('../data/research.json', import.meta.url))
        .then(response => {
            if (!response.ok) {
                throw new Error(`HTTP error! status: ${response.status}`);
            }
            return response.json();
        })
        .then(data => {
            renderData(data);
            setupFilters();
            researchAppContainer.dataset.initialized = 'true'; // 標記為已初始化
        })
        .catch(error => {
            console.error('載入田野調查資料時發生錯誤:', error);
            container.innerHTML = '<p style="text-align: center; color: red;">載入資料失敗，請檢查 `research.json` 檔案是否存在且格式正確。</p>';
        })
        // HTML 先以 .is-loading 預留任務列表的高度（避免 CLS），不論成功或失敗都在第一次填入後解除
        .finally(() => container.classList.remove('is-loading'));
}
