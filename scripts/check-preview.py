"""Run against npm run preview with Python Playwright and Chromium, without an Org."""

from shutil import which

from playwright.sync_api import expect, sync_playwright

ROOT = "http://127.0.0.1:3333/"


def check(browser, width, height):
    page = browser.new_page(viewport={"width": width, "height": height}, locale="ko-KR")
    errors = []

    def local_only(route):
        if route.request.url.startswith(ROOT):
            route.continue_()
        else:
            errors.append("unexpected external request")
            route.abort()

    page.route("**/*", local_only)
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.on("response", lambda response: errors.append(response.status) if response.status >= 400 else None)
    page.set_default_timeout(8000)

    def role(kind, name):
        return page.get_by_role(kind, name=name, exact=True)

    def dashboard():
        role("link", "지원 현황").click()

    page.goto(ROOT)
    initial = role("heading", "지원 7건 진행 중, 7일 안에 면접 2건")
    expect(initial).to_be_visible()
    expect(page.get_by_text("준비 2/7")).to_be_visible()
    name = "데모테크 컨설팅 1차 면접"
    role("button", name).click()
    expect(role("heading", name)).to_be_visible()
    role("checkbox", "1분 자기소개").check()
    expect(page.get_by_text("7개 중 3개 완료")).to_be_visible()
    dashboard()
    expect(page.get_by_text("준비 3/7")).to_be_visible()
    expect(page.get_by_text("준비 5/7")).to_be_visible()
    role("button", name).click()
    expect(role("checkbox", "1분 자기소개")).to_be_checked()
    role("textbox", "준비 항목").fill("합성 검토 항목")
    role("button", "항목 추가").click()
    expect(page.get_by_text("7개 중 3개 완료")).to_have_count(0)
    expect(role("checkbox", "합성 검토 항목")).to_be_visible()
    dashboard()
    expect(page.get_by_text("준비 3/8")).to_be_visible()
    role("button", "샘플클라우드 2차 면접").click()
    expect(page.get_by_text("7개 중 5개 완료")).to_be_visible()
    expect(role("checkbox", "합성 검토 항목")).to_have_count(0)

    role("link", "전형 보드").click()
    card = page.get_by_role("article").filter(has_text="Salesforce 개발자")
    card.get_by_role("button", name="샘플클라우드 단계 옮기기").click()
    role("menuitem", "지원 철회").click()
    expect(role("region", "지원 철회")).to_contain_text("Salesforce 개발자")
    dashboard()
    expect(role("heading", "지원 6건 진행 중, 7일 안에 면접 1건")).to_be_visible()
    expect(page.get_by_text("면접 임박")).to_have_count(0)
    page.reload()
    expect(initial).to_be_visible()
    expect(page.get_by_text("준비 2/7")).to_be_visible()
    expect(page.get_by_text("면접 임박")).to_be_visible()
    if errors:
        raise AssertionError(errors)
    print(f"{width}x{height} OK")
    page.close()


if __name__ == "__main__":
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(executable_path=which("chromium"))
        check(browser, 1440, 900)
        check(browser, 390, 844)
        browser.close()
