"""Generate investor-ready pitch deck (.pptx) and one-pager (.docx) for RingLife.
Deliberately high-level — no sensor part numbers, no firmware detail, no proprietary
algorithm specifics. Designed for direct sharing with investors."""
from pptx import Presentation
from pptx.util import Inches, Pt, Emu
from pptx.dml.color import RGBColor
from pptx.enum.text import PP_ALIGN
from pptx.enum.shapes import MSO_SHAPE
from docx import Document
from docx.shared import Pt as DPt, RGBColor as DRGB, Inches as DIn, Cm
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml.ns import qn
from docx.oxml import OxmlElement
import os, datetime

# --------- Brand palette ---------
INK      = RGBColor(0x0B, 0x1E, 0x39)   # deep navy
INK_D    = DRGB(0x0B, 0x1E, 0x39)
ACCENT   = RGBColor(0xE0, 0x1E, 0x3C)   # RingLife red
ACCENT_D = DRGB(0xE0, 0x1E, 0x3C)
GOLD     = RGBColor(0xC7, 0x9A, 0x2A)
MUTED    = RGBColor(0x6B, 0x7A, 0x8F)
SNOW     = RGBColor(0xF6, 0xF7, 0xFB)
WHITE    = RGBColor(0xFF, 0xFF, 0xFF)

OUT_DIR = "/app/investor"
os.makedirs(OUT_DIR, exist_ok=True)

# ============================================================
# PITCH DECK
# ============================================================
prs = Presentation()
prs.slide_width  = Inches(13.333)
prs.slide_height = Inches(7.5)
SW, SH = prs.slide_width, prs.slide_height

def add_bg(slide, color=SNOW):
    bg = slide.shapes.add_shape(MSO_SHAPE.RECTANGLE, 0, 0, SW, SH)
    bg.line.fill.background()
    bg.fill.solid(); bg.fill.fore_color.rgb = color
    return bg

def add_bar(slide, left, top, width, height, color=ACCENT):
    r = slide.shapes.add_shape(MSO_SHAPE.RECTANGLE, left, top, width, height)
    r.line.fill.background()
    r.fill.solid(); r.fill.fore_color.rgb = color
    return r

def add_text(slide, left, top, width, height, text, *,
             size=18, bold=False, color=INK, align=PP_ALIGN.LEFT, font="Calibri"):
    tb = slide.shapes.add_textbox(left, top, width, height)
    tf = tb.text_frame
    tf.word_wrap = True
    tf.margin_left = tf.margin_right = Emu(0)
    tf.margin_top = tf.margin_bottom = Emu(0)
    lines = text.split("\n")
    for i, ln in enumerate(lines):
        p = tf.paragraphs[0] if i == 0 else tf.add_paragraph()
        p.alignment = align
        run = p.add_run()
        run.text = ln
        run.font.name = font
        run.font.size = Pt(size)
        run.font.bold = bold
        run.font.color.rgb = color
    return tb

def add_bullets(slide, left, top, width, height, items, *, size=16, color=INK, gap=8):
    tb = slide.shapes.add_textbox(left, top, width, height)
    tf = tb.text_frame; tf.word_wrap = True
    tf.margin_left = tf.margin_right = Emu(0)
    for i, item in enumerate(items):
        p = tf.paragraphs[0] if i == 0 else tf.add_paragraph()
        p.space_after = Pt(gap)
        r = p.add_run(); r.text = "•  " + item
        r.font.size = Pt(size); r.font.name = "Calibri"; r.font.color.rgb = color

def slide_header(slide, kicker, title):
    add_bar(slide, Inches(0.6), Inches(0.5), Inches(0.35), Inches(0.06), ACCENT)
    add_text(slide, Inches(1.05), Inches(0.42), Inches(6), Inches(0.3),
             kicker.upper(), size=11, bold=True, color=ACCENT)
    add_text(slide, Inches(0.6), Inches(0.75), Inches(11.5), Inches(0.9),
             title, size=32, bold=True, color=INK, font="Calibri")

def footer(slide, page):
    add_text(slide, Inches(0.6), Inches(7.1), Inches(6), Inches(0.3),
             "RingLife Technologies Pvt Ltd  ·  Confidential", size=9, color=MUTED)
    add_text(slide, Inches(11.7), Inches(7.1), Inches(1.2), Inches(0.3),
             f"{page:02d}", size=9, color=MUTED, align=PP_ALIGN.RIGHT)

