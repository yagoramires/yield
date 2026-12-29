// Tema e modo antes do CSS e do React: a cor errada não pisca ao abrir. Mesma regra de src/ui/theme.tsx.
// Mudou aqui: subir o ?v= no index.html e o nome do cache no sw.js, senão o app instalado continua com o antigo.
var html = document.documentElement.dataset
html.paleta = 'nevoa'
html.theme = 'dark'
try {
  if (localStorage.getItem('yield.paleta') === 'limao') html.paleta = 'limao'
  var m = localStorage.getItem('yield.tema')
  if (m === 'light' || (m === 'system' && matchMedia('(prefers-color-scheme: light)').matches)) html.theme = 'light'
} catch (e) { /* sem storage: fica o Névoa escuro */ }
// a barra do navegador já na cor do tema; as mesmas cores de FUNDO, em theme.tsx
document.querySelector('meta[name="theme-color"]').setAttribute('content', { nevoa: { light: '#f2f5fa', dark: '#0f131b' }, limao: { light: '#f3f4f1', dark: '#0b0c0d' } }[html.paleta][html.theme])
