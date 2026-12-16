const HISTORY_KEY = "shopee_history";
const PIN_KEY = "buskar_access_pin";
const EXPIRATION_MS = 7 * 24 * 60 * 60 * 1000;

const productLinkInput = document.getElementById("productLink");
const clearInputBtn = document.getElementById("clearInputBtn");
const pasteBtn = document.getElementById("pasteBtn");
const generateBtn = document.getElementById("generateBtn");
const btnText = generateBtn.querySelector(".btn-text");
const btnSpinner = generateBtn.querySelector(".spinner");
const errorBanner = document.getElementById("errorBanner");

const channelChips = document.getElementById("channelChips");
const subIdInput = document.getElementById("subIdInput");

const resultCard = document.getElementById("resultCard");
const productImage = document.getElementById("productImage");
const imageFallback = document.getElementById("imageFallback");
const shopBadge = document.getElementById("shopBadge");
const discountBadge = document.getElementById("discountBadge");
const commissionBadge = document.getElementById("commissionBadge");
const productName = document.getElementById("productName");
const priceDisplay = document.getElementById("priceDisplay");
const catalogNote = document.getElementById("catalogNote");
const affiliateLinkInput = document.getElementById("affiliateLink");
const copyLinkBtn = document.getElementById("copyLinkBtn");
const copyPostBtn = document.getElementById("copyPostBtn");
const openOriginalBtn = document.getElementById("openOriginalBtn");

const historyList = document.getElementById("historyList");
const historyCount = document.getElementById("historyCount");
const historySearch = document.getElementById("historySearch");
const clearHistoryBtn = document.getElementById("clearHistoryBtn");

const pinModal = document.getElementById("pinModal");
const pinInput = document.getElementById("pinInput");
const pinError = document.getElementById("pinError");
const pinSubmitBtn = document.getElementById("pinSubmitBtn");
const toastEl = document.getElementById("toast");

let currentResult = null;
let toastTimer = null;
let clearConfirmTimer = null;

function showToast(message) {
    toastEl.textContent = message;
    toastEl.classList.remove("hidden");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
        toastEl.classList.add("hidden");
    }, 2400);
}

function showError(message) {
    errorBanner.textContent = message;
    errorBanner.classList.remove("hidden");
}

function clearError() {
    errorBanner.textContent = "";
    errorBanner.classList.add("hidden");
}

function setLoading(isLoading) {
    generateBtn.disabled = isLoading;
    btnText.textContent = isLoading ? "Gerando link..." : "Gerar link de afiliado";
    btnSpinner.classList.toggle("hidden", !isLoading);
}

