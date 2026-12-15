import os
import time
import hashlib
import requests
from flask import Flask, render_template, request, jsonify
from dotenv import load_dotenv

load_dotenv()

APP_ID = os.getenv("APP_ID")
SENHA = os.getenv("SENHA")
API_URL = os.getenv("SHOPEE_API_URL")

app = Flask(__name__)

# =====================================================
# Utils
# =====================================================

def generate_signature(timestamp: str) -> str:
    raw = f"{APP_ID}{timestamp}{SENHA}"
    return hashlib.sha256(raw.encode()).hexdigest()

def shopee_headers():
    timestamp = str(int(time.time()))
    signature = generate_signature(timestamp)

    return {
        "Content-Type": "application/json",
        "Authorization": (
            f"SHA256 Credential={APP_ID}, "
            f"Signature={signature}, "
            f"Timestamp={timestamp}"
        )
    }

def call_shopee_api(query: str, variables: dict):
    response = requests.post(
        API_URL,
        headers=shopee_headers(),
        json={
            "query": query,
            "variables": variables
        }
    )

    try:
        payload = response.json()
    except Exception:
        raise Exception("Resposta inválida da Shopee (não é JSON)")

    if "errors" in payload:
        raise Exception(payload["errors"][0].get("message", "Erro desconhecido da Shopee"))

    if "data" not in payload:
        raise Exception("Resposta da Shopee sem campo 'data'")

    return payload


# =====================================================
# 1️⃣ Produto
# =====================================================

def get_product_detail(product_url: str):
    query = """
    query getProductDetail($url: String!) {
      getProductDetail(url: $url) {
        name
        price
        price_before_discount
        image_url
      }
    }
    """

    result = call_shopee_api(query, {"url": product_url})

    product = result["data"].get("getProductDetail")
    if not product:
        raise Exception("Produto não encontrado pela API")

    return {
        "name": product["name"],
        "price": product["price"],
        "price_before_discount": product["price_before_discount"],
        "image": product["image_url"]
    }


# =====================================================
# 2️⃣ Deep link
# =====================================================

def generate_affiliate_link(product_url: str):
    query = """
    mutation generateDeepLink($url: String!) {
      generateDeepLink(input: {
        originalUrl: $url
        subIds: ["default"]
      }) {
        deepLink
      }
    }
    """

    result = call_shopee_api(query, {"url": product_url})
    return result["data"]["generateDeepLink"]["deepLink"]

# =====================================================
# 3️⃣ Short link
# =====================================================

def generate_short_link(long_url: str):
    query = """
    mutation generateShortLink($url: String!) {
      generateShortLink(input: {
        originUrl: $url
        subIds: ["default"]
      }) {
        shortLink
      }
    }
    """

    result = call_shopee_api(query, {"url": long_url})
    return result["data"]["generateShortLink"]["shortLink"]

# =====================================================
# Rotas
# =====================================================

@app.route("/")
def index():
    return render_template("index.html")

@app.route("/generate", methods=["POST"])
def generate():
    data = request.get_json(silent=True)

    if not data or "url" not in data:
        return jsonify({"error": "URL do produto não recebida"}), 400

    try:
        product_url = data["url"]
        product = get_product_detail(product_url)
        deep_link = generate_affiliate_link(product_url)
        short_link = generate_short_link(deep_link)

        return jsonify({
            "name": product["name"],
            "price": product["price"],
            "price_before_discount": product["price_before_discount"],
            "image": product["image"],
            "affiliate_link": short_link
        })

    except Exception as e:
        return jsonify({"error": str(e)}), 500

# =====================================================
# Main
# =====================================================

if __name__ == "__main__":
    app.run(debug=True)
