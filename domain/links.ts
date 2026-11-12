// Ссылки на страницы сайта из данных (меню, подвал, блок links): «/путь» или «/путь#якорь».

/** «/#kak-zakazat» → { path: '/', fragment: 'kak-zakazat' } — для routerLink и проверки якорей. */
export const splitLink = (href: string): { path: string; fragment: string | undefined } => {
  const [path = '', fragment] = href.split('#');
  return { path, fragment };
};
