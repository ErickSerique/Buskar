import hashlib
import json
import unittest
from unittest.mock import MagicMock, patch

from shopee_client import (
    ShopeeAffiliateClient,
    ShopeeAPIError,
    ShopeeValidationError,
    extract_first_word_tag,
    extract_ids_from_url,
    extract_url_from_text,
    normalize_product_url,
    sanitize_sub_ids,
    validate_shopee_url,
)


class TestUrlHelpers(unittest.TestCase):
    def test_extract_url_from_share_text(self):
        text = "Olha essa oferta na Shopee! https://s.shopee.com.br/8KkiqP77TA corre!"
        self.assertEqual(extract_url_from_text(text), "https://s.shopee.com.br/8KkiqP77TA")

    def test_validate_shopee_url_rejects_non_shopee_domain(self):
        with self.assertRaises(ShopeeValidationError):
            validate_shopee_url("https://evil.example.com/item-i.123.456")

    def test_validate_shopee_url_rejects_internal_ip(self):
        with self.assertRaises(ShopeeValidationError):
            validate_shopee_url("http://127.0.0.1:5000/test")

    def test_extract_ids_from_slug_url(self):
        url = (
            "https://shopee.com.br/Kit-5un.-Areia-Sanit%C3%A1ria-Higi%C3%AAnica-"
            "Para-Gatos-Anti-Odor-Gat%C3%ADssimo-20kg-Total-i.1446950892.23593980416"
            "?extraParams=%7B%22display_model_id%22%3A209607312559%7D"
        )
        self.assertEqual(extract_ids_from_url(url), (1446950892, 23593980416))

    def test_extract_ids_from_product_and_opaanlp_urls(self):
        self.assertEqual(
            extract_ids_from_url("https://shopee.com.br/product/430046270/20498755894"),
            (430046270, 20498755894),
        )
        self.assertEqual(
            extract_ids_from_url("https://shopee.com.br/opaanlp/1446950892/23593980416?utm_source=x"),
            (1446950892, 23593980416),
        )

    def test_normalize_strips_affiliate_tracking_params(self):
        opaanlp = "https://shopee.com.br/opaanlp/1446950892/23593980416?utm_source=an_123&mmp_pid=an_123"
        self.assertEqual(
            normalize_product_url(opaanlp, 1446950892, 23593980416),
            "https://shopee.com.br/product/1446950892/23593980416",
        )

        direct = "https://shopee.com.br/Item-i.10.20?extraParams=%7B%7D&utm_source=abc"
        self.assertEqual(
            normalize_product_url(direct, 10, 20),
            "https://shopee.com.br/Item-i.10.20?extraParams=%7B%7D",
        )

    def test_sanitize_sub_ids(self):
        self.assertEqual(sanitize_sub_ids("whatsapp, grupo-1!"), ["whatsapp", "grupo1"])
        self.assertEqual(sanitize_sub_ids(""), [])

    def test_extract_first_word_tag(self):
        self.assertEqual(extract_first_word_tag("Kit de ferramentas"), "Kit")
        self.assertEqual(extract_first_word_tag("Tênis Esportivo Masculino"), "Tenis")
        self.assertEqual(extract_first_word_tag("2 LEG SUPLEX LISA"), "LEG")
        self.assertEqual(extract_first_word_tag("[PROMOÇÃO] Fone Bluetooth"), "PROMOCAO")
        self.assertIsNone(extract_first_word_tag("!!!"))
        self.assertIsNone(extract_first_word_tag(""))