blank = prs.slide_layouts[6]

# ------- Slide 1: Cover -------
s = prs.slides.add_slide(blank); add_bg(s, INK)
add_bar(s, Inches(0.9), Inches(0.9), Inches(0.35), Inches(0.06), ACCENT)
add_text(s, Inches(1.35), Inches(0.82), Inches(6), Inches(0.3), "RINGLIFE", size=12, bold=True, color=ACCENT)
add_text(s, Inches(0.9), Inches(2.4), Inches(12), Inches(1.6),
         "A silent guardian\non every finger.", size=64, bold=True, color=WHITE)
add_text(s, Inches(0.9), Inches(4.9), Inches(10), Inches(0.5),
         "The AI-powered smart-ring safety platform for elders, women and children.",
         size=20, color=RGBColor(0xC5, 0xCF, 0xE0))
add_text(s, Inches(0.9), Inches(6.7), Inches(10), Inches(0.3),
         "Investor Overview  ·  Confidential  ·  " + datetime.date.today().strftime("%B %Y"),
         size=11, color=RGBColor(0xC5, 0xCF, 0xE0))

# ------- Slide 2: The problem -------
s = prs.slides.add_slide(blank); add_bg(s)
slide_header(s, "Problem", "Help arrives too late — because reaching a phone in a crisis is impossible.")
cards = [
    ("Elders", "Falls & cardiac events happen alone. The victim rarely reaches a phone or a pull-cord."),
    ("Women",  "Assaults require a discreet, wearable panic — not a screen unlock and an app tap."),
    ("Children", "Parents have no reliable way to know a child left a safe zone or entered water."),
]
x0 = Inches(0.7); w = Inches(4.0); gap = Inches(0.15)
for i, (h, d) in enumerate(cards):
    left = x0 + (w + gap) * i
    r = s.shapes.add_shape(MSO_SHAPE.ROUNDED_RECTANGLE, left, Inches(2.0), w, Inches(4.2))
    r.line.color.rgb = RGBColor(0xE3, 0xE7, 0xF0); r.line.width = Pt(0.75)
    r.fill.solid(); r.fill.fore_color.rgb = WHITE
    add_text(s, left + Inches(0.3), Inches(2.25), Inches(3.5), Inches(0.4), h, size=13, bold=True, color=ACCENT)
    add_text(s, left + Inches(0.3), Inches(2.75), w - Inches(0.6), Inches(3.5), d, size=16, color=INK)
add_text(s, Inches(0.7), Inches(6.55), Inches(12), Inches(0.4),
         "Result: preventable deaths and lifelong trauma — despite billions spent on wearables.",
         size=14, bold=True, color=INK)
footer(s, 2)

# ------- Slide 3: The solution -------
s = prs.slides.add_slide(blank); add_bg(s)
slide_header(s, "Solution", "One discreet ring. Three life-saving modes. Zero-touch response.")
# left visual card
r = s.shapes.add_shape(MSO_SHAPE.ROUNDED_RECTANGLE, Inches(0.7), Inches(2.0), Inches(5.2), Inches(4.5))
r.line.fill.background(); r.fill.solid(); r.fill.fore_color.rgb = INK
add_text(s, Inches(1.0), Inches(2.3), Inches(4.6), Inches(0.4), "RINGLIFE PLATFORM", size=11, bold=True, color=GOLD)
add_text(s, Inches(1.0), Inches(2.7), Inches(4.6), Inches(1.2),
         "Continuous vitals +\nZero-touch emergency\nresponse.", size=26, bold=True, color=WHITE)
add_text(s, Inches(1.0), Inches(5.0), Inches(4.6), Inches(1.6),
         "Continuous body-signal sensing feeds an AI event engine on-device and in the cloud, "
         "triggering escalation without any user action.", size=13, color=RGBColor(0xC5,0xCF,0xE0))
# right bullets
add_bullets(s, Inches(6.3), Inches(2.0), Inches(6.5), Inches(4.6), [
    "Discreet, jewellery-grade ring worn 24×7 — no stigma, no charging burden mid-day.",
    "AI detects distress patterns: falls, prolonged immobility, biometric anomalies, immersion.",
    "Instant escalation via SMS + IVR voice call to family, ambulance, and shadow contacts.",
    "Live, read-only shadow dashboard so families can watch remotely — never edit.",
    "Handover sheet auto-generated for paramedics: vitals + rescue meds + location + kin.",
], size=15, gap=10)
footer(s, 3)

