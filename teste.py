import requests

url = "https://shopee.com.br/Kit-5un.-Areia-Sanit%C3%A1ria-Higi%C3%AAnica-Para-Gatos-Anti-Odor-Gat%C3%ADssimo-20kg-Total-i.1446950892.23593980416"

endpoint = f"https://s.shopee.com.br/api/v1/shorten?url={url}"

r = requests.get(endpoint)

print(r.status_code)
print(r.text)