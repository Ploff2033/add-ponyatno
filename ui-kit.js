(async () => {
  const tokens = getComputedStyle(document.documentElement);
  document.querySelectorAll('[data-token]').forEach(element => {
    const name = element.dataset.token;
    const value = tokens.getPropertyValue(name).trim();
    element.textContent = `${name} · ${value.startsWith('#') ? value.toUpperCase() : value}`;
  });
  try {
    await I18n.init();
    const select = document.getElementById('kit-language');
    select.replaceChildren(...I18n.languages.map(item => {
      const option = document.createElement('option');
      option.value = item.code;
      option.lang = item.code;
      option.textContent = I18n.label(item.code);
      return option;
    }));
  } catch (error) {
    console.warn('UI kit language samples unavailable', error);
  }
})();