function formatBRL(value) {
    if (typeof value !== "number" || Number.isNaN(value)) return null;
    return value.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

function formatPriceRange(item) {
    const min = formatBRL(item.price_min);
    const max = formatBRL(item.price_max);
    const single = formatBRL(item.price);

    if (min && max && item.price_min !== item.price_max) {
        return `${min} – ${max}`;
    }
    return single || min || max || "Preço indisponível";
}

function formatDate(timestamp) {
    try {
        return new Intl.DateTimeFormat("pt-BR", {
            day: "2-digit",
            month: "2-digit",
            hour: "2-digit",
            minute: "2-digit",
        }).format(new Date(timestamp));
    } catch {
        return "";
    }
}

function buildPromoMessage(item) {
    const title = item.name || "Oferta na Shopee";
    const priceText = formatPriceRange(item);
    const lines = [`🔥 ${title}`];
    if (priceText !== "Preço indisponível") {
        lines.push(`💰 ${priceText}`);
    }
    lines.push(`🛒 Compre aqui: ${item.affiliate_link}`);
    return lines.join("\n");
}

async function copyText(text, successMsg) {
    if (!text) return;
    try {
        await navigator.clipboard.writeText(text);
        showToast(successMsg);
    } catch {
        const helper = document.createElement("textarea");
        helper.value = text;
        helper.setAttribute("readonly", "");
        helper.style.position = "fixed";
        helper.style.opacity = "0";
        document.body.appendChild(helper);
        helper.select();
        document.execCommand("copy");
        document.body.removeChild(helper);
        showToast(successMsg);
    }
}

// ======= HISTÓRICO (LOCALSTORAGE) =======

function loadHistory() {
    let items = [];
    try {
        const raw = JSON.parse(localStorage.getItem(HISTORY_KEY) || "[]");
        if (Array.isArray(raw)) {
            items = raw;
        }
    } catch {
        items = [];
    }

    const now = Date.now();
    const valid = items.filter(
        (item) => item && typeof item.createdAt === "number" && now - item.createdAt < EXPIRATION_MS
    );

    if (valid.length !== items.length) {
        localStorage.setItem(HISTORY_KEY, JSON.stringify(valid));
    }
    return valid;
}

function saveToHistory(entry) {
    const history = loadHistory().filter((item) => item.affiliate_link !== entry.affiliate_link);
    history.unshift(entry);
    localStorage.setItem(HISTORY_KEY, JSON.stringify(history.slice(0, 100)));
}

function removeHistoryItem(id) {
    const history = loadHistory().filter((item) => item.id !== id);
    localStorage.setItem(HISTORY_KEY, JSON.stringify(history));
    renderHistory();
}

function renderHistory() {
    const history = loadHistory();
    const filter = (historySearch.value || "").trim().toLowerCase();

    historyCount.textContent = String(history.length);
    clearHistoryBtn.classList.toggle("hidden", history.length === 0);
    historySearch.classList.toggle("hidden", history.length < 2);

    historyList.replaceChildren();

    const filtered = filter
        ? history.filter((item) => {
              const haystack = `${item.name || ""} ${item.shop_name || ""} ${item.sub_id || ""} ${item.affiliate_link || ""}`.toLowerCase();
              return haystack.includes(filter);
          })
        : history;

    if (filtered.length === 0) {
        const empty = document.createElement("p");
        empty.className = "history-empty";
        empty.textContent = history.length
            ? "Nenhum item encontrado para essa busca."
            : "Nenhum link gerado nos últimos 7 dias.";
        historyList.appendChild(empty);
        return;
    }

    filtered.forEach((item) => {
        const card = document.createElement("article");
        card.className = "history-item";

        if (item.image) {
            const img = document.createElement("img");
            img.className = "history-thumb";
            img.src = item.image;
            img.alt = item.name || "Produto Shopee";
            img.loading = "lazy";
            img.addEventListener("error", () => {
                const fallback = document.createElement("div");
                fallback.className = "history-thumb";
                fallback.textContent = "🛍️";
                img.replaceWith(fallback);
            });
            card.appendChild(img);
        } else {
            const fallback = document.createElement("div");
            fallback.className = "history-thumb";
            fallback.textContent = "🛍️";
            card.appendChild(fallback);
        }

        const body = document.createElement("div");
        body.className = "history-body";

        const title = document.createElement("div");
        title.className = "history-name";
        title.textContent = item.name || item.product_url || item.affiliate_link;
        body.appendChild(title);

        const sub = document.createElement("div");
        sub.className = "history-sub";

        const priceSpan = document.createElement("span");
        priceSpan.className = "history-price";
        priceSpan.textContent = formatPriceRange(item);
        sub.appendChild(priceSpan);

        if (item.sub_id) {
            const tagSpan = document.createElement("span");
            tagSpan.className = "pill pill-neutral";
            tagSpan.textContent = item.sub_id;
            sub.appendChild(tagSpan);
        }

        const dateSpan = document.createElement("span");
        dateSpan.textContent = formatDate(item.createdAt);
        sub.appendChild(dateSpan);

        body.appendChild(sub);

        const actions = document.createElement("div");
        actions.className = "history-actions";

        const copyBtn = document.createElement("button");
        copyBtn.type = "button";
        copyBtn.className = "btn btn-success btn-sm";
        copyBtn.textContent = "Copiar link";
        copyBtn.addEventListener("click", () => copyText(item.affiliate_link, "Link copiado!"));

        const msgBtn = document.createElement("button");
        msgBtn.type = "button";
        msgBtn.className = "btn btn-outline btn-sm";
        msgBtn.textContent = "Copiar msg";
        msgBtn.addEventListener("click", () =>
            copyText(buildPromoMessage(item), "Mensagem pronta copiada!")
        );

        const delBtn = document.createElement("button");
        delBtn.type = "button";
        delBtn.className = "btn btn-ghost btn-sm";
        delBtn.textContent = "Remover";
        delBtn.addEventListener("click", () => removeHistoryItem(item.id));

        actions.append(copyBtn, msgBtn, delBtn);
        body.appendChild(actions);
        card.appendChild(body);
        historyList.appendChild(card);
    });
}

// ======= RESULTADO =======

function showResult(data) {
    currentResult = data;
    resultCard.classList.remove("hidden");

    if (data.image) {
        productImage.src = data.image;
        productImage.classList.remove("hidden");
        imageFallback.classList.add("hidden");
    } else {
        productImage.removeAttribute("src");
        productImage.classList.add("hidden");
        imageFallback.classList.remove("hidden");
    }

    if (data.shop_name) {
        shopBadge.textContent = data.shop_name;
        shopBadge.classList.remove("hidden");
    } else {
        shopBadge.classList.add("hidden");
    }

    if (typeof data.discount_rate === "number" && data.discount_rate > 0) {
        discountBadge.textContent = `-${data.discount_rate}%`;
        discountBadge.classList.remove("hidden");
    } else {
        discountBadge.classList.add("hidden");
    }

    if (typeof data.commission_rate === "number" && data.commission_rate > 0) {
        const pct = (data.commission_rate * 100).toFixed(1).replace(".0", "");
        const commBrl = formatBRL(data.commission);
        commissionBadge.textContent = commBrl
            ? `Comissão ${pct}% (~${commBrl})`
            : `Comissão ${pct}%`;
        commissionBadge.classList.remove("hidden");
    } else {
        commissionBadge.classList.add("hidden");
    }

    productName.textContent = data.name || "Link de afiliado gerado";
    priceDisplay.textContent = data.product_found ? formatPriceRange(data) : "";

    if (!data.product_found) {
        catalogNote.textContent =
            "O link curto já está ativo para sua conta! Este item não retornou preço/foto no catálogo de ofertas da Shopee.";
        catalogNote.classList.remove("hidden");
    } else {
        catalogNote.classList.add("hidden");
    }

    affiliateLinkInput.value = data.affiliate_link || "";
    openOriginalBtn.href = data.product_url || data.affiliate_link || "#";
}

productImage.addEventListener("error", () => {
    productImage.classList.add("hidden");
    imageFallback.classList.remove("hidden");
});

// ======= PIN OPCIONAL =======

function getStoredPin() {
    return localStorage.getItem(PIN_KEY) || "";
}

function openPinModal(message = "") {
    if (message) {
        pinError.textContent = message;
        pinError.classList.remove("hidden");
    } else {
        pinError.classList.add("hidden");
    }
    pinModal.classList.remove("hidden");
    pinInput.focus();
}

async function submitPin() {
    const pin = pinInput.value.trim();
    if (!pin) {
        pinError.textContent = "Digite o código de acesso.";
        pinError.classList.remove("hidden");
        return;
    }

    pinSubmitBtn.disabled = true;
    try {
        const resp = await fetch("/api/verify-pin", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ pin }),
        });
        if (!resp.ok) {
            const payload = await resp.json().catch(() => ({}));
            pinError.textContent = payload.error || "Código incorreto.";
            pinError.classList.remove("hidden");
            return;
        }
        localStorage.setItem(PIN_KEY, pin);
        pinModal.classList.add("hidden");
        pinInput.value = "";
        showToast("Acesso liberado!");
    } catch {
        pinError.textContent = "Erro de conexão ao verificar código.";
        pinError.classList.remove("hidden");
    } finally {
        pinSubmitBtn.disabled = false;
    }
}

