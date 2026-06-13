"""富文本 HTML 净化：白名单标签/属性，防 XSS。"""
import bleach

ALLOWED_TAGS = [
    "p", "br", "b", "strong", "i", "em", "u", "s", "del",
    "ul", "ol", "li", "a", "img", "h3", "h4",
    "blockquote", "code", "pre", "span", "div",
]
ALLOWED_ATTRS = {
    "a": ["href", "title", "target", "rel"],
    "img": ["src", "alt"],
    "span": [],
    "div": [],
}
# 允许 http/https 外链与站内相对路径（/api/uploads/...）；不允许 data: 防止超大内联
ALLOWED_PROTOCOLS = ["http", "https"]


def sanitize_html(html: str) -> str:
    if not html:
        return ""
    cleaned = bleach.clean(
        html,
        tags=ALLOWED_TAGS,
        attributes=ALLOWED_ATTRS,
        protocols=ALLOWED_PROTOCOLS,
        strip=True,
    )
    return cleaned.strip()