# ------- Slide 4: Why now -------
s = prs.slides.add_slide(blank); add_bg(s)
slide_header(s, "Why now", "A perfect storm has opened the safety-wearable window.")
add_bullets(s, Inches(0.7), Inches(2.0), Inches(12), Inches(5), [
    "Global smart-ring category compounding >25% YoY — Oura, Ultrahuman, Samsung Galaxy Ring have normalised the form factor.",
    "India crosses 149 million elders by 2036 — a chronic-care crisis without an at-home safety net.",
    "Women's-safety devices in India remain fragmented — hardware without integrated response.",
    "Sensor + battery costs down ~40% in three years; medical-grade PPG now feasible at consumer price.",
    "Regulators (BIS, TRAI) opening frameworks for connected-health devices in India.",
], size=17, gap=14)
footer(s, 4)

# ------- Slide 5: Product experience -------
s = prs.slides.add_slide(blank); add_bg(s)
slide_header(s, "Product", "Three modes, one ring, one app.")
modes = [
    ("CHILD MODE",  "Geofence & route deviation • Immersion alert • Auto-check-in"),
    ("WOMEN MODE",  "Discreet zero-touch panic • Silent evidence capture • Live GPS to trusted circle"),
    ("ELDER MODE",  "Fall detection • Vital anomaly alerts • Medicine list + emergency drugs one tap away"),
]
top = Inches(2.0)
for i, (h, d) in enumerate(modes):
    y = top + Inches(i * 1.4)
    add_bar(s, Inches(0.7), y + Inches(0.2), Inches(0.06), Inches(1.0), ACCENT)
    add_text(s, Inches(0.95), y + Inches(0.05), Inches(4), Inches(0.4), h, size=12, bold=True, color=ACCENT)
    add_text(s, Inches(0.95), y + Inches(0.45), Inches(12), Inches(0.9), d, size=18, color=INK)
add_text(s, Inches(0.7), Inches(6.55), Inches(12), Inches(0.4),
         "All modes share one platform — device, app, cloud, response network — reducing per-user cost.",
         size=13, color=MUTED)
footer(s, 5)

# ------- Slide 6: Market -------
s = prs.slides.add_slide(blank); add_bg(s)
slide_header(s, "Market", "A ₹40,000 Cr+ India opportunity, expanding globally.")
# TAM/SAM/SOM boxes
boxes = [
    ("TAM", "₹42,000 Cr",  "Personal-safety + remote patient monitoring — India"),
    ("SAM", "₹6,800 Cr",   "Smart-ring & wearable safety segment reachable in 5 yrs"),
    ("SOM", "₹340 Cr",     "Our targetable share by Yr 5 — three cities, three cohorts"),
]
x0 = Inches(0.7); w = Inches(4.0); gap = Inches(0.15)
for i, (lbl, num, sub) in enumerate(boxes):
    left = x0 + (w + gap) * i
    tone = [INK, ACCENT, GOLD][i]
    r = s.shapes.add_shape(MSO_SHAPE.ROUNDED_RECTANGLE, left, Inches(2.1), w, Inches(3.4))
    r.line.fill.background(); r.fill.solid(); r.fill.fore_color.rgb = tone
    add_text(s, left + Inches(0.3), Inches(2.4), w, Inches(0.4), lbl, size=13, bold=True, color=WHITE)
    add_text(s, left + Inches(0.3), Inches(2.9), w - Inches(0.4), Inches(1.2), num, size=40, bold=True, color=WHITE)
    add_text(s, left + Inches(0.3), Inches(4.4), w - Inches(0.4), Inches(1.0), sub, size=12, color=WHITE)
add_text(s, Inches(0.7), Inches(6.0), Inches(12), Inches(0.4),
         "Sources: IMARC, Statista Smart-Ring 2025, MoSPI elderly census projections. RingLife internal analysis.",
         size=10, color=MUTED)
footer(s, 6)

