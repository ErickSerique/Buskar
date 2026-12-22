const HISTORY_KEY = "shopee_history";
const CREDS_KEY = "buskar_shopee_credentials";
const PIN_KEY = "buskar_access_pin";
const TEMPLATE_KEY = "buskar_message_template";
const DEFAULT_API_URL = "https://open-api.affiliate.shopee.com.br/graphql";
const EXPIRATION_MS = 7 * 24 * 60 * 60 * 1000;

const DEFAULT_MESSAGE_TEMPLATE = [
    "🛍️ *{nome}*",
    "",
    "~De: {preco_original}~",
    "*Por: {preco_novo}* ✅",
    "",
    "🛒 Compre aqui ⬇️⬇️",
    "{link}",
    "",
    "_O preço e disponibilidade do produto podem variar, pois as promoções são por tempo limitado._",
].join("\n");

const SAMPLE_PREVIEW_ITEM = {
    name: "Estojo Limpador Ultrassônico Portátil para Joias, Óculos e Pincéis de Maquiagem Multiuso",
    price: 28.5,
    price_min: 28.5,
    price_max: 28.5,
    price_before_discount: 50.0,
    discount_rate: 43,
    shop_name: "Loja Oficial",
    affiliate_link: "https://s.shopee.com.br/3LTFWOZqdu",
};

const hasServerCreds = document.body.dataset.hasServerCreds === "true";
const requirePin = document.body.dataset.requirePin === "true";

const templateBtn = document.getElementById("templateBtn");
const accountBtn = document.getElementById("accountBtn");
const accountDot = document.getElementById("accountDot");
const accountLabel = document.getElementById("accountLabel");
const setupNotice = document.getElementById("setupNotice");
const setupNoticeBtn = document.getElementById("setupNoticeBtn");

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
const subIdBadge = document.getElementById("subIdBadge");
const discountBadge = document.getElementById("discountBadge");
const commissionBadge = document.getElementById("commissionBadge");
const productName = document.getElementById("productName");
const originalPriceDisplay = document.getElementById("originalPriceDisplay");
const priceDisplay = document.getElementById("priceDisplay");
const catalogNote = document.getElementById("catalogNote");
const affiliateLinkInput = document.getElementById("affiliateLink");
const copyLinkBtn = document.getElementById("copyLinkBtn");
const copyPostBtn = document.getElementById("copyPostBtn");
const openOriginalBtn = document.getElementById("openOriginalBtn");
const resultMessagePreview = document.getElementById("resultMessagePreview");

const historyList = document.getElementById("historyList");
const historyCount = document.getElementById("historyCount");
const historySearch = document.getElementById("historySearch");
const clearHistoryBtn = document.getElementById("clearHistoryBtn");

const templateModal = document.getElementById("templateModal");
const closeTemplateBtn = document.getElementById("closeTemplateBtn");
const placeholderChips = document.getElementById("placeholderChips");
const templateTextarea = document.getElementById("templateTextarea");
const templatePreview = document.getElementById("templatePreview");
const resetTemplateBtn = document.getElementById("resetTemplateBtn");
const saveTemplateBtn = document.getElementById("saveTemplateBtn");

const settingsModal = document.getElementById("settingsModal");
const closeSettingsBtn = document.getElementById("closeSettingsBtn");
const credAppId = document.getElementById("credAppId");
const credSecret = document.getElementById("credSecret");
const credApiUrl = document.getElementById("credApiUrl");
const toggleSecretBtn = document.getElementById("toggleSecretBtn");
const settingsError = document.getElementById("settingsError");
const settingsSuccess = document.getElementById("settingsSuccess");
const saveCredsBtn = document.getElementById("saveCredsBtn");
const unlinkCredsBtn = document.getElementById("unlinkCredsBtn");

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
    }, 2200);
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
    btnText.textContent = isLoading ? "Gerando..." : "Gerar";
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

