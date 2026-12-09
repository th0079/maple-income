// 사이드바 계정 메뉴 시나리오: 맨 위 계정 단추를 누르면 계정 메뉴가 사이드바 오른쪽에 잘리지 않고 보인다.
// 사이드바는 세로로 스크롤되는 영역이라, 메뉴를 그 안에 absolute로 두면 사이드바 폭(56px)에서 잘려 보이지 않았다.

const BUTTON = 'button[aria-label^="계정:"]'
const MENU = '[role="menu"][aria-label="계정"]'

module.exports = async function accountMenu(h) {
  await h.evaluate(`document.querySelector('${BUTTON}').click()`)
  await h.waitFor('account menu', () => h.evaluate(`!!document.querySelector('${MENU}')`))
  await h.sleep(200)

  const layout = await h.evaluate(`(() => {
    const menu = document.querySelector('${MENU}')
    const nav = document.querySelector('nav')
    const rect = menu.getBoundingClientRect()
    const x = Math.round(rect.left + rect.width / 2)
    const y = Math.round(rect.top + Math.min(rect.height / 2, 40))
    return {
      menuLeft: Math.round(rect.left),
      menuWidth: Math.round(rect.width),
      navRight: Math.round(nav.getBoundingClientRect().right),
      centerInMenu: menu.contains(document.elementFromPoint(x, y))
    }
  })()`)
  h.check(
    'AM1 계정 메뉴가 사이드바 오른쪽에 잘리지 않고 보인다',
    layout.menuLeft >= layout.navRight && layout.menuWidth > 200 && layout.centerInMenu,
    layout
  )
  await h.shot('account-menu-open', { keepPopup: true })

  // 실제 키 입력으로 Esc를 누른다
  const main = h.findWindow(/index\.html$/)
  main.webContents.sendInputEvent({ type: 'keyDown', keyCode: 'Escape' })
  main.webContents.sendInputEvent({ type: 'keyUp', keyCode: 'Escape' })
  await h.sleep(200)
  h.check('AM2 Esc로 계정 메뉴가 닫힌다', await h.evaluate(`!document.querySelector('${MENU}')`))
}