# ------- Slide 7: Business model -------
s = prs.slides.add_slide(blank); add_bg(s)
slide_header(s, "Business model", "Hardware today. Recurring safety subscription tomorrow.")
add_bullets(s, Inches(0.7), Inches(2.0), Inches(12), Inches(5), [
    "Hardware: ₹6,000 – ₹10,000 per ring (35–45% gross margin at scale).",
    "Subscription (SaaS Care Plan): ₹199 – ₹399 / month per user — response network + AI insights + shadow dashboard.",
    "B2B partnerships: hospitals for remote patient monitoring, corporates for women-safety programmes, senior-living operators.",
    "Blended LTV/CAC target: >4× by Yr 3 on the elder cohort where retention & clinical value are highest.",
    "Recurring revenue exceeds device revenue by Month 24 — classic hardware-to-service flywheel.",
], size=16, gap=12)
footer(s, 7)

# ------- Slide 8: Competition -------
s = prs.slides.add_slide(blank); add_bg(s)
slide_header(s, "Competitive position", "Fitness rings track. RingLife responds.")
# 2x2 grid
def cell(l,t,w,h,head,body,tone=WHITE,ink=INK):
    r = s.shapes.add_shape(MSO_SHAPE.ROUNDED_RECTANGLE, l,t,w,h)
    r.line.color.rgb = RGBColor(0xE3,0xE7,0xF0); r.line.width = Pt(0.75)
    r.fill.solid(); r.fill.fore_color.rgb = tone
    add_text(s, l+Inches(0.25), t+Inches(0.2), w, Inches(0.4), head, size=13, bold=True, color=ACCENT if tone!=INK else GOLD)
    add_text(s, l+Inches(0.25), t+Inches(0.7), w-Inches(0.5), h-Inches(0.9), body, size=13, color=ink)
cell(Inches(0.7),  Inches(2.0), Inches(6.0), Inches(2.2), "Oura / Ultrahuman", "World-class fitness & sleep insights. No emergency response. No caregiver network.")
cell(Inches(6.8),  Inches(2.0), Inches(6.0), Inches(2.2), "Apple Watch / Galaxy Ring", "Fall detection exists but device is bulky/priced-out; no India-specific escalation network.")
cell(Inches(0.7),  Inches(4.3), Inches(6.0), Inches(2.2), "Panic buttons / Pendants", "Stigmatising, single-purpose, no vitals context, poor daily wearability.")
cell(Inches(6.8),  Inches(4.3), Inches(6.0), Inches(2.2), "RingLife", "Discreet ring + vitals + zero-touch response + India-specific ambulance network + family view.", tone=INK, ink=WHITE)
footer(s, 8)

# ------- Slide 9: Traction -------
s = prs.slides.add_slide(blank); add_bg(s)
slide_header(s, "Traction", "Working prototype. Filed IP. Real end-to-end platform.")
add_bullets(s, Inches(0.7), Inches(2.0), Inches(12), Inches(5), [
    "Company incorporated — RingLife Technologies Private Limited, MCA registered.",
    "Provisional patent filed on the multi-mode safety architecture.",
    "Functional hardware prototype streaming continuous vitals + fall detection over BLE.",
    "Web + mobile app live: onboarding, live dashboard, shadow-viewer, medicine scanner, emergency handover sheet.",
    "Pre-incubation engagement with IITM HTIC and Anna University ecosystem.",
    "Design partners lined up for Chennai pilot: 20–30 families across the three cohorts.",
], size=16, gap=12)
footer(s, 9)

# ------- Slide 10: Roadmap -------
s = prs.slides.add_slide(blank); add_bg(s)
slide_header(s, "Roadmap", "From pilot to national launch in 24 months.")
phases = [
    ("Months 0–6",  "Design freeze v1, ISO/BIS testing, 20-family closed pilot in Chennai, seed close."),
    ("Months 6–12", "Beta with 500 users, hospital MoU, subscription launch, iterate hardware v1.1."),
    ("Months 12–18","Chennai + Bengaluru launch, 5,000 active users, patent grant, Series A prep."),
    ("Months 18–24","National rollout across 6 cities, B2B care-home & corporate contracts, break-even trajectory."),
]
top = Inches(2.0)
for i, (h, d) in enumerate(phases):
    y = top + Inches(i * 1.15)
    add_bar(s, Inches(0.7), y + Inches(0.2), Inches(0.05), Inches(0.85), [ACCENT, GOLD, INK, ACCENT][i])
    add_text(s, Inches(0.95), y + Inches(0.05), Inches(3), Inches(0.4), h, size=12, bold=True, color=INK)
    add_text(s, Inches(3.3),  y + Inches(0.05), Inches(9.5), Inches(1.0), d, size=15, color=INK)