function getOriginalPrice(item) {
    if (!item) return null;
    if (typeof item.price_before_discount === "number" && item.price_before_discount > 0) {
        return item.price_before_discount;
    }
    const base = typeof item.price_min === "number" ? item.price_min : item.price;
    if (
        typeof item.discount_rate === "number" &&
        item.discount_rate > 0 &&
        item.discount_rate < 100 &&
        typeof base === "number" &&
        base > 0
    ) {
        return Math.round((base / (1 - item.discount_rate / 100)) * 100) / 100;
    }
    return null;
}

function getSavedTemplate() {
    try {
        const stored = localStorage.getItem(TEMPLATE_KEY);
        if (stored && stored.trim()) {
            return stored;
        }
    } catch {
        // ignore storage access issues
    }
    return DEFAULT_MESSAGE_TEMPLATE;
}

function normalizePlaceholderKey(rawKey) {
    return rawKey
        .trim()
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[\s-]+/g, "_");
}

function resolvePlaceholder(key, item) {
    const priceText = formatPriceRange(item);
    const originalVal = formatBRL(getOriginalPrice(item));
    const currentVal = priceText !== "Preço indisponível" ? priceText : "";

    switch (key) {
        case "nome":
        case "produto":
        case "titulo":
            return { matched: true, value: item.name || "Oferta Shopee" };
        case "preco_original":
        case "valor_original":
        case "preco_antigo":
        case "valor_antigo":
        case "de":
            return { matched: true, value: originalVal || "" };
        case "preco_novo":
        case "valor_novo":
        case "preco_atual":
        case "valor_atual":
        case "preco":
        case "valor":
        case "por":
            return { matched: true, value: currentVal };
        case "desconto":
            return {
                matched: true,
                value:
                    typeof item.discount_rate === "number" && item.discount_rate > 0
                        ? `${item.discount_rate}%`
                        : "",
            };
        case "link":
        case "link_curto":
            return { matched: true, value: item.affiliate_link || "" };
        case "loja":
            return { matched: true, value: item.shop_name || "" };
        default:
            return { matched: false, value: "" };
    }
}

function buildPromoMessage(item, customTemplate = null) {
    const template = customTemplate !== null ? customTemplate : getSavedTemplate();
    const lines = template.replace(/\r\n/g, "\n").split("\n");
    const outputLines = [];

    for (const line of lines) {
        let hadEmptyKnownToken = false;
        let hadNonEmptyKnownToken = false;

        const replaced = line.replace(/\{([^{}]+)\}|\[([^\[\]]+)\]/g, (full, braceKey, bracketKey) => {
            const normalized = normalizePlaceholderKey(braceKey || bracketKey || "");
            const resolved = resolvePlaceholder(normalized, item);
            if (!resolved.matched) {
                return full;
            }
            if (resolved.value) {
                hadNonEmptyKnownToken = true;
            } else {
                hadEmptyKnownToken = true;
            }
            return resolved.value;
        });

        if (hadEmptyKnownToken && !hadNonEmptyKnownToken) {
            continue;
        }
        outputLines.push(replaced);
    }

    return outputLines
        .join("\n")
        .replace(/\n{3,}/g, "\n\n")
        .trim();
}

const INLINE_MARKDOWN_PATTERN =
    /(https?:\/\/[^\s<>]+)|\*\*([^*\n]+?)\*\*|\*([^*\s][^*\n]*?[^*\s]|[^*\s])\*|~~([^~\n]+?)~~|~([^~\s][^~\n]*?[^~\s]|[^~\s])~|(^|[^\p{L}\p{N}_])_([^_\s][^_\n]*?[^_\s]|[^_\s])_(?=[^\p{L}\p{N}_]|$)/;

