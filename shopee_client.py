import hashlib
import json
import logging
import os
import re
import time
import unicodedata
from typing import Any
from urllib.parse import parse_qs, urlencode, urlparse, urlunparse

import requests

logger = logging.getLogger(__name__)

DEFAULT_SHOPEE_API_URL = "https://open-api.affiliate.shopee.com.br/graphql"

ALLOWED_SHOPEE_HOSTS = frozenset(
    {
        "shopee.com.br",
        "www.shopee.com.br",
        "m.shopee.com.br",
        "s.shopee.com.br",
        "shp.ee",
        "br.shp.ee",
        "shope.ee",
    }
)

SHORT_LINK_HOSTS = frozenset(
    {
        "s.shopee.com.br",
        "shp.ee",
        "br.shp.ee",
        "shope.ee",
    }
)

AFFILIATE_TRACKING_PARAMS = frozenset(
    {
        "utm_source",
        "utm_medium",
        "utm_campaign",
        "utm_content",
        "utm_term",
        "mmp_pid",
        "uls_trackid",
        "gads_t_sig",
        "exp_group",
        "__mobile__",
        "af_siteid",
        "af_sub_siteid",
        "pid",
        "c",
    }
)

URL_IN_TEXT_RE = re.compile(r"https?://[^\s<>\"']+", re.IGNORECASE)
ITEM_SLUG_RE = re.compile(r"-i\.(\d+)\.(\d+)(?:$|[/?#])")
PRODUCT_PATH_RE = re.compile(r"^/(?:product|opaanlp)/(\d+)/(\d+)(?:$|[/?#])")
SUB_ID_CLEAN_RE = re.compile(r"[^a-zA-Z0-9_]")


class ShopeeValidationError(ValueError):
    """Raised when the user input URL is invalid or outside allowed Shopee domains."""


class ShopeeAPIError(RuntimeError):
    """Raised when Shopee Affiliate API returns an error or unexpected payload."""


def extract_url_from_text(raw_input: str) -> str:
    """Extract a URL from pasted text (for example, Shopee mobile share messages)."""
    if not raw_input or not isinstance(raw_input, str):
        raise ShopeeValidationError("Cole um link da Shopee para continuar.")

    text = raw_input.strip()
    if not text:
        raise ShopeeValidationError("Cole um link da Shopee para continuar.")

    match = URL_IN_TEXT_RE.search(text)
    if match:
        return match.group(0).rstrip(".,;:!?)")

    if text.lower().startswith(("shopee.com.br/", "s.shopee.com.br/", "br.shp.ee/", "shp.ee/")):
        return f"https://{text}"

    raise ShopeeValidationError("Não encontramos um link válido no texto colado.")


def validate_shopee_url(raw_url: str) -> str:
    """Validate that the URL uses HTTP(S) and belongs to an allowed Shopee host."""
    url = extract_url_from_text(raw_url)
    parsed = urlparse(url)

    if parsed.scheme.lower() not in {"http", "https"}:
        raise ShopeeValidationError("O link precisa começar com http:// ou https://.")

    host = (parsed.hostname or "").lower()
    if host not in ALLOWED_SHOPEE_HOSTS:
        raise ShopeeValidationError(
            "Use apenas links oficiais da Shopee (shopee.com.br ou s.shopee.com.br)."
        )

    return url


def extract_ids_from_url(url: str) -> tuple[int | None, int | None]:
    """Extract (shop_id, item_id) from standard or /product/ Shopee URLs."""
    parsed = urlparse(url)
    path = parsed.path or ""

    slug_match = ITEM_SLUG_RE.search(path)
    if slug_match:
        return int(slug_match.group(1)), int(slug_match.group(2))

    prod_match = PRODUCT_PATH_RE.match(path)
    if prod_match:
        return int(prod_match.group(1)), int(prod_match.group(2))

    return None, None


