// Grows a text box to fit its words: one ruled row, or as many as a long line wraps onto.
export function fitHeight(el: HTMLTextAreaElement) {
  el.style.height = '0';
  el.style.height = `${el.scrollHeight}px`;
}