function appendFormattedInline(parent, text, depth = 0) {
    if (depth > 4) {
        parent.appendChild(document.createTextNode(text));
        return;
    }

    const regex = new RegExp(INLINE_MARKDOWN_PATTERN.source, "gu");
    let lastIndex = 0;

    let match;
    while ((match = regex.exec(text)) !== null) {
        if (match.index > lastIndex) {
            parent.appendChild(document.createTextNode(text.slice(lastIndex, match.index)));
        }

        if (match[1]) {
            const url = match[1];
            const anchor = document.createElement("a");
            anchor.href = url;
            anchor.target = "_blank";
            anchor.rel = "noopener noreferrer";
            anchor.textContent = url;
            parent.appendChild(anchor);
        } else if (match[2] || match[3]) {
            const strong = document.createElement("strong");
            appendFormattedInline(strong, match[2] || match[3], depth + 1);
            parent.appendChild(strong);
        } else if (match[4] || match[5]) {
            const del = document.createElement("del");
            appendFormattedInline(del, match[4] || match[5], depth + 1);
            parent.appendChild(del);
        } else if (match[7]) {
            if (match[6]) {
                parent.appendChild(document.createTextNode(match[6]));
            }
            const em = document.createElement("em");
            appendFormattedInline(em, match[7], depth + 1);
            parent.appendChild(em);
        }

        lastIndex = regex.lastIndex;
    }

    if (lastIndex < text.length) {
        parent.appendChild(document.createTextNode(text.slice(lastIndex)));
    }
}