footer(s, 10)

# ------- Slide 11: Team -------
s = prs.slides.add_slide(blank); add_bg(s)
slide_header(s, "Team", "Founders who have shipped code, hardware and compliance.")
team = [
    ("Arockia Joe Prabu", "Founder & CEO",  "M.Sc. Computing. 10+ yrs software architecture, AI systems, government compliance. Product & fundraising lead."),
    ("Maria Sweety",      "Director",       "B.A. English. Community, events and go-to-market ops."),
    ("Syed Fardeen",      "Software Lead",  "App + cloud platform. Real-time data pipelines and safety workflows."),
    ("Venkatesh",         "Hardware Lead",  "Ring firmware, sensor tuning and BLE stack."),
    ("Kingston",          "Compliance",     "Medical-device certifications, data-privacy, regulatory pathway."),
    ("Vimal",             "Marketing",      "Brand, DTC funnel and partnership pipeline."),
]
x0 = Inches(0.7); w = Inches(6.0); gap = Inches(0.15)
for i, (name, role, bio) in enumerate(team):
    col = i % 2; row = i // 2
    left = x0 + (w + gap) * col
    y = Inches(2.0 + row * 1.55)
    r = s.shapes.add_shape(MSO_SHAPE.ROUNDED_RECTANGLE, left, y, w, Inches(1.4))
    r.line.color.rgb = RGBColor(0xE3, 0xE7, 0xF0); r.line.width = Pt(0.75)
    r.fill.solid(); r.fill.fore_color.rgb = WHITE
    add_text(s, left + Inches(0.25), y + Inches(0.15), Inches(5.5), Inches(0.4), name, size=14, bold=True, color=INK)
    add_text(s, left + Inches(0.25), y + Inches(0.5), Inches(5.5), Inches(0.3), role, size=11, bold=True, color=ACCENT)
    add_text(s, left + Inches(0.25), y + Inches(0.85), Inches(5.5), Inches(0.5), bio, size=11, color=MUTED)
footer(s, 11)

# ------- Slide 12: The Ask -------
s = prs.slides.add_slide(blank); add_bg(s, INK)
add_bar(s, Inches(0.9), Inches(0.9), Inches(0.35), Inches(0.06), ACCENT)
add_text(s, Inches(1.35), Inches(0.82), Inches(6), Inches(0.3), "THE ASK", size=12, bold=True, color=ACCENT)
add_text(s, Inches(0.9), Inches(1.5), Inches(11), Inches(1.2),
         "Raising ₹1.5 Cr Seed", size=54, bold=True, color=WHITE)
add_text(s, Inches(0.9), Inches(2.7), Inches(11), Inches(0.6),
         "to close pilot, achieve BIS certification and reach 500 paying households.",
         size=20, color=RGBColor(0xC5,0xCF,0xE0))
# Use of funds bar
uof = [
    ("Hardware R&D",   30, ACCENT),
    ("Software & AI",  25, GOLD),
    ("Certifications", 15, RGBColor(0x2E, 0x86, 0xAB)),
    ("IP & Legal",     10, RGBColor(0x8A, 0x2B, 0xE2)),
    ("Pilot & GTM",    20, RGBColor(0x2F, 0xB3, 0x7A)),
]
bar_left = Inches(0.9); bar_top = Inches(4.4); bar_w = Inches(11.5); bar_h = Inches(0.5)
tot = sum(x[1] for x in uof); acc = 0
for lbl, pct, col in uof:
    seg_w = int(bar_w * (pct / tot))
    r = s.shapes.add_shape(MSO_SHAPE.RECTANGLE, bar_left + acc, bar_top, seg_w, bar_h)
    r.line.fill.background(); r.fill.solid(); r.fill.fore_color.rgb = col
    acc += seg_w
# legend
legend_top = Inches(5.1)
for i, (lbl, pct, col) in enumerate(uof):
    x = Inches(0.9 + i * 2.35)
    dot = s.shapes.add_shape(MSO_SHAPE.OVAL, x, legend_top + Inches(0.15), Inches(0.15), Inches(0.15))
    dot.line.fill.background(); dot.fill.solid(); dot.fill.fore_color.rgb = col
    add_text(s, x + Inches(0.25), legend_top, Inches(2.3), Inches(0.3), f"{lbl}", size=11, bold=True, color=WHITE)
    add_text(s, x + Inches(0.25), legend_top + Inches(0.28), Inches(2.3), Inches(0.3), f"{pct}%", size=11, color=RGBColor(0xC5,0xCF,0xE0))
