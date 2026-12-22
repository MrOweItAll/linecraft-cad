/* Linecraft isolated-field context menu controller. Pure DOM helper; no imports. */
export function createIsolatedFieldMenu({getElement, menuId, statusId, endIndex, canShow, onAction}) {
  let index = 0;
  function hide() {
    const menu = getElement(menuId);
    if (menu) menu.hidden = true;
  }
  function select(nextIndex) {
    const buttons = [...getElement(menuId).querySelectorAll('button')];
    index = (nextIndex + buttons.length) % buttons.length;
    buttons.forEach((button, n) => button.style.outline = n === index ? '2px solid #aff0df' : '');
    getElement(statusId).textContent = buttons[index].textContent;
  }
  function show() {
    if (!canShow()) return;
    getElement(menuId).hidden = false;
    select(0);
  }
  function key(event) {
    if (getElement(menuId).hidden) return false;
    if (['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) {
      event.preventDefault();
      select(event.key === 'Home' ? 0 : event.key === 'End' ? endIndex : index + (event.key === 'ArrowDown' ? 1 : -1));
      return true;
    }
    if (['Enter', ' '].includes(event.key)) {
      event.preventDefault();
      const action = getElement(menuId).querySelectorAll('button')[index].dataset.textAction;
      hide();
      onAction(action);
      return true;
    }
    if (event.key === 'Escape') {
      event.preventDefault();
      hide();
      return true;
    }
    if (event.key === 'Tab') hide();
    return false;
  }
  return {hide, select, show, key};
}
