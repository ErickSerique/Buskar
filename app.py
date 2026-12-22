import hmac
import logging
import os

from dotenv import load_dotenv
from flask import Flask, jsonify, render_template, request, send_from_directory

from shopee_client import (
    DEFAULT_SHOPEE_API_URL,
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


def _server_fallback_allowed(req) -> bool:
    """Allow server .env credentials only locally, when explicitly enabled, or behind ACCESS_PIN."""
    if os.getenv("ALLOW_SERVER_CREDENTIALS", "").strip().lower() == "true":
        return True
    if _get_access_pin() and _is_pin_authorized(req):
        return True
    host = (req.host or "").split(":")[0].lower()
    return host in {"127.0.0.1", "localhost"}


def _build_client_from_request(req, data: dict) -> ShopeeAffiliateClient:
    """Build a stateless Shopee client from per-request user credentials or safe server fallback."""
    creds = data.get("credentials")
    if isinstance(creds, dict):
        app_id = str(creds.get("app_id") or "").strip()
        secret = str(creds.get("secret") or "").strip()
        api_url = str(creds.get("api_url") or DEFAULT_SHOPEE_API_URL).strip()
        if app_id and secret:
            return ShopeeAffiliateClient(app_id=app_id, secret=secret, api_url=api_url)

    if _server_fallback_allowed(req):
        server_client = ShopeeAffiliateClient()
        if server_client.is_configured():
            return server_client

    raise ShopeeValidationError(
        "Nenhuma conta Shopee vinculada. Clique em Conta (engrenagem) no topo para configurar seu App ID e Chave Secreta."
    )


@app.route("/")
def index():
    server_ready = _server_fallback_allowed(request) and ShopeeAffiliateClient().is_configured()
    return render_template(
        "index.html",
        require_pin=bool(_get_access_pin()),
        has_server_credentials=server_ready,
    )


@app.route("/favicon.ico")
def favicon():
    if app.static_folder and os.path.isfile(os.path.join(app.static_folder, "favicon.ico")):
        return send_from_directory(app.static_folder, "favicon.ico", mimetype="image/x-icon")
    return ("", 204)


@app.route("/health")
def health():
    return jsonify({"status": "ok"})


@app.route("/api/verify-pin", methods=["POST"])
def verify_pin():
    if not _is_pin_authorized(request):
        return jsonify({"ok": False, "error": "Código de acesso incorreto."}), 401
    return jsonify({"ok": True})


@app.route("/api/test-credentials", methods=["POST"])
def test_credentials():
    data = request.get_json(silent=True) or {}
    app_id = str(data.get("app_id") or "").strip()
    secret = str(data.get("secret") or "").strip()
    api_url = str(data.get("api_url") or DEFAULT_SHOPEE_API_URL).strip()

    if not app_id or not secret:
        return jsonify({"ok": False, "error": "Preencha o App ID e a Chave Secreta."}), 400

    try:
        client = ShopeeAffiliateClient(app_id=app_id, secret=secret, api_url=api_url)
        client.test_credentials()
        return jsonify({"ok": True})
    except (ShopeeValidationError, ShopeeAPIError) as exc:
        return jsonify({"ok": False, "error": str(exc)}), 400
    except Exception:
        logger.exception("Unexpected error in /api/test-credentials")
        return jsonify({"ok": False, "error": "Não foi possível validar as credenciais agora."}), 500


@app.route("/generate", methods=["POST"])
def generate():
    data = request.get_json(silent=True)
    if not data or not isinstance(data, dict) or not data.get("url"):
        return jsonify({"error": "Cole o link de um produto da Shopee."}), 400

    has_user_creds = (
        isinstance(data.get("credentials"), dict)
        and bool(str(data["credentials"].get("app_id") or "").strip())
        and bool(str(data["credentials"].get("secret") or "").strip())
    )

    if not has_user_creds and not _is_pin_authorized(request):
        return jsonify({"error": "Código de acesso inválido ou ausente."}), 401

    raw_url = str(data.get("url", ""))
    sub_id = data.get("sub_id")

    try:
        client = _build_client_from_request(request, data)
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