function renderFormattedMessage(container, text) {
    container.replaceChildren();
    const lines = String(text || "").replace(/\r\n/g, "\n").split("\n");
    lines.forEach((line, index) => {
        if (index > 0) {
            container.appendChild(document.createElement("br"));
        }
        if (line) {
            appendFormattedInline(container, line);
        }
    });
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

// ======= CREDENCIAIS LOCAIS (POR USUÁRIO) =======

function getSavedCredentials() {
    try {
        const parsed = JSON.parse(localStorage.getItem(CREDS_KEY) || "null");
        if (parsed && parsed.app_id && parsed.secret) {
            return {
                app_id: String(parsed.app_id).trim(),
                secret: String(parsed.secret).trim(),
                api_url: String(parsed.api_url || DEFAULT_API_URL).trim(),
            };
        }
    } catch {
        // ignore malformed storage
    }
    return null;
}

function updateAccountStatusUI() {
    const userCreds = getSavedCredentials();
    if (userCreds) {
        accountDot.classList.add("connected");
        accountLabel.textContent = "Conta vinculada";
        setupNotice.classList.add("hidden");
    } else if (hasServerCreds) {
        accountDot.classList.add("connected");
        accountLabel.textContent = "Conta do servidor";
        setupNotice.classList.add("hidden");
    } else {
        accountDot.classList.remove("connected");
        accountLabel.textContent = "Vincular conta";
        setupNotice.classList.remove("hidden");
    }
}

function openSettingsModal() {
    const creds = getSavedCredentials();
    credAppId.value = creds ? creds.app_id : "";
    credSecret.value = creds ? creds.secret : "";
    credApiUrl.value = creds ? creds.api_url : DEFAULT_API_URL;
    credSecret.type = "password";
    toggleSecretBtn.textContent = "Ver";

    settingsError.classList.add("hidden");
    settingsSuccess.classList.add("hidden");
    unlinkCredsBtn.classList.toggle("hidden", !creds);
    settingsModal.classList.remove("hidden");
    credAppId.focus();
}

function closeSettingsModal() {
    settingsModal.classList.add("hidden");
}

accountBtn.addEventListener("click", openSettingsModal);
setupNoticeBtn.addEventListener("click", openSettingsModal);
closeSettingsBtn.addEventListener("click", closeSettingsModal);
settingsModal.addEventListener("click", (e) => {
    if (e.target === settingsModal) closeSettingsModal();
});

// ======= TEXTO BASE (LOCALSTORAGE) =======

function updateTemplatePreview() {
    const sample = currentResult || SAMPLE_PREVIEW_ITEM;
    renderFormattedMessage(templatePreview, buildPromoMessage(sample, templateTextarea.value));
}

function openTemplateModal() {
    templateTextarea.value = getSavedTemplate();
    updateTemplatePreview();
    templateModal.classList.remove("hidden");
    templateTextarea.focus();
}

function closeTemplateModal() {
    templateModal.classList.add("hidden");
}

templateBtn.addEventListener("click", openTemplateModal);
closeTemplateBtn.addEventListener("click", closeTemplateModal);
templateModal.addEventListener("click", (e) => {
    if (e.target === templateModal) closeTemplateModal();
});

templateTextarea.addEventListener("input", updateTemplatePreview);

placeholderChips.addEventListener("click", (e) => {
    const chip = e.target.closest(".placeholder-chip");
    if (!chip) return;
    const token = chip.dataset.token || "";
    const start = templateTextarea.selectionStart ?? templateTextarea.value.length;
    const end = templateTextarea.selectionEnd ?? templateTextarea.value.length;
    const text = templateTextarea.value;
    templateTextarea.value = text.slice(0, start) + token + text.slice(end);
    templateTextarea.focus();
    const cursor = start + token.length;
    templateTextarea.setSelectionRange(cursor, cursor);
    updateTemplatePreview();
});

resetTemplateBtn.addEventListener("click", () => {
    templateTextarea.value = DEFAULT_MESSAGE_TEMPLATE;
    updateTemplatePreview();
    showToast("Modelo padrão restaurado.");
});

saveTemplateBtn.addEventListener("click", () => {
    const value = templateTextarea.value.replace(/\r\n/g, "\n").trim();
    if (!value) {
        showToast("O texto base não pode ficar vazio.");
        templateTextarea.focus();
        return;
    }
    if (value === DEFAULT_MESSAGE_TEMPLATE) {
        localStorage.removeItem(TEMPLATE_KEY);
    } else {
        localStorage.setItem(TEMPLATE_KEY, templateTextarea.value);
    }
    if (currentResult) {
        renderFormattedMessage(resultMessagePreview, buildPromoMessage(currentResult));
    }
    renderHistory();
    closeTemplateModal();
    showToast("Texto base salvo.");
});

toggleSecretBtn.addEventListener("click", () => {
    const showing = credSecret.type === "text";
    credSecret.type = showing ? "password" : "text";
    toggleSecretBtn.textContent = showing ? "Ver" : "Ocultar";
});

saveCredsBtn.addEventListener("click", async () => {
    settingsError.classList.add("hidden");
    settingsSuccess.classList.add("hidden");

    const appId = credAppId.value.trim();
    const secret = credSecret.value.trim();
    const apiUrl = credApiUrl.value.trim() || DEFAULT_API_URL;

    if (!appId || !secret) {
        settingsError.textContent = "Preencha o App ID e a Chave Secreta.";
        settingsError.classList.remove("hidden");
        return;
    }

    saveCredsBtn.disabled = true;
    saveCredsBtn.textContent = "Validando...";

    try {
        const resp = await fetch("/api/test-credentials", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ app_id: appId, secret, api_url: apiUrl }),
        });
        const data = await resp.json().catch(() => ({}));
        if (!resp.ok || !data.ok) {
            settingsError.textContent = data.error || "Não foi possível validar suas credenciais.";
            settingsError.classList.remove("hidden");
            return;
        }

        localStorage.setItem(
            CREDS_KEY,
            JSON.stringify({ app_id: appId, secret, api_url: apiUrl })
        );
        updateAccountStatusUI();
        unlinkCredsBtn.classList.remove("hidden");
        settingsSuccess.textContent = "Conta validada e salva neste navegador.";
        settingsSuccess.classList.remove("hidden");
        setTimeout(() => {
            closeSettingsModal();
            showToast("Conta Shopee vinculada.");
        }, 700);
    } catch {
        settingsError.textContent = "Erro de conexão ao testar as credenciais.";
        settingsError.classList.remove("hidden");
    } finally {
        saveCredsBtn.disabled = false;
        saveCredsBtn.textContent = "Testar e salvar";
    }
});

unlinkCredsBtn.addEventListener("click", () => {
    localStorage.removeItem(CREDS_KEY);
    credAppId.value = "";
    credSecret.value = "";
    updateAccountStatusUI();
    unlinkCredsBtn.classList.add("hidden");
    settingsSuccess.classList.add("hidden");
    settingsError.classList.add("hidden");
    closeSettingsModal();
    showToast("Conta removida deste navegador.");
});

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

