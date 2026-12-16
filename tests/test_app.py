import os
import unittest
from unittest.mock import patch

import app as buskar_app
from shopee_client import ShopeeAPIError, ShopeeValidationError


class TestFlaskApp(unittest.TestCase):
    def setUp(self):
        buskar_app.app.testing = True
        self.client = buskar_app.app.test_client()

    def test_index_renders(self):
        resp = self.client.get("/")
        self.assertEqual(resp.status_code, 200)
        self.assertIn(b"Buskar", resp.data)

    def test_health_endpoint(self):
        resp = self.client.get("/health")
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(resp.get_json()["status"], "ok")

    def test_generate_missing_url_returns_400(self):
        with patch.dict(os.environ, {"ACCESS_PIN": ""}):
            resp = self.client.post("/generate", json={})
        self.assertEqual(resp.status_code, 400)
        self.assertIn("error", resp.get_json())

    def test_generate_validation_error_returns_400(self):
        with patch.dict(os.environ, {"ACCESS_PIN": ""}):
            with patch.object(
                buskar_app.ShopeeAffiliateClient,
                "convert_product_url",
                side_effect=ShopeeValidationError("Domínio não permitido"),
            ):
                resp = self.client.post("/generate", json={"url": "https://example.com"})
        self.assertEqual(resp.status_code, 400)
        self.assertEqual(resp.get_json()["error"], "Domínio não permitido")

    def test_generate_api_error_returns_502(self):
        with patch.dict(os.environ, {"ACCESS_PIN": ""}):
            with patch.object(
                buskar_app.ShopeeAffiliateClient,
                "convert_product_url",
                side_effect=ShopeeAPIError("Falha Shopee"),
            ):
                resp = self.client.post(
                    "/generate", json={"url": "https://shopee.com.br/product/1/2"}
                )
        self.assertEqual(resp.status_code, 502)
        self.assertEqual(resp.get_json()["error"], "Falha Shopee")

    def test_generate_success_returns_200(self):
        expected = {
            "name": "Produto Teste",
            "price": 39.9,
            "price_min": 39.9,
            "price_max": 39.9,
            "price_before_discount": None,
            "discount_rate": 20,
            "image": "https://cf.shopee.com.br/file/abc",
            "product_url": "https://shopee.com.br/product/1/2",
            "affiliate_link": "https://s.shopee.com.br/xyz",
            "short_link": "https://s.shopee.com.br/xyz",
            "product_found": True,
        }
        with patch.dict(os.environ, {"ACCESS_PIN": ""}):
            with patch.object(
                buskar_app.ShopeeAffiliateClient,
                "convert_product_url",
                return_value=expected,
            ):
                resp = self.client.post(
                    "/generate",
                    json={"url": "https://shopee.com.br/product/1/2", "sub_id": "whatsapp"},
                )
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(resp.get_json()["short_link"], "https://s.shopee.com.br/xyz")

    def test_access_pin_protection(self):
        with patch.dict(os.environ, {"ACCESS_PIN": "1234"}):
            unauth = self.client.post(
                "/generate", json={"url": "https://shopee.com.br/product/1/2"}
            )
            self.assertEqual(unauth.status_code, 401)

            bad_pin = self.client.post("/api/verify-pin", json={"pin": "0000"})
            self.assertEqual(bad_pin.status_code, 401)

            good_pin = self.client.post("/api/verify-pin", json={"pin": "1234"})
            self.assertEqual(good_pin.status_code, 200)
            self.assertTrue(good_pin.get_json()["ok"])


if __name__ == "__main__":
    unittest.main()
