"""Polite source retrieval: robots.txt, rate limiting, caching. Retrieved text is DATA only.

Wikipedia is a starting point only; the admin is expected to add UNESCO/ASI/scholarly sources.
"""
import re
import time
import urllib.robotparser
from html.parser import HTMLParser
from urllib.parse import urlparse

import requests
from django.conf import settings
from django.core.cache import cache
from django.utils import timezone

from .models import Source, SourcePassage

_last_fetch = {}


class FetchBlocked(Exception):
    pass


def _robots_allows(url):
    parts = urlparse(url)
    key = f"robots:{parts.netloc}"
    rp_txt = cache.get(key)
    if rp_txt is None:
        try:
            r = requests.get(f"{parts.scheme}://{parts.netloc}/robots.txt", timeout=15,
                             headers={"User-Agent": settings.SOURCE_FETCH_USER_AGENT})
            rp_txt = r.text if r.status_code == 200 else ""
        except requests.RequestException:
            rp_txt = ""
        cache.set(key, rp_txt, 3600)
    rp = urllib.robotparser.RobotFileParser()
    rp.parse(rp_txt.splitlines())
    return rp.can_fetch(settings.SOURCE_FETCH_USER_AGENT, url)


def _throttle(host):
    wait = settings.SOURCE_FETCH_MIN_INTERVAL_S - (time.monotonic() - _last_fetch.get(host, 0))
    if wait > 0:
        time.sleep(wait)
    _last_fetch[host] = time.monotonic()


class _TextExtractor(HTMLParser):
    SKIP = {"script", "style", "nav", "footer", "header", "noscript", "sup", "table", "aside", "form"}

    def __init__(self):
        super().__init__()
        self.sections = [["", []]]
        self._skip = 0
        self._in_heading = False
        self._in_p = False
        self._buf = []

    def handle_starttag(self, tag, attrs):
        if tag in self.SKIP:
            self._skip += 1
        elif tag in ("h2", "h3"):
            self._in_heading, self._buf = True, []
        elif tag in ("p", "li"):
            self._in_p, self._buf = True, []

    def handle_endtag(self, tag):
        if tag in self.SKIP and self._skip:
            self._skip -= 1
        elif tag in ("h2", "h3") and self._in_heading:
            self._in_heading = False
            self.sections.append([re.sub(r"\[edit\]", "", "".join(self._buf)).strip(), []])
        elif tag in ("p", "li") and self._in_p:
            self._in_p = False
            text = re.sub(r"\s+", " ", "".join(self._buf)).strip()
            text = re.sub(r"\[\d+\]", "", text)
            if len(text) > 60:
                self.sections[-1][1].append(text)

    def handle_data(self, data):
        if self._skip:
            return
        if self._in_heading or self._in_p:
            self._buf.append(data)


def extract_passages(html, max_passages=60):
    p = _TextExtractor()
    p.feed(html)
    out = []
    for heading, paras in p.sections:
        for para in paras:
            out.append((heading[:300], para[:4000]))
            if len(out) >= max_passages:
                return out
    return out


def fetch_source(source):
    """Fetch and store passages for one Source. Returns number of passages."""
    if not source.url:
        raise FetchBlocked("Source has no URL.")
    cache_key = f"src:{source.url}"
    html = cache.get(cache_key)
    if html is None:
        if not _robots_allows(source.url):
            raise FetchBlocked(f"robots.txt disallows fetching {source.url}")
        _throttle(urlparse(source.url).netloc)
        try:
            r = requests.get(source.url, timeout=30, headers={"User-Agent": settings.SOURCE_FETCH_USER_AGENT})
        except requests.RequestException as exc:
            raise FetchBlocked(f"Could not reach {source.url}: {exc}") from exc
        if r.status_code != 200 or "html" not in r.headers.get("content-type", ""):
            raise FetchBlocked(f"{source.url} returned HTTP {r.status_code} ({r.headers.get('content-type', '')}).")
        html = r.text
        cache.set(cache_key, html, 24 * 3600)
    passages = extract_passages(html)
    source.passages.all().delete()
    SourcePassage.objects.bulk_create([SourcePassage(source=source, section_heading=h, text=t) for h, t in passages])
    source.retrieved_at = timezone.now()
    source.save(update_fields=["retrieved_at"])
    return len(passages)


def add_manual_passage(source, text, heading=""):
    """Admins can paste passages (e.g. from a book) when a site cannot be fetched."""
    sp = SourcePassage.objects.create(source=source, section_heading=heading[:300], text=text[:8000])
    if not source.retrieved_at:
        source.retrieved_at = timezone.now()
        source.save(update_fields=["retrieved_at"])
    return sp
