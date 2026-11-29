#!/usr/bin/env python3
"""Install the shared annual return campaign on public HTML pages."""
from html.parser import HTMLParser

from generate_site import ROOT, should_include

ASSET = b"/assets/gst-annual-campaign.js"
TAGS = (b'<link rel="stylesheet" href="/assets/gst-annual-campaign.css">'
        b'<script defer src="/assets/gst-annual-campaign.js"></script>')


class Location(HTMLParser):
    def __init__(self, content):
        super().__init__(convert_charrefs=False)
        self.line_starts = [0]
        self.line_starts.extend(index + 1 for index, char in enumerate(content) if char == 10)
        self.head = self.body = self.visible = self.end = None
        self.feed(content.decode("latin-1"))
        self.close()

    def byte_offset(self):
        line, column = self.getpos()
        return self.line_starts[line - 1] + column

    def handle_starttag(self, tag, attrs):
        if tag == "body" and self.body is None:
            self.body = self.byte_offset() + len(self.get_starttag_text())
        if tag in {"header", "main", "nav", "section", "div", "h1"} and self.visible is None:
            self.visible = self.byte_offset()

    def handle_endtag(self, tag):
        if tag == "head" and self.head is None:
            self.head = self.byte_offset()
        if tag == "html":
            self.end = self.byte_offset()

    def insertion_point(self, content):
        return next((value for value in (self.head, self.body, self.visible, self.end)
                     if value is not None), len(content))


def install_campaign():
    installed = 0
    for page in sorted(ROOT.rglob("*.html")):
        if not should_include(page):
            continue
        content = page.read_bytes()
        if ASSET in content:
            continue
        newline = b"\r\n" if b"\r\n" in content else b"\n"
        index = Location(content).insertion_point(content)
        page.write_bytes(content[:index] + newline + TAGS + newline + content[index:])
        installed += 1
    return installed


if __name__ == "__main__":
    print(f"Installed annual return banner on {install_campaign()} public HTML pages.")