pinSubmitBtn.addEventListener("click", submitPin);
pinInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter") submitPin();
});

// ======= EVENTOS PRINCIPAIS =======

function syncClearBtn() {
    clearInputBtn.classList.toggle("hidden", !productLinkInput.value.trim());
}

productLinkInput.addEventListener("input", () => {
    clearError();
    syncClearBtn();
});

productLinkInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
        generateBtn.click();
    }
});

clearInputBtn.addEventListener("click", () => {
    productLinkInput.value = "";
    clearError();
    syncClearBtn();
    productLinkInput.focus();
});

pasteBtn.addEventListener("click", async () => {
    clearError();
    if (!navigator.clipboard || !navigator.clipboard.readText) {
        showError("Seu navegador não permite colar pelo botão. Toque no campo e cole normalmente.");
        productLinkInput.focus();
        return;
    }
    try {
        const text = await navigator.clipboard.readText();
        if (!text.trim()) {
            showToast("A área de transferência está vazia.");
            return;
        }
        productLinkInput.value = text.trim();
        syncClearBtn();
        showToast("Link colado!");
    } catch {
        showError("Permita colar ou cole manualmente no campo ao lado.");
        productLinkInput.focus();
    }
});

channelChips.addEventListener("click", (e) => {
    const chip = e.target.closest(".chip");
    if (!chip) return;
    channelChips.querySelectorAll(".chip").forEach((c) => c.classList.remove("active"));
    chip.classList.add("active");
    subIdInput.value = chip.dataset.subid || "";
});