def normalize_product_url(url: str, shop_id: int | None, item_id: int | None) -> str:
    """Return a clean Shopee URL without third-party affiliate tracking parameters."""
    parsed = urlparse(url)
    path = parsed.path or ""

    if path.startswith("/opaanlp/") and shop_id and item_id:
        return f"https://shopee.com.br/product/{shop_id}/{item_id}"

    query_params = parse_qs(parsed.query, keep_blank_values=True)
    cleaned_params = {
        k: v for k, v in query_params.items() if k not in AFFILIATE_TRACKING_PARAMS
    }
    clean_query = urlencode(cleaned_params, doseq=True)
    scheme = "https"
    netloc = parsed.netloc.lower()
    if netloc in SHORT_LINK_HOSTS and shop_id and item_id:
        return f"https://shopee.com.br/product/{shop_id}/{item_id}"

    return urlunparse((scheme, netloc, path, "", clean_query, ""))


def resolve_shopee_short_url(url: str, timeout: int = 8, max_hops: int = 5) -> str:
    """Safely resolve Shopee short links step-by-step, validating every redirect host."""
    current = validate_shopee_url(url)

    for _ in range(max_hops):
        host = (urlparse(current).hostname or "").lower()
        if host not in SHORT_LINK_HOSTS:
            return current

        try:
            resp = requests.get(
                current,
                allow_redirects=False,
                timeout=timeout,
                headers={"User-Agent": "Mozilla/5.0 (Buskar/1.0)"},
            )
        except requests.RequestException as exc:
            logger.warning("Short URL resolution failed for host=%s: %s", host, exc)
            return current

        location = resp.headers.get("Location")
        if resp.status_code not in {301, 302, 303, 307, 308} or not location:
            return current

        next_url = validate_shopee_url(location)
        current = next_url

    return current


def sanitize_sub_ids(sub_id: str | None) -> list[str]:
    """Sanitize an optional sub_id string into Shopee-compatible alphanumeric tags."""
    if not sub_id or not isinstance(sub_id, str):
        return []
    parts = [SUB_ID_CLEAN_RE.sub("", part.strip()) for part in sub_id.split(",")]
    return [p[:50] for p in parts if p][:5]


def extract_first_word_tag(product_name: str | None) -> str | None:
    """Extract a Shopee-safe Sub ID from the first word of a product name."""
    if not product_name or not isinstance(product_name, str):
        return None
    normalized = (
        unicodedata.normalize("NFD", product_name.strip())
        .encode("ascii", "ignore")
        .decode("ascii")
    )
    tokens = re.findall(r"[a-zA-Z0-9_]+", normalized)
    if not tokens:
        return None
    for token in tokens:
        if any(ch.isalpha() for ch in token):
            return token[:50]
    return tokens[0][:50]


def _to_float(value: Any) -> float | None:
    if value is None or value == "":
        return None
    try:
        return float(value)
    except (TypeError, ValueError):
        return None


def _to_int(value: Any) -> int | None:
    if value is None or value == "":
        return None
    try:
        return int(value)
    except (TypeError, ValueError):
        return None