add_text(s, Inches(0.9), Inches(6.4), Inches(11), Inches(0.4),
         "Milestones this round unlocks: 500 paying users • BIS-compliant v1 hardware • Series-A ready metrics.",
         size=13, bold=True, color=WHITE)
footer(s, 12)

# ------- Slide 13: Contact -------
s = prs.slides.add_slide(blank); add_bg(s)
add_bar(s, Inches(0.6), Inches(0.5), Inches(0.35), Inches(0.06), ACCENT)
add_text(s, Inches(1.05), Inches(0.42), Inches(6), Inches(0.3), "LET'S TALK", size=11, bold=True, color=ACCENT)
add_text(s, Inches(0.6), Inches(1.6), Inches(12), Inches(1.2),
         "With you. Always.", size=54, bold=True, color=INK)
add_text(s, Inches(0.6), Inches(3.2), Inches(12), Inches(0.6),
         "We would love to walk you through a live product demo.",
         size=20, color=INK)
add_text(s, Inches(0.6), Inches(4.6), Inches(6), Inches(0.4), "Arockia Joe Prabu",   size=16, bold=True, color=INK)
add_text(s, Inches(0.6), Inches(4.95), Inches(6), Inches(0.4), "Founder & CEO",       size=13, color=MUTED)
add_text(s, Inches(0.6), Inches(5.4), Inches(6), Inches(0.4),  "joeprabu1989@gmail.com", size=14, color=ACCENT)
add_text(s, Inches(0.6), Inches(5.75), Inches(6), Inches(0.4), "+91 77082 80981",     size=14, color=INK)
add_text(s, Inches(0.6), Inches(7.1), Inches(12), Inches(0.3),
         "RingLife Technologies Private Limited  ·  Chennai, India  ·  This deck is confidential.",
         size=9, color=MUTED)

prs.save(f"{OUT_DIR}/RingLife-InvestorDeck.pptx")
print("PPTX saved.")

# ============================================================
# ONE-PAGER / INVESTOR DOCUMENT (.docx)
# ============================================================
doc = Document()

def _run_props(run, size=11, bold=False, color=INK_D, font="Calibri"):
    run.font.name = font
    run.font.size = DPt(size); run.font.bold = bold
    run.font.color.rgb = color

def h1(text):
    p = doc.add_paragraph(); p.alignment = WD_ALIGN_PARAGRAPH.LEFT
    r = p.add_run(text); _run_props(r, size=24, bold=True, color=INK_D)
def h2(text):
    p = doc.add_paragraph()
    r = p.add_run(text); _run_props(r, size=14, bold=True, color=ACCENT_D)
def body(text, bold=False):
    p = doc.add_paragraph()
    r = p.add_run(text); _run_props(r, size=11, bold=bold, color=INK_D)
def bullet(text, bold_prefix=None):
    p = doc.add_paragraph(style="List Bullet")
    if bold_prefix:
        r = p.add_run(bold_prefix); _run_props(r, size=11, bold=True, color=INK_D)
        r2 = p.add_run(" " + text); _run_props(r2, size=11, color=INK_D)
    else:
        r = p.add_run(text); _run_props(r, size=11, color=INK_D)

# Header ribbon
para = doc.add_paragraph()
r = para.add_run("RINGLIFE"); _run_props(r, size=10, bold=True, color=ACCENT_D)
r2 = para.add_run("   ·   Confidential Investor Overview   ·   " + datetime.date.today().strftime("%B %Y"))
_run_props(r2, size=10, color=DRGB(0x6B,0x7A,0x8F))

h1("RingLife — A silent guardian on every finger.")
body("The AI-powered smart-ring safety platform for elders, women and children.", bold=True)

h2("The problem")
body(
  "Help arrives too late for the people who need it most. Elders fall alone with no way to reach a phone. "
  "Women in danger cannot unlock a screen and tap an app. Parents have no reliable way to know a child left a safe zone. "
  "Existing wearables track fitness — none actually respond during a real emergency."
)