subIdInput.addEventListener("input", () => {
    const val = subIdInput.value.trim().toLowerCase();
    channelChips.querySelectorAll(".chip").forEach((c) => {
        c.classList.toggle("active", c.dataset.subid === val);
    });
});

generateBtn.addEventListener("click", async () => {
    clearError();
    const url = productLinkInput.value.trim();
    if (!url) {
        showError("Cole o link de um produto da Shopee primeiro.");
        productLinkInput.focus();
        return;
    }

    setLoading(true);
    try {
        const headers = { "Content-Type": "application/json" };
        const pin = getStoredPin();
        if (pin) {
            headers["X-Access-Pin"] = pin;
        }

        const resp = await fetch("/generate", {
            method: "POST",
            headers,
            body: JSON.stringify({
                url,
                sub_id: subIdInput.value.trim() || null,
            }),
        });

        const data = await resp.json().catch(() => ({}));

        if (resp.status === 401) {
            localStorage.removeItem(PIN_KEY);
            openPinModal(data.error || "Digite o código de acesso.");
            return;
        }

        if (!resp.ok || data.error) {
            showError(data.error || "Não foi possível gerar o link agora.");
            return;
        }

        const record = {
            id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            name: data.name,
            price: data.price,
            price_min: data.price_min,
            price_max: data.price_max,
            discount_rate: data.discount_rate,
            image: data.image,
            shop_name: data.shop_name,
            commission_rate: data.commission_rate,
            commission: data.commission,
            product_url: data.product_url,
            affiliate_link: data.affiliate_link,
            sub_id: data.sub_id,
            product_found: data.product_found,
            createdAt: Date.now(),
        };

        showResult(record);
        saveToHistory(record);
        renderHistory();
        showToast("Link de afiliado pronto!");
    } catch {
        showError("Sem conexão com o servidor. Verifique sua internet e tente novamente.");
    } finally {
        setLoading(false);
    }
});

copyLinkBtn.addEventListener("click", () => {
    if (currentResult) {
        copyText(currentResult.affiliate_link, "Link curto copiado!");
    }
});

copyPostBtn.addEventListener("click", () => {
    if (currentResult) {
        copyText(buildPromoMessage(currentResult), "Mensagem pronta copiada!");
    }
});

historySearch.addEventListener("input", renderHistory);

clearHistoryBtn.addEventListener("click", () => {
    if (clearHistoryBtn.dataset.armed !== "true") {
        clearHistoryBtn.dataset.armed = "true";
        clearHistoryBtn.textContent = "Confirmar limpeza?";
        clearTimeout(clearConfirmTimer);
        clearConfirmTimer = setTimeout(() => {
            clearHistoryBtn.dataset.armed = "false";
            clearHistoryBtn.textContent = "Limpar tudo";
        }, 3500);
        return;
    }

    localStorage.removeItem(HISTORY_KEY);
    clearHistoryBtn.dataset.armed = "false";
    clearHistoryBtn.textContent = "Limpar tudo";
    renderHistory();
    showToast("Histórico apagado.");
});

// Inicialização
if (document.body.dataset.requirePin === "true" && !getStoredPin()) {
    openPinModal();
}
syncClearBtn();
renderHistory();
