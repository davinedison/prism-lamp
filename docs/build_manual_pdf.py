"""USER_MANUAL.md -> PDF: cover, contents, parts (#), sections (##/###), nested lists, tables, code, images."""
import re, sys, os
from reportlab.lib.pagesizes import A4
from reportlab.lib.units import mm
from reportlab.lib import colors
from reportlab.lib.styles import ParagraphStyle
from reportlab.platypus import (BaseDocTemplate, PageTemplate, Frame, Paragraph, Spacer, Table, TableStyle,
                                Preformatted, ListFlowable, ListItem, PageBreak, Image, NextPageTemplate, KeepTogether)
from reportlab.platypus.tableofcontents import TableOfContents
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.lib.fonts import addMapping

F = "/System/Library/Fonts/Supplemental/"
pdfmetrics.registerFont(TTFont("Body", F + "Arial.ttf"))
pdfmetrics.registerFont(TTFont("Body-B", F + "Arial Bold.ttf"))
pdfmetrics.registerFont(TTFont("Body-I", F + "Arial Italic.ttf"))
pdfmetrics.registerFont(TTFont("Body-BI", F + "Arial Bold Italic.ttf"))
pdfmetrics.registerFont(TTFont("Mono", "/System/Library/Fonts/Menlo.ttc", subfontIndex=0))
addMapping("Body", 0, 0, "Body"); addMapping("Body", 1, 0, "Body-B")
addMapping("Body", 0, 1, "Body-I"); addMapping("Body", 1, 1, "Body-BI")

INK, MUTED, ACCENT, RULE, CODEBG, TINT = (colors.HexColor(c) for c in
                                          ("#1d1d1f", "#5a5a60", "#b8741a", "#d9d6cf", "#f4f1ea", "#faf6ee"))
W = 170 * mm
body = ParagraphStyle("b", fontName="Body", fontSize=10, leading=14.2, textColor=INK, spaceAfter=5)
cell = ParagraphStyle("c", parent=body, fontSize=9, leading=12, spaceAfter=0)
cellh = ParagraphStyle("ch", parent=cell, fontName="Body-B")
part = ParagraphStyle("part", fontName="Body-B", fontSize=24, leading=29, textColor=INK, spaceAfter=8)
h2 = ParagraphStyle("h2", fontName="Body-B", fontSize=14.5, leading=18, textColor=INK, spaceBefore=12, spaceAfter=6, keepWithNext=1)
h3 = ParagraphStyle("h3", fontName="Body-B", fontSize=11.5, leading=15, textColor=ACCENT, spaceBefore=8, spaceAfter=4, keepWithNext=1)
cap = ParagraphStyle("cap", parent=body, fontSize=8.5, textColor=MUTED, alignment=1)
code = ParagraphStyle("code", fontName="Mono", fontSize=8.6, leading=11.5, textColor=INK, backColor=CODEBG,
                      borderPadding=(6, 7, 6, 7), spaceBefore=4, spaceAfter=10, leftIndent=7, rightIndent=7)
toc0 = ParagraphStyle("t0", fontName="Body-B", fontSize=11.5, leading=16, spaceBefore=10, textColor=INK)
toc1 = ParagraphStyle("t1", fontName="Body", fontSize=10, leading=15, leftIndent=12, textColor=INK)


def inline(t):
    t = t.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")
    t = re.sub(r"`([^`]+)`", r'<font face="Mono" size="8.8">\1</font>', t)
    t = re.sub(r"\*\*([^*]+)\*\*", r"<b>\1</b>", t)
    t = re.sub(r"\[([^\]]+)\]\(([^)]+)\)", r"\1", t)
    return t