function createPlaceholderThumb() {
    const box = document.createElement("div");
    box.className = "history-thumb";
    box.textContent = "IMG";
    box.style.fontSize = "0.7rem";
    box.style.fontWeight = "700";
    return box;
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
            ? "Nenhum item encontrado."
            : "Nenhum link gerado nos últimos 7 dias.";
        historyList.appendChild(empty);
        return;
    }

    filtered.forEach((item, index) => {
        const row = document.createElement("article");
        row.className = "history-row";

        if (item.image) {
            const img = document.createElement("img");
            img.className = "history-thumb";
            img.src = item.image;
            img.alt = item.name || "Produto Shopee";
            img.loading = "lazy";
            img.addEventListener("error", () => img.replaceWith(createPlaceholderThumb()));
            row.appendChild(img);
        } else {
            row.appendChild(createPlaceholderThumb());
        }

        const body = document.createElement("div");
        body.className = "history-body";

        const title = document.createElement("div");
        title.className = "history-name";
        title.textContent = item.name || item.product_url || item.affiliate_link;
        body.appendChild(title);

        const meta = document.createElement("div");
        meta.className = "history-meta";

        const priceSpan = document.createElement("span");
        priceSpan.className = "history-price";
        priceSpan.textContent = formatPriceRange(item);
        meta.appendChild(priceSpan);

        if (item.sub_id) {
            const tagSpan = document.createElement("span");
            tagSpan.className = "meta-tag";
            tagSpan.textContent = item.sub_id;
            meta.appendChild(tagSpan);
        }

        const dateSpan = document.createElement("span");
        dateSpan.textContent = formatDate(item.createdAt);
        meta.appendChild(dateSpan);

        body.appendChild(meta);

        const actions = document.createElement("div");
        actions.className = "history-actions";

        const copyBtn = document.createElement("button");
        copyBtn.type = "button";
        copyBtn.className = "btn btn-success btn-sm";
        copyBtn.textContent = "Copiar link";
        copyBtn.addEventListener("click", () => copyText(item.affiliate_link, "Link copiado."));

        const msgBtn = document.createElement("button");
        msgBtn.type = "button";
        msgBtn.className = "btn btn-default btn-sm";
        msgBtn.textContent = "Copiar texto";
        msgBtn.addEventListener("click", () =>
            copyText(buildPromoMessage(item), "Texto copiado.")
        );

        const delBtn = document.createElement("button");
        delBtn.type = "button";
        delBtn.className = "btn btn-text-link btn-sm";
        delBtn.textContent = "Remover";
        delBtn.addEventListener("click", () => removeHistoryItem(item.id));

        actions.append(copyBtn, msgBtn, delBtn);
        body.appendChild(actions);

        const msgDetails = document.createElement("details");
        msgDetails.className = "history-msg-details";
        if (index === 0) {
            msgDetails.open = true;
        }
        const msgSummary = document.createElement("summary");
        msgSummary.textContent = "Mensagem formatada";
        const msgBox = document.createElement("div");
        msgBox.className = "template-preview";
        renderFormattedMessage(msgBox, buildPromoMessage(item));
        msgDetails.append(msgSummary, msgBox);
        body.appendChild(msgDetails);

        row.appendChild(body);
        historyList.appendChild(row);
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

    if (data.sub_id) {
        subIdBadge.textContent = `Tag: ${data.sub_id}`;
        subIdBadge.classList.remove("hidden");
    } else {
        subIdBadge.classList.add("hidden");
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
    const originalPrice = data.product_found ? getOriginalPrice(data) : null;
    if (originalPrice) {
        originalPriceDisplay.textContent = `De: ${formatBRL(originalPrice)}`;
        originalPriceDisplay.classList.remove("hidden");
    } else {
        originalPriceDisplay.textContent = "";
        originalPriceDisplay.classList.add("hidden");
    }
    priceDisplay.textContent = data.product_found ? formatPriceRange(data) : "";

    if (!data.product_found) {
        catalogNote.textContent =
            "Link curto gerado. Este item não retornou preço ou foto no catálogo de ofertas.";
        catalogNote.classList.remove("hidden");
    } else {
        catalogNote.classList.add("hidden");
    }

    affiliateLinkInput.value = data.affiliate_link || "";
    openOriginalBtn.href = data.product_url || data.affiliate_link || "#";
    renderFormattedMessage(resultMessagePreview, buildPromoMessage(data));
}

productImage.addEventListener("error", () => {
    productImage.classList.add("hidden");
    imageFallback.classList.remove("hidden");
});

// ======= PIN OPCIONAL DO SERVIDOR =======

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
        showToast("Acesso liberado.");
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
    if (e.key === "Enter") generateBtn.click();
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
        showError("Toque no campo e cole o link manualmente.");
        productLinkInput.focus();
        return;
    }
    try {
        const text = await navigator.clipboard.readText();
        if (!text.trim()) {
            showToast("Área de transferência vazia.");
            return;
        }
        productLinkInput.value = text.trim();
        syncClearBtn();
        showToast("Link colado.");
    } catch {
        showError("Permita acesso à área de transferência ou cole manualmente.");
        productLinkInput.focus();
    }
});

