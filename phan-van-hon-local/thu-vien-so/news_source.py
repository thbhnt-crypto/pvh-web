"""Read official secondary-education news feeds without changing source attribution."""
import concurrent.futures
import hashlib
import json
import re
import threading
import time
import xml.etree.ElementTree as ET
from datetime import datetime, timezone, timedelta
from email.utils import parsedate_to_datetime
from pathlib import Path
from urllib.parse import urljoin, urlsplit
VIETNAM = timezone(timedelta(hours=7))

import requests
from bs4 import BeautifulSoup

SOURCES = [
    {"name": "Cục Quản lý chất lượng · Bộ GD&ĐT", "origin": "https://vqa.moet.gov.vn",
     "feed": "/vi/news/rss/", "filter": True},
    {"name": "Trường THPT Phan Văn Hớn", "origin": "https://thptphanvanhon.hcm.edu.vn",
     "feed": "/rsskhoitruong.aspx?kt=1"},
    {"name": "Trường THPT Trường Chinh", "origin": "https://thpttruongchinh.hcm.edu.vn",
     "feed": "/rsskhoitruong.aspx?kt=1"},
]
HOSTS = {urlsplit(source["origin"]).hostname for source in SOURCES}
CACHE_FILE = Path(__file__).resolve().parent / "data" / "thpt-news.json"
CACHE = json.loads(CACHE_FILE.read_text("utf-8")) if CACHE_FILE.exists() else {"items": [], "checkedAt": 0, "failures": []}
LOCK = threading.RLock()
REFRESH_LOCK = threading.Lock()
INTERVAL = 600
UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36"


def text(value, maximum=800):
    return " ".join(BeautifulSoup(value or "", "html.parser").get_text(" ", strip=True).split())[:maximum]


def fetch(url, accept):
    initial = urlsplit(url)
    if initial.scheme != "https" or initial.hostname not in HOSTS:
        raise ValueError("Unsupported news source")
    for _ in range(3):
        with requests.get(url, timeout=(4, 10), allow_redirects=False, stream=True,
                          headers={"User-Agent": UA, "Accept": accept}) as response:
            if response.status_code in (301, 302, 303, 307, 308):
                target = urlsplit(urljoin(url, response.headers.get("Location", "")))
                if target.scheme != "https" or target.hostname != initial.hostname:
                    raise ValueError("Source moved outside the allowed domain")
                url = target.geturl()
                continue
            response.raise_for_status()
            data = bytearray()
            for chunk in response.iter_content(32768):
                data.extend(chunk)
                if len(data) > 2_500_000:
                    raise ValueError("News source exceeded the size limit")
            return bytes(data)
    raise ValueError("News source redirected repeatedly")


def timestamp(value):
    value = value.strip()
    try:
        date = parsedate_to_datetime(value)
        return date.timestamp()
    except (TypeError, ValueError, OverflowError):
        pass
    for pattern in ("%m/%d/%Y %I:%M:%S %p", "%d/%m/%Y %H:%M:%S", "%Y-%m-%d %H:%M:%S"):
        try:
            return datetime.strptime(value, pattern).replace(tzinfo=VIETNAM).timestamp()
        except ValueError:
            continue
    return 0


def safe_image(value, base):
    url = urlsplit(urljoin(base, value or ""))
    allowed = url.hostname in HOSTS or (url.hostname or "").endswith(".hcm.edu.vn") or url.hostname in (
        "filethpt.hcm.shieldix.app", "filethpt.hcm.edu.vn")
    if (url.scheme in ("https", "http") and allowed and not url.username and not url.password and not url.port
            and re.search(r"\.(?:png|jpe?g|webp|gif)$", url.path, re.I)):
        return url._replace(scheme="https").geturl()
    return ""