def table(rows):
    data = [[Paragraph(inline(c), cellh if i == 0 else cell) for c in r] for i, r in enumerate(rows)]
    n = len(rows[0])
    widths = [W * 0.36, W * 0.64] if n == 2 else [W / n] * n
    t = Table(data, colWidths=widths, repeatRows=1)
    t.setStyle(TableStyle([("VALIGN", (0, 0), (-1, -1), "TOP"),
                           ("BACKGROUND", (0, 0), (-1, 0), TINT),
                           ("LINEBELOW", (0, 0), (-1, 0), 0.8, INK),
                           ("LINEBELOW", (0, 1), (-1, -1), 0.4, RULE),
                           ("TOPPADDING", (0, 0), (-1, -1), 4), ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
                           ("LEFTPADDING", (0, 0), (-1, -1), 4), ("RIGHTPADDING", (0, 0), (-1, -1), 6)]))
    return t


LIST_RE = re.compile(r"^(\d+\. |- )")


def parse_list(lines):
    """lines: a block at indent 0 whose first line is a list item. Returns ListFlowable."""
    numbered = lines[0][0].isdigit()
    items, cur = [], None
    for l in lines:
        if LIST_RE.match(l):
            cur = [LIST_RE.sub("", l)]; items.append(cur)
        else:
            cur.append(l[3:] if l.startswith("   ") else l.strip())
    out = []
    for it in items:
        flow = blocks(it)
        out.append(ListItem(flow if len(flow) > 1 else flow[0], leftIndent=16))
    return ListFlowable(out, bulletType="1" if numbered else "bullet", start="1" if numbered else None,
                        bulletFontName="Body-B" if numbered else "Body", bulletFontSize=9.5, leftIndent=16,
                        bulletColor=INK if numbered else ACCENT, bulletOffsetY=0)


def blocks(lines, base=None):
    story, i, para = [], 0, []

    def flush():
        if para:
            story.append(Paragraph(inline(" ".join(para)), body)); para.clear()

    while i < len(lines):
        l = lines[i]
        if l.startswith("```"):
            flush(); j = i + 1; buf = []
            while not lines[j].startswith("```"): buf.append(lines[j]); j += 1
            story.append(Preformatted("\n".join(buf), code)); i = j + 1; continue
        m = re.match(r"<!-- (\w+):?\s*(.*?) -->", l)
        if m:
            flush(); kind, arg = m.groups()
            if kind == "pagebreak": story.append(PageBreak())
            elif kind == "toc":
                story.append(Paragraph("Contents", part)); story.append(rule()); story.append(Spacer(1, 6))
                toc = TableOfContents(); toc.levelStyles = [toc0, toc1]; toc.dotsMinLevel = 0
                story.append(toc)
            elif kind == "image":
                path, width, caption = [s.strip() for s in arg.split("|")]
                img = Image(os.path.join(base, path)); w = float(width) * mm
                img.drawWidth, img.drawHeight = w, w * img.imageHeight / img.imageWidth
                story.append(KeepTogether([Spacer(1, 4), img, Paragraph(inline(caption), cap)]))
            i += 1; continue
        if l.startswith("# "):
            flush(); p = Paragraph(inline(l[2:]), part); p._toc = (0, l[2:])
            story.append(p); story.append(rule()); story.append(Spacer(1, 6)); i += 1; continue
        if l.startswith("## "):
            flush(); p = Paragraph(inline(l[3:]), h2); p._toc = (1, l[3:]); story.append(p); i += 1; continue
        if l.startswith("### "):
            flush(); story.append(Paragraph(inline(l[4:]), h3)); i += 1; continue
        if l.startswith("|"):
            flush(); rows = []
            while i < len(lines) and lines[i].startswith("|"):
                r = [c.strip() for c in lines[i].strip().strip("|").split("|")]
                if not all(re.fullmatch(r":?-+:?", c) for c in r): rows.append(r)
                i += 1
            story.append(table(rows)); story.append(Spacer(1, 8)); continue
        if LIST_RE.match(l):
            flush(); numbered = l[0].isdigit(); blk = []
            while i < len(lines):
                x = lines[i]
                if (re.match(r"^\d+\. ", x) if numbered else x.startswith("- ")) or x.startswith("   "):
                    blk.append(x); i += 1
                elif not x.strip() and i + 1 < len(lines) and (lines[i + 1].startswith("   ") or
                        (re.match(r"^\d+\. ", lines[i + 1]) if numbered else lines[i + 1].startswith("- "))):
                    blk.append(""); i += 1
                else: break
            story.append(parse_list(blk)); story.append(Spacer(1, 3)); continue
        if not l.strip() or l.strip() == "---":
            flush(); i += 1; continue
        para.append(l.strip()); i += 1
    flush()
    return story