class ShopeeAffiliateClient:
    """Client for the official Shopee Affiliate Open API (GraphQL)."""

    def __init__(
        self,
        app_id: str | None = None,
        secret: str | None = None,
        api_url: str | None = None,
        timeout: int = 15,
    ) -> None:
        self.app_id = (app_id if app_id is not None else os.getenv("APP_ID", "")).strip()
        self.secret = (secret if secret is not None else os.getenv("SENHA", "")).strip()
        self.api_url = (
            api_url if api_url is not None else os.getenv("SHOPEE_API_URL", DEFAULT_SHOPEE_API_URL)
        ).strip() or DEFAULT_SHOPEE_API_URL
        parsed_api = urlparse(self.api_url)
        api_host = (parsed_api.hostname or "").lower()
        if parsed_api.scheme.lower() != "https" or not api_host.startswith("open-api.affiliate.shopee."):
            raise ShopeeValidationError(
                "Endpoint inválido. Use a URL oficial da API de Afiliados da Shopee."
            )
        self.timeout = timeout

    def is_configured(self) -> bool:
        return bool(
            self.app_id
            and self.secret
            and self.api_url
            and "COLAR" not in self.app_id
            and "COLAR" not in self.secret
        )

    def build_signature(self, timestamp: str, payload_str: str) -> str:
        """Compute Shopee Affiliate SHA256 signature: SHA256(AppId + Timestamp + Payload + Secret)."""
        factor = f"{self.app_id}{timestamp}{payload_str}{self.secret}"
        return hashlib.sha256(factor.encode("utf-8")).hexdigest()

    def call_graphql(
        self,
        operation_name: str,
        query: str,
        variables: dict[str, Any] | None = None,
    ) -> dict[str, Any]:
        if not self.is_configured():
            raise ShopeeAPIError(
                "Credenciais da Shopee (APP_ID e SENHA) não configuradas no servidor."
            )

        payload: dict[str, Any] = {"query": query}
        if variables is not None:
            payload["variables"] = variables

        payload_str = json.dumps(payload, separators=(",", ":"))
        timestamp = str(int(time.time()))
        signature = self.build_signature(timestamp, payload_str)

        headers = {
            "Content-Type": "application/json",
            "Authorization": (
                f"SHA256 Credential={self.app_id}, "
                f"Timestamp={timestamp}, "
                f"Signature={signature}"
            ),
        }

        try:
            response = requests.post(
                self.api_url,
                data=payload_str.encode("utf-8"),
                headers=headers,
                timeout=self.timeout,
            )
        except requests.Timeout as exc:
            logger.error("Shopee API timeout op=%s", operation_name)
            raise ShopeeAPIError("A Shopee demorou para responder. Tente novamente.") from exc
        except requests.RequestException as exc:
            logger.error("Shopee API request failed op=%s: %s", operation_name, exc)
            raise ShopeeAPIError("Erro de conexão ao consultar a API da Shopee.") from exc

        try:
            body = response.json()
        except ValueError as exc:
            logger.error(
                "Shopee API non-JSON response op=%s status=%s",
                operation_name,
                response.status_code,
            )
            raise ShopeeAPIError("Resposta inválida da API da Shopee.") from exc

        errors = body.get("errors")
        data = body.get("data")
        logger.info(
            "Shopee API op=%s status=%s has_data=%s has_errors=%s",
            operation_name,
            response.status_code,
            data is not None,
            bool(errors),
        )

        if errors:
            first_error = errors[0] if isinstance(errors, list) and errors else {}
            message = first_error.get("message") or "Erro retornado pela Shopee."
            code = (first_error.get("extensions") or {}).get("code")
            if code == 10020 or "Invalid Signature" in str(message):
                raise ShopeeAPIError(
                    "Falha de autenticação na API da Shopee (assinatura ou credenciais inválidas)."
                )
            raise ShopeeAPIError(f"Erro da Shopee: {message}")

        if response.status_code >= 400 or data is None:
            raise ShopeeAPIError(
                f"A API da Shopee retornou erro HTTP {response.status_code}."
            )

        return data

    def generate_short_link(self, origin_url: str, sub_ids: list[str] | None = None) -> str:
        """Generate a tracked short affiliate link for a Shopee URL."""
        if sub_ids:
            query = (
                "mutation GenerateShortLink($originUrl: String!, $subIds: [String!]) { "
                "generateShortLink(input: { originUrl: $originUrl, subIds: $subIds }) { shortLink } }"
            )
            variables: dict[str, Any] = {"originUrl": origin_url, "subIds": sub_ids}
        else:
            query = (
                "mutation GenerateShortLink($originUrl: String!) { "
                "generateShortLink(input: { originUrl: $originUrl }) { shortLink } }"
            )
            variables = {"originUrl": origin_url}

        data = self.call_graphql("generateShortLink", query, variables)
        short_link = (data.get("generateShortLink") or {}).get("shortLink")
        if not short_link:
            raise ShopeeAPIError("A Shopee não retornou o link encurtado.")
        return short_link

    def test_credentials(self) -> bool:
        """Verify credentials against Shopee Affiliate API with a lightweight query."""
        query = "query TestAuth { shopeeOfferV2(limit: 1) { nodes { offerName } } }"
        self.call_graphql("testCredentials", query)
        return True

    def get_product_offer(self, shop_id: int, item_id: int) -> dict[str, Any] | None:
        """Fetch real product metadata via productOfferV2 using integer itemId and shopId."""
        # productOfferV2 expects Int64 literals inline because GraphQL variables typed as Int64
        # trigger type errors on Shopee's GraphQL gateway.
        query = (
            "query ProductOffer { "
            f"productOfferV2(itemId: {int(item_id)}, shopId: {int(shop_id)}) {{ "
            "nodes { "
            "itemId shopId productName shopName productLink offerLink imageUrl "
            "price priceMin priceMax priceDiscountRate sales ratingStar "
            "commissionRate commission "
            "} } }"
        )
        data = self.call_graphql("productOfferV2", query)
        nodes = (data.get("productOfferV2") or {}).get("nodes") or []
        if not nodes:
            return None

        node = nodes[0]
        return {
            "item_id": _to_int(node.get("itemId")),
            "shop_id": _to_int(node.get("shopId")),
            "name": node.get("productName"),
            "shop_name": node.get("shopName"),
            "image": node.get("imageUrl"),
            "price": _to_float(node.get("price")),
            "price_min": _to_float(node.get("priceMin")),
            "price_max": _to_float(node.get("priceMax")),
            "discount_rate": _to_int(node.get("priceDiscountRate")),
            "sales": _to_int(node.get("sales")),
            "rating_star": _to_float(node.get("ratingStar")),
            "commission_rate": _to_float(node.get("commissionRate")),
            "commission": _to_float(node.get("commission")),
            "product_link": node.get("productLink"),
            "offer_link": node.get("offerLink"),
        }

    def convert_product_url(self, raw_url: str, sub_id: str | None = None) -> dict[str, Any]:
        """Validate URL, generate official short affiliate link, and fetch product metadata."""
        validated_url = validate_shopee_url(raw_url)
        resolved_url = resolve_shopee_short_url(validated_url)
        shop_id, item_id = extract_ids_from_url(resolved_url)
        clean_url = normalize_product_url(resolved_url, shop_id, item_id)
        sub_ids = sanitize_sub_ids(sub_id)

        product: dict[str, Any] | None = None
        if shop_id is not None and item_id is not None:
            try:
                product = self.get_product_offer(shop_id, item_id)
            except ShopeeAPIError as exc:
                logger.warning("Product lookup failed, returning short link only: %s", exc)

        if not sub_ids and product and product.get("name"):
            auto_tag = extract_first_word_tag(product["name"])
            if auto_tag:
                sub_ids = [auto_tag]

        short_link = self.generate_short_link(clean_url, sub_ids=sub_ids)

        price_before_discount: float | None = None
        if product:
            base_price = product["price_min"] if product["price_min"] is not None else product["price"]
            discount_rate = product["discount_rate"]
            if base_price is not None and base_price > 0 and discount_rate and 0 < discount_rate < 100:
                price_before_discount = round(base_price / (1 - discount_rate / 100), 2)

        return {
            "name": product["name"] if product else None,
            "price": product["price"] if product else None,
            "price_min": product["price_min"] if product else None,
            "price_max": product["price_max"] if product else None,
            "price_before_discount": price_before_discount,
            "discount_rate": product["discount_rate"] if product else None,
            "image": product["image"] if product else None,
            "shop_name": product["shop_name"] if product else None,
            "commission_rate": product["commission_rate"] if product else None,
            "commission": product["commission"] if product else None,
            "sales": product["sales"] if product else None,
            "rating_star": product["rating_star"] if product else None,
            "product_url": clean_url,
            "affiliate_link": short_link,
            "short_link": short_link,
            "sub_id": ",".join(sub_ids) if sub_ids else None,
            "product_found": product is not None,
        }
