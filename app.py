import hmac
import logging
import os

from dotenv import load_dotenv
from flask import Flask, jsonify, render_template, request

from shopee_client import (
    ShopeeAffiliateClient,
    ShopeeAPIError,
    ShopeeValidationError,
)

load_dotenv()

logging.basicConfig(
    level=os.getenv("LOG_LEVEL", "INFO"),
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
)
logger = logging.getLogger(__name__)

app = Flask(__name__)


def _get_access_pin() -> str:
    return os.getenv("ACCESS_PIN", "").strip()


def _is_pin_authorized(req) -> bool:
    expected_pin = _get_access_pin()
    if not expected_pin:
        return True
    provided = (req.headers.get("X-Access-Pin") or "").strip()
    if not provided:
        payload = req.get_json(silent=True) or {}
        provided = str(payload.get("pin") or "").strip()
    return hmac.compare_digest(provided, expected_pin)


@app.route("/")
def index():
    return render_template("index.html", require_pin=bool(_get_access_pin()))


@app.route("/health")
def health():
    client = ShopeeAffiliateClient()
    return jsonify({"status": "ok", "configured": client.is_configured()})


@app.route("/api/verify-pin", methods=["POST"])
def verify_pin():
    if not _is_pin_authorized(request):
        return jsonify({"ok": False, "error": "Código de acesso incorreto."}), 401
    return jsonify({"ok": True})


@app.route("/generate", methods=["POST"])
def generate():
    if not _is_pin_authorized(request):
        return jsonify({"error": "Código de acesso inválido ou ausente."}), 401

    data = request.get_json(silent=True)
    if not data or not isinstance(data, dict) or not data.get("url"):
        return jsonify({"error": "Cole o link de um produto da Shopee."}), 400

    raw_url = str(data.get("url", ""))
    sub_id = data.get("sub_id")
    client = ShopeeAffiliateClient()

    try:
        result = client.convert_product_url(raw_url, sub_id=sub_id)
        return jsonify(result), 200
    except ShopeeValidationError as exc:
        return jsonify({"error": str(exc)}), 400
    except ShopeeAPIError as exc:
        return jsonify({"error": str(exc)}), 502
    except Exception:
        logger.exception("Unexpected error in /generate")
        return jsonify({"error": "Erro interno ao gerar o link. Tente novamente."}), 500


if __name__ == "__main__":
    port = int(os.getenv("PORT", "5000"))
    debug = os.getenv("FLASK_DEBUG", "false").lower() == "true"
    app.run(host="0.0.0.0", port=port, debug=debug)