def rule():
    return Table([[""]], colWidths=[W], rowHeights=[2], style=[("BACKGROUND", (0, 0), (-1, -1), ACCENT)])


class Doc(BaseDocTemplate):
    def afterFlowable(self, f):
        if hasattr(f, "_toc"):
            lvl, text = f._toc
            key = "k%d" % id(f)
            self.canv.bookmarkPage(key)
            self.canv.addOutlineEntry(text, key, level=lvl)
            self.notify("TOCEntry", (lvl, text, self.page - 1, key))


def build(src, out, version, base):
    lines = open(src, encoding="utf-8").read().splitlines()
    title = lines[0][2:].split(":")[0]
    story = [NextPageTemplate("body"), PageBreak()] + blocks(lines[1:], base)

    def cover(c, d):
        c.saveState()
        pw, ph = A4
        c.setFillColor(TINT); c.rect(0, 0, pw, ph, fill=1, stroke=0)
        c.setFillColor(ACCENT); c.rect(20 * mm, ph - 62 * mm, 40 * mm, 2.2 * mm, fill=1, stroke=0)
        c.setFillColor(INK); c.setFont("Body-B", 38); c.drawString(20 * mm, ph - 54 * mm, title)
        c.setFont("Body", 17); c.setFillColor(MUTED); c.drawString(20 * mm, ph - 76 * mm, "User manual")
        c.setFont("Body", 11)
        c.drawString(20 * mm, ph - 86 * mm, "Setting up, using and looking after your lamp")
        img = os.path.join(base, "docs/lamp_closed_open.png")
        iw = 150 * mm; ih = iw * 600 / 900
        c.drawImage(img, 30 * mm, 70 * mm, iw, ih, mask="auto")
        c.setFont("Body", 9); c.setFillColor(MUTED)
        c.drawCentredString(30 * mm + iw * 0.25, 64 * mm, "Closed")
        c.drawCentredString(30 * mm + iw * 0.75, 64 * mm, "Open")
        c.setStrokeColor(RULE); c.line(20 * mm, 40 * mm, 190 * mm, 40 * mm)
        c.setFont("Body", 9)
        c.drawString(20 * mm, 32 * mm, f"For firmware {version}")
        c.drawRightString(190 * mm, 32 * mm, "github.com/davinedison/prism-lamp")
        c.restoreState()

    def deco(c, d):
        c.saveState(); c.setFont("Body", 8); c.setFillColor(MUTED)
        c.drawString(20 * mm, 12 * mm, f"{title}: User Manual")
        c.drawRightString(190 * mm, 12 * mm, f"{d.page - 1}")
        c.restoreState()

    doc = Doc(out, pagesize=A4, leftMargin=20 * mm, rightMargin=20 * mm, topMargin=18 * mm, bottomMargin=20 * mm,
              title=f"{title}: User Manual", author="Prism Lamp project")
    fr = Frame(doc.leftMargin, doc.bottomMargin, doc.width, doc.height, id="f")
    doc.addPageTemplates([PageTemplate("cover", [fr], onPage=cover), PageTemplate("body", [fr], onPage=deco)])
    doc.multiBuild(story)


if __name__ == "__main__":
    build(sys.argv[1], sys.argv[2], sys.argv[3], sys.argv[4])