channelChips.addEventListener("click", (e) => {
    const chip = e.target.closest(".tag-btn");
    if (!chip) return;
    const isAlreadyActive = chip.classList.contains("active");
    channelChips.querySelectorAll(".tag-btn").forEach((c) => c.classList.remove("active"));
    if (isAlreadyActive) {
        subIdInput.value = "";
    } else {
        chip.classList.add("active");
        subIdInput.value = chip.dataset.subid || "";
    }
});

subIdInput.addEventListener("input", () => {
    const val = subIdInput.value.trim().toLowerCase();
    channelChips.querySelectorAll(".tag-btn").forEach((c) => {
        c.classList.toggle("active", (c.dataset.subid || "").toLowerCase() === val);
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

    const userCreds = getSavedCredentials();
    if (!userCreds && !hasServerCreds) {
        openSettingsModal();
        showToast("Vincule sua conta Shopee primeiro.");
        return;
    }

    setLoading(true);
    try {
        const headers = { "Content-Type": "application/json" };
        const pin = getStoredPin();
        if (pin) {
            headers["X-Access-Pin"] = pin;
        }

        const body = {
            url,
            sub_id: subIdInput.value.trim() || null,
        };
        if (userCreds) {
            body.credentials = userCreds;
        }

        const resp = await fetch("/generate", {
            method: "POST",
            headers,
            body: JSON.stringify(body),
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
            price_before_discount: data.price_before_discount,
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
        productLinkInput.value = "";
        syncClearBtn();
        showToast("Link gerado.");
    } catch {
        showError("Sem conexão com o servidor. Tente novamente.");
    } finally {
        setLoading(false);
    }
});

copyLinkBtn.addEventListener("click", () => {
    if (currentResult) {
        copyText(currentResult.affiliate_link, "Link copiado.");
    }
});

copyPostBtn.addEventListener("click", () => {
    if (currentResult) {
        copyText(buildPromoMessage(currentResult), "Texto copiado.");
    }
});

historySearch.addEventListener("input", renderHistory);

clearHistoryBtn.addEventListener("click", () => {
    if (clearHistoryBtn.dataset.armed !== "true") {
        clearHistoryBtn.dataset.armed = "true";
        clearHistoryBtn.textContent = "Confirmar?";
        clearTimeout(clearConfirmTimer);
        clearConfirmTimer = setTimeout(() => {
            clearHistoryBtn.dataset.armed = "false";
            clearHistoryBtn.textContent = "Limpar";
        }, 3500);
        return;
    }

    localStorage.removeItem(HISTORY_KEY);
    clearHistoryBtn.dataset.armed = "false";
    clearHistoryBtn.textContent = "Limpar";
    renderHistory();
    showToast("Histórico limpo.");
});

// Inicialização
updateAccountStatusUI();
if (requirePin && !getSavedCredentials() && hasServerCreds && !getStoredPin()) {
    openPinModal();
}
syncClearBtn();
renderHistory();
