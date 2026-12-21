"""Final chapter four screenshots. Usage: shoot_final.py outdir"""
import os, sys
from playwright.sync_api import sync_playwright
OUT = sys.argv[1]
EXE = "/home/claude/browsers/chrome-headless-shell-linux64/chrome-headless-shell"
BASE = "http://127.0.0.1:8000"
E = os.environ
C, AO, AP, LV, TK = E["COURSE"], E["AOPEN"], E["APAST"], E["LIVE_ID"], E["TICKET_ID"]
VIEW_ONLY = {"quiz", "grading", "fee-records", "people"}

def shot(pg, name, full=True):
    pg.wait_for_timeout(400)
    full = full and not any(v in name for v in VIEW_ONLY)
    pg.screenshot(path=f"{OUT}/{name}.png", full_page=full)
    print("shot", name)

def login(ctx, user):
    pg = ctx.new_page()
    pg.goto(BASE + "/accounts/login/"); pg.fill("#id_username", user); pg.fill("#id_password", "miuconnect")
    pg.click("button[type=submit]"); pg.wait_for_load_state("networkidle")
    return pg

def go(pg, url):
    pg.goto(BASE + url); pg.wait_for_load_state("networkidle")

with sync_playwright() as p:
    b = p.chromium.launch(executable_path=EXE)
    ctx = lambda w=1440, h=900: b.new_context(viewport={"width": w, "height": h}, device_scale_factor=2)

    c = ctx(); pg = c.new_page()
    go(pg, "/accounts/login/"); shot(pg, "4-01-login")
    go(pg, "/visit/")
    pg.click("button[data-ask]"); pg.wait_for_load_state("networkidle"); pg.wait_for_timeout(600)
    for i in ("programming", "building apps", "startups"):
        pg.click(f"label:has(input[name=interests][value='{i}'])")
    for s in ("English", "Mathematics", "Physics", "Further Mathematics", "Chemistry"):
        pg.check(f"input[name=credits][value='{s}']")
    pg.fill("#goal", "build mobile apps for small businesses")
    pg.click("text=See my matches"); pg.wait_for_load_state("networkidle"); pg.wait_for_timeout(600)
    shot(pg, "4-30-public-desk-and-advisor"); c.close()

    c = ctx(); pg = login(c, "MIU/23/CMP/SEN/101")
    for name, url in [("4-02-student-home", "/"), ("4-03-upcoming", "/upcoming/"), ("4-04-course", f"/courses/{C}/"),
                      ("4-05-timetable", "/timetable/"), ("4-06-announcements", "/announcements/"), ("4-07-messages", "/messages/"),
                      ("4-08-attendance", "/attendance/"), ("4-11-assignment-submit", f"/assignments/{AO}/"), ("4-12-library", "/library/"),
                      ("4-13-fees", "/fees/"), ("4-14-complaints", "/complaints/"), ("4-15-meetings", "/meetings/")]:
        go(pg, url); shot(pg, name)
    go(pg, f"/study/{C}/")
    pg.click("button:has-text('Explain levels of testing simply')"); pg.wait_for_load_state("networkidle"); pg.wait_for_timeout(800)
    shot(pg, "4-09-study-assistant")
    go(pg, f"/study/{C}/quiz/?start=1"); shot(pg, "4-10-quiz")
    go(pg, "/notifications/"); shot(pg, "4-16-notifications"); c.close()

    c = ctx(); pg = login(c, "MIU/STF/CMP/021")
    for name, url in [("4-20-lecturer-home", "/"), ("4-21-course-lecturer", f"/courses/{C}/"), ("4-22-assignments", "/assignments/"),
                      ("4-23-grading", f"/assignments/{AP}/"), ("4-24-attendance-qr", f"/attendance/classes/{LV}/"), ("4-25-early-warning", "/early-warning/")]:
        go(pg, url); shot(pg, name)
    c.close()

    c = ctx(); pg = login(c, "bursary@miu.edu.ng")
    for name, url in [("4-31-bursary-home", "/"), ("4-32-crm-inbox", "/crm/"), ("4-33-ticket", f"/crm/{TK}/"), ("4-34-fee-records", "/fees/records/")]:
        go(pg, url); shot(pg, name)
    c.close()
    c = ctx(); pg = login(c, "admissions@miu.edu.ng"); go(pg, "/crm/leads/"); shot(pg, "4-35-admissions-leads"); c.close()

    c = ctx(); pg = login(c, "faculty.admin@miu.edu.ng")
    for name, url in [("4-40-admin-home", "/"), ("4-41-people", "/people/"), ("4-42-knowledge-base", "/knowledge/")]:
        go(pg, url); shot(pg, name)
    c.close()

    c = ctx(390, 844); pg = login(c, "MIU/23/CMP/SEN/101")
    for name, url in [("4-50-mobile-home", "/"), ("4-51-mobile-timetable", "/timetable/")]:
        go(pg, url); shot(pg, name, full=False)
    c.close()
    c = ctx(390, 844); pg = c.new_page(); go(pg, "/visit/"); shot(pg, "4-52-mobile-public", full=False); c.close()
    b.close()