def collect(source):
    root = ET.fromstring(fetch(source["origin"] + source["feed"], "application/rss+xml,text/xml"))
    images = {}
    if not source.get("filter"):
        try:
            page = BeautifulSoup(fetch(source["origin"], "text/html"), "html.parser")
            for anchor in page.select("a[href]"):
                image = anchor.select_one("img")
                code = re.search(r"/(?:ct|ctfull)/\d+/(\d+)", anchor["href"])
                if code and image:
                    photo = safe_image(image.get("src") or image.get("data-src"), source["origin"])
                    if photo:
                        images[code[1]] = photo
        except (requests.RequestException, ValueError):
            pass
    result = []
    for item in root.findall(".//item")[:35]:
        title = text(item.findtext("title", ""), 280)
        link = urljoin(source["origin"], item.findtext("link", "").strip())
        address = urlsplit(link)
        if address.hostname != urlsplit(source["origin"]).hostname or not title:
            continue
        link = address._replace(scheme="https").geturl()
        if not source.get("filter") and re.search(r"bữa ăn|thực đơn|lịch tuần|gói thầu|lịch tiếp công dân",title,re.I):
            continue
        if source.get("filter") and not re.search(r"THPT|trung học|Olympic|học sinh|tuyển sinh", title, re.I):
            continue
        description = BeautifulSoup(item.findtext("description", ""), "html.parser")
        code = re.search(r"/(?:ct|ctfull)/\d+/(\d+)", address.path)
        embedded = description.select_one("img")
        photo = images.get(code[1], "") if code else ""
        if not photo and embedded:
            photo = safe_image(embedded.get("src"), source["origin"])
        when = timestamp(item.findtext("pubDate", ""))
        result.append({
            "id": hashlib.sha256(link.encode()).hexdigest()[:16], "title": title, "url": link,
            "sourceName": source["name"], "sourceOrigin": source["origin"], "photo": photo,
            "timestamp": when, "date": datetime.fromtimestamp(when, VIETNAM).strftime("%d/%m/%Y %H:%M") if when else "",
            "summary": text(str(description), 300),
        })
    if not result:
        raise ValueError("No relevant news in source")
    return result


def refresh():
    if not REFRESH_LOCK.acquire(blocking=False):
        return
    try:
        current = {source["origin"]: [item for item in CACHE["items"] if item["sourceOrigin"] == source["origin"]]
                   for source in SOURCES}
        failed = []
        with concurrent.futures.ThreadPoolExecutor(max_workers=3) as pool:
            futures = {pool.submit(collect, source): source for source in SOURCES}
            for future, source in futures.items():
                try:
                    current[source["origin"]] = future.result()
                except (requests.RequestException, ValueError, ET.ParseError):
                    failed.append(source["name"])
        records = sorted((item for values in current.values() for item in values),
                         key=lambda item: item["timestamp"], reverse=True)[:80]
        with LOCK:
            CACHE.update(items=records, checkedAt=int(time.time()), failures=failed)
            if records:
                temp = CACHE_FILE.with_suffix(".pending")
                temp.write_text(json.dumps(CACHE, ensure_ascii=False), "utf-8")
                temp.replace(CACHE_FILE)
    finally:
        REFRESH_LOCK.release()


def snapshot():
    with LOCK:
        return {"items": list(CACHE["items"]), "homeItems": pick_home(CACHE["items"]), "checkedAt": CACHE["checkedAt"],
                "failures": list(CACHE.get("failures", []))}


def pick_home(items):
    chosen = []
    for source in SOURCES:
        chosen.extend([item for item in items if item["sourceOrigin"] == source["origin"]][:2])
    ids = {item["id"] for item in chosen}
    chosen.extend([item for item in items if item["id"] not in ids][:max(0,8-len(chosen))])
    return sorted(chosen,key=lambda item:item["timestamp"],reverse=True)[:8]


def home_records():
    state = snapshot()
    return state["homeItems"], bool(state["failures"])


def is_route(route):
    return bool(re.fullmatch(r"/(?:danh-muc/tin-tuc-su-kien|hoat-dong-thu-vien)(?:\?page=\d{1,2})?", route)
                or re.fullmatch(r"/tin-thpt/[a-f0-9]{16}", route))


def maintain():
    while True:
        refresh()
        time.sleep(INTERVAL)


def initialize():
    threading.Thread(target=maintain, name="thpt-news-refresh", daemon=True).start()