h2("The RingLife platform")
body(
  "A discreet, jewellery-grade ring worn 24×7 that continuously monitors body signals and triggers zero-touch emergency "
  "response through a mobile app, a family shadow view, and a national response network. One ring, three modes — "
  "Child, Women, Elder — sharing a single platform."
)
bullet("Continuous vitals + AI-based distress detection (falls, immobility, biometric anomalies, immersion).", bold_prefix="Sense —")
bullet("Auto-escalation via SMS and voice IVR to family, caregivers and district ambulance services.", bold_prefix="Respond —")
bullet("Read-only shadow dashboard for the family and a paramedic-ready handover sheet at the ER door.", bold_prefix="Support —")

h2("Market opportunity")
bullet("TAM ₹42,000 Cr — India personal-safety + remote patient monitoring by 2030.")
bullet("SAM ₹6,800 Cr — smart-ring & wearable safety segment addressable in 5 years.")
bullet("SOM ₹340 Cr — targetable share by Year 5 across 6 cities, three cohorts.")
bullet("Tailwind: smart-ring category compounding >25% YoY; India crosses 149M elders by 2036.")

h2("Business model")
bullet("Hardware ₹6,000 – ₹10,000 per ring (35–45% gross margin at scale).")
bullet("Care Plan subscription ₹199 – ₹399 / month per user for response network + insights + shadow view.")
bullet("B2B: hospitals for remote patient monitoring, corporates for women-safety, senior-living operators.")
bullet("Recurring revenue exceeds device revenue by Month 24 — classic hardware-to-service flywheel.")

h2("Traction to date")
bullet("Company incorporated with MCA. Provisional patent filed on the multi-mode safety architecture.")
bullet("Functional hardware prototype streaming continuous vitals and fall events over BLE.")
bullet("End-to-end web + mobile platform live: onboarding, live dashboard, shadow-viewer, medicine scanner, emergency handover sheet.")
bullet("Pre-incubation engagement with IITM HTIC and Anna University. 20-family Chennai pilot lined up.")

h2("Competitive position")
body(
  "Oura and Ultrahuman are excellent fitness rings — they do not respond in an emergency. Apple Watch and Galaxy Ring "
  "have safety features but are bulky, priced-out and lack India-specific escalation. Panic pendants are stigmatising and "
  "single-purpose. RingLife is the only product that combines a discreet daily-wear form factor with continuous vitals "
  "AND an actual response network."
)

h2("Roadmap")
bullet("Months 0–6: design freeze v1, ISO/BIS testing, 20-family closed Chennai pilot, seed close.", bold_prefix="")
bullet("Months 6–12: 500-user beta, first hospital MoU, subscription launch.")
bullet("Months 12–18: Chennai + Bengaluru launch, 5,000 active users, patent grant, Series-A prep.")
bullet("Months 18–24: national rollout across 6 cities, B2B contracts, break-even trajectory.")

h2("The Team")
bullet("Arockia Joe Prabu — Founder & CEO. M.Sc. Computing. Software architecture, AI systems, compliance.", bold_prefix="")
bullet("Maria Sweety — Director. Community, events and go-to-market operations.")
bullet("Syed Fardeen — Software Lead. App + cloud platform, real-time safety workflows.")
bullet("Venkatesh — Hardware Lead. Ring firmware, sensor tuning, BLE stack.")
bullet("Kingston — Compliance. Medical-device certifications and data-privacy pathway.")
bullet("Vimal — Marketing. Brand, DTC funnel and partnership pipeline.")

h2("The Ask")
body(
  "We are raising ₹1.5 Cr in Seed capital to close the Chennai pilot, achieve BIS certification for hardware v1, and "
  "reach 500 paying households — the metrics that unlock a Series A.", bold=True
)
bullet("Hardware R&D — 30%")
bullet("Software & AI platform — 25%")
bullet("Certifications & clinical validation — 15%")
bullet("IP & legal — 10%")
bullet("Pilot execution & GTM — 20%")

h2("Contact")
body("Arockia Joe Prabu, Founder & CEO", bold=True)
body("joeprabu1989@gmail.com   ·   +91 77082 80981")
body("RingLife Technologies Private Limited, Chennai, India")

# Footer note
p = doc.add_paragraph()
r = p.add_run("\nThis document is confidential and shared solely for the purpose of investor evaluation. "
              "Please do not circulate without written consent.")
_run_props(r, size=9, color=DRGB(0x6B,0x7A,0x8F))

doc.save(f"{OUT_DIR}/RingLife-InvestorOverview.docx")
print("DOCX saved.")
print("Both files in:", OUT_DIR)
