const HISTORY_KEY = "shopee_history";
const EXPIRATION_DAYS = 7;
const BACKEND_URL = "http://127.0.0.1:5000/generate";

// =====================
function saveToHistory(item) {
    let history = JSON.parse(localStorage.getItem(HISTORY_KEY) || "[]");
    history.unshift(item);
    localStorage.setItem(HISTORY_KEY, JSON.stringify(history));
}

function removeExpiredItems() {
    let history = JSON.parse(localStorage.getItem(HISTORY_KEY) || "[]");
    const now = Date.now();
    const limit = EXPIRATION_DAYS * 24 * 60 * 60 * 1000;
    history = history.filter(item => now - item.createdAt < limit);
    localStorage.setItem(HISTORY_KEY, JSON.stringify(history));
}

function renderHistory() {
    removeExpiredItems();
    const box = document.getElementById("history");
    box.innerHTML = "";

    const history = JSON.parse(localStorage.getItem(HISTORY_KEY) || "[]");
    if (!history.length) {
        box.innerHTML = "<p>Nenhum item recente.</p>";
        return;
    }

    history.forEach(item => {
        box.innerHTML += `
            <div>
                <strong>${item.name}</strong><br>
                Preço original: R$ ${item.originalPrice}<br>
                Preço com desconto: R$ ${item.discountPrice}<br>
                <img src="${item.image}" width="120"><br>
                <a href="${item.affiliate}" target="_blank">${item.affiliate}</a>
            </div><br>
        `;
    });
}

// =====================
function showResult(data) {
    document.getElementById("result").classList.remove("hidden");
    document.getElementById("productName").textContent = data.name;
    document.getElementById("originalPrice").textContent = data.price_before_discount;
    document.getElementById("discountPrice").textContent = data.price;
    document.getElementById("productImage").src = data.image;
    document.getElementById("affiliateLink").value = data.affiliate_link;
}

// =====================
document.getElementById("generateBtn").addEventListener("click", async () => {
    const url = document.getElementById("productLink").value.trim();
    if (!url) return alert("Cole o link");

    const resp = await fetch(BACKEND_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url })
    });

    const data = await resp.json();
    if (data.error) return alert(data.error);

    const record = {
        name: data.name,
        originalPrice: data.price_before_discount,
        discountPrice: data.price,
        image: data.image,
        affiliate: data.affiliate_link,
        createdAt: Date.now()
    };

    showResult(data);
    saveToHistory(record);
    renderHistory();
});

renderHistory();