class TestShopeeClient(unittest.TestCase):
    def test_build_signature_matches_spec(self):
        client = ShopeeAffiliateClient(
            app_id="12345",
            secret="mysecret",
            api_url="https://open-api.affiliate.shopee.com.br/graphql",
        )
        payload = json.dumps({"query": "{test}"}, separators=(",", ":"))
        expected = hashlib.sha256(f"123451700000000{payload}mysecret".encode("utf-8")).hexdigest()
        self.assertEqual(client.build_signature("1700000000", payload), expected)

    @patch("shopee_client.requests.post")
    def test_convert_product_url_combines_short_link_and_product_data(self, mock_post):
        short_resp = MagicMock()
        short_resp.status_code = 200
        short_resp.json.return_value = {
            "data": {"generateShortLink": {"shortLink": "https://s.shopee.com.br/abc123"}}
        }

        product_resp = MagicMock()
        product_resp.status_code = 200
        product_resp.json.return_value = {
            "data": {
                "productOfferV2": {
                    "nodes": [
                        {
                            "itemId": 20498755894,
                            "shopId": 430046270,
                            "productName": "2 LEG SUPLEX LISA zero transparência",
                            "price": "42.9",
                            "priceMin": "42.9",
                            "priceMax": "42.9",
                            "priceDiscountRate": 39,
                            "imageUrl": "https://cf.shopee.com.br/file/test.jpg",
                            "shopName": "delafiness1",
                            "commissionRate": "0.07",
                            "commission": "3.003",
                            "sales": 500,
                            "ratingStar": "4.9",
                            "productLink": "https://shopee.com.br/product/430046270/20498755894",
                            "offerLink": "https://s.shopee.com.br/other",
                        }
                    ]
                }
            }
        }
        mock_post.side_effect = [product_resp, short_resp]

        client = ShopeeAffiliateClient(
            app_id="12345",
            secret="mysecret",
            api_url="https://open-api.affiliate.shopee.com.br/graphql",
        )
        result = client.convert_product_url(
            "https://shopee.com.br/2-LEG-SUPLEX-LISA-i.430046270.20498755894",
            sub_id="instagram",
        )

        self.assertEqual(result["affiliate_link"], "https://s.shopee.com.br/abc123")
        self.assertEqual(result["short_link"], "https://s.shopee.com.br/abc123")
        self.assertEqual(result["name"], "2 LEG SUPLEX LISA zero transparência")
        self.assertEqual(result["price"], 42.9)
        self.assertEqual(result["price_before_discount"], 70.33)
        self.assertEqual(result["discount_rate"], 39)
        self.assertEqual(result["sub_id"], "instagram")
        self.assertTrue(result["product_found"])

    @patch("shopee_client.requests.post")
    def test_convert_product_url_uses_first_word_as_default_sub_id(self, mock_post):
        product_resp = MagicMock()
        product_resp.status_code = 200
        product_resp.json.return_value = {
            "data": {
                "productOfferV2": {
                    "nodes": [
                        {
                            "itemId": 20498755894,
                            "shopId": 430046270,
                            "productName": "Kit de ferramentas completo",
                            "price": "89.9",
                            "priceMin": "89.9",
                            "priceMax": "89.9",
                            "priceDiscountRate": 10,
                            "imageUrl": "https://cf.shopee.com.br/file/kit.jpg",
                            "shopName": "Loja Ferramentas",
                            "commissionRate": "0.05",
                            "commission": "4.5",
                            "sales": 100,
                            "ratingStar": "4.8",
                            "productLink": "https://shopee.com.br/product/430046270/20498755894",
                            "offerLink": "https://s.shopee.com.br/other",
                        }
                    ]
                }
            }
        }

        short_resp = MagicMock()
        short_resp.status_code = 200
        short_resp.json.return_value = {
            "data": {"generateShortLink": {"shortLink": "https://s.shopee.com.br/kit123"}}
        }

        mock_post.side_effect = [product_resp, short_resp]

        client = ShopeeAffiliateClient(
            app_id="12345",
            secret="mysecret",
            api_url="https://open-api.affiliate.shopee.com.br/graphql",
        )
        result = client.convert_product_url(
            "https://shopee.com.br/Kit-de-ferramentas-i.430046270.20498755894",
            sub_id=None,
        )

        self.assertEqual(result["sub_id"], "Kit")
        sent_payload = json.loads(mock_post.call_args_list[1].kwargs["data"].decode("utf-8"))
        self.assertEqual(sent_payload["variables"]["subIds"], ["Kit"])

    @patch("shopee_client.requests.post")
    def test_invalid_signature_error_raises_clear_message(self, mock_post):
        err_resp = MagicMock()
        err_resp.status_code = 200
        err_resp.json.return_value = {
            "errors": [{"message": "Invalid Signature", "extensions": {"code": 10020}}]
        }
        mock_post.return_value = err_resp

        client = ShopeeAffiliateClient(app_id="12345", secret="bad")
        with self.assertRaises(ShopeeAPIError) as ctx:
            client.generate_short_link("https://shopee.com.br/product/1/2")
        self.assertIn("autenticação", str(ctx.exception))

    def test_rejects_non_shopee_api_url(self):
        with self.assertRaises(ShopeeValidationError):
            ShopeeAffiliateClient(
                app_id="12345",
                secret="mysecret",
                api_url="https://evil.example.com/graphql",
            )


if __name__ == "__main__":
    unittest.main()
